// Exercise the built application's real Worker runtime with an isolated ephemeral D1.
// Run after npm run build. No production databases, user credentials or API keys.
import assert from "node:assert/strict";
import path from "node:path";
import { readFile,readdir } from "node:fs/promises";
import { Miniflare } from "miniflare";
const root=path.resolve("dist/server");
const chunks=(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js");
const mf=new Miniflare({
 modulesRoot:root,modules:["index.js",...chunks].map(f=>({type:"ESModule",path:path.join(root,f)})),
 compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],
 d1Databases:{DB:"test-agape"}
});
try{
 const db=await mf.getD1Database("DB");
 for(const name of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort()){
  const sql=await readFile("drizzle/"+name,"utf8");
  for(const query of sql.split("--> statement-breakpoint").map(x=>x.trim()).filter(Boolean))await db.prepare(query).run();
 }
 let cookie="";
 async function call(route,body){
   const response=await mf.dispatchFetch("https://agape.test/api/"+route,{method:body?"POST":"GET",headers:{Cookie:cookie,Origin:"https://agape.test","Content-Type":"application/json","CF-Connecting-IP":"192.0.2.2"},...(body?{body:JSON.stringify(body)}:{})});
   const result=await response.json();
   const received=response.headers.get("set-cookie");if(received)cookie=received.split(";")[0];
   return {status:response.status,result};
 }
 assert.equal((await call("account")).result.status,"guest");
 const signup=await call("auth",{op:"signup",email:"worker-test@example.invalid",password:"Senha sintética forte 2026!"});
 assert.equal(signup.status,201,JSON.stringify(signup.result));
 assert.equal((await call("account")).result.name,"worker-test@example.invalid");
 const devotional={id:"fe",topic:"Fé",title:"Teste",theme:"Fé",ref:"Hebreus 11:1",verse:"Paráfrase",study:"Hebreus 11:1-6",context:"Contexto.",paragraphs:["Reflexão","Pergunta?"],extra:[],source:"local",created:new Date().toISOString()};
 assert.equal((await call("account",{op:"save",devotional})).result.status,"ok");
 assert.equal((await call("account",{op:"note",id:"fe",note:"Anotação sintética"})).result.status,"ok");
 const plan=(await call("account",{op:"plan",topic:"Teste",startDate:"2026-12-26"})).result.journey;
 assert.ok(plan.id);
 const day={...devotional,id:"journey-"+plan.id+"-365"};
 assert.equal((await call("account",{op:"day",planId:plan.id,day:365,devotional:day})).result.status,"ok");
 assert.equal((await call("account",{op:"complete",planId:plan.id,day:365,completed:true})).result.status,"ok");
 assert.equal((await call("auth",{op:"logout"})).result.status,"ok");
 assert.equal((await call("account")).result.status,"guest");
 assert.equal((await call("auth",{op:"login",email:"worker-test@example.invalid",password:"Senha sintética forte 2026!"})).result.status,"ok");
 const state=(await call("account")).result;
 assert.equal(state.saved[0].id,"fe");assert.equal(state.notes.fe,"Anotação sintética");assert.equal(state.journey.days[0].completed,true);
 console.log("OK: Worker real, D1 isolado, cadastro, login, logout, biblioteca, anotação e dia 365 persistidos.");
}finally{await mf.dispose()}
