// Real built Worker with isolated ephemeral D1 and R2. No production credentials.
import assert from "node:assert/strict";
import path from "node:path";
import { readFile,readdir } from "node:fs/promises";
import { Miniflare } from "miniflare";
const root=path.resolve("dist/server"),chunks=(await readdir(root,{recursive:true})).filter(f=>/\.m?js$/.test(f)&&f!=="index.js");
const mf=new Miniflare({modulesRoot:root,modules:["index.js",...chunks].map(f=>({type:"ESModule",path:path.join(root,f)})),compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:{DB:"agape-experience-qa"},r2Buckets:{BUCKET:"agape-avatar-qa"}});
try{
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(f=>f.endsWith(".sql")).sort())for(const sql of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint").map(x=>x.trim()).filter(Boolean))await db.prepare(sql).run();
 const jar={a:"",b:"",guest:""};
 async function call(who,route,body,expect=200){
  const response=await mf.dispatchFetch("https://agape.test/api/"+route,{method:body?"POST":"GET",headers:{Cookie:jar[who],Origin:"https://agape.test","Content-Type":"application/json","CF-Connecting-IP":who==="a"?"192.0.2.4":"192.0.2.5"},...(body?{body:JSON.stringify(body)}:{})});
  const cookie=response.headers.get("set-cookie");if(cookie)jar[who]=cookie.split(";")[0];
  const out=await response.json();assert.equal(response.status,expect,route+" "+JSON.stringify(out));return out;
 }
 const ex=(who,view,fields="")=>call(who,"experience?view="+view+fields);
 const post=(who,op,fields={},expect=200)=>call(who,"experience",{op,...fields},expect);
 const pass="Senha sintética longa de teste!";
 await call("a","auth",{op:"signup",email:"a@example.invalid",password:pass},201);
 await call("b","auth",{op:"signup",email:"b@example.invalid",password:pass},201);
 const d={id:"qa-history-1",topic:"Fé",title:"Reflexão de teste",theme:"Fé",ref:"Hebreus 11:1",verse:"Texto de teste",study:"Hebreus 11:1-6",context:"Contexto.",paragraphs:["Reflexão","Pergunta?"],extra:[],source:"local",created:new Date().toISOString()};
 assert.equal((await post("a","settings",{displayName:"Pessoa A",reader:{font:"palatino",leading:"relaxed",spacing:"wide",surface:"sepia",width:"narrow",scale:3}})).profile.reader.font,"palatino");
 assert.equal((await ex("a","profile")).profile.displayName,"Pessoa A");assert.equal((await ex("b","profile")).profile.displayName,"");
 await post("a","history",{devotional:d,day:"2026-12-26"});await post("a","history",{devotional:d,day:"2026-12-26"});
 const events=await ex("a","history","&month=2026-12");assert.equal(events.entries.length,1);assert.equal(events.counts[0].count,1);assert.equal((await ex("b","history")).entries.length,0);
 const m={id:crypto.randomUUID(),kind:"highlight",segments:[{block:"reflection-0",start:0,end:8,quote:"Reflexão"}]};
 await post("a","mark",{entry:d.id,mark:m});assert.equal((await ex("a","marks","&entry="+d.id)).marks.length,1);assert.equal((await ex("b","marks","&entry="+d.id)).marks.length,0);await post("a","unmark",{entry:d.id,id:m.id});assert.equal((await ex("a","marks","&entry="+d.id)).marks.length,0);
 const jpeg=Buffer.from([255,216,255,224,0,16,74,70,73,70,0,255,217]);await post("a","avatar",{image:jpeg.toString("base64")});
 assert.equal((await ex("a","profile")).profile.avatar,true);assert.equal((await ex("b","profile")).profile.avatar,false);const image=await mf.dispatchFetch("https://agape.test/api/experience?view=avatar",{headers:{Cookie:jar.a}});assert.equal(image.status,200);assert.equal(image.headers.get("Content-Type"),"image/jpeg");assert.deepEqual(Buffer.from(await image.arrayBuffer()),jpeg);await post("a","avatar_remove");
 const share=await post("a","share",{devotional:{...d,note:"privado"}});const shared=await ex("guest","share","&token="+share.token);assert.equal(shared.devotional.title,d.title);assert.equal(shared.devotional.note,undefined);await post("b","revoke_share",{token:share.token});assert.equal((await ex("guest","share","&token="+share.token)).status,"ok");await post("a","revoke_share",{token:share.token});await call("guest","experience?view=share&token="+share.token,undefined,404);
 const group=await post("a","group_create",{name:"Grupo de teste"});await call("b","experience?view=group&group="+group.id,undefined,404);const item=await post("a","group_add",{group:group.id,devotional:d});await post("b","group_complete",{group:group.id,reading:item.id,completed:true},404);
 await post("b","group_join",{invite:group.invite});let state=await ex("b","group","&group="+group.id);assert.equal(state.members.length,2);assert.equal(state.group.invite,null);assert.equal(state.readings.length,1);await post("b","group_complete",{group:group.id,reading:item.id,completed:true});state=await ex("a","group","&group="+group.id);assert.equal(state.readings[0].completed,1);assert.equal(state.readings[0].mine,false);
 await post("b","group_rotate",{group:group.id},403);await post("b","group_leave",{group:group.id});await call("b","experience?view=group&group="+group.id,undefined,404);
 const old=jar.a;await call("a","auth",{op:"change_email",email:"novo@example.invalid",password:pass});assert.notEqual(jar.a,old);assert.equal((await ex("a","profile")).email,"novo@example.invalid");const newpass="Nova senha longa sintética!";await call("a","auth",{op:"change_password",password:pass,newPassword:newpass});await call("a","auth",{op:"logout"});await call("a","auth",{op:"login",email:"novo@example.invalid",password:newpass});assert.equal((await ex("a","history")).entries.length,1);
 console.log("OK: perfil, preferências, foto R2, histórico sem duplicação, marcações isoladas, link revogável, grupos com convite e progresso, troca de e-mail/senha e preservação de dados.");
}finally{await mf.dispose()}
