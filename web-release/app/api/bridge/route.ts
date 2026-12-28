import {env} from "cloudflare:workers";
import {claimLocalJob,finishLocalJob,relayAuthorized,updateHeartbeat,validJobId} from "../../../lib/spiritual/relay";
import type {Config} from "../../../lib/spiritual/providers";
const config=env as Config;
const reply=(status:string,extra:Record<string,unknown>={},code=200)=>Response.json({status,...extra},{status:code,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function POST(req:Request){
 if(!env.DB||!await relayAuthorized(config.AGAPE_BRIDGE_TOKEN,req.headers.get("authorization")))return reply("unauthorized",{},401);
 if(!req.headers.get("content-type")?.includes("application/json"))return reply("invalid",{},400);
 try{
  const raw=await req.text();if(raw.length>90_000)return reply("invalid",{},400);
  const b=JSON.parse(raw);
  if(b?.action==="heartbeat"){await updateHeartbeat(env.DB,b.features);return reply("ok");}
  if(b?.action==="claim")return reply("ok",{job:await claimLocalJob(env.DB,config.AGAPE_BRIDGE_TOKEN!,b.features)});
  if(b?.action==="finish"&&validJobId(b.id)&&validJobId(b.lease)&&["plan","draft"].includes(b.stage)&&typeof b.ok==="boolean"&&(!b.ok||b.result&&typeof b.result==="object")){
   return reply(await finishLocalJob(env.DB,config.AGAPE_BRIDGE_TOKEN!,b)?"ok":"expired");
  }
  return reply("invalid",{},400);
 }catch{return reply("unavailable",{},503);}
}
