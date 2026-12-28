// Real scrypt and HTTP handler logic, isolated local SQLite. No live data.
import assert from "node:assert/strict";
import { readFile,readdir } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { transform } from "esbuild";
const conn=new DatabaseSync(":memory:");
for(const name of (await readdir(new URL("../drizzle/",import.meta.url))).filter(x=>x.endsWith(".sql")).sort())conn.exec(await readFile(new URL("../drizzle/"+name,import.meta.url),"utf8"));
class Statement{
 constructor(sql,params=[]){this.sql=sql;this.params=params}
 bind(...params){return new Statement(this.sql,params)}
 async first(){return conn.prepare(this.sql).get(...this.params)||null}
 async all(){return {results:conn.prepare(this.sql).all(...this.params)}}
 async run(){const result=conn.prepare(this.sql).run(...this.params);return {meta:{changes:Number(result.changes)}}}
}
const DB={prepare:sql=>new Statement(sql),batch:async stmts=>Promise.all(stmts.map(s=>s.run()))};
let identity=null;
globalThis.__authQA={env:{DB},getChatGPTUser:async()=>identity};
async function compile(path,replace=x=>x){
 const file=await readFile(new URL("../"+path,import.meta.url),"utf8");
 const {code}=await transform(replace(file).replace('import { env } from "cloudflare:workers";','const {env}=globalThis.__authQA;'),{loader:"ts",format:"esm"});
 return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
}
const auth=await compile("app/account-auth.ts");globalThis.__authQA.auth=auth;
const route=await compile("app/api/auth/route.ts",s=>s.replace('import { getChatGPTUser } from "../../chatgpt-auth";','const {getChatGPTUser}=globalThis.__authQA;').replace(/import \{ KDF,.* \} from "\.\.\/\.\.\/account-auth";/,'const {KDF,digest,newSalt,derivePassword,verifyPassword,createSession,sessionToken,sessionCookie,getAppUser}=globalThis.__authQA.auth;'));
const account=await compile("app/api/account/route.ts",s=>s.replace('import { getAppUser } from "../../account-auth";','const {getAppUser}=globalThis.__authQA.auth;'));
let cookie="";
const pw="Frase teste segura 2026!";
const email="example-a@example.invalid";
const make=(path,body,options={})=>new Request("https://agape.test/api/"+path,{method:body?"POST":"GET",headers:{Cookie:cookie,Origin:options.origin||"https://agape.test","Content-Type":"application/json","CF-Connecting-IP":"192.0.2.1"},...(body?{body:JSON.stringify(body)}:{})});
async function post(body,options){const r=await route.POST(make("auth",body,options));return {http:r.status,...await r.json(),cookie:r.headers.get("set-cookie")};}
async function get(){return (await account.GET(make("account"))).json()}
assert.equal((await get()).status,"guest");
assert.equal((await post({op:"signup",email,password:"short"})).status,"weak_password");
assert.equal((await post({op:"signup",email,password:pw},{origin:"https://other.test"})).http,403);
identity={userId:"trusted-native-a",email}; // Only this authenticated native ID can be migrated.
let created=await post({op:"signup",email:email.toUpperCase(),password:pw});
assert.equal(created.http,201);assert.match(created.cookie,/^__Host-agape_session=[0-9a-f]{64};/);
assert.match(created.cookie,/HttpOnly/);assert.match(created.cookie,/Secure/);assert.match(created.cookie,/SameSite=Lax/);
cookie=created.cookie.split(";")[0];
const a=await auth.getAppUser(make("auth"));
assert.equal(a.userId,"trusted-native-a");assert.equal(a.email,email);
const row=conn.prepare("SELECT * FROM app_accounts WHERE email=?").get(email);
assert.equal(row.kdf,auth.KDF);assert.notEqual(row.password_hash,pw);assert.match(row.password_hash,/^[0-9a-f]{64}$/);
assert.notEqual(conn.prepare("SELECT token_hash FROM auth_sessions").get().token_hash,cookie.split("=")[1]);
assert.equal((await get()).status,"ok");
const stale=cookie;
const out=await post({op:"logout"});assert.equal(out.status,"ok");assert.match(out.cookie,/Max-Age=0/);
assert.equal((await get()).status,"guest");cookie="";
assert.equal((await post({op:"login",email,password:"wrong password"})).status,"invalid_credentials");
let login=await post({op:"login",email,password:pw});assert.equal(login.status,"ok");cookie=login.cookie.split(";")[0];assert.notEqual(cookie,stale);
assert.equal((await get()).name,email);
assert.equal((await post({op:"signup",email,password:pw})).status,"account_unavailable");
await post({op:"logout"});cookie="";
let other=await post({op:"signup",email:"example-b@example.invalid",password:pw});assert.equal(other.http,201);cookie=other.cookie.split(";")[0];
const b=await auth.getAppUser(make("auth"));assert.notEqual(b.userId,a.userId);assert.ok(b.userId.startsWith("agape:"));
const rows=conn.prepare("SELECT salt,password_hash FROM app_accounts").all();assert.notEqual(rows[0].salt,rows[1].salt);assert.notEqual(rows[0].password_hash,rows[1].password_hash);
assert.equal((await get()).saved.length,0);
conn.prepare("UPDATE auth_sessions SET expires_at=0").run();assert.equal((await get()).status,"guest");
cookie="";
const rateEmail="rate-limit@example.invalid";
for(let i=0;i<6;i++)assert.equal((await post({op:"login",email:rateEmail,password:"wrong"})).http,401);
assert.equal((await post({op:"login",email:rateEmail,password:"wrong"})).http,429);
conn.close();console.log("OK: cadastro e senha reais, scrypt/salt, migração por identidade confiável, autenticação, cookies seguros, expiração, logout, isolamento e limitação de tentativas.");
