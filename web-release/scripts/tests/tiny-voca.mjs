import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Dizione} from '../../public/voice/assets/dizione/engine.js';
import * as symbols from '../../public/voice/assets/dizione/symbols.js';
import {makeTokenizer} from '../../public/voice/tokens.js';
import {unpackModel,PACK_BYTES,MODEL_BYTES} from '../../public/voice/model-pack.mjs';
import assert from 'node:assert/strict';
const root=new URL('../../public/voice/',import.meta.url);
const cfg=JSON.parse(await readFile(new URL('assets/model.json',root),'utf8'));
const d=new Dizione(await readFile(new URL('assets/dizione/data/lexicon.tsv',root),'utf8'),JSON.parse(await readFile(new URL('assets/dizione/data/open_table.json',root),'utf8')));
const phones=makeTokenizer(symbols)(d.pieces('Senhor, guia meu coração e ensina-me a amar. Amém.'));
assert.ok(phones.ids.length>10&&phones.ids.every(Number.isInteger));
assert.deepEqual(cfg.voices,['F_s4','M_sm4']);
const raw=await readFile(new URL('assets/model.onnx',root));
const packed=await readFile(new URL('assets/model.onnx.s4.gz',root));
assert.equal(raw.length,MODEL_BYTES);assert.equal(packed.length,PACK_BYTES);
const t0=performance.now();
const restored=await unpackModel(new Response(packed));
assert.deepEqual(Buffer.from(restored),raw);
assert.equal(createHash('sha256').update(restored).digest('hex'),'0ac1ffc83e508973513182ed79d4626556e35bcffcccd99ee066dde6d2c77e5b');
console.log('Identical original ONNX, unpacked in',Math.round(performance.now()-t0),'ms; packed size',packed.length);
await assert.rejects(()=>unpackModel(new Response(packed.subarray(0,packed.length-1000))));
for(const mode of ['cpu','jsep']){
 const ort=mode==='cpu'?await import('../../public/voice/ort/ort.wasm.min.mjs'):await import('../../public/voice/ort/ort.webgpu.min.mjs');
 const binary=await readFile(new URL(mode==='cpu'?'ort/ort-wasm-simd-threaded.wasm':'ort/ort-wasm-simd-threaded.jsep.wasm',root));
 ort.env.wasm.wasmPaths=new URL('ort/',root).href;ort.env.wasm.wasmBinary=new Uint8Array(binary);ort.env.wasm.numThreads=1;
 const started=performance.now();
 const session=await ort.InferenceSession.create(restored,{executionProviders:['wasm']});
 ort.env.wasm.wasmBinary=undefined;
 console.log(mode,'WASM bytes',binary.length,'session loaded in',Math.round(performance.now()-started),'ms');
 for(let voice=0;voice<2;voice++){
  const integers=values=>new ort.Tensor('int64',BigInt64Array.from(values.map(BigInt)),[1,values.length]);
  const scalar=x=>new ort.Tensor('float32',Float32Array.of(x),[1]);
  const input={tokens:integers(phones.ids),stress:integers(phones.stress),voice:new ort.Tensor('int64',BigInt64Array.of(BigInt(voice)),[1]),speed:scalar(.92),pitch_shift:scalar(0),pitch_range:scalar(1)};
  const start=performance.now();const output=await session.run(input),audio=await output.audio.getData();let sum=0,max=0;
  for(const x of audio){sum+=x*x;max=Math.max(max,Math.abs(x));}
  assert.ok(audio.length>cfg.sample_rate&&Number.isFinite(sum)&&sum>0);
  assert.equal(audio.length,voice===0?118016:114432);
  console.log(mode,cfg.voices[voice],(audio.length/cfg.sample_rate).toFixed(2)+' s','RMS',(Math.sqrt(sum/audio.length)).toFixed(3),'peak',max.toFixed(3),'inference',Math.round(performance.now()-start)+'ms');
  for(const x of [...Object.values(input),...Object.values(output)])x.dispose();
 }
 await session.release();
}
