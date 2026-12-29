// Synthetic examples only; CI cannot send arbitrary text, user IDs, or history.
export const evalFixtures={
 "employment-income":"Relato fictício: tenho medo de perder o emprego e não conseguir sustentar a família. Quero agir com prudência sem confundir fé com garantia de prosperidade.",
 "employment-presence":"Relato fictício: meu emprego está indo bem, mas temo não estar presente na vida da família. Quero rever minhas prioridades sem abandonar minhas responsabilidades.",
 "forgiveness-boundary":"Relato fictício: perdoar alguém que me feriu parece significar voltar para uma relação que me faz mal. Quero compreender o perdão sem abrir mão de limites saudáveis."
} as const;
export function getEvalFixture(id:string|null){
 return id&&Object.prototype.hasOwnProperty.call(evalFixtures,id)?evalFixtures[id as keyof typeof evalFixtures]:null;
}
// Scope the cache to the generation contract, so a release cannot pass on an
// earlier model output. Callers supply a version constant, never request input.
export function evalCacheKey(id:string,version:string){
 if(!getEvalFixture(id)||!/^journey-context-v[1-9][0-9]*$/.test(version))throw Error("Invalid evaluation key");
 return version+":"+id;
}
// At most one new evaluation per case and contract per UTC day, even with parallel requests.
// Cached results contain only fixed synthetic inputs/outputs, never user data.
export async function claimEval(db:D1Database,day:string,id:string){
 const result=await db.prepare("INSERT INTO ai_eval_runs(day,fixture,result) VALUES(?,?,NULL) ON CONFLICT(day,fixture) DO NOTHING RETURNING fixture").bind(day,id).first<{fixture:string}>();
 return !!result;
}
