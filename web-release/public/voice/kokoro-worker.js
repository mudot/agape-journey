// Kokoro PT-BR, same verified 8-bit ONNX, losslessly packed for mobile.
import {pieces,splitPoint,phonemeIds,polishAudio} from "./kokoro-continuity.mjs?v=40";
// Only static assets are downloaded; narration text and generated clips stay here.
const root=new URL("./",import.meta.url),LEGACY="kokoro-ptbr-1939ad2-v1",CACHE="kokoro-ptbr-1939ad2-pack-v2";
const modelURL="https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx";
const modelSize=92361116, url=path=>new URL(path,root).href;
let loading,prefetching,session,piper,vocab,ort,voiceStyles=new Map(),activeId=null,credits=0,wake=null,queue=Promise.resolve(),phonemes,interactive=false,manifest,reason="";
const clipCache=new Map(),meters=new Map();
let cacheBytes=0,warmEpoch=0,readingEpoch=0;
let compactMode=false,recoveryMode=false;
// Uncompressed Float32 PCM, local to this reading; no lower-quality quantization.
const deviceMemory=navigator.deviceMemory||0;
const cacheLimit=(deviceMemory&&deviceMemory<=2?24:!deviceMemory||deviceMemory<=4?32:40)*1024*1024;
const fetchJobs=new Map(),pendingHandoffs=new Map();
let lastStatus=0;
const status=(text,progress)=>postMessage({type:"status",text,progress});
async function stores(){return [await caches.open(CACHE).catch(()=>null),await caches.open(LEGACY).catch(()=>null)];}
async function lookup(path){if(typeof caches==="undefined")return null;for(const c of await stores()){const hit=await c?.match(path).catch(()=>null);if(hit)return hit;}return null;}
async function specs(){if(manifest)return manifest;manifest=await fetch(url("kokoro/pack-manifest.json"),{cache:"force-cache",priority:"low"}).then(r=>{if(!r.ok)throw Error("Manifesto neural indisponível");return r.json();});if(manifest.modelBytes!==modelSize||manifest.parts.length!==4)throw Error("Manifesto inválido");return manifest;}
function meter(key,received,total){
  meters.set(key,{received,total});const now=performance.now();if(now-lastStatus<160&&received<total)return;lastStatus=now;
  const a=[...meters.values()],sum=a.reduce((n,v)=>n+v.total,0),done=a.reduce((n,v)=>n+v.received,0);
  status("Preparando arquivos da voz neural",sum?Math.min(1,done/sum):0);
}
async function network(path){const response=await fetch(path,{cache:"force-cache",credentials:"omit",referrerPolicy:"no-referrer",priority:interactive?"high":"auto"});if(!response.ok)throw Error("Arquivo neural indisponível ("+response.status+")");return response;}
async function cacheFileImpl(path,size){
  if(await lookup(path)){meter(path,size,size);return;}
  if(typeof caches==="undefined")throw Error("Cache indisponível");
  const [cache]=await stores();if(!cache)throw Error("Cache indisponível");
  const response=await network(path);let n=0;meter(path,0,size);
  const body=response.body.pipeThrough(new TransformStream({transform(chunk,controller){n+=chunk.length;if(n>size)throw Error("Arquivo neural inválido");meter(path,n,size);controller.enqueue(chunk);},flush(){if(n!==size)throw Error("Arquivo neural incompleto");}}));
  try{await cache.put(path,new Response(body,{headers:{"Content-Type":"application/octet-stream"}}));}catch(e){await cache.delete(path).catch(()=>{});throw e;}
  meter(path,size,size);
}
function cacheFile(path,size){
  if(fetchJobs.has(path))return fetchJobs.get(path);
  const pending=cacheFileImpl(path,size).finally(()=>fetchJobs.delete(path));
  fetchJobs.set(path,pending);return pending;
}
async function responseFor(path,size){
  // A foreground request joins each existing download, not the entire prefetch.
  const pending=fetchJobs.get(path);if(pending)await pending.catch(()=>{});
  else if(prefetching&&typeof caches!=="undefined")await cacheFile(path,size).catch(()=>{});
  const existing=await lookup(path);if(existing){meter(path,size,size);return existing;}
  const response=await network(path);
  if(typeof caches!=="undefined"){const [cache]=await stores();cache?.put(path,response.clone()).catch(()=>{});}
  return response;
}
async function copyStream(response,target,offset,expected,path,compressed=false,packedBytes=expected){
  let body=response.body||new Response(await response.arrayBuffer()).body,seen=0;
  if(compressed)body=body.pipeThrough(new TransformStream({transform(chunk,controller){seen+=chunk.length;if(seen>packedBytes)throw Error("Arquivo compactado inválido");meter(path,seen,packedBytes);controller.enqueue(chunk);},flush(){if(seen!==packedBytes)throw Error("Arquivo compactado incompleto");}})).pipeThrough(new DecompressionStream("gzip"));
  let received=0;const reader=body.getReader();
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(received+value.length>expected)throw Error("Arquivo neural maior que o esperado");target.set(value,offset+received);received+=value.length;if(!compressed)meter(path,received,expected);}}finally{reader.releaseLock();}
  if(received!==expected)throw Error("Arquivo neural incompleto");meter(path,packedBytes,packedBytes);
}
async function bytes(path,size){const target=new Uint8Array(size);await copyStream(await responseFor(path,size),target,0,size,path);return target.buffer;}
async function limited(items,fn,limit=2){let i=0;const tasks=Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length){const j=i++;await fn(items[j]);}});await Promise.all(tasks);}
const sharedAssets=m=>[
  [url("ort/ort-wasm-simd-threaded.wasm"),11210254],
  [url("kokoro/piper_phonemize.wasm"),635212],
  [url("kokoro/piper-phonemize-pt.data"),m.phonemeBytes]
];
const voiceAsset=voice=>[url("kokoro/"+(voice===1?"pm_alex":"pf_dora")+".bin"),522240];
async function prefetch(voice){
  const m=await specs(),raw=await lookup(modelURL);
  const packed=typeof DecompressionStream==="function";
  const items=[...sharedAssets(m),voiceAsset(voice),...(raw?[]:packed?m.parts.map(p=>[url(p.path),p.bytes]):[[modelURL,modelSize]])];
  if(items.length&&typeof caches==="undefined")return {cached:false};
  meters.clear();for(const [p,n] of items)meters.set(p,{received:0,total:n});
  await limited(items,([p,n])=>cacheFile(p,n),2);
  return {cached:true};
}
async function modelBytes(m){
  const old=await lookup(modelURL);if(old){const target=new Uint8Array(modelSize);await copyStream(old,target,0,modelSize,modelURL);return target.buffer;}
  if(typeof DecompressionStream==="function"){
    const target=new Uint8Array(modelSize);
    try{
      await limited(m.parts,async p=>{const path=url(p.path),response=await responseFor(path,p.bytes);await copyStream(response,target,p.offset,p.rawBytes,path,true,p.bytes);},deviceMemory&&deviceMemory<=2?2:4);
      return target.buffer;
    }catch(error){
      // If a cached shard is corrupted, remove the incomplete package and allow an explicit retry.
      const [c]=await stores();if(c)await Promise.all(m.parts.map(p=>c.delete(url(p.path)).catch(()=>{})));
      throw error;
    }
  }
  return bytes(modelURL,modelSize);
}
async function prepare(voice){
  const started=performance.now();status("Preparando voz neural no aparelho");
  const m=await specs();
  // Start compilation prerequisites while individual prefetched assets finish.
  // Reuse existing v28 model and runtime cache; fetch only the missing assets.
  meters.clear();
  const modelItems=await lookup(modelURL)?[[modelURL,modelSize]]:typeof DecompressionStream==="function"?m.parts.map(p=>[url(p.path),p.bytes]):[[modelURL,modelSize]];
  for(const [p,n] of [...sharedAssets(m),voiceAsset(voice),...modelItems])meters.set(p,{received:0,total:n});
  const [weights,wasm,phonWasm,phonData,tokenizer,styleData,pip,ortModule]=await Promise.all([
    modelBytes(m),bytes(url("ort/ort-wasm-simd-threaded.wasm"),11210254),
    bytes(url("kokoro/piper_phonemize.wasm"),635212),bytes(url("kokoro/piper-phonemize-pt.data"),m.phonemeBytes),
    fetch(url("kokoro/tokenizer.json"),{cache:"force-cache"}).then(r=>r.json()),bytes(...voiceAsset(voice)),
    import("./kokoro/piper-phoneme-pt.mjs"),import("./ort/ort.wasm.min.mjs")
  ]);
  vocab=tokenizer.model.vocab;voiceStyles.set(voice===1?"pm_alex":"pf_dora",new Float32Array(styleData));ort=ortModule;
  piper=await pip.default({wasmBinary:phonWasm,getPreloadedPackage:()=>phonData,print:x=>{try{phonemes=JSON.parse(x).phonemes;}catch{}},printErr:()=>{},noExitRuntime:true});
  ort.env.wasm.wasmPaths=url("ort/");ort.env.wasm.wasmBinary=new Uint8Array(wasm);
  ort.env.wasm.numThreads=globalThis.crossOriginIsolated&&navigator.hardwareConcurrency>=4?Math.min(4,Math.max(2,Math.floor(navigator.hardwareConcurrency/2))):1;
  status("Iniciando voz neural");
  session=await ort.InferenceSession.create(new Uint8Array(weights),{executionProviders:["wasm"]});
  ort.env.wasm.wasmBinary=undefined;
  return {provider:"kokoro",runtime:"wasm",loadMs:Math.round(performance.now()-started)};
}
async function style(voice){const key=voice===1?"pm_alex":"pf_dora";if(!voiceStyles.has(key))voiceStyles.set(key,new Float32Array(await bytes(...voiceAsset(voice))));return voiceStyles.get(key);}
function tokenize(text){
  phonemes=null;
  piper.callMain(["-l","pt-br","--input",JSON.stringify([{text}]),"--espeak_data","/espeak-ng-data"]);
  if(!Array.isArray(phonemes))throw Error("Não foi possível pronunciar o trecho em PT-BR");
  const ids=phonemeIds(phonemes,vocab);
  if(!ids.length)throw Error("Trecho sem fonemas");
  return ids;
}
function fit(text){
  const ids=tokenize(text);
  if(ids.length<=(recoveryMode?75:compactMode?120:320))return [{text,ids}];
  const i=splitPoint(text);
  if(!i){if(ids.length<=509)return [{text,ids}];throw Error("Trecho fora do limite da voz");}
  return [...fit(text.slice(0,i).trim()),...fit(text.slice(i).trim())];
}
const planCache=new Map();
function plan(text){
  if(planCache.has(text)){const result=planCache.get(text);planCache.delete(text);planCache.set(text,result);return result;}
  const result=pieces(text,recoveryMode?55:compactMode?95:260).flatMap(fit);
  planCache.set(text,result);while(planCache.size>4)planCache.delete(planCache.keys().next().value);
  return result;
}
const rate=s=>Math.max(.85,Math.min(1.1,s||1));
const keyFor=(text,voice,speed)=>JSON.stringify([voice,rate(speed),text]);
async function synthesize(chunk,voice,speed,styles){
  const {ids,text}=chunk,vector=styles.slice(ids.length*256,(ids.length+1)*256);
  const inputs={input_ids:new ort.Tensor("int64",BigInt64Array.from([0,...ids,0].map(BigInt)),[1,ids.length+2]),style:new ort.Tensor("float32",vector,[1,256]),speed:new ort.Tensor("float32",Float32Array.of(rate(speed)),[1])};
  let output;
  try{output=await session.run(inputs);return polishAudio(output.waveform.data,24000,/[.!?…]["'”’)]*$/.test(text));}
  finally{for(const tensor of Object.values(inputs))tensor.dispose?.();if(output)for(const tensor of Object.values(output))tensor.dispose?.();}
}
function cached(key){
 const entry=clipCache.get(key);if(!entry)return null;clipCache.delete(key);clipCache.set(key,entry);return entry.audio;
}
function remember(key,audio,scope,speculative=false){
 // Background work must not evict the prepared beginning or the whole prayer.
 if(speculative&&cacheBytes+audio.byteLength>cacheLimit)return false;
 const old=clipCache.get(key);if(old)cacheBytes-=old.audio.byteLength;
 clipCache.delete(key);clipCache.set(key,{audio,scope});cacheBytes+=audio.byteLength;
 // Keep an already prepared prayer ahead of speculative devotional clips.
 while(cacheBytes>cacheLimit&&clipCache.size){const victim=[...clipCache].find(([,v])=>v.scope!=="prayer")||clipCache.entries().next().value;clipCache.delete(victim[0]);cacheBytes-=victim[1].audio.byteLength;}
 return clipCache.has(key);
}
function signal(){const w=wake;wake=null;w?.();}
async function speak({id,text,voice,speed,scope}){
  const chunks=plan(text),styles=await style(voice),started=performance.now(),reading=readingEpoch;
  if(!chunks.length)throw Error("Nenhum trecho para narrar");
  let modelMs=0,reused=0;
  for(let index=0;index<chunks.length;index++){
    while(activeId===id&&credits<=0)await new Promise(r=>wake=r);if(activeId!==id)return;
    const chunk=chunks[index],key=keyFor(chunk.text,voice,speed),hit=cached(key);
    const begin=performance.now(),audio=hit?hit.slice():await synthesize(chunk,voice,speed,styles);modelMs+=performance.now()-begin;
    if(activeId!==id||reading!==readingEpoch)return;
    if(hit)reused++;else remember(key,audio.slice(),scope);
    credits--;postMessage({type:"sentence",id,index,total:chunks.length,audio,sampleRate:24000,provider:"kokoro",prewarmed:!!hit},[audio.buffer]);
  }
  if(activeId===id){activeId=null;postMessage({type:"done",id,total:chunks.length,modelMs,elapsedMs:performance.now()-started,reused});}
}
async function warm({text,voice,speed,scope,signature,handoff,maxPreparedBytes},epoch,reading){
  if(!session||activeId!==null||epoch!==warmEpoch||reading!==readingEpoch)return;
  const chunks=plan(text),styles=await style(voice);
  let completed=0;
  const progress=()=>postMessage({type:"warmProgress",scope,signature,total:chunks.length,completed});
  progress();
  for(const chunk of chunks){
    if(activeId!==null||epoch!==warmEpoch||reading!==readingEpoch)return;
    const key=keyFor(chunk.text,voice,speed);if(cached(key)){completed++;progress();continue;}
    // Stop before speculative work can evict earlier clips. Allow a small
    // headroom for a typical chunk; the exact byte cap is checked on insertion.
    if(cacheBytes>=cacheLimit-512*1024)break;
    const audio=await synthesize(chunk,voice,speed,styles);
    // Even when a click promoted this request, preserve its just-finished
    // clip for the interactive synthesis. Never retain a previous reading.
    if(reading!==readingEpoch)return;
    if(!remember(key,audio,scope,true))break;
    completed++;if(epoch!==warmEpoch)return;progress();
    await new Promise(r=>setTimeout(r,0));
  }
  if(epoch!==warmEpoch||reading!==readingEpoch)return;
  const complete=completed===chunks.length;
  const message={type:"warmed",scope,signature,total:chunks.length,completed,complete};
  // Transfer a single lossless PCM buffer to the page, where a press can
  // start playback without waiting for any unrelated WASM inference.
  if(complete&&handoff&&Number.isFinite(maxPreparedBytes)){
    const keys=chunks.map(chunk=>keyFor(chunk.text,voice,speed)),clips=keys.map(key=>clipCache.get(key)?.audio);
    const length=clips.reduce((n,clip)=>n+(clip?.length||0),0);
    if(clips.every(Boolean)&&length>0&&length*4<=Math.min(cacheLimit,maxPreparedBytes)){
      const audio=new Float32Array(length);let offset=0;
      for(const clip of clips){audio.set(clip,offset);offset+=clip.length;}
      // Release worker clips only after the page has acknowledged keeping the
      // complete buffer; if a press raced the transfer, the queued request
      // can still use the original cached clips.
      pendingHandoffs.set(scope,{signature,entries:[...new Set(keys)].map(key=>[key,clipCache.get(key)])});
      postMessage({...message,audio,sampleRate:24000},[audio.buffer]);return;
    }
  }
  postMessage(message);
}
onmessage=({data})=>{
  if(data.type==="priority"){interactive=true;warmEpoch++;return;}
  if(data.type==="cancelWarm"){warmEpoch++;return;}
  if(data.type==="resetReading"){warmEpoch++;readingEpoch++;activeId=null;signal();clipCache.clear();planCache.clear();pendingHandoffs.clear();cacheBytes=0;return;}
  if(data.type==="handoffRejected"){if(pendingHandoffs.get(data.scope)?.signature===data.signature)pendingHandoffs.delete(data.scope);return;}
  if(data.type==="handoffAccepted"){
    const pending=pendingHandoffs.get(data.scope);
    if(pending?.signature===data.signature){
      for(const [key,entry] of pending.entries)if(entry&&clipCache.get(key)===entry){cacheBytes-=entry.audio.byteLength;clipCache.delete(key);}
      pendingHandoffs.delete(data.scope);
    }
    return;
  }
  if(data.type==="prefetch"){if(!loading){prefetching??=prefetch(data.voice||0);prefetching.then(x=>postMessage({type:"prefetched",...x})).catch(error=>postMessage({type:"prefetched",cached:false,message:String(error.message||error)}));}return;}
  if(data.type==="load"){compactMode=!!data.compact;recoveryMode=!!data.recovery;if(!data.background)interactive=true;loading??=prepare(data.voice||0);loading.then(x=>postMessage({type:"ready",...x})).catch(error=>postMessage({type:"error",message:String(error.message||error)}));return;}
  if(data.type==="warm"){const epoch=warmEpoch,reading=readingEpoch;queue=queue.catch(()=>{}).then(()=>warm(data,epoch,reading)).catch(()=>{if(epoch===warmEpoch&&reading===readingEpoch)postMessage({type:"warmFailed",scope:data.scope,signature:data.signature});});return;}
  if(data.type==="cancel"){if(data.id===activeId){activeId=null;signal();}return;}
  if(data.type==="credit"){if(data.id===activeId){credits=Math.min(3,credits+1);signal();}return;}
  if(data.type==="speak"){interactive=true;warmEpoch++;activeId=data.id;credits=3;signal();queue=queue.catch(()=>{}).then(async()=>{try{await loading;if(activeId===data.id)await speak(data);}catch(error){if(activeId===data.id){activeId=null;postMessage({type:"error",id:data.id,message:String(error.message||error)});}}});}
};
