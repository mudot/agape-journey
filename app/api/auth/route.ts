import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { KDF,digest,newSalt,derivePassword,verifyPassword,createSession,sessionToken,sessionCookie,getAppUser } from "../../account-auth";

function reply(status:string,code=200,cookie?:string,extra:Record<string,unknown>={}){
  const headers:Record<string,string>={"Cache-Control":"private, no-store"};
  if(cookie)headers["Set-Cookie"]=cookie;
  if(code===429)headers["Retry-After"]="900";
  return Response.json({status,...extra},{status:code,headers});
}
type Account={user_id:string;email:string;salt:string;password_hash:string;kdf:string};
const dummySalt="00000000000000000000000000000000",dummyHash="0000000000000000000000000000000000000000000000000000000000000000";
const validEmail=(email:string)=>email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!/[\u0000-\u001f\u007f]/.test(email);
async function permitted(email:string,req:Request){
  const db=env.DB!,period=Math.floor(Date.now()/900000);
  // Only use the edge IP header, not untrusted forwarded client IPs.
  const address=req.headers.get("CF-Connecting-IP")||"unknown";
  const keys=[{scope:"email:"+digest(email),limit:6},{scope:"address:"+digest(address),limit:35}];
  let allowed=true;
  for(const {scope,limit} of keys){
    const row=await db.prepare("INSERT INTO auth_attempts(scope,period,count) VALUES(?,?,1) ON CONFLICT(scope,period) DO UPDATE SET count=count+1 WHERE count<? RETURNING count").bind(scope,period,limit).first<{count:number}>();
    if(!row)allowed=false;
  }
  await db.prepare("DELETE FROM auth_attempts WHERE period<?").bind(period-4).run();
  return allowed;
}
export async function GET(req:Request){
  const user=await getAppUser(req);
  return user?reply("ok",200,undefined,{email:user.email}):reply("guest");
}
export async function POST(req:Request){
  if(!env.DB)return reply("unavailable",503);
  if(req.headers.get("origin")!==new URL(req.url).origin)return reply("invalid",403);
  if(!req.headers.get("content-type")?.includes("application/json"))return reply("invalid",400);
  let body:Record<string,unknown>;
  try{
    const raw=await req.text();if(raw.length>4096)return reply("invalid",400);
    body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))return reply("invalid",400);
  }catch{return reply("invalid",400);}
  const db=env.DB;
  try{
    if(body.op==="logout"){
      const token=sessionToken(req);
      if(token)await db.prepare("DELETE FROM auth_sessions WHERE token_hash=?").bind(digest(token)).run();
      return reply("ok",200,sessionCookie(req,"",0));
    }
    if(body.op==="change_email"||body.op==="change_password"){
      const user=await getAppUser(req);if(!user)return reply("sign_in_required",401);
      if(typeof body.password!=="string"||!body.password.length||body.password.length>128)return reply("invalid",400);
      if(!await permitted(user.email,req))return reply("rate_limit",429);
      const old=await db.prepare("SELECT user_id,email,salt,password_hash,kdf FROM app_accounts WHERE user_id=?").bind(user.userId).first<Account>();
      if(!old||old.kdf!==KDF||!await verifyPassword(body.password,old.salt,old.password_hash))return reply("invalid_credentials",401);
      let changed;
      if(body.op==="change_email"){
        const next=typeof body.email==="string"?body.email.trim().toLowerCase():"";
        if(!validEmail(next))return reply("invalid",400);
        if(next===old.email)return reply("ok",200,undefined,{email:next});
        if(await db.prepare("SELECT user_id FROM app_accounts WHERE email=?").bind(next).first())return reply("account_unavailable",409);
        changed=await db.prepare("UPDATE app_accounts SET email=? WHERE user_id=? AND email=? AND password_hash=?").bind(next,user.userId,old.email,old.password_hash).run();
      }else{
        if(typeof body.newPassword!=="string"||body.newPassword.length<15||body.newPassword.length>128||new TextEncoder().encode(body.newPassword).length>512)return reply("weak_password",400);
        const salt=newSalt(),hash=await derivePassword(body.newPassword,salt);
        changed=await db.prepare("UPDATE app_accounts SET salt=?,password_hash=?,kdf=? WHERE user_id=? AND email=? AND password_hash=?").bind(salt,hash,KDF,user.userId,old.email,old.password_hash).run();
      }
      if(!changed.meta.changes)return reply("account_unavailable",409);
      // Revoke all old browser sessions after credential changes.
      await db.prepare("DELETE FROM auth_sessions WHERE user_id=?").bind(user.userId).run();
      return reply("ok",200,await createSession(req,user.userId));
    }
    if(body.op!=="login"&&body.op!=="signup")return reply("invalid",400);
    if(typeof body.email!=="string"||typeof body.password!=="string")return reply("invalid",400);
    const email=body.email.trim().toLowerCase(),password=body.password;
    if(!validEmail(email)||password.length<1||password.length>128||new TextEncoder().encode(password).length>512)return reply("invalid",400);
    if(body.op==="signup"&&password.length<15)return reply("weak_password",400);
    if(!await permitted(email,req))return reply("rate_limit",429);
    const found=await db.prepare("SELECT user_id,email,salt,password_hash,kdf FROM app_accounts WHERE email=?").bind(email).first<Account>();
    if(body.op==="login"){
      const valid=await verifyPassword(password,found?.salt||dummySalt,found?.password_hash||dummyHash);
      if(!found||!valid||found.kdf!==KDF)return reply("invalid_credentials",401);
      return reply("ok",200,await createSession(req,found.user_id));
    }
    // Registration never imports another account based solely on an asserted email.
    // The native hosted identity must already be authenticated AND match the email.
    const native=await getChatGPTUser();
    const linked=native&&native.email.trim().toLowerCase()===email;
    const id=linked?native.userId:"agape:"+crypto.randomUUID();
    const salt=newSalt(),hash=await derivePassword(password,salt);
    if(found)return reply("account_unavailable",409);
    const insert=await db.prepare("INSERT INTO app_accounts(user_id,email,salt,password_hash,kdf,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING").bind(id,email,salt,hash,KDF,Date.now()).run();
    if(!insert.meta.changes)return reply("account_unavailable",409);
    return reply("ok",201,await createSession(req,id));
  }catch{console.warn("Agape auth: operation_failed");return reply("unavailable",503);}
}
