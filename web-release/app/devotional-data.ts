const validText=(v:unknown,max:number)=>typeof v==="string"&&v.length<=max;
const nonempty=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=max;
const validId=(v:unknown):v is string=>nonempty(v,180)&&!/[\u0000-\u001f]/.test(v);
const parse=(s:unknown)=>{try{return typeof s==="string"?JSON.parse(s):null;}catch{return null;}};
const dateString=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const dayNumber=(v:unknown):v is number=>Number.isInteger(v)&&Number(v)>=1&&Number(v)<=365;

export function sanitise(d:unknown){
  if(!d||typeof d!=="object"||Array.isArray(d))return null;
  const x=d as Record<string,unknown>;
  if(!validId(x.id)||!nonempty(x.topic,180)||!nonempty(x.title,200)||!nonempty(x.theme,100)||!nonempty(x.ref,100)||!nonempty(x.verse,1500)||!nonempty(x.study,100)||!nonempty(x.context,3000)||!Array.isArray(x.paragraphs)||x.paragraphs.length<1||x.paragraphs.length>8||!x.paragraphs.every(p=>nonempty(p,3000)))return null;
  const extra=Array.isArray(x.extra)?x.extra.slice(0,4).filter(e=>e&&nonempty(e.ref,100)&&nonempty(e.context,3000)).map(e=>({ref:e.ref,context:e.context})):[];
  return {id:x.id,topic:x.topic,title:x.title,theme:x.theme,ref:x.ref,verse:x.verse,study:x.study,context:x.context,paragraphs:x.paragraphs,extra,video:null,source:x.source==="ai"?"ai":x.source==="study"?"study":x.source==="editorial"?"editorial":"local",provider:["gemini","openai","litellm","local"].includes(String(x.provider))?String(x.provider):undefined,sourceTranslation:x.sourceTranslation==="blivre"?"blivre":x.sourceTranslation==="ntbbr"?"ntbbr":x.sourceTranslation==="arc1911"?"arc1911":undefined,retrieval:["dense-graph","hybrid-graph","local-semantic-graph","model-graph","verified-fallback"].includes(String(x.retrieval))?String(x.retrieval):undefined,fallback:x.fallback===true,created:typeof x.created==="string"&&Number.isFinite(Date.parse(x.created))?new Date(x.created).toISOString():new Date().toISOString()};
}
