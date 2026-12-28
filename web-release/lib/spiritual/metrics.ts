import {trace,langfuseConfigured,type Config,type Provider} from "./providers";
// Safeguard Langfuse Hobby: at most 15k exported spans per month; local aggregate
// metrics remain available. 1 span may create both a trace and an observation.
const REMOTE_MONTHLY_LIMIT=15000;
async function reserveTrace(db:D1Database,month:string){
 const allowed=await db.prepare(`INSERT INTO ai_trace_budget(month,count) VALUES(?,1)
 ON CONFLICT(month) DO UPDATE SET count=count+1 WHERE count<? RETURNING count`).bind(month,REMOTE_MONTHLY_LIMIT).first<{count:number}>();
 return !!allowed;
}
export async function probeLangfuse(db:D1Database,config:Config){
 if(!langfuseConfigured(config))return {connected:false,reason:"not_configured"};
 try{
  if(!await reserveTrace(db,new Date().toISOString().slice(0,7)))return {connected:false,reason:"monthly_limit"};
  const connected=await trace(config,"diagnostic","ok",1);
  return {connected,reason:connected?"accepted":"ingestion_unavailable"};
 }catch{return {connected:false,reason:"storage_unavailable"};}
}
export async function recordMetrics(db:D1Database,config:Config,provider:Provider,outcome:string,ms:number,retrieval="none"){
 try{
  const now=new Date().toISOString(),day=now.slice(0,10),month=now.slice(0,7);
  const safeOutcome=/^[a-z_]{1,40}$/.test(outcome)?outcome:"unknown";
  const safeRetrieval=/^[a-z0-9_-]{1,40}$/.test(retrieval)?retrieval:"none";
  const duration=Math.max(0,Math.min(900000,Math.round(ms)));
  await db.prepare(`INSERT INTO ai_daily_metrics(day,provider,outcome,retrieval,count,duration_ms) VALUES(?,?,?,?,1,?)
 ON CONFLICT(day,provider,outcome,retrieval) DO UPDATE SET count=count+1,duration_ms=duration_ms+excluded.duration_ms`).bind(day,provider,safeOutcome,safeRetrieval,duration).run();
  if(!langfuseConfigured(config))return;
  if(await reserveTrace(db,month))await trace(config,provider,safeOutcome,duration,safeRetrieval);
 }catch{/* Metrics never block devotional generation. */}
}
