// Direct, stateless Workers AI inference. No AI Gateway, logs, or user IDs.
// The user confirmed the Workers Free plan; an independent atomic daily budget
// also blocks our own calls before the provider's daily 10,000-neuron allowance.
import type {Config} from "./providers";
import {pastoralDescription} from "./pastoral";
import {resolveAnchors,scripture,type Anchor} from "./retrieval";

export const GENERATION_MODEL="@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export const FAST_GENERATION_MODEL="@cf/meta/llama-3.1-8b-instruct";
export const EMBEDDING_MODEL="@cf/baai/bge-m3";
export const DAILY_NEURONS=8500;
export class CloudflareError extends Error {constructor(public reason:string){super(reason)}}
export const cloudflareConfigured=(config:Config)=>config.AGAPE_CLOUDFLARE_FREE_CONFIRMED==="true"&&
  /^[0-9a-f]{32}$/i.test(config.CLOUDFLARE_ACCOUNT_ID||"")&&!!config.CLOUDFLARE_API_TOKEN;
export const cloudflarePrivateConfigured=(config:Config)=>cloudflareConfigured(config)&&config.AGAPE_CLOUDFLARE_PRIVATE_APPROVED==="true";
const bytes=(text:string)=>new TextEncoder().encode(text).length;
export async function reserveCloudflare(db:D1Database,neurons:number,day=new Date().toISOString().slice(0,10)){
  if(!Number.isSafeInteger(neurons)||neurons<=0||neurons>DAILY_NEURONS)throw new CloudflareError("free_quota");
  let row;
  try{row=await db.prepare(`INSERT INTO ai_cloudflare_budget(day,neurons) VALUES(?,?)
  ON CONFLICT(day) DO UPDATE SET neurons=neurons+excluded.neurons WHERE neurons+excluded.neurons<=? RETURNING neurons`).bind(day,neurons,DAILY_NEURONS).first<{neurons:number}>();}
  catch{throw new CloudflareError("storage");}
  if(!row)throw new CloudflareError("free_quota");
  return day;
}
async function refund(db:D1Database,day:string,amount:number){
  if(amount>0)try{await db.prepare("UPDATE ai_cloudflare_budget SET neurons=max(0,neurons-?) WHERE day=?").bind(amount,day).run();}catch{}
}
async function invoke(config:Config,model:string,body:object,signal:AbortSignal){
  if(!cloudflareConfigured(config))throw new CloudflareError("free_provider_required");
  const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+config.CLOUDFLARE_ACCOUNT_ID+"/ai/run/"+model,{
    method:"POST",redirect:"error",signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.CLOUDFLARE_API_TOKEN},body:JSON.stringify(body)
  });
  if(!response.ok)throw new CloudflareError(response.status===401?"authentication":response.status===403?"permission":response.status===429||response.status===402?"free_quota":response.status===404?"model_access":response.status>=500?"service":"request");
  const data=await response.json() as {success?:boolean;result?:unknown};
  if(data.success===false||!data.result)throw new CloudflareError("invalid_response");
  return data.result;
}
// Pricing-based conservative reservations use UTF-8 bytes as an upper bound
// on input tokens; no refund on timeout, errors, or missing usage metadata.
export async function cloudflareGenerate(config:Config,db:D1Database,prompt:{instructions:string;input:string},signal:AbortSignal,formatSchema:object,maxTokens:number,options:{compact?:boolean;fast?:boolean}={}){
  if(!cloudflareConfigured(config))throw new CloudflareError("free_provider_required");
  const max_tokens=Math.min(1800,maxTokens);
  const system=prompt.instructions; // JSON schema is already passed in response_format.
  const reserved=Math.ceil((bytes(system)+bytes(prompt.input)+bytes(JSON.stringify(formatSchema))+256)*.027+max_tokens*.205+10);
  const day=await reserveCloudflare(db,reserved);
  const model=options.fast?FAST_GENERATION_MODEL:GENERATION_MODEL;
  // JSON-object mode is deliberately less restrictive than the old 12-field grammar.
  // Reserve the conservative 70B tariff even for 8B, preserving the free-only cap.
  const format=options.compact?{type:"json_object"}:{type:"json_schema",json_schema:formatSchema};
  const result=await invoke(config,model,{messages:[{role:"system",content:system},{role:"user",content:prompt.input}],max_tokens,temperature:options.compact?.55:.65,response_format:format},signal) as {response?:unknown;choices?:{message?:{content?:unknown};finish_reason?:string}[];usage?:{prompt_tokens?:number;completion_tokens?:number}};
  const p=result.usage?.prompt_tokens,c=result.usage?.completion_tokens;
  if(typeof p==="number"&&Number.isSafeInteger(p)&&p>=0&&typeof c==="number"&&Number.isSafeInteger(c)&&c>=0){
    await refund(db,day,Math.max(0,reserved-Math.ceil((p+256)*.027+c*.205+10)));
  }
  const raw=result.response??result.choices?.[0]?.message?.content;
  if(raw&&typeof raw==="object"&&!Array.isArray(raw))return raw;
  if(typeof raw!=="string"||!raw.trim())throw new CloudflareError("empty_response");
  // A transport wrapper is not a malformed devotional. Decode an optional
  // full fenced JSON object or a double-encoded JSON string; never invent a
  // missing field or salvage an incomplete/truncated object.
  try{
    const text=raw.trim().replace(/^\s*\`\`\`(?:json)?\s*([\s\S]*?)\s*\`\`\`\s*$/i,"$1");
    const parsed=JSON.parse(text);
    return typeof parsed==="string"?JSON.parse(parsed):parsed;
  }catch{throw new CloudflareError(result.choices?.[0]?.finish_reason==="length"?"incomplete":"invalid_response");}
}
function cosine(a:number[],b:number[]){
  let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}
  return aa>0&&bb>0?dot/Math.sqrt(aa*bb):-1;
}
const validVector=(v:unknown):v is number[]=>Array.isArray(v)&&v.length===1024&&v.every(n=>typeof n==="number"&&Number.isFinite(n));
export async function cloudflareRerank(config:Config,db:D1Database,narrative:string,raw:Anchor[],signal:AbortSignal){
  if(!cloudflarePrivateConfigured(config))throw new CloudflareError("free_provider_required");
  const anchors=resolveAnchors(raw).slice(0,10);
  if(!anchors.length)return {anchors,used:false};
  const text=[narrative.slice(0,4000),...anchors.map(a=> {
    const verses=scripture[a.chapter],start=Math.max(1,a.start-2),end=a.end+2;
    return a.chapter+": "+Array.from({length:end-start+1},(_,i)=>verses[start+i]||"").join(" ").slice(0,2500)+(pastoralDescription(a)?" | Assuntos: "+pastoralDescription(a):"");
  })];
  await reserveCloudflare(db,Math.ceil((text.reduce((sum,t)=>sum+bytes(t),0)+512)*.0012+10));
  const result=await invoke(config,EMBEDDING_MODEL,{text},signal) as {data?:unknown[]};
  if(!Array.isArray(result.data)||result.data.length!==text.length||!result.data.every(validVector))throw new CloudflareError("invalid_response");
  const vectors=result.data as number[][];
  const ranked=anchors.map((a,i)=>({a,score:.9*cosine(vectors[0],vectors[i+1])+.1*(1-i/anchors.length)})).sort((a,b)=>b.score-a.score).map(x=>x.a);
  // The most relevant candidate must actually be allowed to move to first.
  return {anchors:resolveAnchors(ranked).slice(0,8),used:true};
}
