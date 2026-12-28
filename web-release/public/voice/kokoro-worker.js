// Kokoro PT-BR, same verified 8-bit ONNX, losslessly packed for mobile.
// Only static assets are downloaded; narration text and generated clips stay here.
const root=new URL("./",import.meta.url),LEGACY="kokoro-ptbr-1939ad2-v1",CACHE="kokoro-ptbr-1939ad2-pack-v2";
const modelURL="https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx";
const modelSize=92361116, url=path=>new URL(path,root).href;
let loading,prefetching,session,piper,vocab,ort,voiceStyles=new Map(),activeId=null,credits=0,wake=null,queue=Promise.resolve(),phonemes,interactive=false,manifest,reason="";
const clipCache=new Map(),meters=new Map();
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
async function network(path){const response=await fetch(path,{cache:"force-cache",credentials:"omit",referrerPolicy:"no-referrer",priority:interactive?"high":"low"});if(!response.ok)throw Error("Arquivo neural indisponível ("+response.status+")");return response;}
async function cacheFile(path,size){
  if(await lookup(path)){meter(path,size,size);return;}
  if(typeof caches==="undefined")throw Error("Cache indisponível");
  const [cache]=await stores();if(!cache)throw Error("Cache indisponível");
  const response=await network(path);let n=0;meter(path,0,size);
  const body=response.body.pipeThrough(new TransformStream({transform(chunk,controller){n+=chunk.length;if(n>size)throw Error("Arquivo neural inválido");meter(path,n,size);controller.enqueue(chunk);},flush(){if(n!==size)throw Error("Arquivo neural incompleto");}}));
  try{await cache.put(path,new Response(body,{headers:{"Content-Type":"application/octet-stream"}}));}catch(e){await cache.delete(path).catch(()=>{});throw e;}
  meter(path,size,size);
}
async function responseFor(path,size){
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
      await limited(m.parts,async p=>{const path=url(p.path),response=await responseFor(path,p.bytes);await copyStream(response,target,p.offset,p.rawBytes,path,true,p.bytes);},2);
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
  if(prefetching)await prefetching.catch(()=>{});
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
  ort.env.wasm.numThreads=globalThis.crossOriginIsolated&&navigator.hardwareConcurrency>=4?2:1;
  status("Iniciando voz neural");
  session=await ort.InferenceSession.create(new Uint8Array(weights),{executionProviders:["wasm"]});
  ort.env.wasm.wasmBinary=undefined;
  return {provider:"kokoro",runtime:"wasm",loadMs:Math.round(performance.now()-started)};
}
async function style(voice){const key=voice===1?"pm_alex":"pf_dora";if(!voiceStyles.has(key))voiceStyles.set(key,new Float32Array(await bytes(...voiceAsset(voice))));return voiceStyles.get(key);}
function pieces(text){
  let sentences;
  try{sentences=Array.from(new Intl.Segmenter("pt-BR",{granularity:"sentence"}).segment(text),x=>x.segment.trim());}catch{sentences=text.match(/[^.!?…]+[.!?…]*/g)||[text];}
  return sentences.flatMap(sentence=>{
    if(sentence.length<=140)return [sentence];const out=[];let part="";
    for(const word of sentence.split(/\s+/)){if(part&&part.length+word.length>125){out.push(part);part=word;}else part+=(part?" ":"")+word;}if(part)out.push(part);return out;
  }).filter(x=>/[\p{L}\p{N}]/u.test(x));
}
function tokenize(text){
  phonemes=null;
  piper.callMain(["-l","pt-br","--input",JSON.stringify([{text}]),"--espeak_data","/espeak-ng-data"]);
  if(!Array.isArray(phonemes))throw Error("Não foi possível pronunciar o trecho em PT-BR");
  const ids=Array.from(phonemes.join("")).map(x=>vocab[x]).filter(x=>Number.isInteger(x));
  if(!ids.length||ids.length>509)throw Error("Trecho fora do limite da voz");
  return ids;
}
const rate=s=>Math.max(.85,Math.min(1.1,s||1));
const keyFor=(text,voice,speed)=>JSON.stringify([voice,rate(speed),text]);
async function synthesize(text,voice,speed,styles){
  const ids=tokenize(text),vector=styles.slice(ids.length*256,(ids.length+1)*256);
  const output=await session.run({input_ids:new ort.Tensor("int64",BigInt64Array.from([0,...ids,0].map(BigInt)),[1,ids.length+2]),style:new ort.Tensor("float32",vector,[1,256]),speed:new ort.Tensor("float32",Float32Array.of(rate(speed)),[1])});
  try{const audio=Float32Array.from(output.waveform.data);if(!audio.length||!audio.every(Number.isFinite))throw Error("Síntese neural inválida");return audio;}finally{for(const tensor of Object.values(output))tensor.dispose?.();}
}
function remember(key,audio){clipCache.delete(key);clipCache.set(key,audio);while(clipCache.size>3)clipCache.delete(clipCache.keys().next().value);}
function signal(){const w=wake;wake=null;w?.();}
async function speak({id,text,voice,speed}){
  const chunks=pieces(text),styles=await style(voice);
  for(let index=0;index<chunks.length;index++){
    while(activeId===id&&credits<=0)await new Promise(r=>wake=r);if(activeId!==id)return;
    const key=keyFor(chunks[index],voice,speed),cached=index===0&&clipCache.get(key);
    const audio=cached?Float32Array.from(cached):await synthesize(chunks[index],voice,speed,styles);
    if(index===0&&!cached)remember(key,Float32Array.from(audio));
    if(activeId!==id)return;
    credits--;postMessage({type:"sentence",id,index,total:chunks.length,audio,sampleRate:24000,provider:"kokoro",prewarmed:!!cached},[audio.buffer]);
  }
  if(activeId===id){activeId=null;postMessage({type:"done",id});}
}
async function warm({text,voice,speed}){
  if(!session||activeId!==null)return;
  const first=pieces(text)[0];if(!first)return;const key=keyFor(first,voice,speed);if(clipCache.has(key))return;
  const styles=await style(voice);if(activeId!==null)return;
  const audio=await synthesize(first,voice,speed,styles);remember(key,audio);postMessage({type:"warmed"});
}
onmessage=({data})=>{
  if(data.type==="priority"){interactive=true;return;}
  if(data.type==="prefetch"){if(!loading){prefetching??=prefetch(data.voice||0);prefetching.then(x=>postMessage({type:"prefetched",...x})).catch(error=>postMessage({type:"prefetched",cached:false,message:String(error.message||error)}));}return;}
  if(data.type==="load"){if(!data.background)interactive=true;loading??=prepare(data.voice||0);loading.then(x=>postMessage({type:"ready",...x})).catch(error=>postMessage({type:"error",message:String(error.message||error)}));return;}
  if(data.type==="warm"){queue=queue.catch(()=>{}).then(()=>warm(data)).catch(()=>{});return;}
  if(data.type==="cancel"){if(data.id===activeId){activeId=null;signal();}return;}
  if(data.type==="credit"){if(data.id===activeId){credits=Math.min(3,credits+1);signal();}return;}
  if(data.type==="speak"){interactive=true;activeId=data.id;credits=3;signal();queue=queue.catch(()=>{}).then(async()=>{try{await loading;if(activeId===data.id)await speak(data);}catch(error){if(activeId===data.id){activeId=null;postMessage({type:"error",id:data.id,message:String(error.message||error)});}}});}
};
