// Run the actual production worker against its exact pinned local assets.
// The browser-only APIs are adapted locally; no server, third-party API or network calls.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
globalThis.require=createRequire(import.meta.url);
globalThis.__dirname=process.cwd();
globalThis.onmessage=null;
const voiceRoot=new URL("../../public/voice/",import.meta.url);
globalThis.fetch=async input=>{
 const target=new URL(typeof input==="string"||input instanceof URL?input:input.url);
 assert.equal(target.protocol,"file:");
 assert(target.href.startsWith(voiceRoot.href));
 return new Response(await readFile(target),{status:200});
};
const inbox=[],listeners=new Set();
globalThis.postMessage=m=>{inbox.push(m);for(const f of listeners)f(m);};
await import("../../public/voice/kokoro-worker.js");
const send=data=>globalThis.onmessage({data});
const wait=(predicate,timeout=120000)=>new Promise((resolve,reject)=>{
 const found=inbox.find(predicate);if(found){resolve(found);return;}
 const listener=m=>{if(predicate(m)){clearTimeout(timer);listeners.delete(listener);resolve(m);}else if(m.type==="error"){clearTimeout(timer);listeners.delete(listener);reject(Error(m.message));}};
 const timer=setTimeout(()=>{listeners.delete(listener);reject(Error("Worker test timeout"));},timeout);listeners.add(listener);
});
const load=performance.now();send({type:"load",provider:"wasm",background:true,voice:0,compact:true});
const ready=await wait(m=>m.type==="ready");assert.equal(ready.provider,"kokoro");
const texts=[
 "Senhor, dá-me serenidade para viver este dia. Ensina-me a olhar para o próximo com misericórdia e a caminhar com fé. Concede-me coragem para servir com amor. Amém.",
 "A fé nos ensina a cuidar uns dos outros. A Palavra de Deus convida à sabedoria nas escolhas diárias, à paciência nas conversas difíceis e à coragem para pedir ajuda quando necessário. Em nossos relacionamentos, podemos aprender a escutar antes de responder. Cada gesto de cuidado importa. Mesmo quando o futuro parece incerto, procuremos agir com responsabilidade e bondade. O amor não dispensa a prudência. Hoje, reserve um momento para ouvir alguém com atenção. Escolha uma atitude concreta de serviço, sem buscar reconhecimento. Lembre-se de que a misericórdia e a verdade podem caminhar juntas. Dediquemos os nossos esforços àquilo que é justo, cultivando esperança e perseverança. A presença de pessoas de confiança pode trazer consolo e fortalecer os laços. Que a gratidão se revele no modo como tratamos os outros. Caminhemos com humildade e respeito, mantendo a confiança em Deus."
];
const signatures=["prayer-fixture","dev-fixture"];
const before=performance.now();
send({type:"warm",text:texts[0],voice:0,speed:.92,scope:"prayer",signature:signatures[0]});
send({type:"warm",text:texts[1],voice:0,speed:1,scope:"dev",signature:signatures[1]});
const prayer=await wait(m=>m.type==="warmed"&&m.signature===signatures[0]);assert(prayer.complete&&prayer.total>1,"Mobile prayer must be split for faster progress");
const dev=await wait(m=>m.type==="warmed"&&m.signature===signatures[1]);assert(dev.complete&&dev.total>3);
for(const job of [prayer,dev]){const progress=inbox.filter(m=>m.type==="warmProgress"&&m.signature===job.signature);assert.equal(progress[0].completed,0);assert.equal(progress.at(-1).completed,job.total);assert(progress.every((m,i)=>m.total===job.total&&(!i||m.completed>=progress[i-1].completed)));}
const warmMs=Math.round(performance.now()-before);
async function play(scope,text,speed,id){
 const clips=[],begin=performance.now();
 const receive=m=>{if(m.type==="sentence"&&m.id===id){clips.push(m);send({type:"credit",id});}};
 listeners.add(receive);
 send({type:"priority"});send({type:"speak",id,text,voice:0,speed,scope});
 const done=await wait(m=>m.type==="done"&&m.id===id);
 listeners.delete(receive);
 assert.equal(clips.length,done.total);
 assert(clips.every((m,i)=>m.index===i&&m.sampleRate===24000&&m.audio.every(Number.isFinite)));
 return {done,clips,ms:Math.round(performance.now()-begin)};
}
const a=await play("prayer",texts[0],.92,1),b=await play("dev",texts[1],1,2);
assert.equal(a.done.reused,a.done.total);assert.equal(b.done.reused,b.done.total);
assert(a.clips.every(c=>c.prewarmed)&&b.clips.every(c=>c.prewarmed));
const handoffStart=performance.now();
send({type:"warm",text:texts[0],voice:0,speed:.92,scope:"prayer",signature:"handoff",handoff:true,maxPreparedBytes:8*1024*1024});
const handed=await wait(m=>m.type==="warmed"&&m.signature==="handoff");
assert(handed.complete&&handed.audio instanceof Float32Array&&handed.sampleRate===24000);
const exact=Float32Array.from(a.clips.flatMap(c=>Array.from(c.audio)));
assert.equal(handed.audio.length,exact.length);assert(handed.audio.every((x,i)=>x===exact[i]));
const handoffMs=Math.round(performance.now()-handoffStart);
send({type:"resetReading"});
const cold=await play("prayer",texts[0],.92,3);assert.equal(cold.done.reused,0);
assert.equal(cold.done.total,a.done.total);
assert.equal(cold.clips.reduce((n,c)=>n+c.audio.length,0),a.clips.reduce((n,c)=>n+c.audio.length,0));
console.log(JSON.stringify({workerLoadMs:Math.round(ready.loadMs||performance.now()-load),backgroundPreparationMs:warmMs,prayerChunks:a.done.total,devotionalChunks:b.done.total,prayerColdSynthesisMs:cold.ms,prayerWarmDeliveryMs:a.ms,devotionalWarmDeliveryMs:b.ms,allReused:true,exactPcmHandoffMs:handoffMs,model:"Kokoro q8 WASM / exact 24kHz PCM"}));
process.exit(0);
