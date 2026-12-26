import { env } from "cloudflare:workers";
import {getAppUser} from "../../account-auth";
import {allPassages,isPublicTheme,isRepetitive,makePrompt,readHistory,validateDraft} from "../../../lib/spiritual/engine";
import {chooseProvider,generate,nearDuplicate,ProviderError,retrieve,trace,type Config} from "../../../lib/spiritual/providers";

const config=env as Config;
function reply(status:string,extra:Record<string,unknown>={},code=200){
  return Response.json({status,...extra},{status:code,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
function unavailable(reason:string){console.warn("Agape AI:",reason);return reply("provider_unavailable",{reason});}
export async function GET(){
  return reply(chooseProvider(config,true)?"configured":"not_configured",{personalConfigured:!!chooseProvider(config,false)});
}
export async function POST(req:Request){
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
  const provider=chooseProvider(config,publicTheme);
  if(!provider)return reply("not_configured",{reason:publicTheme?"provider":"private_provider_required"});
  if(!env.DB)return unavailable("storage");
  const started=Date.now();
  let history;
  try{
    const day=new Date().toISOString().slice(0,10);
    const accepted=await env.DB.prepare("INSERT INTO ai_usage(user_id,day,count) VALUES(?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET count=count+1 WHERE count<20 RETURNING count").bind(user.userId,day).first<{count:number}>();
    if(!accepted)return unavailable("daily_limit");
    // Compare only the authenticated account's previous written devotional output.
    const rows=await env.DB.prepare("SELECT devotional FROM devotional_history WHERE user_id=? ORDER BY created_at DESC LIMIT 20").bind(user.userId).all<{devotional:string}>();
    history=readHistory(rows.results);
  }catch{return unavailable("storage");}
  const signal=AbortSignal.timeout(48000);
  let outcome="invalid_response";
  try{
    const passages=await retrieve(config,relato,allPassages,signal);
    for(let attempt=0;attempt<2;attempt++){
      const draft=await generate(config,provider,makePrompt(relato,passages,attempt>0,body.memory===true&&body.consent===true&&(provider!=="gemini"||config.GEMINI_DATA_MODE==="paid-approved")?history:[]),signal);
      const devotional=validateDraft(draft,passages);
      if(!devotional){outcome="invalid_response";continue;}
      if(isRepetitive(devotional,history)||await nearDuplicate(config,devotional,history,signal)){outcome="repeated";continue;}
      outcome="ok";
      return reply("ok",{devotional:{...devotional,provider}});
    }
    return unavailable(outcome);
  }catch(err){
    outcome=signal.aborted?"timeout":err instanceof ProviderError?err.reason:"connection";
    return unavailable(outcome);
  }finally{await trace(config,provider,outcome,Date.now()-started);}
}
