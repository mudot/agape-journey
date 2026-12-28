import {env} from "cloudflare:workers";
import {getAppUser,digest} from "../../account-auth";
import {sanitise} from "../../devotional-data";
const db=()=>env.DB!;
const ok=(data:Record<string,unknown>={},status=200)=>Response.json({status:"ok",...data},{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const err=(status:string,code=400)=>Response.json({status},{status:code,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const clean=(v:unknown,n=180):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=n&&!/[\u0000-\u001f]/.test(v);
const token=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9-]{36}$/.test(v);
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const json=(s:unknown)=>{try{return JSON.parse(String(s))}catch{return null}};
const profileKey=(id:string)=>"profile/"+digest(id)+".jpg";
async function member(group:string,user:string){return !!await db().prepare("SELECT 1 FROM group_members WHERE group_id=? AND user_id=?").bind(group,user).first();}
async function profile(id:string){const s=await db().prepare("SELECT display_name,reader,avatar FROM user_settings WHERE user_id=?").bind(id).first<any>();return {displayName:s?.display_name||"",reader:json(s?.reader)||{},avatar:!!s?.avatar};}
async function touch(id:string){await db().prepare("INSERT INTO user_settings(user_id,updated_at) VALUES(?,?) ON CONFLICT(user_id) DO NOTHING").bind(id,Date.now()).run();}
const defaults={font:"georgia",leading:"comfortable",spacing:"normal",surface:"auto",scale:1,width:"normal",translation:"ntbbr",season:"auto",engine:"kokoro",engineVersion:"2",preload:"auto",voice:"female",music:"piano"};
function reader(v:any){if(!v||typeof v!=="object")return null;const choices:Record<string,string[]>={font:["georgia","palatino","sans","times"],leading:["compact","comfortable","relaxed"],spacing:["normal","wide"],surface:["auto","sepia","highcontrast"],width:["normal","narrow"],translation:["arc1911","ntbbr","blivre"],engine:["device","kokoro","tiny"],engineVersion:["2"],preload:["auto","off"],voice:["female","male"],music:["piano","cordas","aurora","none"],season:["auto","off","ordinary","advent","christmas","epiphany","lent","holy-week","easter","ascension","pentecost","corpus-christi","reformation","all-saints"]};
 const out:any={...defaults};for(const key of Object.keys(choices)){if(v[key]!==undefined&&!choices[key].includes(v[key]))return null;if(v[key]!==undefined)out[key]=v[key];}
 if(v.scale!==undefined){if(![0,1,2,3,4].includes(v.scale))return null;out.scale=v.scale;}return out;
}
function validMark(x:any){if(!x||!token(x.id)||!["highlight","underline"].includes(x.kind)||!Array.isArray(x.segments)||!x.segments.length||x.segments.length>20)return null;
 const parts=x.segments.map((s:any)=>({block:s?.block,start:s?.start,end:s?.end,quote:s?.quote}));
 if(parts.some((s:any)=>!clean(s.block,55)||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<0||s.end<=s.start||s.end>15000||typeof s.quote!=="string"||s.quote.length!==s.end-s.start||s.quote.length>6000))return null;
 return {id:x.id,kind:x.kind,segments:parts};
}
export async function GET(req:Request){
 if(!env.DB)return err("unavailable",503);
 const q=new URL(req.url).searchParams,view=q.get("view");
 try{
  if(view==="share"){
   const t=q.get("token");if(!token(t))return err("not_found",404);
   const row=await db().prepare("SELECT devotional FROM shared_devotionals WHERE token=?").bind(t).first<any>();
   return row?ok({devotional:json(row.devotional)}):err("not_found",404);
  }
  const user=await getAppUser(req);if(!user)return err("sign_in_required",401);
  const uid=user.userId;
  if(view==="profile")return ok({profile:await profile(uid),email:user.email});
  if(view==="avatar"){
   const obj=await env.BUCKET?.get(profileKey(uid));if(!obj)return err("not_found",404);
   return new Response(obj.body,{headers:{"Content-Type":"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  }
  if(view==="history"){
   const month=q.get("month"),offset=Math.max(0,Math.min(100000,parseInt(q.get("offset")||"0")||0));
   if(month&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return err("invalid");
   const rows=month?await db().prepare("SELECT devotional,day_key,created_at FROM devotional_history WHERE user_id=? AND day_key LIKE ? ORDER BY created_at DESC,entry_id DESC LIMIT 101 OFFSET ?").bind(uid,month+"-%",offset).all<any>():await db().prepare("SELECT devotional,day_key,created_at FROM devotional_history WHERE user_id=? ORDER BY created_at DESC,entry_id DESC LIMIT 101 OFFSET ?").bind(uid,offset).all<any>();
   const counts=month?(await db().prepare("SELECT day_key AS day,COUNT(*) AS count FROM devotional_history WHERE user_id=? AND day_key LIKE ? GROUP BY day_key").bind(uid,month+"-%").all<any>()).results:[];
   return ok({entries:rows.results.slice(0,100).map(x=>({devotional:json(x.devotional),day:x.day_key,createdAt:x.created_at})),counts,more:rows.results.length>100});
  }
  if(view==="marks"){
   const entry=q.get("entry");if(!clean(entry))return err("invalid");
   const rows=await db().prepare("SELECT data FROM reader_marks WHERE user_id=? AND entry_id=? ORDER BY created_at LIMIT 500").bind(uid,entry).all<any>();return ok({marks:rows.results.map(x=>json(x.data)).filter(Boolean)});
  }
  if(view==="share_owned"){
   const entry=q.get("entry");if(!clean(entry))return err("invalid");
   const row=await db().prepare("SELECT token FROM shared_devotionals WHERE owner_id=? AND entry_id=? ORDER BY created_at DESC LIMIT 1").bind(uid,entry).first<any>();return ok({token:row?.token||null});
  }
  if(view==="groups"){
   const rows=await db().prepare("SELECT g.id,g.name,g.owner_id,(SELECT count(*) FROM group_members m WHERE m.group_id=g.id) AS members FROM study_groups g JOIN group_members gm ON gm.group_id=g.id WHERE gm.user_id=? ORDER BY g.created_at DESC LIMIT 100").bind(uid).all<any>();
   return ok({groups:rows.results.map(x=>({id:x.id,name:x.name,owner:x.owner_id===uid,members:x.members}))});
  }
  if(view==="group"){
   const id=q.get("group");if(!token(id)||!await member(id,uid))return err("not_found",404);
   const group=await db().prepare("SELECT id,name,owner_id,invite FROM study_groups WHERE id=?").bind(id).first<any>();if(!group)return err("not_found",404);
   const members=await db().prepare("SELECT COALESCE(NULLIF(s.display_name,''),'Participante') AS name, CASE WHEN gm.user_id=? THEN 1 ELSE 0 END AS self FROM group_members gm LEFT JOIN user_settings s ON s.user_id=gm.user_id WHERE gm.group_id=? ORDER BY gm.joined_at LIMIT 100").bind(uid,id).all<any>();
   const items=await db().prepare("SELECT r.id,r.devotional,r.created_at,COALESCE(NULLIF(s.display_name,''),'Participante') AS author,(SELECT COUNT(*) FROM group_read_progress p JOIN group_members m ON m.user_id=p.user_id AND m.group_id=r.group_id WHERE p.reading_id=r.id) AS completed,EXISTS(SELECT 1 FROM group_read_progress p WHERE p.reading_id=r.id AND p.user_id=?) AS mine FROM group_readings r LEFT JOIN user_settings s ON s.user_id=r.author_id WHERE r.group_id=? ORDER BY r.created_at DESC LIMIT 100").bind(uid,id).all<any>();
   return ok({group:{id:group.id,name:group.name,owner:group.owner_id===uid,invite:group.owner_id===uid?group.invite:null},members:members.results,readings:items.results.map(x=>({id:x.id,devotional:json(x.devotional),createdAt:x.created_at,author:x.author,completed:x.completed,mine:!!x.mine}))});
  }
  return err("invalid");
 }catch{console.warn("Agape experience: read_failed");return err("unavailable",503);}
}
export async function POST(req:Request){
 if(!env.DB)return err("unavailable",503);
 const user=await getAppUser(req);if(!user)return err("sign_in_required",401);
 if(req.headers.get("origin")!==new URL(req.url).origin||!req.headers.get("content-type")?.includes("application/json"))return err("invalid",403);
 let b:any;try{const raw=await req.text();if(raw.length>500000)return err("invalid");b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b))return err("invalid");}catch{return err("invalid");}
 const uid=user.userId,now=Date.now();
 try{
  if(b.op==="settings"){
   const prefs=reader(b.reader);if(!prefs||typeof b.displayName!=="string"||b.displayName.length>60||/[\u0000-\u001f]/.test(b.displayName))return err("invalid");
   await touch(uid);await db().prepare("UPDATE user_settings SET display_name=?,reader=?,updated_at=? WHERE user_id=?").bind(b.displayName.trim(),JSON.stringify(prefs),now,uid).run();return ok({profile:await profile(uid)});
  }
  if(b.op==="avatar"){
   if(!env.BUCKET)return err("unavailable",503);
   if(typeof b.image!=="string"||b.image.length>200000)return err("invalid");
   let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(b.image),c=>c.charCodeAt(0));}catch{return err("invalid");}
   if(bytes.length<4||bytes.length>150000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return err("invalid");
   await env.BUCKET.put(profileKey(uid),bytes,{httpMetadata:{contentType:"image/jpeg"}});await touch(uid);await db().prepare("UPDATE user_settings SET avatar=1,updated_at=? WHERE user_id=?").bind(now,uid).run();return ok();
  }
  if(b.op==="avatar_remove"){await env.BUCKET?.delete(profileKey(uid));await touch(uid);await db().prepare("UPDATE user_settings SET avatar=0,updated_at=? WHERE user_id=?").bind(now,uid).run();return ok();}
  if(b.op==="history"){
   const d=sanitise(b.devotional);if(!d||!date(b.day))return err("invalid");
   await db().prepare("INSERT INTO devotional_history(user_id,entry_id,day_key,devotional,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,entry_id) DO NOTHING").bind(uid,d.id,b.day,JSON.stringify(d),now).run();return ok();
  }
  if(b.op==="mark"){
   const m=validMark(b.mark);if(!m||!clean(b.entry))return err("invalid");
   const count=await db().prepare("SELECT count(*) AS n FROM reader_marks WHERE user_id=? AND entry_id=?").bind(uid,b.entry).first<any>();if(Number(count?.n)>=500)return err("limit",409);
   await db().prepare("INSERT INTO reader_marks(user_id,entry_id,mark_id,data,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,entry_id,mark_id) DO NOTHING").bind(uid,b.entry,m.id,JSON.stringify(m),now).run();return ok();
  }
  if(b.op==="unmark"){if(!clean(b.entry)||!token(b.id))return err("invalid");await db().prepare("DELETE FROM reader_marks WHERE user_id=? AND entry_id=? AND mark_id=?").bind(uid,b.entry,b.id).run();return ok();}
  if(b.op==="share"){
   const d=sanitise(b.devotional);if(!d)return err("invalid");
   const existing=await db().prepare("SELECT token FROM shared_devotionals WHERE owner_id=? AND entry_id=? LIMIT 1").bind(uid,d.id).first<any>();if(existing)return ok({token:existing.token});
   const t=crypto.randomUUID();await db().prepare("INSERT INTO shared_devotionals(token,owner_id,entry_id,devotional,created_at) VALUES(?,?,?,?,?)").bind(t,uid,d.id,JSON.stringify(d),now).run();return ok({token:t});
  }
  if(b.op==="revoke_share"){if(!token(b.token))return err("invalid");await db().prepare("DELETE FROM shared_devotionals WHERE token=? AND owner_id=?").bind(b.token,uid).run();return ok();}
  if(b.op==="group_create"){
   if(!clean(b.name,80))return err("invalid");const count=await db().prepare("SELECT count(*) AS n FROM study_groups WHERE owner_id=?").bind(uid).first<any>();if(Number(count?.n)>=20)return err("limit",409);
   const id=crypto.randomUUID(),t=crypto.randomUUID();await db().batch([db().prepare("INSERT INTO study_groups(id,owner_id,name,invite,created_at) VALUES(?,?,?,?,?)").bind(id,uid,b.name.trim(),t,now),db().prepare("INSERT INTO group_members(group_id,user_id,joined_at) VALUES(?,?,?)").bind(id,uid,now)]);return ok({id,invite:t});
  }
  if(b.op==="group_join"){
   if(!token(b.invite))return err("invalid");const group=await db().prepare("SELECT id FROM study_groups WHERE invite=?").bind(b.invite).first<any>();if(!group)return err("not_found",404);
   if(!await member(group.id,uid)){const n=await db().prepare("SELECT count(*) AS n FROM group_members WHERE group_id=?").bind(group.id).first<any>();if(Number(n?.n)>=100)return err("limit",409);
   await db().prepare("INSERT INTO group_members(group_id,user_id,joined_at) VALUES(?,?,?) ON CONFLICT DO NOTHING").bind(group.id,uid,now).run();}
   return ok({id:group.id});
  }
  if(!token(b.group)||!await member(b.group,uid))return err("not_found",404);
  if(b.op==="group_add"){
   const d=sanitise(b.devotional);if(!d)return err("invalid");const id=crypto.randomUUID();
   await db().prepare("INSERT INTO group_readings(id,group_id,author_id,devotional,created_at) VALUES(?,?,?,?,?)").bind(id,b.group,uid,JSON.stringify(d),now).run();return ok({id});
  }
  if(b.op==="group_complete"){
   if(!token(b.reading)||typeof b.completed!=="boolean")return err("invalid");
   if(!await db().prepare("SELECT id FROM group_readings WHERE id=? AND group_id=?").bind(b.reading,b.group).first())return err("not_found",404);
   if(b.completed)await db().prepare("INSERT INTO group_read_progress(reading_id,user_id,completed_at) VALUES(?,?,?) ON CONFLICT DO NOTHING").bind(b.reading,uid,now).run();
   else await db().prepare("DELETE FROM group_read_progress WHERE reading_id=? AND user_id=?").bind(b.reading,uid).run();return ok();
  }
  if(b.op==="group_leave"){const g=await db().prepare("SELECT owner_id FROM study_groups WHERE id=?").bind(b.group).first<any>();if(g?.owner_id===uid)return err("owner_cannot_leave",409);await db().prepare("DELETE FROM group_members WHERE group_id=? AND user_id=?").bind(b.group,uid).run();return ok();}
  if(b.op==="group_rotate"){const g=await db().prepare("SELECT owner_id FROM study_groups WHERE id=?").bind(b.group).first<any>();if(g?.owner_id!==uid)return err("forbidden",403);const t=crypto.randomUUID();await db().prepare("UPDATE study_groups SET invite=? WHERE id=? AND owner_id=?").bind(t,b.group,uid).run();return ok({invite:t});}
  return err("invalid");
 }catch{console.warn("Agape experience: write_failed");return err("unavailable",503);}
}
