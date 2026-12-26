import { schema, type Passage, type Previous } from "./engine";

export type Config = {
  GEMINI_API_KEY?:string;GEMINI_MODEL?:string;GEMINI_DATA_MODE?:string;
  OPENAI_API_KEY?:string;OPENAI_MODEL?:string;
  LITELLM_URL?:string;LITELLM_API_KEY?:string;LITELLM_PRIVATE_MODEL?:string;
  SPIRITUAL_SERVICE_URL?:string;SPIRITUAL_SERVICE_TOKEN?:string;
  LANGFUSE_URL?:string;LANGFUSE_PUBLIC_KEY?:string;LANGFUSE_SECRET_KEY?:string;
};
export type Provider = "gemini"|"openai"|"litellm";
type Prompt = {instructions:string;input:string};
export class ProviderError extends Error {constructor(public reason:string){super(reason)}}
export function chooseProvider(config:Config,publicTheme:boolean):Provider|null{
  if(config.GEMINI_API_KEY&&(publicTheme||config.GEMINI_DATA_MODE==="paid-approved"))return "gemini";
  if(config.LITELLM_URL&&config.LITELLM_API_KEY&&config.LITELLM_PRIVATE_MODEL)return "litellm";
  if(config.OPENAI_API_KEY)return "openai";
  return null;
}
const reason=(status:number)=>status===401?"authentication":status===403?"permission":status===404?"model_access":status===429?"rate_limit":status>=500?"service":"request";
const check=(r:Response)=>{if(!r.ok)throw new ProviderError(reason(r.status));};
const jsonResult=(raw:unknown)=>{if(typeof raw!=="string"||!raw.trim())throw new ProviderError("empty_response");try{return JSON.parse(raw);}catch{throw new ProviderError("invalid_response");}};
const base=(url:string)=>url.replace(/\/+$/,"");
export async function generate(config:Config,provider:Provider,prompt:Prompt,signal:AbortSignal){
  if(provider==="gemini"){
    const model=config.GEMINI_MODEL||"gemini-3.5-flash-lite";
    if(!/^[a-zA-Z0-9._-]+$/.test(model))throw new ProviderError("model_access");
    const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{
      method:"POST",signal,headers:{"Content-Type":"application/json","x-goog-api-key":config.GEMINI_API_KEY!},
      body:JSON.stringify({systemInstruction:{parts:[{text:prompt.instructions}]},contents:[{role:"user",parts:[{text:prompt.input}]}],generationConfig:{temperature:0.85,maxOutputTokens:4096,responseMimeType:"application/json",responseJsonSchema:schema}})
    });
    check(r);
    const data=await r.json() as {candidates?:{finishReason?:string;content?:{parts?:{text?:string;thought?:boolean}[]}}[]};
    const c=data.candidates?.[0];
    if(c?.finishReason!=="STOP")throw new ProviderError("incomplete");
    return jsonResult(c.content?.parts?.filter(p=>!p.thought).map(p=>p.text||"").join(""));
  }
  if(provider==="litellm"){
    const r=await fetch(base(config.LITELLM_URL!)+"/v1/chat/completions",{
      method:"POST",signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.LITELLM_API_KEY},
      body:JSON.stringify({model:config.LITELLM_PRIVATE_MODEL,messages:[{role:"system",content:prompt.instructions+"\nFormato JSON: "+JSON.stringify(schema)},{role:"user",content:prompt.input}],response_format:{type:"json_object"},max_tokens:4096,temperature:0.8})
    });check(r);
    const d=await r.json() as {choices?:{message?:{content?:string}}[]};
    return jsonResult(d.choices?.[0]?.message?.content);
  }
  const r=await fetch("https://api.openai.com/v1/responses",{
    method:"POST",signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.OPENAI_API_KEY},
    body:JSON.stringify({model:config.OPENAI_MODEL||"gpt-6-luna",reasoning:{effort:"none"},store:false,max_output_tokens:2600,instructions:prompt.instructions,input:prompt.input,text:{format:{type:"json_schema",name:"devocional",strict:true,schema}}})
  });check(r);
  const d=await r.json() as {status?:string;output?:{content?:{type?:string;text?:string}[]}[]};
  if(d.status!=="completed")throw new ProviderError("incomplete");
  return jsonResult(d.output?.flatMap(i=>i.content||[]).find(x=>x.type==="output_text")?.text);
}
// Optional privately hosted semantic service. No user identifiers or raw input are logged here.
async function semantic(config:Config,path:string,body:unknown,signal:AbortSignal):Promise<unknown>{
  if(!config.SPIRITUAL_SERVICE_URL||!config.SPIRITUAL_SERVICE_TOKEN)return null;
  try{
    const r=await fetch(base(config.SPIRITUAL_SERVICE_URL)+path,{method:"POST",signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.SPIRITUAL_SERVICE_TOKEN},body:JSON.stringify(body)});
    if(r.ok)return await r.json();
  }catch{}
  return null;
}
export async function retrieve(config:Config,relato:string,all:Passage[],signal:AbortSignal){
  const data=await semantic(config,"/retrieve",{query:relato},signal) as {passages?:{chapter:string;start:number;end:number}[]}|null;
  const selected=data?.passages?.flatMap(p=>all.filter(v=>v.chapter===p.chapter&&v.start===p.start&&v.end===p.end))||[];
  return selected.length?selected.slice(0,12):all;
}
export async function nearDuplicate(config:Config,candidate:Previous,history:Previous[],signal:AbortSignal){
  if(!history.length)return false;
  const d=await semantic(config,"/similarity",{candidate:candidate.paragraphs.join("\n"),history:history.map(h=>h.paragraphs.join("\n"))},signal) as {score?:number}|null;
  return typeof d?.score==="number"&&d.score>=0.93;
}
// Metadata only: no prompt, generated text, identity, or Bible content.
export async function trace(config:Config,provider:Provider,outcome:string,ms:number){
  if(!config.LANGFUSE_URL||!config.LANGFUSE_PUBLIC_KEY||!config.LANGFUSE_SECRET_KEY)return;
  try{
    const id=crypto.randomUUID(),timestamp=new Date().toISOString();
    await fetch(base(config.LANGFUSE_URL)+"/api/public/ingestion",{method:"POST",signal:AbortSignal.timeout(1500),
      headers:{"Content-Type":"application/json",Authorization:"Basic "+btoa(config.LANGFUSE_PUBLIC_KEY+":"+config.LANGFUSE_SECRET_KEY)},
      body:JSON.stringify({batch:[{id:crypto.randomUUID(),timestamp,type:"trace-create",body:{id,name:"journey-context-v1",timestamp,metadata:{provider,outcome,durationMs:ms}}}]})});
  }catch{}
}
