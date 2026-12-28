// Lossless Tiny-Voca ONNX transport format: gzip of 256 KiB blocks arranged in four byte planes.
// Same IEEE-754 weights, graph, and phonemizer as the official SemFence release.
export const MODEL_BYTES=21370200;
export const BLOCK_BYTES=256*1024;
export const PACK_BYTES=17670307;
export function restoreBlock(block, length, output, offset){
  let src=0;
  for(let lane=0;lane<4;lane++){
    for(let i=lane;i<length;i+=4)output[offset+i]=block[src++];
  }
}
export async function unpackModel(response,onProgress=()=>{}){
  if(typeof DecompressionStream!=="function")throw new Error("Gzip streaming unavailable");
  const body=response.body||new Response(await response.arrayBuffer()).body;
  let compressed=0;
  const meter=new TransformStream({transform(chunk,controller){
    compressed+=chunk.byteLength;onProgress(Math.min(1,compressed/PACK_BYTES));controller.enqueue(chunk);
  }});
  const reader=body.pipeThrough(meter).pipeThrough(new DecompressionStream("gzip")).getReader();
  const model=new Uint8Array(MODEL_BYTES),block=new Uint8Array(BLOCK_BYTES);
  let used=0,offset=0;
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      let start=0;
      while(start<value.byteLength){
        if(offset>=MODEL_BYTES)throw new Error("Model package is larger than expected");
        const expected=Math.min(BLOCK_BYTES,MODEL_BYTES-offset);
        const take=Math.min(expected-used,value.byteLength-start);
        block.set(value.subarray(start,start+take),used);start+=take;used+=take;
        if(used===expected){restoreBlock(block,used,model,offset);offset+=used;used=0;}
      }
    }
  }finally{reader.releaseLock();}
  if(offset!==MODEL_BYTES||used!==0)throw new Error("Model package is incomplete");
  onProgress(1);return model;
}
