import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {pieces,splitPoint,phonemeIds,polishAudio} from "../../public/voice/kokoro-continuity.mjs";
const voiceRoot=new URL("../../public/voice/",import.meta.url);
const read=path=>readFile(new URL(path,voiceRoot));
const prayer="Senhor, dá-me serenidade para viver este dia. Ensina-me a olhar para o próximo com misericórdia e a caminhar com fé, mesmo quando não compreendo tudo. Que a minha esperança esteja em Ti. Amém.";
assert.equal(pieces(prayer).join(" "),prayer);
assert(pieces(prayer).length<4);
const long=("Quero aprender a viver com amor, paciência e esperança, sem perder de vista a Tua Palavra. ").repeat(25).trim();
assert.equal(pieces(long).join(" "),long);
assert(pieces(long).every(p=>p.length<=260));
assert(splitPoint("Que a paz esteja comigo, e que a fé me conduza hoje.")>0);
assert.deepEqual(phonemeIds(["ã","ç","g"],{a:1,"̃":2,"ç":3,"ɡ":4}),[1,2,3,4]);
const wave=Float32Array.from({length:24000},(_,i)=>i>6000&&i<12000?1.1*Math.sin(i*.08):0);
const polished=polishAudio(wave);
assert(polished.length<wave.length&&polished.length>6000);
assert.equal(polished[0],0);assert.equal(polished.at(-1),0);
assert(polished.every(x=>Number.isFinite(x)&&Math.abs(x)<=.941));
assert.throws(()=>polishAudio(new Float32Array(50)),/silenciosa/);
console.log("Lossless text grouping, punctuation, IPA, silence trim and clipping checks passed.");
// Real pinned Kokoro model, Portuguese phonemizer and both voice styles in WASM.
globalThis.require=createRequire(import.meta.url);
globalThis.__dirname=process.cwd();
const {default:createPiper}=await import("../../public/voice/kokoro/piper-phoneme-pt.mjs");
const phonData=await read("kokoro/piper-phonemize-pt.data");let phonemes;
const piper=await createPiper({wasmBinary:await read("kokoro/piper_phonemize.wasm"),
  getPreloadedPackage:()=>phonData.buffer.slice(phonData.byteOffset,phonData.byteOffset+phonData.byteLength),
  print:x=>{try{phonemes=JSON.parse(x).phonemes;}catch{}},printErr:()=>{},noExitRuntime:true});
const vocab=JSON.parse(await read("kokoro/tokenizer.json")).model.vocab;
const plan=text=>{phonemes=null;piper.callMain(["-l","pt-br","--input",JSON.stringify([{text}]),"--espeak_data","/espeak-ng-data"]);assert(Array.isArray(phonemes));const ids=phonemeIds(phonemes,vocab);assert(ids.length&&ids.length<=509);return ids;};
const manifest=JSON.parse(await read("kokoro/pack-manifest.json"));
const weights=new Uint8Array(manifest.modelBytes);
for(const part of manifest.parts){const raw=gunzipSync(await read(part.path));assert.equal(raw.length,part.rawBytes);weights.set(raw,part.offset);}
assert.equal(createHash("sha256").update(weights).digest("hex"),manifest.sha256);
const ort=await import("../../public/voice/ort/ort.wasm.min.mjs");
ort.env.wasm.wasmPaths=new URL("ort/",voiceRoot).href;ort.env.wasm.wasmBinary=new Uint8Array(await read("ort/ort-wasm-simd-threaded.wasm"));ort.env.wasm.numThreads=1;
const init=performance.now(),session=await ort.InferenceSession.create(weights,{executionProviders:["wasm"]});
console.log("Exact Kokoro weights; WASM init",Math.round(performance.now()-init),"ms");
ort.env.wasm.wasmBinary=undefined;
async function infer(text,styles){
 const ids=plan(text),inputs={input_ids:new ort.Tensor("int64",BigInt64Array.from([0,...ids,0].map(BigInt)),[1,ids.length+2]),style:new ort.Tensor("float32",styles.slice(ids.length*256,(ids.length+1)*256),[1,256]),speed:new ort.Tensor("float32",Float32Array.of(.92),[1])};
 let out;try{out=await session.run(inputs);const audio=polishAudio(out.waveform.data,24000,true);assert(audio.length>2400);return audio;}
 finally{for(const v of Object.values(inputs))v.dispose();if(out)for(const v of Object.values(out))v.dispose();}
}
try{
 for(const voice of ["pf_dora","pm_alex"]){
  const raw=await read("kokoro/"+voice+".bin"),styles=new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  const start=performance.now(),chunks=[];
  for(const text of pieces(prayer))chunks.push(await infer(text,styles));
  const duration=chunks.reduce((n,c)=>n+c.length,0)/24000;
  assert(duration>3&&duration<90);console.log(voice,"complete prayer",duration.toFixed(2)+"s",pieces(prayer).length+" chunks",Math.round(performance.now()-start)+"ms synthesis");
 }
}finally{await session.release();}
