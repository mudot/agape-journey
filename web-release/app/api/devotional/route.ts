import { env, waitUntil } from "cloudflare:workers";
import {getAppUser} from "../../account-auth";
import {allPassages,catalogAnchor,isPublicTheme,isRepetitive,readHistory,validateDraft,qualityIssue,promptVersion,type Draft} from "../../../lib/spiritual/engine";
import {contextualEditorialFallback} from "../../../lib/spiritual/editorial-library";
import {expandContext,planPrompt,planSchema,resolveAnchors} from "../../../lib/spiritual/retrieval";
import {pastoralAnchors} from "../../../lib/spiritual/pastoral";
import {semanticSearch,semanticStats} from "../../../lib/spiritual/semantic";
import {chooseProvider,generate,generateEditorialDraft,nearDuplicate,ProviderError,langfuseConfigured,type Config} from "../../../lib/spiritual/providers";

import {createLocalJob,relayStatus,relayAuthorized} from "../../../lib/spiritual/relay";
import {recordMetrics,probeLangfuse} from "../../../lib/spiritual/metrics";
import {cloudflareConfigured,cloudflarePrivateConfigured,cloudflareRerank,CloudflareError} from "../../../lib/spiritual/cloudflare";
import {pgvectorConfigured,publicPgvector} from "../../../lib/spiritual/supabase";
import {claimEval,getEvalFixture,evalCacheKey} from "../../../lib/spiritual/eval-fixtures";
const config=env as Config;
function reply(status:string,extra:Record<string,unknown>={},code=200){
  return Response.json({status,...extra},{status:code,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
function unavailable(reason:string){console.warn("Agape AI:",reason);return reply("provider_unavailable",{reason});}
// A fixed public scripture query, only on explicit diagnostics requests. It
// does not call a generative model or send a visitor's input or identity.
let pgProbe: {until:number;result:Promise<{connected:boolean;matches:number}>}|undefined;
function probePgvector(){
  if(!pgProbe||Date.now()>pgProbe.until){
    pgProbe={until:Date.now()+5*60*1000,result:publicPgvector(config,"Fé",AbortSignal.timeout(3000)).then(rows=>({connected:rows.length>0,matches:rows.length})).catch(()=>({connected:false,matches:0}))};
  }
  return pgProbe.result;
}
async function contextualPassages(db:D1Database,provider:import("../../../lib/spiritual/providers").Provider,relato:string,publicTheme:boolean,history:import("../../../lib/spiritual/engine").Previous[],signal:AbortSignal){
  // The normal path uses the local full-canon index + graph. A separate
  // generative planning call is reserved for unusually sparse retrieval.
  const seed=catalogAnchor(relato);
  const local=semanticSearch(relato,8),pastoral=publicTheme?[]:pastoralAnchors(relato,4);
  let anchors=resolveAnchors([...(seed?[seed]:[]),...pastoral,...local]).slice(0,10);
  let retrievalMode="local-semantic-graph";
  if(anchors.length===0){
    try{
      const plan=await generate(config,provider,planPrompt(relato),AbortSignal.any([signal,AbortSignal.timeout(4500)]),planSchema,500,db) as {anchors?:unknown;searchQuery?:unknown};
      const model=resolveAnchors(plan?.anchors);
      const query=typeof plan?.searchQuery==="string"?plan.searchQuery.slice(0,550):"";
      anchors=resolveAnchors([...model,...anchors,...(query?semanticSearch(query,4):[])]);
      if(model.length)retrievalMode="model-graph";
    }catch(err){
      if(signal.aborted||err instanceof ProviderError&&["authentication","permission","rate_limit","model_access","free_quota","storage"].includes(err.reason))throw err;
    }
  }
  // Neural ranking is optional and bounded; a slow/failed ranker never holds
  // the final response or consumes the last usable generation quota.
  if(provider==="cloudflare"&&!publicTheme&&anchors.length>=3&&cloudflarePrivateConfigured(config)){
    try{
      const neural=await cloudflareRerank(config,db,relato,anchors.slice(0,10),AbortSignal.any([signal,AbortSignal.timeout(1200)]));
      if(neural.used){
        // A confident contemporary-language pastoral match is a useful
        // first candidate, alongside actual BGE-M3-ranked full-canon
        // alternatives. Do not pin the unrelated original LSA top hit.
        anchors=resolveAnchors([...pastoral.slice(0,1),...neural.anchors]);
        retrievalMode="bge-m3-hybrid-graph";
      }
    }catch(err){if(signal.aborted)throw err;}
  }
  const ranked=expandContext(anchors,history.flatMap(h=>h.ref?[h.ref]:[]));
  if(!ranked.length&&!publicTheme)throw new ProviderError("no_context");
  if(!ranked.length)retrievalMode="verified-fallback";
  // Four contextual pericopes keep the final prompt short while maintaining
  // meaningful diversity; verified full-canon references remain authoritative.
  const passages=(ranked.length?ranked:allPassages).slice(0,4);
  return {passages,retrievalMode};

}
let cfProbe: {until:number;result:Promise<Record<string,unknown>>}|undefined;
function probeCloudflare(db:D1Database){
  if(!cfProbe||Date.now()>cfProbe.until){
    cfProbe={until:Date.now()+5*60*1000,result:(async()=>{
      if(!cloudflarePrivateConfigured(config))return {connected:false,reason:"not_configured"};
      const signal=AbortSignal.timeout(70000);
      const relato="Relato inteiramente fictício: recusei um pedido injusto de alguém querido e sinto culpa. Quero aprender a amar sem transformar paciência em aceitação de injustiça.";
      try{
        const {passages,retrievalMode}=await contextualPassages(db,"cloudflare",relato,false,[],signal);
        let devotional=null;
        for(let attempt=0;attempt<2&&!devotional;attempt++){
          let draft;try{draft=await generateEditorialDraft(config,"cloudflare",relato,passages,attempt>0,[],signal,db);}catch(err){if(attempt===0&&err instanceof ProviderError&&["draft_shape","invalid_response","empty_response","incomplete"].includes(err.reason))continue;throw err;}
          devotional=validateDraft(draft,passages);
          if(devotional&&qualityIssue(draft as Draft,relato))devotional=null;
        }
        return {connected:true,validDraft:!!devotional,embeddings:retrievalMode==="bge-m3-hybrid-graph",reference:devotional?.ref??null,retrieval:retrievalMode};
      }catch(err){return {connected:false,reason:signal.aborted?"timeout":err instanceof ProviderError||err instanceof CloudflareError?err.reason:"connection"};}
    })()};
  }
  return cfProbe.result;
}
// CI is authenticated separately from diagnostics. Exact synthetic fixtures only;
// share the very same production planning, BGE-M3, draft and validation path.
async function evaluateFixture(db:D1Database,id:string,relato:string){
  const day=new Date().toISOString().slice(0,10),key=evalCacheKey(id,promptVersion);
  const metadata={fixture:id,promptVersion,day};
  try{
    const cached=await db.prepare("SELECT result FROM ai_eval_runs WHERE day=? AND fixture=?").bind(day,key).first<{result:string|null}>();
    if(cached)return cached.result?{...JSON.parse(cached.result),...metadata,cached:true}:{status:"busy",...metadata,cached:false};
    // Protect visitors' daily allowance: synthetic evaluations begin only while
    // at least half of the dedicated Workers AI budget remains.
    const usage=await db.prepare("SELECT neurons FROM ai_cloudflare_budget WHERE day=?").bind(day).first<{neurons:number}>();
    if(Number(usage?.neurons||0)>=4250)return {status:"free_quota",...metadata,cached:false};
    if(!await claimEval(db,day,key))return {status:"busy",...metadata,cached:false};
  }catch{return {status:"storage",...metadata,cached:false};}
  const started=Date.now(),signal=AbortSignal.timeout(65000);
  let result:Record<string,unknown>={status:"invalid_response"},retrieval="none",lastIssue="",attempts=0,modelMs=0,retrievalMs=0;
  let candidateRefs:string[]=[];
  const attemptOutcomes:string[]=[];
  let preferredChapter="";
  try{
    const context=await contextualPassages(db,"cloudflare",relato,false,[],signal);
    retrieval=context.retrievalMode;retrievalMs=Date.now()-started;candidateRefs=context.passages.map(p=>p.chapter+":"+p.start+"-"+p.end);
    for(let attempt=0;attempt<2;attempt++){
      if(signal.aborted||attempt&&Date.now()-started>50000)break;
      attempts++;const begin=Date.now();
      let draft:Draft;
      try{
        const attemptSignal=AbortSignal.any([signal,AbortSignal.timeout(attempt===0?35000:30000)]);
        draft=await generateEditorialDraft(config,"cloudflare",relato,preferredChapter?[...context.passages].sort((a,b)=>Number(b.chapter===preferredChapter)-Number(a.chapter===preferredChapter)):context.passages,attempt>0,[],attemptSignal,db,lastIssue);
      }catch(err){
        const reason=signal.aborted?"timeout":err instanceof ProviderError||err instanceof CloudflareError?err.reason:err instanceof DOMException&&(err.name==="TimeoutError"||err.name==="AbortError")?"timeout":"connection";
        result={status:reason};attemptOutcomes.push(reason);
        if(["authentication","permission","free_quota","rate_limit","storage","model_access"].includes(reason))break;
        continue;
      }finally{modelMs+=Date.now()-begin;}
      const devotional=validateDraft(draft,context.passages);
      if(!devotional){result={status:"draft_shape"};attemptOutcomes.push("draft_shape");continue;}
      const issue=qualityIssue(draft,relato);
      if(issue){lastIssue=issue;preferredChapter=issue==="ungrounded"?"":draft.chapter;result={status:"editorial_quality",qualityDetail:issue};attemptOutcomes.push(issue);continue;}
      result={status:"ok",devotional:{...devotional,provider:"cloudflare",retrieval}};attemptOutcomes.push("ok");break;
    }
    if(signal.aborted&&result.status!=="ok")result={status:"timeout",...(lastIssue?{qualityDetail:lastIssue}:{})};
  }catch(err){result={status:signal.aborted?"timeout":err instanceof ProviderError||err instanceof CloudflareError?err.reason:"connection"};}
  result={...result,...metadata,cached:false,retrieval,candidateRefs,timing:{totalMs:Date.now()-started,retrievalMs,modelMs,attempts},attemptOutcomes};
  try{
    await db.prepare("UPDATE ai_eval_runs SET result=? WHERE day=? AND fixture=?").bind(JSON.stringify(result),day,key).run();
    await db.prepare("DELETE FROM ai_eval_runs WHERE day<?").bind(new Date(Date.now()-7*86400000).toISOString().slice(0,10)).run();
  }catch{}
  await recordMetrics(db,config,"cloudflare",result.status==="ok"?"eval_ok":"eval_failed",Date.now()-started,retrieval);
  return result;
}

export async function GET(req:Request){
  const params=new URL(req.url).searchParams,check=params.get("check");
  if(check==="eval"){
    const token=req.headers.get("x-agape-eval-token"),id=params.get("fixture"),relato=getEvalFixture(id);
    if(!token||!env.DB||!await relayAuthorized(config.AGAPE_EVAL_TOKEN,"Bearer "+token))return reply("unauthorized",{},401);
    if(!id||!relato)return reply("invalid_fixture",{},400);
    if(config.AGAPE_AI_COST_MODE!=="free-only"||!cloudflarePrivateConfigured(config))return reply("not_configured",{},503);
    const result=await evaluateFixture(env.DB,id,relato);
    return reply(String(result.status),result);
  }
  // Authorized operator-only diagnostics: fixed synthetic trace, no user data.
  if(check==="langfuse"||check==="cloudflare"){
    // Use a distinct header because the Sites dispatch layer owns Bearer
    // authorization. Both the platform access gate and the operator token remain required.
    const token=req.headers.get("x-agape-diagnostics-token");
    if(!token||!env.DB||!await relayAuthorized(config.AGAPE_DIAGNOSTICS_TOKEN,"Bearer "+token))return reply("unauthorized",{},401);
    if(check==="cloudflare")return reply("diagnostic",{cloudflareConfigured:cloudflarePrivateConfigured(config),cloudflareCheck:await probeCloudflare(env.DB)});
    return reply("diagnostic",{langfuseConfigured:langfuseConfigured(config),langfuseCheck:await probeLangfuse(env.DB,config)});
  }
  const local=env.DB?await relayStatus(env.DB,config.AGAPE_BRIDGE_TOKEN):{configured:false,online:false};
  return reply(chooseProvider(config,true,local.online)?"configured":"not_configured",{
    personalConfigured:!!chooseProvider(config,false,local.online),corpus:{edition:"BLIVRE",books:66,chapters:1189},
    semanticConfigured:true,semantic:semanticStats,externalDenseConfigured:!!(config.SPIRITUAL_SERVICE_URL&&config.SPIRITUAL_SERVICE_TOKEN),
    pgvectorPublicConfigured:pgvectorConfigured(config),
    cloudflareConfigured:cloudflareConfigured(config),bgeM3Configured:cloudflarePrivateConfigured(config),
    ...(check==="pgvector"?{pgvectorPublicCheck:await probePgvector()}:{}),
    langfuseConfigured:langfuseConfigured(config),localBridge:local,costMode:config.AGAPE_AI_COST_MODE==="free-only"?"free-only":"existing-providers"
  });
}
export async function POST(req:Request){
  const requestStarted=Date.now();
  const origin=req.headers.get("origin");
  if(origin&&origin!==new URL(req.url).origin)return reply("invalid",{},403);
  if(!req.headers.get("content-type")?.includes("application/json"))return reply("invalid",{},400);
  let body:{topic?:unknown;consent?:unknown;memory?:unknown};
  try{
    const raw=await req.text();
    if(raw.length>16000)return reply("invalid",{},400);
    body=JSON.parse(raw);
  }catch{return reply("invalid",{},400);}
  const relato=typeof body?.topic==="string"?body.topic.trim():"";
  if(!relato||relato.length>4000||!/\p{L}/u.test(relato))return reply("invalid",{},400);
  const publicTheme=isPublicTheme(relato);
  if(!publicTheme&&body.consent!==true)return reply("consent_required",{},400);
  const user=await getAppUser(req);
  if(!user)return reply("sign_in_required",{},401);
  if(!env.DB)return unavailable("storage");
  const local=await relayStatus(env.DB,config.AGAPE_BRIDGE_TOKEN);
  let provider=chooseProvider(config,publicTheme,local.online);
  if(!provider)return reply("not_configured",{reason:config.AGAPE_AI_COST_MODE==="free-only"?"free_provider_required":publicTheme?"provider":"private_provider_required"});
  const started=Date.now();
  let history;
  try{
    const day=new Date().toISOString().slice(0,10);
    const accepted=await env.DB.prepare("INSERT INTO ai_usage(user_id,day,count) VALUES(?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET count=count+1 WHERE count<20 RETURNING count").bind(user.userId,day).first<{count:number}>();
    if(!accepted)return unavailable("daily_limit");
    if(provider==="local"){
      const jobId=await createLocalJob(env.DB,config.AGAPE_BRIDGE_TOKEN!,user.userId,relato,body.memory===true&&body.consent===true);
      if(!jobId)return unavailable("local_busy");
      return reply("queued",{jobId,stage:"plan"});
    }
    // Compare only the authenticated account's previous written devotional output.
    const rows=await env.DB.prepare("SELECT devotional FROM devotional_history WHERE user_id=? ORDER BY created_at DESC LIMIT 20").bind(user.userId).all<{devotional:string}>();
    history=readHistory(rows.results);
  }catch{return unavailable("storage");}
  const signal=AbortSignal.any([req.signal,AbortSignal.timeout(65000)]);
  let outcome="invalid_response",retrievalMode="none",retrievalMs=0,modelMs=0,attempts=0,modelName="",lastIssue="",preferredChapter="";
  const timing=()=>({totalMs:Date.now()-requestStarted,retrievalMs,modelMs,attempts,model:modelName});
  function timed(status:string,extra:Record<string,unknown>={}){
    const t=timing();
    const response=reply(status,{...extra,timing:t});
    response.headers.set("Server-Timing",`retrieval;dur=${t.retrievalMs}, model;dur=${t.modelMs}, total;dur=${t.totalMs}`);
    return response;
  }
  try{
    // Use the verified structured-output path for public and private requests.
    // Never send personal narratives to an unapproved provider.
    if(provider==="gemini"&&publicTheme&&cloudflareConfigured(config))provider="cloudflare";
    const retrieveStarted=Date.now();
    const context=await contextualPassages(env.DB,provider,relato,publicTheme,history,signal);
    const {passages}=context;retrievalMode=context.retrievalMode;retrievalMs=Date.now()-retrieveStarted;
    const memory=body.memory===true&&body.consent===true&&(provider!=="gemini"||config.GEMINI_DATA_MODE==="paid-approved")?history:[];
    for(let attempt=0;attempt<2;attempt++){
      if(signal.aborted||attempt&&Date.now()-started>50000)break;
      const begin=Date.now();attempts++;
      modelName=provider==="cloudflare"?"llama-3.3-70b":provider;
      let draft:Draft|null=null;
      try{
        const attemptSignal=AbortSignal.any([signal,AbortSignal.timeout(attempt===0?35000:30000)]);
        // The server builds canonical Bible coordinates. On retry the model
        // focuses on one verified passage, not another fragile reference selection.
        const raw=await generateEditorialDraft(config,provider,relato,preferredChapter?[...passages].sort((a,b)=>Number(b.chapter===preferredChapter)-Number(a.chapter===preferredChapter)):passages,attempt>0,memory,attemptSignal,env.DB,lastIssue);
        if(raw&&typeof raw==="object"&&!Array.isArray(raw))draft=raw as Draft;
      }catch(error){
        outcome=signal.aborted?"timeout":error instanceof ProviderError||error instanceof CloudflareError?error.reason:error instanceof DOMException&&(error.name==="TimeoutError"||error.name==="AbortError")?"timeout":"connection";
        console.warn("Agape AI attempt:",attempt+1,outcome);
        if(["authentication","permission","free_quota","rate_limit","storage","model_access"].includes(outcome))break;
        continue;
      }finally{modelMs+=Date.now()-begin;}
      if(!draft){outcome="invalid_response";continue;}
      const devotional=validateDraft(draft,passages);
      if(!devotional){outcome="draft_shape";continue;}
      const editorialIssue=qualityIssue(draft,relato);
      if(editorialIssue){console.warn("Agape AI editorial:",editorialIssue);lastIssue=editorialIssue;preferredChapter=editorialIssue==="ungrounded"?"":draft.chapter;outcome="editorial_quality";continue;}
      if(isRepetitive(devotional,history)||(config.AGAPE_AI_COST_MODE!=="free-only"&&await nearDuplicate(config,devotional,history,signal))){lastIssue="repeated";outcome="repeated";continue;}
      outcome="ok";
      return timed("ok",{devotional:{...devotional,provider,retrieval:retrievalMode}});
    }
    if(signal.aborted)outcome="timeout";
    console.warn("Agape AI:",outcome,lastIssue);
    // A failed draft must never appear as a generic reflection. Only a real,
    // authored devotional of a matching verified passage may be offered as
    // an explicitly labelled alternative; otherwise preserve the user's input.
    if(!req.signal.aborted&&["draft_shape","invalid_response","empty_response","incomplete","editorial_quality","repeated","timeout","service","connection","free_quota","rate_limit"].includes(outcome)){
      const editorial=contextualEditorialFallback(passages,relato);
      if(editorial)return timed("devotional_available",{reason:outcome,...(lastIssue?{qualityDetail:lastIssue}:{}),devotional:{...editorial,retrieval:retrievalMode}});
    }
    return timed("provider_unavailable",{reason:outcome});
  }catch(err){
    outcome=signal.aborted?"timeout":err instanceof ProviderError||err instanceof CloudflareError?err.reason:"connection";
    console.warn("Agape AI:",outcome);
    return timed("provider_unavailable",{reason:outcome});
  }finally{waitUntil(recordMetrics(env.DB,config,provider,lastIssue&&outcome==="editorial_quality"?"editorial_"+lastIssue:outcome,Date.now()-started,retrievalMode));}
}
