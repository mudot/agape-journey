// Runs the phonemizer (@semfence/dizione-ptbr, TypeScript) and the model (ONNX Runtime Web, WebGPU with a WASM
// fallback) off the main thread. Messages in: {type: "load"} and {type: "speak", id, text, voice, speed}.
// Messages out: status, ready, sentence (with its audio, as soon as it is made), done,
// error (plain: true when the message is meant for the reader as it is).
// Adapted from the tiny-voca demo by Muhammed Nazeem (Apache-2.0): Pyodide and the Python phonemizer are gone.

import { Dizione } from "./assets/dizione/engine.js";
import * as symbols from "./assets/dizione/symbols.js";
import { makeTokenizer } from "./tokens.js";
import { unpackModel,MODEL_BYTES,PACK_BYTES } from "./model-pack.mjs";

const ORT = new URL("./ort/", import.meta.url).href;
const VERSION = "agape-a456470"; // Reuse the original full-precision model/dictionary cache.
const CACHE = "tiny-voca-ptbr-" + VERSION;
const assets = {
  raw:"assets/model.onnx",packed:"assets/model.onnx.s4.gz",config:"assets/model.json",
  lexicon:"assets/dizione/data/lexicon.tsv",table:"assets/dizione/data/open_table.json",
  cpu:"ort/ort-wasm-simd-threaded.wasm",gpu:"ort/ort-wasm-simd-threaded.jsep.wasm"
};
let ort,dizione,tokenize,session,config,provider="wasm",runtime="wasm",activeId=null,queue=Promise.resolve(),loading,gpuModel=null;
let credits=0,wakeCredit=null;
const firstCache=new Map();
const status=(text,progress)=>postMessage({type:"status",text,progress});
const keyFor=path=>new URL(path+"?v="+VERSION,import.meta.url).href;
const getCache=()=>typeof caches==="undefined"?Promise.resolve(null):caches.open(CACHE).catch(()=>null);
const loadProgress=new Map();
let lastProgress=0;
function reportDownload(name,received,total){
  loadProgress.set(name,{received,total});
  const t=performance.now();if(t-lastProgress<150&&received<total)return;lastProgress=t;
  const values=[...loadProgress.values()],sum=values.reduce((n,v)=>n+v.total,0),done=values.reduce((n,v)=>n+v.received,0);
  status("Preparando arquivos da voz",sum?Math.min(1,done/sum):undefined);
}
async function responseFor(path,{networkPath=path,cacheOnly=false}={}){
  const key=keyFor(path),store=await getCache();
  if(store){try{const hit=await store.match(key);if(hit)return {response:hit,cached:true};}catch{}}
  if(cacheOnly)return null;
  const url=new URL(networkPath,import.meta.url).href;
  const response=await fetch(url,{cache:"force-cache"});
  if(!response.ok)throw new Error("Não foi possível carregar "+path+" ("+response.status+")");
  // Stream a copy into Cache Storage, independent of HTTP revalidation. No assembling duplicate arrays.
  if(store)store.put(key,response.clone()).catch(()=>{});
  return {response,cached:false};
}
async function binary(path,size,options={}){
  const result=await responseFor(path,options);if(!result)return null;
  const {response,cached}=result;const progressName=options.progressName||path;
  if(!size||!response.body||cached){
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(size&&bytes.byteLength!==size)throw new Error("Arquivo de voz incompleto: "+path);
    if(size&&options.progressName)reportDownload(progressName,size,size);
    return bytes;
  }
  // The pinned binary size is known; fill one buffer rather than joining an array of large chunks.
  const reader=response.body.getReader(),bytes=new Uint8Array(size);let received=0;
  reportDownload(progressName,0,size);
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;
      if(received+value.length>size)throw new Error("Arquivo de voz inválido: "+path);
      bytes.set(value,received);received+=value.length;reportDownload(progressName,received,size);
    }
  }finally{reader.releaseLock();}
  if(received!==size)throw new Error("Arquivo de voz incompleto: "+path);
  return bytes;
}
async function modelBytes(){
  // Migration: don't download the packaged model if v26 already stored the identical raw model.
  const existing=await binary(assets.raw,MODEL_BYTES,{cacheOnly:true}).catch(()=>null);
  if(existing){reportDownload("model",PACK_BYTES,PACK_BYTES);return existing;}
  if(typeof DecompressionStream==="function"&&typeof TransformStream==="function"){
    try{
      const {response,cached}=await responseFor(assets.packed);
      if(!cached)reportDownload("model",0,PACK_BYTES);
      const bytes=await unpackModel(response,progress=>{if(!cached)reportDownload("model",progress*PACK_BYTES,PACK_BYTES);});
      reportDownload("model",PACK_BYTES,PACK_BYTES);return bytes;
    }catch(error){
      // Older browsers and incomplete/corrupt cache entries can still load the exact original ONNX.
      const cache=await getCache();if(cache)await cache.delete(keyFor(assets.packed)).catch(()=>{});
      console.warn("Modelo compactado indisponível, usando ONNX original.",error?.message);
    }
  }
  return binary(assets.raw,MODEL_BYTES,{networkPath:assets.raw+"?v="+VERSION,progressName:"model"});
}
async function loadPhonemizer(){
  const [lexicon,table]=await Promise.all([
    responseFor(assets.lexicon,{networkPath:assets.lexicon+"?v="+VERSION}).then(x=>x.response.text()),
    responseFor(assets.table,{networkPath:assets.table+"?v="+VERSION}).then(x=>x.response.json())
  ]);
  dizione=new Dizione(lexicon,table);tokenize=makeTokenizer(symbols);
}
async function prepareRuntime(wanted){
  const gpu=wanted!=="wasm"&&!!navigator.gpu;
  const binaryPath=gpu?assets.gpu:assets.cpu;
  const modulePath=gpu?"./ort/ort.webgpu.min.mjs":"./ort/ort.wasm.min.mjs";
  // CPU-only build is approximately half the size of the JSEP runtime; same ONNX ops and weights.
  const wrapper=gpu?"./ort/ort-wasm-simd-threaded.jsep.mjs":"./ort/ort-wasm-simd-threaded.mjs";
  const [module,wasm]=await Promise.all([import(modulePath),binary(binaryPath,gpu?21872216:11210254,{progressName:"runtime"}),import(wrapper)]);
  module.env.wasm.wasmPaths=ORT;
  module.env.wasm.wasmBinary=wasm;
  module.env.wasm.numThreads=globalThis.crossOriginIsolated&&navigator.hardwareConcurrency>=4?2:1;
  return {module,gpu};
}
async function loadAll(wanted){
  const started=performance.now();status("Preparando voz no aparelho");
  const gpu=wanted!=="wasm"&&!!navigator.gpu;
  loadProgress.clear();loadProgress.set("model",{received:0,total:typeof DecompressionStream==="function"?PACK_BYTES:MODEL_BYTES});
  loadProgress.set("runtime",{received:0,total:gpu?21872216:11210254});
  // Model weights, runtime, tiny JSON and dictionary are requested simultaneously.
  const [bytes,prepared,modelConfig]=await Promise.all([
    modelBytes(),prepareRuntime(wanted),responseFor(assets.config).then(x=>x.response.json()),loadPhonemizer()
  ]);
  config=modelConfig;ort=prepared.module;runtime=prepared.gpu?"webgpu":"wasm";
  status("Iniciando o modelo");
  try{
    provider=prepared.gpu?"webgpu":"wasm";
    session=await ort.InferenceSession.create(bytes,{executionProviders:prepared.gpu?["webgpu","wasm"]:["wasm"]});
    // Keep the bytes only until the first real WebGPU utterance succeeds, for fallback.
    gpuModel=prepared.gpu?bytes:null;
  }catch(error){
    if(!prepared.gpu)throw error;
    if(session)await session.release().catch(()=>{});session=null;
    provider="wasm";session=await ort.InferenceSession.create(bytes,{executionProviders:["wasm"]});
  }finally{ort.env.wasm.wasmBinary=undefined;}
  // No synthetic 'Olá' warm-up: the first actual devotional sentence now performs the first inference.
  return {provider,runtime,loadMs:Math.round(performance.now()-started)};
}
async function fallbackCPU(){
  if(session)await session.release().catch(()=>{});session=null;
  status("Ajustando voz ao aparelho");
  const bytes=gpuModel||await modelBytes();gpuModel=null;
  provider="wasm";
  session=await ort.InferenceSession.create(bytes,{executionProviders:["wasm"]});
}
function signalCredit(){const wake=wakeCredit;wakeCredit=null;wake?.();}
async function waitCredit(id){
  while(activeId===id&&credits<=0)await new Promise(resolve=>{wakeCredit=resolve;});
  return activeId===id;
}

const ABBREVIATIONS = /(?:(?<![A-Za-zÀ-ÖØ-öø-ÿ0-9_])(?:dr|dra|prof|profa|sr|sra|srta|av|tel|obs|etc|ex|nº|vs)|(?<![A-Za-zÀ-ÖØ-öø-ÿ0-9_])[A-ZÀ-ÖØ-Ý])\.$/i;

// Sentences, without breaking after titles, initials or inside numbers.
// tiny_voca.infer.sentences in the Python package splits the same way; keep the two alike.
function sentences(text) {
  const parts = [];
  let current = "";
  for (const piece of text.replace(/\s+/g, " ").trim().split(/(?<=[.!?…]["')\]]?)\s+(?=["'(\[]?[A-Z0-9À-ÖØ-Ý])/)) {
    current = current ? current + " " + piece : piece;
    if (!ABBREVIATIONS.test(current)) { parts.push(current); current = ""; }
  }
  if (current) parts.push(current);
  return parts.filter((part) => /[\p{L}\p{N}]/u.test(part));
}

// A full stop is added when the text ends without a mark: before a final mark the voice lengthens the last
// syllable and lets the sound fall, without one the audio breaks off. tiny_voca.infer.finished does the same.
function finished(text) {
  const body = text.replace(/\s+$/, "");
  if (!body) return text;
  const last = body.split(/\s+/).pop();
  const marked = /[\p{L}\p{N}]/u.test(last) ? /[.!?…,;:]["'”’)\]»]*$/.test(last) : /[.!?…]/.test(last) || /^[,;:]$/.test(last);
  return marked ? text : body + ".";
}

// One utterance holds at most max_tokens phonemes; longer sentences are cut at commas, then by words.
// A sentence with nothing to pronounce gives no utterance.
function fit(sentence) {
  const result = tokenize(dizione.pieces(sentence));
  if (!result) return [];
  if (result.ids.length <= config.max_tokens - 12) return [result];
  const pieces = sentence.split(/(?<=[,;:—])\s+/);
  if (pieces.length > 1) return pieces.flatMap(fit);
  const words = sentence.split(" ");
  if (words.length < 2) return [];
  const half = Math.ceil(words.length / 2);
  return [...fit(words.slice(0, half).join(" ")), ...fit(words.slice(half).join(" "))];
}

async function runModel(phones,voice,speed){
  const count=phones.ids.length;
  const integers=values=>new ort.Tensor("int64",BigInt64Array.from(values.map(BigInt)),[1,count]);
  const scalar=value=>new ort.Tensor("float32",Float32Array.from([value]),[1]);
  const inputs={tokens:integers(phones.ids),stress:integers(phones.stress),
    voice:new ort.Tensor("int64",BigInt64Array.from([BigInt(voice)]),[1]),
    speed:scalar(speed),pitch_shift:scalar(0),pitch_range:scalar(1)};
  let output;
  try{
    output=await session.run(inputs);
    const audio=await output.audio.getData();
    return audio instanceof Float32Array?audio.slice():Float32Array.from(audio);
  }finally{
    for(const tensor of Object.values(inputs))tensor.dispose?.();
    if(output)for(const tensor of Object.values(output))tensor.dispose?.();
  }
}
async function synthesize(phones,voice,speed){
  try{const result=await runModel(phones,voice,speed);gpuModel=null;return result;}
  catch(error){if(provider!=="webgpu")throw error;await fallbackCPU();return runModel(phones,voice,speed);}
}

// The model sometimes peaks above 1.0, which would clip in the 16-bit file. Scale the whole clip down then.
const PEAK = 0.99;
function limitPeak(samples) {
  let loudest = 0;
  for (let i = 0; i < samples.length; i++) loudest = Math.max(loudest, Math.abs(samples[i]));
  if (loudest > PEAK) for (let i = 0; i < samples.length; i++) samples[i] *= PEAK / loudest;
}

// Shown when no sentence of a text could be read. tiny_voca.infer.speak_text says the same.
const PORTUGUESE_ONLY = "O tiny-voca-ptbr só lê português do Brasil (pt-BR) por enquanto.";

async function speak({id,text,voice,speed}){
  const started=performance.now(),list=sentences(finished(text));
  let chunks=0,phonemeTime=0,modelTime=0;
  const jobs=[];
  for(const sentence of list){const mark=performance.now(),utterances=fit(sentence);phonemeTime+=performance.now()-mark;if(!utterances.length)throw Error(PORTUGUESE_ONLY);jobs.push(...utterances);}
  for(const phones of jobs){
    if(activeId!==id)return;
    let mark;
      if(!await waitCredit(id))return;
      mark=performance.now();
      // A bounded in-memory cache makes replay of the first utterance instantaneous without storing private audio on disk.
      const cacheKey=chunks===0?voice+"|"+speed+"|"+phones.ids.join(",")+"|"+phones.stress.join(","):null;
      let heard=cacheKey&&firstCache.has(cacheKey)?firstCache.get(cacheKey).slice():await synthesize(phones,voice,speed);
      if(activeId!==id)return;
      modelTime+=performance.now()-mark;limitPeak(heard);
      if(cacheKey&&!firstCache.has(cacheKey)&&heard.length<=240000){
        if(firstCache.size>=3)firstCache.delete(firstCache.keys().next().value);
        firstCache.set(cacheKey,heard.slice());
      }
      chunks++;credits--;
      postMessage({type:"sentence",id,index:chunks-1,total:jobs.length,audio:heard,sampleRate:config.sample_rate,provider,
        firstMs:chunks===1?Math.round(performance.now()-started):undefined},[heard.buffer]);
  }
  if(!chunks){postMessage({type:"error",id,message:PORTUGUESE_ONLY,plain:true});return;}
  if(activeId===id)postMessage({type:"done",id,total:chunks,sampleRate:config.sample_rate,provider,totalTime:performance.now()-started,phonemeTime,modelTime});
}

// Bound queued audio so a long reading or paused player does not synthesize minutes of PCM into phone memory.
onmessage=({data})=>{
  if(data.type==="cancel"){if(activeId===data.id){activeId=null;signalCredit();}return;}
  if(data.type==="credit"){if(activeId===data.id){credits=Math.min(3,credits+1);signalCredit();}return;}
  if(data.type==="load"){
    loading||=loadAll(data.provider);
    loading.then(result=>postMessage({type:"ready",voices:config.voices,sampleRate:config.sample_rate,...result}))
      .catch(error=>{loading=null;postMessage({type:"error",message:String(error?.message||error)});});return;
  }
  if(data.type==="speak"){
    activeId=data.id;credits=3;signalCredit();
    queue=queue.catch(()=>{}).then(async()=>{
      if(activeId!==data.id)return;
      try{await loading;await speak(data);}catch(error){if(activeId===data.id)postMessage({type:"error",id:data.id,message:String(error?.message||error)});}
    });
  }
};
