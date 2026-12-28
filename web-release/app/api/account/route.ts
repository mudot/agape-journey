import { env } from "cloudflare:workers";
import { getAppUser } from "../../account-auth";

const db=()=>env.DB;
const response=(status:string,extra:Record<string,unknown>={},code=200)=>Response.json({status,...extra},{status:code,headers:{"Cache-Control":"private, no-store"}});
const validText=(v:unknown,max:number)=>typeof v==="string"&&v.length<=max;
const nonempty=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=max;
const validId=(v:unknown):v is string=>nonempty(v,180)&&!/[\u0000-\u001f]/.test(v);
const parse=(s:unknown)=>{try{return typeof s==="string"?JSON.parse(s):null;}catch{return null;}};
const dateString=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const dayNumber=(v:unknown):v is number=>Number.isInteger(v)&&Number(v)>=1&&Number(v)<=365;

function sanitise(d:unknown){
  if(!d||typeof d!=="object"||Array.isArray(d))return null;
  const x=d as Record<string,unknown>;
  if(!validId(x.id)||!nonempty(x.topic,180)||!nonempty(x.title,200)||!nonempty(x.theme,100)||!nonempty(x.ref,100)||!nonempty(x.verse,1500)||!nonempty(x.study,100)||!nonempty(x.context,3000)||!Array.isArray(x.paragraphs)||x.paragraphs.length<1||x.paragraphs.length>8||!x.paragraphs.every(p=>nonempty(p,3000)))return null;
  const extra=Array.isArray(x.extra)?x.extra.slice(0,4).filter(e=>e&&nonempty(e.ref,100)&&nonempty(e.context,3000)).map(e=>({ref:e.ref,context:e.context})):[];
  return {id:x.id,topic:x.topic,title:x.title,theme:x.theme,ref:x.ref,verse:x.verse,study:x.study,context:x.context,paragraphs:x.paragraphs,extra,video:null,source:x.source==="ai"?"ai":x.source==="study"?"study":x.source==="editorial"?"editorial":"local",sourceTranslation:x.sourceTranslation==="blivre"?"blivre":x.sourceTranslation==="ntbbr"?"ntbbr":x.sourceTranslation==="arc1911"?"arc1911":undefined,retrieval:["dense-graph","hybrid-graph","local-semantic-graph","model-graph","verified-fallback"].includes(String(x.retrieval))?String(x.retrieval):undefined,fallback:x.fallback===true,created:typeof x.created==="string"&&Number.isFinite(Date.parse(x.created))?new Date(x.created).toISOString():new Date().toISOString()};
}
type PlanRow={plan_id:string;topic:string;start_date:string};
async function findPlan(userId:string){
  return db()!.prepare("SELECT plan_id,topic,start_date FROM journeys WHERE user_id=?").bind(userId).first<PlanRow>();
}
function outputPlan(plan:PlanRow|null,days:unknown[]=[]){return plan?{id:plan.plan_id,topic:plan.topic,startDate:plan.start_date,days}:null;}
async function getPlan(userId:string){
  const p=await findPlan(userId);if(!p)return null;
  const rows=await db()!.prepare("SELECT day,devotional,completed FROM journey_days WHERE user_id=? AND plan_id=? ORDER BY day").bind(userId,p.plan_id).all<{day:number;devotional:string;completed:number}>();
  return outputPlan(p,rows.results.map(r=>({day:r.day,devotional:parse(r.devotional),completed:!!r.completed})));
}
async function register(userId:string){await db()!.prepare("INSERT INTO profiles(user_id,created_at) VALUES(?,?) ON CONFLICT(user_id) DO NOTHING").bind(userId,Date.now()).run();}

export async function GET(req:Request){
  const user=await getAppUser(req);
  if(!user)return response("guest");
  if(!db())return response("unavailable",{},503);
  try{
    await register(user.userId);
    const rows=await db()!.prepare("SELECT entry_id,devotional,is_saved,note FROM library WHERE user_id=? ORDER BY updated_at DESC LIMIT 1000").bind(user.userId).all<{entry_id:string;devotional:string|null;is_saved:number;note:string}>();
    const saved=rows.results.filter(x=>x.is_saved&&x.devotional).map(x=>parse(x.devotional)).filter(Boolean);
    const notes=Object.fromEntries(rows.results.filter(x=>x.note).map(x=>[x.entry_id,x.note]));
    return response("ok",{name:user.email,saved,notes,journey:await getPlan(user.userId)});
  }catch{console.warn("Agape account: read_failed");return response("unavailable",{},503);}
}

export async function POST(req:Request){
  const user=await getAppUser(req); if(!user)return response("sign_in_required",{},401);
  const database=db();if(!database)return response("unavailable",{},503);
  const origin=req.headers.get("origin");if(origin&&origin!==new URL(req.url).origin)return response("invalid",{},403);
  if(!req.headers.get("content-type")?.includes("application/json"))return response("invalid",{},400);
  let body:Record<string,unknown>;
  try{const raw=await req.text();if(raw.length>500000)return response("invalid",{},400);body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))return response("invalid",{},400);}catch{return response("invalid",{},400);}
  const id=user.userId,now=Date.now();
  const op=body.op;
  try{
    await register(id);
    if(op==="save"){
      const entry=sanitise(body.devotional);if(!entry)return response("invalid",{},400);
      await database.prepare("INSERT INTO library(user_id,entry_id,devotional,is_saved,note,updated_at) VALUES(?,?,?,1,'',?) ON CONFLICT(user_id,entry_id) DO UPDATE SET devotional=excluded.devotional,is_saved=1,updated_at=excluded.updated_at").bind(id,entry.id,JSON.stringify(entry),now).run();
    }else if(op==="remove"){
      if(!validId(body.id))return response("invalid",{},400);
      await database.prepare("UPDATE library SET is_saved=0,updated_at=? WHERE user_id=? AND entry_id=?").bind(now,id,body.id).run();
    }else if(op==="note"){
      if(!validId(body.id)||!validText(body.note,4000))return response("invalid",{},400);
      await database.prepare("INSERT INTO library(user_id,entry_id,devotional,is_saved,note,updated_at) VALUES(?,?,NULL,0,?,?) ON CONFLICT(user_id,entry_id) DO UPDATE SET note=excluded.note,updated_at=excluded.updated_at").bind(id,body.id,body.note,now).run();
    }else if(op==="import"){
      if(!Array.isArray(body.saved)||body.saved.length>100||!body.notes||typeof body.notes!=="object"||Array.isArray(body.notes)||Object.keys(body.notes).length>100)return response("invalid",{},400);
      const list=body.saved.map(sanitise);if(list.some(x=>!x))return response("invalid",{},400);
      const notes=Object.entries(body.notes);if(notes.some(([key,v])=>!validId(key)||!validText(v,4000)))return response("invalid",{},400);
      const writes=[
        ...list.map(entry=>database.prepare("INSERT INTO library(user_id,entry_id,devotional,is_saved,note,updated_at) VALUES(?,?,?,1,'',?) ON CONFLICT(user_id,entry_id) DO NOTHING").bind(id,entry!.id,JSON.stringify(entry),now)),
        ...notes.map(([key,note])=>database.prepare("INSERT INTO library(user_id,entry_id,devotional,is_saved,note,updated_at) VALUES(?,?,NULL,0,?,?) ON CONFLICT(user_id,entry_id) DO UPDATE SET note=excluded.note,updated_at=excluded.updated_at WHERE library.note=''").bind(id,key,note,now))
      ];
      for(let i=0;i<writes.length;i+=50)await database.batch(writes.slice(i,i+50));
    }else if(op==="plan"){
      if(!nonempty(body.topic,80)||!dateString(body.startDate))return response("invalid",{},400);
      const planId=crypto.randomUUID();
      await database.prepare("INSERT INTO journeys(user_id,plan_id,topic,start_date,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO NOTHING").bind(id,planId,body.topic.trim(),body.startDate,now).run();
      return response("ok",{journey:await getPlan(id)});
    }else if(op==="day"){
      const entry=sanitise(body.devotional);const plan=await findPlan(id);
      if(!plan||body.planId!==plan.plan_id||!dayNumber(body.day)||!entry||entry.id!=="journey-"+plan.plan_id+"-"+body.day)return response("invalid",{},400);
      await database.prepare("INSERT INTO journey_days(user_id,plan_id,day,devotional,completed,updated_at) VALUES(?,?,?,?,0,?) ON CONFLICT(user_id,plan_id,day) DO NOTHING").bind(id,plan.plan_id,body.day,JSON.stringify(entry),now).run();
      const day=await database.prepare("SELECT devotional,completed FROM journey_days WHERE user_id=? AND plan_id=? AND day=?").bind(id,plan.plan_id,body.day).first<{devotional:string;completed:number}>();
      return response("ok",{day:{day:body.day,devotional:parse(day?.devotional),completed:!!day?.completed}});
    }else if(op==="complete"){
      const plan=await findPlan(id);if(!plan||body.planId!==plan.plan_id||!dayNumber(body.day)||typeof body.completed!=="boolean")return response("invalid",{},400);
      const result=await database.prepare("UPDATE journey_days SET completed=?,updated_at=? WHERE user_id=? AND plan_id=? AND day=?").bind(body.completed?1:0,now,id,plan.plan_id,body.day).run();
      if(!result.meta.changes)return response("not_found",{},404);
    }else return response("invalid",{},400);
    return response("ok");
  }catch{console.warn("Agape account: write_failed");return response("unavailable",{},503);}
}
