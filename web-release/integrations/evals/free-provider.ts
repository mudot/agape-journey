import {makePrompt,validateDraft,schema,allPassages} from "../../lib/spiritual/engine";
import {planPrompt,planSchema,resolveAnchors,expandContext} from "../../lib/spiritual/retrieval";
import {semanticSearch} from "../../lib/spiritual/semantic";
const gateway=(process.env.LOCAL_LITELLM_URL||"http://127.0.0.1:4000").replace(/\/$/,"");
const key=process.env.LITELLM_MASTER_KEY||"";
async function model(prompt:{instructions:string;input:string},format:object,max_tokens:number){
 if(!/^http:\/\/(127\.0\.0\.1|localhost|litellm):4000$/.test(gateway)||!key)throw Error("Use only the local gateway.");
 const r=await fetch(gateway+"/v1/chat/completions",{method:"POST",redirect:"error",signal:AbortSignal.timeout(320000),headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},body:JSON.stringify({model:"journey-private",messages:[{role:"system",content:prompt.instructions+"\nJSON: "+JSON.stringify(format)+"\n/no_think"},{role:"user",content:prompt.input}],response_format:{type:"json_object"},max_tokens,temperature:0.8})});
 if(!r.ok)throw Error("Local generator unavailable");
 const x=await r.json() as {choices?:{message?:{content?:string}}[]};
 return JSON.parse((x.choices?.[0]?.message?.content||"").replace(/^<think>[\s\S]*?<\/think>/,"").replace(/^```(?:json)?\s*|\s*```$/g,"").trim());
}
async function main(){
 const relato=process.argv[2]||"";
 if(!relato||relato.length>4000)throw Error("Synthetic fixture required");
 const plan=await model(planPrompt(relato),planSchema,850);
 const anchors=resolveAnchors([...resolveAnchors(plan.anchors).slice(0,5),...semanticSearch(String(plan.searchQuery||relato),4),...semanticSearch(relato,4)]).slice(0,8);
 const ranked=expandContext(anchors),passages=ranked.length?ranked:allPassages;
 const raw=await model(makePrompt(relato,passages),schema,1800);
 const devotional=validateDraft(raw,passages);
 console.log(JSON.stringify(devotional?{status:"ok",devotional}:{status:"invalid_response"}));
}
main().catch(()=>{console.log(JSON.stringify({status:"local_service"}));});
