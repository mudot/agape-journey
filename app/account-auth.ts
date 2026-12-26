import { env } from "cloudflare:workers";
import { scrypt, randomBytes, createHash, timingSafeEqual } from "node:crypto";

export const KDF="scrypt-n32768-r8-p3-v1";
const COOKIE="__Host-agape_session", LOCAL_COOKIE="agape_session";
export const SESSION_SECONDS=14*24*3600;
export type AppUser={userId:string;email:string};
export const hex=(bytes:Buffer)=>bytes.toString("hex");
export const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
export function derivePassword(password:string,salt:string):Promise<string>{
  return new Promise((resolve,reject)=>scrypt(password,Buffer.from(salt,"hex"),32,{N:32768,r:8,p:3,maxmem:64*1024*1024},(error,key)=>error?reject(error):resolve(hex(key))));
}
export const newSalt=()=>hex(randomBytes(16));
export async function verifyPassword(password:string,salt:string,expected:string){
  if(!/^[0-9a-f]{64}$/.test(expected)||!/^[0-9a-f]{32}$/.test(salt))return false;
  return timingSafeEqual(Buffer.from(await derivePassword(password,salt),"hex"),Buffer.from(expected,"hex"));
}
function secureRequest(req:Request){const u=new URL(req.url);return u.protocol==="https:"||!["127.0.0.1","localhost","[::1]"].includes(u.hostname);}
export function sessionToken(req:Request){
  const key=secureRequest(req)?COOKIE:LOCAL_COOKIE;
  const token=req.headers.get("cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(key+"="))?.slice(key.length+1);
  return token&&/^[0-9a-f]{64}$/.test(token)?token:null;
}
export function sessionCookie(req:Request,value:string,maxAge=SESSION_SECONDS){
  const secure=secureRequest(req);
  return (secure?COOKIE:LOCAL_COOKIE)+"="+value+"; Path=/; HttpOnly; SameSite=Lax; Max-Age="+maxAge+(secure?"; Secure":"");
}
export async function getAppUser(req:Request):Promise<AppUser|null>{
  const token=sessionToken(req);
  if(!token||!env.DB)return null;
  try{
    return await env.DB.prepare("SELECT a.user_id AS userId,a.email FROM auth_sessions s JOIN app_accounts a ON a.user_id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(digest(token),Date.now()).first<AppUser>();
  }catch{return null;}
}
export async function createSession(req:Request,userId:string){
  const db=env.DB!;
  const token=hex(randomBytes(32)),now=Date.now();
  // Revoke the previous app session on this browser before issuing a new one.
  const old=sessionToken(req);
  if(old)await db.prepare("DELETE FROM auth_sessions WHERE token_hash=?").bind(digest(old)).run();
  await db.prepare("DELETE FROM auth_sessions WHERE expires_at<=?").bind(now).run();
  await db.prepare("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(digest(token),userId,now+SESSION_SECONDS*1000).run();
  return sessionCookie(req,token);
}
