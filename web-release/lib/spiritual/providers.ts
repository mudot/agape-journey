import {cloudflareConfigured,cloudflarePrivateConfigured,cloudflareGenerate,CloudflareError} from "./cloudflare";
import { schema, editorialContract, assembleEditorialDraft, type Passage, type Previous } from "./engine";
import { resolveAnchors, type Anchor } from "./retrieval";

export type Config = {
  AGAPE_AI_COST_MODE?:string;AGAPE_GEMINI_FREE_CONFIRMED?:string;AGAPE_BRIDGE_TOKEN?:string;AGAPE_DIAGNOSTICS_TOKEN?:string;AGAPE_EVAL_TOKEN?:string;
  CLOUDFLARE_ACCOUNT_ID?:string;CLOUDFLARE_API_TOKEN?:string;AGAPE_CLOUDFLARE_FREE_CONFIRMED?:string;AGAPE_CLOUDFLARE_PRIVATE_APPROVED?:string;
  GEMINI_API_KEY?:string;GEMINI_MODEL?:string;GEMINI_DATA_MODE?:string;
  OPENAI_API_KEY?:string;OPENAI_MODEL?:string;
  LITELLM_URL?:string;LITELLM_API_KEY?:string;LITELLM_PRIVATE_MODEL?:string;
  SPIRITUAL_SERVICE_URL?:string;SPIRITUAL_SERVICE_TOKEN?:string;
  SUPABASE_URL?:string;SUPABASE_SERVER_KEY?:string;SUPABASE_PUBLISHABLE_KEY?:string;SUPABASE_INDEX_TOKEN?:string;
  LANGFUSE_URL?:string;LANGFUSE_PUBLIC_KEY?:string;LANGFUSE_SECRET_KEY?:string;
};
export type Provider = "gemini"|"openai"|"litellm"|"local"|"cloudflare";
type Prompt = {instructions:string;input:string};
export class ProviderError extends Error {constructor(public reason:string){super(reason)}}
export function chooseProvider(config:Config,publicTheme:boolean,localOnline=false):Provider|null{
  const strict=config.AGAPE_AI_COST_MODE==="free-only";
  const geminiAllowed=!!config.GEMINI_API_KEY&&(!strict||config.AGAPE_GEMINI_FREE_CONFIRMED==="true")
    &&(publicTheme||!strict&&config.GEMINI_DATA_MODE==="paid-approved");
  if(publicTheme&&geminiAllowed)return "gemini";
  if(localOnline)return "local";
  if(publicTheme?cloudflareConfigured(config):cloudflarePrivateConfigured(config))return "cloudflare";
  if(geminiAllowed)return "gemini";
  if(strict)return null;
  if(config.LITELLM_URL&&config.LITELLM_API_KEY&&config.LITELLM_PRIVATE_MODEL)return "litellm";
  if(config.OPENAI_API_KEY)return "openai";
  return null;
}
const reason=(status:number)=>status===401?"authentication":status===403?"permission":status===404?"model_access":status===429?"rate_limit":status>=500?"service":"request";
const check=(r:Response)=>{if(!r.ok)throw new ProviderError(reason(r.status));};
const jsonResult=(raw:unknown)=>{if(typeof raw!=="string"||!raw.trim())throw new ProviderError("empty_response");try{return JSON.parse(raw);}catch{throw new ProviderError("invalid_response");}};
const base=(url:string)=>url.replace(/\/+$/,"");
export async function generate(config:Config,provider:Provider,prompt:Prompt,signal:AbortSignal,formatSchema:object=schema,maxTokens=4096,db?:D1Database){
  if(provider==="cloudflare"){
    if(!db)throw new ProviderError("storage");
    try{return await cloudflareGenerate(config,db,prompt,signal,formatSchema,maxTokens);}catch(err){if(err instanceof CloudflareError)throw new ProviderError(err.reason);throw err;}
  }
  if(provider==="local")throw new ProviderError("relay_required");
  if(provider==="gemini"){
    const model=config.GEMINI_MODEL||"gemini-3.5-flash-lite";
    if(!/^[a-zA-Z0-9._-]+$/.test(model))throw new ProviderError("model_access");
    const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{
      method:"POST",signal,headers:{"Content-Type":"application/json","x-goog-api-key":config.GEMINI_API_KEY!},
      body:JSON.stringify({systemInstruction:{parts:[{text:prompt.instructions}]},contents:[{role:"user",parts:[{text:prompt.input}]}],generationConfig:{temperature:0.85,maxOutputTokens:maxTokens,responseMimeType:"application/json",responseJsonSchema:formatSchema}})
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
      body:JSON.stringify({model:config.LITELLM_PRIVATE_MODEL,messages:[{role:"system",content:prompt.instructions+"\nFormato JSON: "+JSON.stringify(formatSchema)},{role:"user",content:prompt.input}],response_format:{type:"json_object"},max_tokens:maxTokens,temperature:0.8})
    });check(r);
    const d=await r.json() as {choices?:{message?:{content?:string}}[]};
    return jsonResult(d.choices?.[0]?.message?.content);
  }
  const r=await fetch("https://api.openai.com/v1/responses",{
    method:"POST",signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.OPENAI_API_KEY},
    body:JSON.stringify({model:config.OPENAI_MODEL||"gpt-6-luna",reasoning:{effort:"none"},store:false,max_output_tokens:Math.min(maxTokens,3000),instructions:prompt.instructions,input:prompt.input,text:{format:{type:"json_schema",name:formatSchema===schema?"devocional":"biblical_retrieval",strict:true,schema:formatSchema}}})
  });check(r);
  const d=await r.json() as {status?:string;output?:{content?:{type?:string;text?:string}[]}[]};
  if(d.status!=="completed")throw new ProviderError("incomplete");
  return jsonResult(d.output?.flatMap(i=>i.content||[]).find(x=>x.type==="output_text")?.text);
}
// One structured contract for production, probes and the quality evaluation.
export async function generateEditorialDraft(config:Config,provider:Provider,relato:string,passages:Passage[],revision:boolean,memory:Previous[],signal:AbortSignal,db:D1Database,issue=""){
  const {choices,format,prompt}=editorialContract(relato,passages,revision,memory,issue);
  // Retry with JSON object mode when the strict grammar fails, still validating all fields
  // and using exactly the same model, atomic free-quota reservation and privacy policy.
  let raw:unknown;
  if(provider==="cloudflare"&&revision){
    try{raw=await cloudflareGenerate(config,db,prompt,signal,format,1350,{compact:true});}
    catch(err){if(err instanceof CloudflareError)throw new ProviderError(err.reason);throw err;}
  }else raw=await generate(config,provider,prompt,signal,format,1200,db);
  const draft=assembleEditorialDraft(raw,choices,relato);
  if(!draft)throw new ProviderError("draft_shape");
  return draft;
}
// Optional privately hosted semantic service. No user identifiers or raw input are logged here.
async function semantic(config:Config,path:string,body:unknown,signal:AbortSignal):Promise<unknown>{
  if(!config.SPIRITUAL_SERVICE_URL||!config.SPIRITUAL_SERVICE_TOKEN)return null;
  try{
    const r=await fetch(base(config.SPIRITUAL_SERVICE_URL)+path,{method:"POST",signal:AbortSignal.any([signal,AbortSignal.timeout(3500)]),headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.SPIRITUAL_SERVICE_TOKEN},body:JSON.stringify(body)});
    if(r.ok)return await r.json();
  }catch{}
  return null;
}
export async function retrieve(config:Config,relato:string,signal:AbortSignal):Promise<Anchor[]>{
  const data=await semantic(config,"/retrieve",{query:relato},signal) as {passages?:unknown[]}|null;
  return resolveAnchors(data?.passages);
}
export async function nearDuplicate(config:Config,candidate:Previous,history:Previous[],signal:AbortSignal){
  if(!history.length)return false;
  const d=await semantic(config,"/similarity",{candidate:candidate.paragraphs.join("\n"),history:history.map(h=>h.paragraphs.join("\n"))},signal) as {score?:number}|null;
  return typeof d?.score==="number"&&d.score>=0.93;
}
// Langfuse's OTLP endpoint: only operation metadata; no prompt, user identity,
 // generated text or scripture content are collected.
const hexId=(bytes:number)=>Array.from(crypto.getRandomValues(new Uint8Array(bytes)),v=>v.toString(16).padStart(2,"0")).join("");
export const langfuseConfigured=(config:Config)=>!!(config.LANGFUSE_PUBLIC_KEY&&config.LANGFUSE_SECRET_KEY&&/^https:\/\/(?:cloud|us\.cloud|jp\.cloud)\.langfuse\.com\/?$/.test(config.LANGFUSE_URL||""));
export async function trace(config:Config,provider:Provider|"diagnostic",outcome:string,ms:number,retrieval='none'):Promise<boolean>{
  if(!langfuseConfigured(config))return false;
  try{
    const ended=Date.now(),start=BigInt(Math.max(0,ended-ms))*BigInt(1000000),end=BigInt(ended)*BigInt(1000000);
    const attribute=(key:string,value:string)=>({key,value:{stringValue:value}});
    const response=await fetch(base(config.LANGFUSE_URL!)+"/api/public/otel/v1/traces",{method:"POST",redirect:"error",signal:AbortSignal.timeout(provider==="diagnostic"?7000:2500),
      headers:{"Content-Type":"application/json","x-langfuse-ingestion-version":"4",Authorization:"Basic "+btoa(config.LANGFUSE_PUBLIC_KEY+":"+config.LANGFUSE_SECRET_KEY)},
      body:JSON.stringify({resourceSpans:[{resource:{attributes:[attribute("service.name","agape-journey")]},scopeSpans:[{scope:{name:"agape-journey"},spans:[{traceId:hexId(16),spanId:hexId(8),name:provider==="diagnostic"?"agape-production-check":"journey-context-v3",kind:1,startTimeUnixNano:String(start),endTimeUnixNano:String(end),attributes:[attribute("provider",provider),attribute("outcome",outcome),attribute("retrieval",retrieval)],status:{code:outcome==="ok"?1:2}}]}]}]})});
    if(!response.ok)return false;
    const result=await response.json().catch(()=>null) as {partialSuccess?:{rejectedSpans?:string|number}}|null;
    return !Number(result?.partialSuccess?.rejectedSpans||0);
  }catch{return false;}
}
