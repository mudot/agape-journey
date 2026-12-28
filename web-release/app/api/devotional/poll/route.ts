import {env} from "cloudflare:workers";
import {getAppUser} from "../../../account-auth";
import {cancelLocalJob,pollLocalJob,relayConfigured,validJobId} from "../../../../lib/spiritual/relay";
import {recordMetrics} from "../../../../lib/spiritual/metrics";
import type {Config} from "../../../../lib/spiritual/providers";
const config=env as Config;
const reply=(status:string,extra:Record<string,unknown>={},code=200)=>Response.json({status,...extra},{status:code,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function POST(req:Request){
 if(!env.DB||!relayConfigured(config.AGAPE_BRIDGE_TOKEN))return reply("not_configured",{reason:"local_service"});
 const origin=req.headers.get("origin");
 if(origin&&origin!==new URL(req.url).origin)return reply("invalid",{},403);
 if(!req.headers.get("content-type")?.includes("application/json"))return reply("invalid",{},400);
 const user=await getAppUser(req);if(!user)return reply("sign_in_required",{},401);
 try{
  const raw=await req.text();if(raw.length>1024)return reply("invalid",{},400);
  const b=JSON.parse(raw);
  if(!validJobId(b?.jobId))return reply("invalid",{},400);
  if(b.action==="cancel"){await cancelLocalJob(env.DB,user.userId,b.jobId);return reply("cancelled");}
  const result=await pollLocalJob(env.DB,config.AGAPE_BRIDGE_TOKEN!,user.userId,b.jobId);
  const {completed,elapsed,retrieval,...publicResult}=result as typeof result&{completed?:boolean;elapsed?:number;retrieval?:string};
  if(completed)await recordMetrics(env.DB,config,"local",result.status==="ok"?"ok":("reason" in result?String(result.reason):"invalid_response"),elapsed||0,retrieval||"none");
  return reply(publicResult.status,publicResult);
 }catch{return reply("provider_unavailable",{reason:"local_service"},503);}
}
