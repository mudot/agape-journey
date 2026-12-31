import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
const src=await readFile(new URL("../../public/narration.js",import.meta.url),"utf8");
const flush=()=>new Promise(setImmediate);
async function test(preload,deviceMemory,stall=false){
 const nodes=new Map(),workers=[],timers=new Map(),events=new Map(),sources=[];let seq=0;
 const defaults={readerEngine:"kokoro",readerPreload:preload,readerMusic:"none",readerVoice:"female"};
 function node(id){
  if(!nodes.has(id))nodes.set(id,{value:defaults[id]||"",hidden:id!=="createView",dataset:{},textContent:id==="passageStatus"?"Carregando Bíblia…":id==="verseText"?"Versículo de exemplo.":"",setAttribute(){},replaceChildren(){},append(){},addEventListener(){},querySelector(sel){return sel===".audio-icon"?{textContent:""}:{textContent:"Senhor, dá-me paz e sabedoria. Amém."};}});
  return nodes.get(id);
 }
 class Worker{
  constructor(){this.messages=[];workers.push(this);}
  postMessage(m){this.messages.push(m);if(m.type==="prefetch")queueMicrotask(()=>this.onmessage({data:{type:"prefetched",cached:true}}));if(m.type==="load")queueMicrotask(()=>this.onmessage({data:{type:"ready",runtime:"wasm"}}));}
  terminate(){this.terminated=true;}
 }
 const document={getElementById:node,querySelectorAll:sel=>sel==="#devText p"?[{dataset:{},textContent:"Reflexão bíblica extensa de exemplo."}]:[],readyState:"loading",hidden:false,addEventListener(name,fn){events.set(name,fn);}};
 const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){}});
 const audioNode=()=>({connect(target){return target;},disconnect(){},frequency:param(),Q:param(),gain:param(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});
 class AudioContext{
  constructor(){this.state="running";this.currentTime=0;this.destination=audioNode();}
  createBiquadFilter(){return audioNode();}
  createDynamicsCompressor(){return audioNode();}
  createBuffer(ch,n,sr){return {duration:n/sr,data:new Float32Array(n),copyToChannel(src,ch,offset){this.data.set(src,offset);}};}
  createBufferSource(){const src={...audioNode(),start(){this.started=true;},stop(){}};sources.push(src);return src;}
 }
 const window={AudioContext,AGAPE:{current:{title:"Fé",study:"Mateus 6:31-34",context:"Contexto bíblico."},base:"Buscai o Reino de Deus.",baseRef:"Mateus 6:33"},addEventListener(){}};
 const sandbox={document,window,Worker,navigator:{userAgent:"Android",deviceMemory,connection:{type:"wifi",effectiveType:"4g"}},Option:class{},performance,console,Float32Array,localStorage:{getItem(){return "";},setItem(){}},matchMedia:()=>({matches:true}),innerWidth:390,setTimeout(fn,ms){timers.set(++seq,{fn,ms});return seq;},clearTimeout(id){timers.delete(id);},setInterval(){return 1;},clearInterval(){}};
 vm.runInNewContext(src,sandbox);
 async function runShort(){
  for(let i=0;i<8;i++){const entries=[...timers].filter(([,t])=>t.ms<=1000);if(!entries.length)break;for(const [id,t] of entries){if(!timers.delete(id))continue;t.fn();}await flush();}
 }
 await runShort();
 if(preload==="off"){events.get("agape:audioGenerationStart")();events.get("agape:audioGenerationReady")();await runShort();assert.equal(workers.length,0);return;}
 assert.equal(workers.length,1,"Model starts before page load on mobile");
 const w=workers[0];
 if(deviceMemory===2){assert(w.messages.some(m=>m.type==="prefetch"));assert(!w.messages.some(m=>m.type==="load"));}
 events.get("agape:audioGenerationStart")();node("generationWait").hidden=false;await runShort();
 assert(w.messages.some(m=>m.type==="load"&&m.background),"Model initializes during generation even on 2GB devices");
 node("generationWait").hidden=true;events.get("agape:generationEnd")();events.get("agape:reading")();events.get("agape:audioGenerationReady")();await runShort();
 assert.equal(sources.length,0,"No autoplay on successful generation");
 assert.equal(node("audioPreparationSummary").hidden,false);
 assert(w.messages.some(m=>m.type==="load"&&m.background));
 assert(w.messages.some(m=>m.type==="warm"&&m.scope==="prayer"),"Prayer prewarms even while Bible is loading");
 assert(!w.messages.some(m=>m.type==="warm"&&m.scope==="dev"),"Do not narrate an incomplete Bible passage");
 node("passageStatus").textContent="Bíblia Livre";events.get("agape:passage")();await runShort();
 const warm=w.messages.slice(w.messages.findLastIndex(m=>m.type==="resetReading")+1).filter(m=>m.type==="warm");assert.equal(warm.filter(m=>m.scope==="prayer").length,1);
 const dev=warm.find(m=>m.scope==="dev");assert(dev);assert(!("maxChunks" in dev),"Mobile must prewarm more than three chunks");
 const queued=w.messages.filter(m=>m.type==="warm").length;events.get("agape:generationEnd")();await runShort();assert.equal(w.messages.filter(m=>m.type==="warm").length,queued,"Same reading not repeatedly queued");
 const request=warm.find(m=>m.scope==="prayer");assert(request.handoff);
 assert(w.messages.some(m=>m.type==="load"&&m.compact),"Phone must use compact chunks");
 if(stall){
   w.onmessage({data:{type:"warmProgress",scope:"prayer",signature:request.signature,completed:0,total:3}});
   assert.match(node("prayerAudioStatus").textContent,/sintetizando 1\/3/);
   const expire=async()=>{const entry=[...timers].find(([,t])=>t.ms===45000);assert(entry,"A stalled worker must have a watchdog");timers.delete(entry[0]);entry[1].fn();await runShort();};
   await expire();assert(w.terminated);assert.equal(workers.length,2);
   const retry=workers[1];assert(retry.messages.some(m=>m.type==="load"&&m.recovery));assert(retry.messages.some(m=>m.type==="warm"&&m.scope==="prayer"));
   await expire();assert(retry.terminated);assert.match(node("prayerAudioStatus").textContent,/Toque para tentar novamente/);assert.equal(sources.length,0);
   await runShort();assert.equal(workers.length,2,"Never loop after second failure");
   node("prayerAudioPlay").onclick();await flush();const manual=workers[2];assert(manual.messages.some(m=>m.type==="load"&&m.recovery));assert(manual.messages.some(m=>m.type==="speak"));
   const foreground=[...timers].find(([,t])=>t.ms===60000);assert(foreground);timers.delete(foreground[0]);foreground[1].fn();await runShort();assert(manual.terminated);assert.match(node("prayerAudioStatus").textContent,/não respondeu/);assert.equal(sources.length,0);
   return;
 }
 w.onmessage({data:{type:"warmProgress",scope:"prayer",signature:request.signature,completed:1,total:2}});
 assert.match(node("audioPreparationSummary").textContent,/Oração: 50%/);assert.equal(sources.length,0);
 const pcm=Float32Array.of(.1,.2,.3,.4);
 w.onmessage({data:{type:"warmed",scope:"prayer",signature:request.signature,complete:true,total:2,audio:pcm,sampleRate:24000}});
 assert(w.messages.some(m=>m.type==="handoffAccepted"&&m.signature===request.signature));
 assert.match(node("audioPreparationSummary").textContent,/Oração: pronta/);assert.equal(sources.length,0,"Complete audio is held silently until play");
 node("prayerAudioPlay").onclick();await flush();
 assert.equal(w.messages.filter(m=>m.type==="speak").length,0,"Prepared prayer must not queue behind WASM");
 assert.equal(sources.length,1);assert(sources[0].started);assert.deepEqual([...sources[0].buffer.data],[...pcm]);
 assert.equal(node("prayerAudioPlay").dataset.reused,"2");assert.equal(node("prayerAudioPlay").dataset.state,"playing");
 sources[0].onended();assert.equal(node("prayerAudioPlay").dataset.state,"finished");
}
await test("auto",undefined);await test("auto",2);await test("auto",2,true);await test("off",8);
console.log("Mobile automatic preparation: early startup, prayer priority, Bible readiness, full devotional warm-up, deduplication, low-memory prefetch, opt-out and immediate full-buffer playback with a busy worker passed.");
