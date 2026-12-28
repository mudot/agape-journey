import {allPassages,isRepetitive,makePrompt,readHistory,schema,validateDraft,qualityIssue,type Draft,type Previous,type Passage} from "./engine";
import {expandContext,planPrompt,planSchema,resolveAnchors} from "./retrieval";
import {semanticSearch} from "./semantic";

const TTL=15*60_000,LEASE=6*60_000,HEARTBEAT=70_000;
const encoder=new TextEncoder(),decoder=new TextDecoder();
type Stage="plan"|"draft";
type Job={id:string;owner:string;stage:Stage;status:string;payload:string;state:string;result:string|null;lease:string|null;lease_until:number;created_at:number;expires_at:number};
type State={relato:string;memory:boolean;revision:number;passages?:Passage[];retrieval?:string};
type Features={gateway:boolean;ollama:boolean;neural:boolean;pgvector:boolean;backend:"flag"|"sentence"|"none"};
export const relayConfigured=(token?:string)=>typeof token==="string"&&token.length>=32;
async function key(token:string){
 const digest=await crypto.subtle.digest("SHA-256",encoder.encode("agape-relay-v1:"+token));
 return crypto.subtle.importKey("raw",digest,"AES-GCM",false,["encrypt","decrypt"]);
}
function b64(bytes:Uint8Array){let out="";for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out);}
function bytes(str:string){return Uint8Array.from(atob(str),c=>c.charCodeAt(0));}
export async function seal(token:string,value:unknown,context:string){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ct=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(context)},await key(token),encoder.encode(JSON.stringify(value)));
 return b64(iv)+"."+b64(new Uint8Array(ct));
}
export async function unseal<T>(token:string,value:string,context:string):Promise<T>{
 const [iv,ct]=value.split(".");if(!iv||!ct)throw new Error("Invalid encrypted envelope");
 const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(iv),additionalData:encoder.encode(context)},await key(token),bytes(ct));
 return JSON.parse(decoder.decode(plain)) as T;
}
export async function relayAuthorized(token:string|undefined,authorization:string|null){
 if(!relayConfigured(token)||!authorization?.startsWith("Bearer ")||authorization.length>512)return false;
 const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(token!)),crypto.subtle.digest("SHA-256",encoder.encode(authorization.slice(7)))]);
 let diff=0;const aa=new Uint8Array(a),bb=new Uint8Array(b);
 for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];
 return diff===0;
}
function features(raw:unknown):Features{
 const o=(raw&&typeof raw==="object"?raw:{}) as Partial<Features>;
 return {gateway:o.gateway===true,ollama:o.ollama===true,neural:o.neural===true,pgvector:o.pgvector===true,backend:o.backend==="flag"||o.backend==="sentence"?o.backend:"none"};
}
export async function relayStatus(db:D1Database,token?:string){
 const configured=relayConfigured(token);
 if(!configured)return {configured,online:false,features:features(null)};
 try{
  const row=await db.prepare("SELECT last_seen,features FROM local_ai_heartbeat WHERE id='primary'").first<{last_seen:number;features:string}>();
  const f=features(row?JSON.parse(row.features):null);
  return {configured,online:!!row&&Date.now()-row.last_seen<HEARTBEAT&&f.gateway&&f.ollama,features:f};
 }catch{return {configured,online:false,features:features(null)};}
}
export async function createLocalJob(db:D1Database,token:string,owner:string,relato:string,memory:boolean){
 const now=Date.now();
 await db.prepare("DELETE FROM local_ai_jobs WHERE expires_at<=?").bind(now).run();
 // One pending request per account, six queued/running globally, to keep
 // a single inexpensive machine usable and avoid unbounded D1 growth.
 const id=crypto.randomUUID(),state:State={relato,memory,revision:0};
 const payload={prompt:planPrompt(relato),schema:planSchema,maxTokens:850,query:relato};
 const [p,s]=await Promise.all([seal(token,payload,id+":plan:payload"),seal(token,state,id+":plan:state")]);
 const row=await db.prepare(`INSERT INTO local_ai_jobs(id,owner,stage,status,payload,state,created_at,expires_at)
 SELECT ?,?,'plan','queued',?,?,?,?
 WHERE NOT EXISTS (SELECT 1 FROM local_ai_jobs WHERE owner=? AND expires_at>?)
 AND (SELECT count(*) FROM local_ai_jobs WHERE expires_at>?)<6 RETURNING id`).bind(id,owner,p,s,now,now+TTL,owner,now,now).first<{id:string}>();
 return row?.id||null;
}
export async function cancelLocalJob(db:D1Database,owner:string,id:string){
 await db.prepare("DELETE FROM local_ai_jobs WHERE id=? AND owner=?").bind(id,owner).run();
}
export async function updateHeartbeat(db:D1Database,raw:unknown){
 const f=features(raw),now=Date.now();
 await db.prepare(`INSERT INTO local_ai_heartbeat(id,last_seen,features) VALUES('primary',?,?)
 ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen,features=excluded.features
 WHERE local_ai_heartbeat.last_seen<? OR local_ai_heartbeat.features<>excluded.features`).bind(now,JSON.stringify(f),now-25_000).run();
 return f;
}
export async function claimLocalJob(db:D1Database,token:string,rawFeatures:unknown){
 const f=await updateHeartbeat(db,rawFeatures),now=Date.now();
 await db.prepare("DELETE FROM local_ai_jobs WHERE expires_at<=?").bind(now).run();
 if(!f.gateway||!f.ollama)return null;
 const lease=crypto.randomUUID();
 const j=await db.prepare(`UPDATE local_ai_jobs SET status='running',lease=?,lease_until=?
 WHERE id=(SELECT id FROM local_ai_jobs WHERE expires_at>? AND (status='queued' OR (status='running' AND lease_until<?)) ORDER BY created_at LIMIT 1)
 RETURNING *`).bind(lease,now+LEASE,now,now).first<Job>();
 if(!j)return null;
 // The relay receives no account identifiers or server credentials; only
 // the explicitly opted-in subset of memory can appear in a draft prompt.
 return {id:j.id,stage:j.stage,lease,expiresAt:j.expires_at,payload:await unseal(token,j.payload,j.id+":"+j.stage+":payload")};
}
export async function finishLocalJob(db:D1Database,token:string,body:{id:string;stage:string;lease:string;ok:boolean;result:unknown}){
 const result=body.ok?await seal(token,body.result,body.id+":"+body.stage+":result"):null;
 const j=await db.prepare(`UPDATE local_ai_jobs SET status=?,result=?,lease=NULL,lease_until=0
 WHERE id=? AND stage=? AND status='running' AND lease=? AND expires_at>? RETURNING id`)
 .bind(body.ok?"done":"failed",result,body.id,body.stage,body.lease,Date.now()).first<{id:string}>();
 return !!j;
}
export function validJobId(id:unknown):id is string{return typeof id==="string"&&/^[a-f0-9-]{36}$/.test(id);}
async function accountHistory(db:D1Database,owner:string){
 const rows=await db.prepare("SELECT devotional FROM devotional_history WHERE user_id=? ORDER BY created_at DESC LIMIT 20").bind(owner).all<{devotional:string}>();
 return readHistory(rows.results);
}
function selectedPassages(relato:string,plan:unknown,history:Previous[]){
 const p=(plan||{}) as {anchors?:unknown;searchQuery?:unknown;neural?:unknown};
 const model=resolveAnchors(p.anchors),query=typeof p.searchQuery==="string"?p.searchQuery.slice(0,550):"";
 const candidates=resolveAnchors([...model.slice(0,5),...(query?semanticSearch(query,3):[]),...semanticSearch(relato,6),...model.slice(5)]).slice(0,8);
 const ranked=expandContext(candidates,history.flatMap(h=>h.ref?[h.ref]:[]));
 const retrieval=ranked.length?(p.neural===true&&model.length?"dense-graph":model.length?"hybrid-graph":"local-semantic-graph"):"verified-fallback";
 return {passages:(ranked.length?ranked:allPassages).slice(0,6),retrieval};
}
async function queueDraft(db:D1Database,token:string,j:Job,state:State,history:Previous[]){
 const prompt=makePrompt(state.relato,state.passages!,state.revision>0,state.memory?history:[]);
 const [p,s]=await Promise.all([
  seal(token,{prompt,schema,maxTokens:1800},j.id+":draft:payload"),
  seal(token,state,j.id+":draft:state"),
 ]);
 await db.prepare(`UPDATE local_ai_jobs SET stage='draft',status='queued',payload=?,state=?,result=NULL,lease=NULL,lease_until=0
 WHERE id=? AND owner=? AND stage=? AND status='done'`).bind(p,s,j.id,j.owner,j.stage).run();
}
export async function pollLocalJob(db:D1Database,token:string,owner:string,id:string){
 const j=await db.prepare("SELECT * FROM local_ai_jobs WHERE id=? AND owner=?").bind(id,owner).first<Job>();
 if(!j)return {status:"provider_unavailable",reason:"job_not_found"};
 if(j.expires_at<=Date.now()){
  await cancelLocalJob(db,owner,id);
  return {status:"provider_unavailable",reason:"timeout"};
 }
 if(j.status==="failed"){
  await cancelLocalJob(db,owner,id);
  return {status:"provider_unavailable",reason:"local_service"};
 }
 if(j.status!=="done"||!j.result)return {status:"queued",jobId:id,stage:j.stage};
 const [state,result,history]=await Promise.all([
  unseal<State>(token,j.state,id+":"+j.stage+":state"),unseal<unknown>(token,j.result,id+":"+j.stage+":result"),accountHistory(db,owner)
 ]);
 if(j.stage==="plan"){
  const {passages,retrieval}=selectedPassages(state.relato,result,history);
  await queueDraft(db,token,j,{...state,passages,retrieval},history);
  return {status:"queued",jobId:id,stage:"draft"};
 }
 const validated=validateDraft(result,state.passages||[]);
 const d=validated&&!qualityIssue(result as Draft,state.relato)?validated:null;
 const repeat=!!d&&isRepetitive(d,history);
 if((!d||repeat)&&state.revision<1){
  await queueDraft(db,token,j,{...state,revision:state.revision+1},history);
  return {status:"queued",jobId:id,stage:"draft"};
 }
 // Atomically consume one completion, so concurrent polls cannot double-count.
 const removed=await db.prepare("DELETE FROM local_ai_jobs WHERE id=? AND owner=? AND stage='draft' AND status='done' RETURNING id").bind(id,owner).first<{id:string}>();
 if(!removed)return {status:"provider_unavailable",reason:"job_not_found"};
 if(!d||repeat)return {status:"provider_unavailable",reason:repeat?"repeated":"invalid_response",completed:true,elapsed:Date.now()-j.created_at,retrieval:state.retrieval};
 return {status:"ok",devotional:{...d,provider:"local",retrieval:state.retrieval},completed:true,elapsed:Date.now()-j.created_at,retrieval:state.retrieval};
}
