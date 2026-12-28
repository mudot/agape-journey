import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
const nodes=new Map(),sources=[],workers=[];
const defaults={readerEngine:"kokoro",readerPreload:"off",readerMusic:"none",readerVoice:"female"};
const prayer="Senhor, dá-me paz. Que eu siga com amor, fé e esperança. Amém.";
function node(id){
  if(!nodes.has(id))nodes.set(id,{value:defaults[id]||"",hidden:true,dataset:{},textContent:"",setAttribute(){},replaceChildren(){},append(){},addEventListener(){},querySelector(sel){return sel===".audio-icon"?{textContent:""}:{textContent:prayer};}});
  return nodes.get(id);
}
const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){}});
const audioNode=()=>({connect(target){return target;},disconnect(){},frequency:param(),Q:param(),gain:param(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});
let context;
class AudioContext{
  constructor(){this.state="running";this.currentTime=0;this.destination=audioNode();context=this;}
  createBiquadFilter(){return audioNode();}
  createDynamicsCompressor(){return audioNode();}
  createGain(){return audioNode();}
  createBuffer(ch,n,sr){return {duration:n/sr,data:new Float32Array(n),copyToChannel(src,channel,offset){this.data.set(src,offset);}};}
  createBufferSource(){const n={...audioNode(),start(){this.started=true;},stop(){this.stopped=true;}};sources.push(n);return n;}
  async suspend(){this.state="suspended";}
  async resume(){this.state="running";}
}
class Worker{
  constructor(){this.messages=[];workers.push(this);}
  postMessage(m){this.messages.push(m);if(m.type==="load")queueMicrotask(()=>this.emit({type:"ready",runtime:"wasm"}));}
  emit(data){this.onmessage({data});}
  terminate(){}
}
const document={getElementById:node,querySelectorAll:()=>[],readyState:"loading",hidden:false,addEventListener(){}};
const sandbox={document,window:{AudioContext,addEventListener(){}},Worker,navigator:{userAgent:"test"},Option:class{},performance,console,Float32Array,localStorage:{getItem(){return "";},setItem(){}},matchMedia:()=>({matches:false}),innerWidth:1200,setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){}};
vm.runInNewContext(await readFile(new URL("../../public/narration.js",import.meta.url),"utf8"),sandbox);
const flush=()=>new Promise(setImmediate);
node("prayerAudioPlay").onclick();await flush();
const worker=workers[0],speak=()=>worker.messages.filter(m=>m.type==="speak").at(-1);
const first=speak();assert(first);assert.equal(first.speed,.92);
for(let i=0;i<5;i++){
  worker.emit({type:"sentence",id:first.id,index:i,total:5,sampleRate:24000,audio:Float32Array.of(i+.1,i+.2),provider:"wasm"});
  assert.equal(sources.length,0,"No playback while any synthesis is outstanding");
}
assert.equal(worker.messages.filter(m=>m.type==="credit").length,5);
worker.emit({type:"done",id:first.id,total:5});
assert.equal(sources.length,1);assert(sources[0].started);assert.equal(sources[0].buffer.data.length,10);
assert.deepEqual([...sources[0].buffer.data],Array.from(Float32Array.from([.1,.2,1.1,1.2,2.1,2.2,3.1,3.2,4.1,4.2])));
assert.equal(node("prayerAudioPlay").dataset.state,"playing");
await node("prayerAudioPlay").onclick();assert.equal(context.state,"suspended");assert.equal(node("prayerAudioPlay").dataset.state,"paused");
await node("prayerAudioPlay").onclick();assert.equal(context.state,"running");assert.equal(sources.length,1);
sources[0].onended();assert.equal(node("prayerAudioPlay").dataset.state,"finished");assert.equal(node("prayerAudioProgress").value,1);
node("prayerAudioPlay").onclick();await flush();const second=speak();
worker.emit({type:"sentence",id:second.id,index:0,total:2,sampleRate:24000,audio:Float32Array.of(.1)});
worker.emit({type:"done",id:second.id,total:2});
assert.equal(sources.length,1);assert.match(node("prayerAudioStatus").textContent,/todo o áudio/);
node("prayerAudioPlay").onclick();await flush();const third=speak();
node("prayerAudioStop").onclick();
worker.emit({type:"sentence",id:third.id,index:0,total:1,sampleRate:24000,audio:Float32Array.of(.1)});
worker.emit({type:"done",id:third.id,total:1});
assert.equal(sources.length,1);assert.equal(node("prayerAudioStatus").textContent,"Preparação cancelada");
console.log("Continuous player: 5 chunks, credits, exact PCM, one source, pause/resume, completion, incomplete-output rejection and cancel passed.");
