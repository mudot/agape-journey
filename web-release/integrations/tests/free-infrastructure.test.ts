import assert from "node:assert/strict";
import {editorialFixture} from "./editorial-fixture";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {reserveCloudflare,DAILY_NEURONS,cloudflareGenerate,cloudflareRerank} from "../../lib/spiritual/cloudflare";
import {claimEval,getEvalFixture,evalCacheKey} from "../../lib/spiritual/eval-fixtures";
import {chooseProvider,generateEditorialDraft} from "../../lib/spiritual/providers";
import {claimLocalJob,createLocalJob,finishLocalJob,pollLocalJob,relayAuthorized,relayStatus,seal,unseal,updateHeartbeat} from "../../lib/spiritual/relay";
import {contextualEditorialFallback,editorialLibrarySize} from "../../lib/spiritual/editorial-library";
import {validateDraft,qualityIssue,assembleEditorialDraft,editorialContract} from "../../lib/spiritual/engine";
import {expandContext} from "../../lib/spiritual/retrieval";
import {recordMetrics,probeLangfuse} from "../../lib/spiritual/metrics";
import {publicPgvector} from "../../lib/spiritual/supabase";

const sqlite=new DatabaseSync(":memory:");
for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort())sqlite.exec(readFileSync("drizzle/"+file,"utf8").replaceAll("--> statement-breakpoint",""));
function prepare(sql:string,params:unknown[]=[]):unknown{
 return {bind:(...p:unknown[])=>prepare(sql,p),first:async()=>sqlite.prepare(sql).get(...params as any[])??null,all:async()=>({results:sqlite.prepare(sql).all(...params as any[])}),run:async()=>sqlite.prepare(sql).run(...params as any[])};
}
const db={prepare:(s:string)=>prepare(s)} as unknown as D1Database;
const token="synthetic-test-token-not-a-real-secret-1234567890";
const feature={gateway:true,ollama:true,neural:true,pgvector:true,backend:"flag"};
async function main(){
 assert.equal(chooseProvider({AGAPE_AI_COST_MODE:"free-only",OPENAI_API_KEY:"mock"},false),null);
 assert.equal(chooseProvider({AGAPE_AI_COST_MODE:"free-only",GEMINI_API_KEY:"mock"},true),null);
 assert.equal(chooseProvider({AGAPE_AI_COST_MODE:"free-only",GEMINI_API_KEY:"mock",AGAPE_GEMINI_FREE_CONFIRMED:"true"},true),"gemini");
 assert.equal(chooseProvider({AGAPE_AI_COST_MODE:"free-only",OPENAI_API_KEY:"mock"},false,true),"local");
 assert.equal(chooseProvider({OPENAI_API_KEY:"mock"},false,false),"openai");
 const cf={AGAPE_AI_COST_MODE:"free-only",CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"mock",AGAPE_CLOUDFLARE_FREE_CONFIRMED:"true",AGAPE_CLOUDFLARE_PRIVATE_APPROVED:"true"};
 assert.equal(chooseProvider(cf,false),"cloudflare");
 assert(getEvalFixture("employment-income"));
 assert.equal(getEvalFixture("arbitrary personal story"),null);
 assert.equal(getEvalFixture("__proto__"),null);
 assert(await claimEval(db,"2000-01-01","employment-income"));
 assert.equal(await claimEval(db,"2000-01-01","employment-income"),false);
 const key=evalCacheKey("employment-income","journey-context-v7");
 assert.notEqual(key,"employment-income");
 assert(await claimEval(db,"2000-01-01",key));
 assert.equal(await claimEval(db,"2000-01-01",key),false);
 assert(await claimEval(db,"2000-01-01",evalCacheKey("employment-income","journey-context-v8")));
 assert.throws(()=>evalCacheKey("arbitrary personal data","journey-context-v7"));
 assert.throws(()=>evalCacheKey("employment-income","user input"));
 assert.equal(chooseProvider({...cf,AGAPE_CLOUDFLARE_PRIVATE_APPROVED:"false"},false),null);
 assert.equal(chooseProvider({...cf,AGAPE_CLOUDFLARE_FREE_CONFIRMED:"false"},true),null);
 await reserveCloudflare(db,DAILY_NEURONS-1,"2000-01-01");
 await assert.rejects(()=>reserveCloudflare(db,2,"2000-01-01"),/free_quota/);
 await reserveCloudflare(db,1,"2000-01-01");
 await assert.rejects(()=>reserveCloudflare(db,1,"2000-01-01"),/free_quota/);
 const cfFetch=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{
  assert(String(input).startsWith("https://api.cloudflare.com/client/v4/accounts/"));
  assert.equal(init?.redirect,"error");
  assert.equal(new Headers(init?.headers).get("authorization"),"Bearer mock");
  const body=JSON.parse(String(init?.body));
  if(String(input).endsWith("/bge-m3")){
   assert.equal(body.text.length,3);
   return Response.json({success:true,result:{data:body.text.map((_:unknown,i:number)=>Array(1024).fill(i===1?-.1:.1))}});
  }
  assert.equal(body.response_format.type,"json_schema");
  return Response.json({success:true,result:{response:"{\"test\":true}",usage:{prompt_tokens:10,completion_tokens:6}}});
 };
 try{
  assert.deepEqual(await cloudflareGenerate(cf,db,{instructions:"teste",input:"fictício"},new AbortController().signal,{},100),{test:true});
  const reranked=await cloudflareRerank(cf,db,"teste",[{chapter:"Êxodo 20",start:12,end:12},{chapter:"Hebreus 11",start:1,end:1}],new AbortController().signal);
  assert.equal(reranked.used,true);assert.equal(reranked.anchors[0].chapter,"Hebreus 11");
 }finally{globalThis.fetch=cfFetch;}
 // Regression: model prose is validated; Bible coordinates are exclusively
 // server-owned, even when the model returns impossible reference fields.
 const candidates=expandContext([{chapter:"Êxodo 20",start:12,end:12},{chapter:"Hebreus 11",start:1,end:1}]).slice(0,4);
 const passage=candidates[0];
 assert.equal(passage.chapter,"Êxodo 20");
 const sample={title:editorialFixture.title,theme:editorialFixture.theme,
  reflection1:editorialFixture.paragraphs[0]+" "+editorialFixture.paragraphs[1],
  reflection2:editorialFixture.paragraphs[2],reflection3:editorialFixture.paragraphs[3],
  context:editorialFixture.context,prayer:editorialFixture.prayer,question:editorialFixture.question};
 const fictional="Relato fictício: desejo agir com respeito sem ceder ao medo.";
 const contract=editorialContract(fictional,candidates);
 assert(contract.format.required.includes("selection"));
 assert(contract.format.required.includes("reflection1"));assert(contract.format.required.includes("reflection2"));assert(contract.format.required.includes("reflection3"));
 assert(!contract.format.required.includes("chapter"));
 assert.equal(assembleEditorialDraft({...sample,selection:"p999"},candidates,fictional),null);
 assert.equal(assembleEditorialDraft(sample,candidates,fictional),null);
 assert.equal(assembleEditorialDraft({...sample,selection:"p1",reflection3:undefined},candidates,fictional),null);
 const repaired=assembleEditorialDraft({...sample,selection:"p1",chapter:"Inexistente 99",baseStart:999,studyEnd:999},candidates,fictional)!;
 assert.equal(repaired.chapter,passage.chapter);assert.equal(repaired.baseStart,12);assert.equal(repaired.studyEnd,passage.end);
 assert.equal(qualityIssue(repaired,fictional),null);
 const fallback=contextualEditorialFallback(candidates,fictional)!;
 assert.equal(fallback.source,"editorial");assert.equal(fallback.fallback,true);assert.equal(fallback.ref,"Hebreus 11:1");assert(!JSON.stringify(fallback).includes(fictional));
 assert.equal(contextualEditorialFallback([],fictional),null);assert.equal(editorialLibrarySize,34);
 assert(editorialContract(fictional,candidates,true,[],"too_shallow").prompt.instructions.includes("texto anterior estava curto demais"));
 assert(validateDraft(repaired,candidates));
 let editorialCalls=0;
 globalThis.fetch=async(input,init)=>{
  assert(String(input).endsWith("/llama-3.3-70b-instruct-fp8-fast"));
  const payload=JSON.parse(String(init?.body));
  if(editorialCalls++===0){
   assert.equal(payload.response_format.type,"json_schema");
   assert(!payload.response_format.json_schema.required.includes("chapter"));
   assert(payload.response_format.json_schema.required.includes("selection"));
   assert.equal(payload.max_tokens,1450);
   return Response.json({success:true,result:{response:"{",choices:[{finish_reason:"length"}]}});
  }
  assert.equal(payload.response_format.type,"json_object");
  assert(payload.messages[0].content.includes("Use exclusivamente a passagem p1"));
  assert.equal(payload.max_tokens,1500);
  return Response.json({success:true,result:{response:"```json\n"+JSON.stringify({...sample,paragraphs:[sample.reflection1,sample.reflection2,sample.reflection3]})+"\n```",usage:{prompt_tokens:120,completion_tokens:400}}});
 };
 try{
  const signal=new AbortController().signal;
  await assert.rejects(()=>generateEditorialDraft(cf,"cloudflare",fictional,candidates,false,[],signal,db),/incomplete/);
  const raw=await generateEditorialDraft(cf,"cloudflare",fictional,candidates,true,[],signal,db);
  assert(validateDraft(raw,candidates));assert.equal(qualityIssue(raw,fictional),null);
  assert.equal(raw.baseStart,12);assert.equal(editorialCalls,2);
 }finally{globalThis.fetch=cfFetch;}
 assert(await relayAuthorized(token,"Bearer "+token));
 assert.equal(await relayAuthorized(token,"Bearer wrong"),false);
 const envelope=await seal(token,{private:"texto fictício"},"job:state");
 assert(!envelope.includes("texto fictício"));assert.deepEqual(await unseal(token,envelope,"job:state"),{private:"texto fictício"});
 await assert.rejects(()=>unseal(token,envelope,"different:state"));
 assert.equal((await relayStatus(db,token)).online,false);
 await updateHeartbeat(db,feature);assert.equal((await relayStatus(db,token)).online,true);
 const narrative="Relato fictício: desejo honrar meus pais sem agir com medo.";
 const id=await createLocalJob(db,token,"test-owner",narrative,false);assert(id);
 assert.equal(await createLocalJob(db,token,"test-owner",narrative,false),null);
 const stored=sqlite.prepare("select payload,state from local_ai_jobs where id=?").get(id) as Record<string,string>;
 assert(!JSON.stringify(stored).includes(narrative));
 assert.equal((await pollLocalJob(db,token,"someone-else",id)).status,"provider_unavailable");
 const claim=await claimLocalJob(db,token,feature);assert(claim&&claim.stage==="plan");assert(!("owner" in claim));
 assert.equal(await finishLocalJob(db,token,{id,stage:"plan",lease:crypto.randomUUID(),ok:true,result:{}}),false);
 assert(await finishLocalJob(db,token,{id,stage:"plan",lease:claim.lease,ok:true,result:{anchors:[{chapter:"Êxodo 20",start:12,end:12}],searchQuery:"honrar pai e mãe",neural:true}}));
 assert.equal((await pollLocalJob(db,token,"test-owner",id)).status,"queued");
 const draft=await claimLocalJob(db,token,feature);assert(draft&&draft.stage==="draft");
 assert(await finishLocalJob(db,token,{id,stage:"draft",lease:draft.lease,ok:true,result:{...editorialFixture,chapter:"Êxodo 20",baseStart:12,baseEnd:12,studyStart:12,studyEnd:12}}));
 const done=await pollLocalJob(db,token,"test-owner",id);assert.equal(done.status,"ok");
 assert.equal((done as any).devotional.provider,"local");
 assert.equal(sqlite.prepare("select count(*) c from local_ai_jobs").get()?.c,0);
 await recordMetrics(db,{},"local","ok",1000,"dense-graph");
 assert.equal(sqlite.prepare("select count from ai_daily_metrics").get()?.count,1);
 assert.equal(sqlite.prepare("select retrieval from ai_daily_metrics").get()?.retrieval,"dense-graph");
 // Refuse private input before attempting any external vector database request.
 const saved=globalThis.fetch;
 const indexConfig={SUPABASE_URL:"https://example.supabase.co",SUPABASE_PUBLISHABLE_KEY:"sb_publishable_mock",SUPABASE_INDEX_TOKEN:token,SUPABASE_SERVER_KEY:"must-not-be-used"};
 let calls=0;
 globalThis.fetch=async(input,init)=>{
  calls++;
  assert.equal(String(input),"https://example.supabase.co/rest/v1/rpc/agape_match_scripture_v1");
  const headers=new Headers(init?.headers);
  assert.equal(headers.get("apikey"),indexConfig.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(headers.get("x-agape-index-token"),token);
  assert.equal(headers.get("authorization"),null);
  const body=JSON.parse(String(init?.body));
  assert.equal(body.query_embedding.length,96);
  assert.equal(body.match_count,8);
  assert.deepEqual(Object.keys(body).sort(),["match_count","query_embedding"]);
  return Response.json([{chapter:"Hebreus 11",start:1,end:1,score:.95}]);
 };
 try{
  assert.deepEqual(await publicPgvector(indexConfig,narrative,new AbortController().signal),[]);
  assert.equal(calls,0);
  assert.equal((await publicPgvector(indexConfig,"Fé",new AbortController().signal)).length,1);
  assert.equal(calls,1);
  assert.deepEqual(await publicPgvector({...indexConfig,SUPABASE_URL:"https://untrusted.example"}, "Fé",new AbortController().signal),[]);
  assert.equal(calls,1);
 }finally{globalThis.fetch=saved;}
 const lf={LANGFUSE_URL:"https://cloud.langfuse.com",LANGFUSE_PUBLIC_KEY:"test-project",LANGFUSE_SECRET_KEY:"test-secret"};
 globalThis.fetch=async(input,init)=>{
  assert.equal(String(input),"https://cloud.langfuse.com/api/public/otel/v1/traces");
  assert.equal(init?.redirect,"error");
  assert.equal(new Headers(init?.headers).get("x-langfuse-ingestion-version"),"4");
  const body=JSON.parse(String(init?.body));const span=body.resourceSpans[0].scopeSpans[0].spans[0];
  assert.equal(span.name,"agape-production-check");assert.deepEqual(span.attributes.map((x:any)=>x.key),["provider","outcome","retrieval"]);
  return Response.json({});
 };
 try{assert.equal((await probeLangfuse(db,lf)).connected,true);assert.equal((await probeLangfuse(db,{...lf,LANGFUSE_URL:"https://untrusted.example"})).connected,false);}
 finally{globalThis.fetch=saved;}
 console.log("Free-only routing, encrypted queue, local model round trip (simulated), ownership, lease, cleanup, and local metrics passed.");
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>sqlite.close());
