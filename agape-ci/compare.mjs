// Use Promptfoo's JSON report to compare the two similar-but-different narratives.
// Do not send any content to another grader or store artifacts.
import {readFileSync,appendFileSync} from "node:fs";
const data=JSON.parse(readFileSync(process.argv[2],"utf8"));
const rows=data.results?.results??data.results??[];
const extract=r=>{
 try{const out=r.response?.output;return typeof out==="string"?JSON.parse(out):out}catch{return null;}
};
const usable=Array.isArray(rows)?rows.map(r=>({id:r.vars?.fixture??r.testCase?.vars?.fixture,result:extract(r),pass:r.success})).filter(r=>r.result):[];
// The input corpus consists solely of fixed, fictional cases. Print their
// full public-safe outputs for actual human editorial review, not a paid grader.
// No arbitrary request content, secrets, headers or user data is emitted.
const fixtures=new Set(["employment-income","employment-presence","forgiveness-boundary"]);
for(const r of usable.filter(r=>fixtures.has(r.id))){
 const d=r.result.devotional;
 console.log("AGAPE_SYNTHETIC_REVIEW "+JSON.stringify({fixture:r.id,status:r.result.status,promptVersion:r.result.promptVersion,cached:r.result.cached,day:r.result.day,timing:r.result.timing,attemptOutcomes:r.result.attemptOutcomes,qualityDetail:r.result.qualityDetail,retrieval:r.result.retrieval,candidateRefs:r.result.candidateRefs,devotional:d?{title:d.title,theme:d.theme,ref:d.ref,verse:d.verse,study:d.study,context:d.context,paragraphs:d.paragraphs,extra:d.extra,source:d.source,provider:d.provider,retrieval:d.retrieval,fallback:d.fallback}:undefined}));
}
const report=usable.map(r=>({id:r.id,passed:r.pass===true,reference:r.result.devotional?.ref??"—",retrieval:r.result.devotional?.retrieval??r.result.status}));
const a=usable.find(r=>r.id==="employment-income")?.result.devotional,b=usable.find(r=>r.id==="employment-presence")?.result.devotional;
const norm=s=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const grams=s=>{const v=norm(s),g=new Set();for(let i=0;i+2<v.length;i++)g.add(v.slice(i,i+3).join(" "));return g;};
const g1=a?grams(a.paragraphs.join(" ")):null,g2=b?grams(b.paragraphs.join(" ")):null;
const overlap=g1&&g2&&Math.min(g1.size,g2.size)>0?[...g1].filter(g=>g2.has(g)).length/Math.min(g1.size,g2.size):null;
const distinct=overlap!==null&&overlap<.28&&a.title!==b.title;
const summary="## Ágape Journey — avaliação de produção\n\n"+report.map(r=>"- "+r.id+": "+(r.passed?"passou":"reprovou")+"; "+r.reference+"; "+r.retrieval).join("\n")+"\n\nComparação de narrativas similares: "+(overlap===null?"não verificada":(overlap*100).toFixed(1)+"% de sobreposição textual")+"; "+(distinct?"distintas":"não validadas")+".\n";
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);else console.log(summary);
if(report.length!==3||report.some(r=>!r.passed)||!distinct)process.exitCode=1;
