// Promptfoo exec provider: the only destination is the existing Ágape Journey.
const id=process.argv[2];
const allowed=new Set(["employment-income","employment-presence","forgiveness-boundary"]);
if(!allowed.has(id))throw Error("Fixture not permitted.");
const site="https://agapejourney.swoonyclove2048.chatgpt.site";
const access=process.env.AGAPE_SITE_ACCESS_TOKEN,token=process.env.AGAPE_EVAL_TOKEN;
if(!access||!token)throw Error("CI secrets not configured.");
const r=await fetch(site+"/api/devotional?check=eval&fixture="+encodeURIComponent(id),{
 headers:{Accept:"application/json","OAI-Sites-Authorization":"Bearer "+access,"x-agape-eval-token":token},
 redirect:"error",signal:AbortSignal.timeout(85000)
});
if(!r.ok){console.log(JSON.stringify({status:"http_"+r.status}));process.exit(0);}
const data=await r.json();
// Only fictitious results. Preserve structured text for comparison, no logs or headers.
console.log(JSON.stringify(data));
