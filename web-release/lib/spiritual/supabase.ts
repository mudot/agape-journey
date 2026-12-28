import type {Config} from "./providers";
import {isPublicTheme} from "./engine";
import {project} from "./semantic";
import {resolveAnchors,type Anchor} from "./retrieval";
// The optional external free database indexes only public scripture vectors.
// Never send a personal narrative, its embedding, history, or rewritten query.
// Only exact public catalog topics can be queried.
const scoped=(c:Config)=>!!(c.SUPABASE_PUBLISHABLE_KEY&&c.SUPABASE_INDEX_TOKEN&&c.SUPABASE_INDEX_TOKEN.length>=32);
export const pgvectorConfigured=(c:Config)=>!!(c.SUPABASE_URL&&(scoped(c)||c.SUPABASE_SERVER_KEY)&&/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(c.SUPABASE_URL));
export async function publicPgvector(c:Config,topic:string,signal:AbortSignal):Promise<Anchor[]>{
 if(!pgvectorConfigured(c)||!isPublicTheme(topic))return [];
 const vector=project(topic);if(!vector)return [];
 const leastPrivilege=scoped(c),key=leastPrivilege?c.SUPABASE_PUBLISHABLE_KEY!:c.SUPABASE_SERVER_KEY!;
 try{
  const r=await fetch(c.SUPABASE_URL!.replace(/\/$/,"")+"/rest/v1/rpc/agape_match_scripture_v1",{
   method:"POST",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(2000)]),
   headers:{"Content-Type":"application/json",apikey:key,...(key.startsWith("eyJ")?{Authorization:"Bearer "+key}:{}),...(leastPrivilege?{"x-agape-index-token":c.SUPABASE_INDEX_TOKEN!}:{})},
   body:JSON.stringify({query_embedding:Array.from(vector),match_count:8})
  });
  if(!r.ok)return [];
  return resolveAnchors(await r.json());
 }catch{return [];}
}
