import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
const src=await readFile(new URL("../../public/narration.js",import.meta.url),"utf8");
const flush=()=>new Promise(setImmediate);
async function test(preload,deviceMemory){
 const nodes=new Map(),workers=[],timers=new Map(),events=new Map(),sources=[];let seq=0;
 const defaults={readerEngine:"kokoro",readerPreload:preload,readerMusic:"none",readerVoice:"female"};
 function node(id){
  if(!nodes.has(id))nodes.set(id,{value:defaults[id]||"",hidden:id!=="createView",dataset:{},textContent:id==="passageStatus"?"Carregando Bíblia…":id==="verseText"?"Versículo de exemplo.":"",setAttribute(){},replaceChildren(){},append(){},addEventListener(){},querySelector(sel){return sel===".audio-icon"?{textContent:""}:{textContent:"Senhor, dá-me paz e sabedoria. Amém."};}});
  return nodes.get(id);
 }
 class Worker{
  constructor(){this.messages=[];workers.push(this);}
  postMessage(m){this.messages.push(m);if(m.type==="load")queueMicrotask(()=>this.onmessage({data:{type:"ready",runtime:"wasm"}}));}
  terminate(){}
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
 if(preload==="off"){assert.equal(workers.length,0);return;}
 assert.equal(workers.length,1,"Model starts before page load on mobile");
 const w=workers[0];
 if(deviceMemory===2){assert(w.messages.some(m=>m.type==="prefetch"));assert(!w.messages.some(m=>m.type==="load"));return;}
 assert(w.messages.some(m=>m.type==="load"&&m.background));
 assert(w.messages.some(m=>m.type==="warm"&&m.scope==="prayer"),"Prayer prewarms even while Bible is loading");
 assert(!w.messages.some(m=>m.type==="warm"&&m.scope==="dev"),"Do not narrate an incomplete Bible passage");
 node("passageStatus").textContent="Bíblia Livre";events.get("agape:passage")();await runShort();
 const warm=w.messages.filter(m=>m.type==="warm");assert.equal(warm.filter(m=>m.scope==="prayer").length,1);
 const dev=warm.find(m=>m.scope==="dev");assert(dev);assert(!("maxChunks" in dev),"Mobile must prewarm more than three chunks");
 events.get("agape:generationEnd")();await runShort();assert.equal(w.messages.filter(m=>m.type==="warm").length,2,"Same reading not repeatedly queued");
 const request=warm.find(m=>m.scope==="prayer");assert(request.handoff);
 const pcm=Float32Array.of(.1,.2,.3,.4);
 w.onmessage({data:{type:"warmed",scope:"prayer",signature:request.signature,complete:true,total:2,audio:pcm,sampleRate:24000}});
 assert(w.messages.some(m=>m.type==="handoffAccepted"&&m.signature===request.signature));
 node("prayerAudioPlay").onclick();await flush();
 assert.equal(w.messages.filter(m=>m.type==="speak").length,0,"Prepared prayer must not queue behind WASM");
 assert.equal(sources.length,1);assert(sources[0].started);assert.deepEqual([...sources[0].buffer.data],[...pcm]);
 assert.equal(node("prayerAudioPlay").dataset.reused,"2");assert.equal(node("prayerAudioPlay").dataset.state,"playing");
 sources[0].onended();assert.equal(node("prayerAudioPlay").dataset.state,"finished");
}
await test("auto",undefined);await test("auto",2);await test("off",8);
console.log("Mobile automatic preparation: early startup, prayer priority, Bible readiness, full devotional warm-up, deduplication, low-memory prefetch, opt-out and immediate full-buffer playback with a busy worker passed.");
