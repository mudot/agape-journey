// Pure route-level regression test: trusted identity is mocked; no production traffic or API keys.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { transform } from "esbuild";

const conn=new DatabaseSync(":memory:");
conn.exec(await readFile(new URL("../drizzle/0000_heavy_alex_wilder.sql",import.meta.url),"utf8"));
class Statement {
 constructor(sql,params=[]){this.sql=sql;this.params=params}
 bind(...params){return new Statement(this.sql,params)}
 async first(){return conn.prepare(this.sql).get(...this.params)||null}
 async all(){return {results:conn.prepare(this.sql).all(...this.params)}}
 async run(){const r=conn.prepare(this.sql).run(...this.params);return {meta:{changes:Number(r.changes)}}}
}
const DB={prepare:sql=>new Statement(sql),batch:async stmts=>Promise.all(stmts.map(s=>s.run()))};
let identity=null;
globalThis.__selaAccountQA={env:{DB},getChatGPTUser:async()=>identity,chatGPTSignInPath:()=>"/signin-with-chatgpt?return_to=%2F",chatGPTSignOutPath:()=>"/signout-with-chatgpt?return_to=%2F"};
const file=await readFile(new URL("../app/api/account/route.ts",import.meta.url),"utf8");
const input=file.replace('import { env } from "cloudflare:workers";','const {env}=globalThis.__selaAccountQA;').replace('import { getChatGPTUser, chatGPTSignInPath, chatGPTSignOutPath } from "../../chatgpt-auth";','const {getChatGPTUser,chatGPTSignInPath,chatGPTSignOutPath}=globalThis.__selaAccountQA;');
const {code}=await transform(input,{loader:"ts",format:"esm"});
const route=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
async function post(body){const r=await route.POST(new Request("https://sela.test/api/account",{method:"POST",headers:{"Content-Type":"application/json",Origin:"https://sela.test"},body:JSON.stringify(body)}));return {http:r.status,...await r.json()}}
async function get(){return (await route.GET()).json()}
const user=uid=>({userId:uid,fullName:"Pessoa "+uid,email:uid+"@example.invalid"});
const dev={id:"fe",topic:"Fé",title:"Um passo de confiança",theme:"Fé",ref:"Hebreus 11:1",verse:"Uma paráfrase",study:"Hebreus 11:1-6",context:"Contexto do estudo.",paragraphs:["Reflexão","Pergunta?"],extra:[],source:"ai",fallback:false,created:new Date().toISOString()};
assert.equal((await get()).status,"guest");
assert.equal((await post({op:"save",devotional:dev})).http,401);
identity=user("a");assert.equal((await get()).status,"ok");
assert.equal((await post({op:"save",devotional:dev})).status,"ok");
assert.equal((await post({op:"note",id:"fe",note:"nota de teste"})).status,"ok");
let a=await get();assert.equal(a.saved.length,1);assert.equal(a.notes.fe,"nota de teste");
const plan=(await post({op:"plan",topic:"Caminhada com Deus",startDate:"2026-12-26"})).journey;
assert.ok(plan.id);
const entry={...dev,id:"journey-"+plan.id+"-365"};
assert.equal((await post({op:"day",planId:plan.id,day:365,devotional:entry})).status,"ok");
assert.equal((await post({op:"complete",planId:plan.id,day:365,completed:true})).status,"ok");
assert.equal((await get()).journey.days[0].completed,true);
assert.equal((await post({op:"day",planId:plan.id,day:366,devotional:entry})).http,400);
identity=user("b");const b=await get();assert.equal(b.saved.length,0);assert.deepEqual(b.notes,{});assert.equal(b.journey,null);
assert.equal((await post({op:"complete",planId:plan.id,day:365,completed:false})).http,400);
assert.equal((await post({op:"remove",id:"fe"})).status,"ok");
identity=user("a");a=await get();assert.equal(a.saved.length,1);assert.equal(a.journey.days[0].completed,true);
assert.equal((await post({op:"remove",id:"fe"})).status,"ok");assert.equal((await get()).saved.length,0);assert.equal((await get()).notes.fe,"nota de teste");
const budget=conn.prepare("INSERT INTO ai_usage(user_id,day,count) VALUES(?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET count=count+1 WHERE count<20 RETURNING count");
for(let n=1;n<=20;n++)assert.equal(budget.get("a","2026-12-26").count,n);
assert.equal(budget.get("a","2026-12-26"),undefined);
assert.equal(budget.get("b","2026-12-26").count,1);
conn.close();console.log("OK: guest, autenticação, biblioteca, notas, jornada, dia 365, progresso, isolamento de duas contas, validação e limite diário.");
