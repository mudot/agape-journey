import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const read=(file)=>JSON.parse(readFileSync(file,"utf8"));
const canon=read("lib/spiritual/canon.json");
const requests=new Map();
let simulateFailure=false;
const window={};
const ctx=vm.createContext({window,AbortController,setTimeout,clearTimeout,fetch:async url=>{
  requests.set(url,(requests.get(url)||0)+1);
  if(simulateFailure){simulateFailure=false;return {ok:false};}
  if(url.startsWith("/bible/"))return {ok:true,json:async()=>read("public"+url)};
  throw Error("External service intentionally offline");
}});
vm.runInContext(readFileSync("public/bible-local.js","utf8"),ctx);
vm.runInContext(readFileSync("public/bible.js","utf8"),ctx);
const bible=window.SELA_BIBLE;
assert.equal(bible.parse("  3 João 1: 13 – 14 ").name,"3JN");
assert.equal(bible.cleanText("Uma palavra \n , outra ."),"Uma palavra, outra.");
let total=0;
for(const book of canon){
 const ntb=read("public/bible/ntb-br/"+book.ntb+".json"),blivre=read("public/bible/almeida-livre/"+book.osis+".json");
 assert.equal(ntb.capitulos.length,book.chapters);
 assert.equal(blivre.chapters.length,book.chapters);
 for(let ch=1;ch<=book.chapters;ch++){
  const prefix=book.name+" "+ch+":";
  for(const [version,verses] of [["ntbbr",ntb.capitulos[ch-1].versiculos],["blivre",blivre.chapters[ch-1].verses]]){
   const end=verses.length;
   const first=await bible.request(prefix+"1",version);
   const last=await bible.request(prefix+end,version);
   assert.equal(first.version,version);
   assert.equal(last.verses[0].verse,end);
   assert(first.verses[0].text&&last.verses[0].text);
   total++;
  }
 }
}
assert.equal(total,2378);
const p=await bible.request("Salmos 47:7-9","ntbbr","blivre");
assert.equal(p.ref,"Salmos 47:7-10");
assert.equal(p.verses.length,4);
assert.equal(bible.extractBase("Salmos 47:7-9","Salmos 47:9",p,"blivre"),p.verses.slice(-2).map(v=>v.text).join(" "));
assert.equal((await bible.request("3 João 1:14","ntbbr","blivre")).ref,"3 João 1:14-15");
assert.equal((await bible.request("3 João 1:15","blivre","ntbbr")).ref,"3 João 1:14");
await assert.rejects(()=>bible.request("3 João 1:99","blivre","ntbbr"));
assert.equal((await bible.request("Salmos 23:1","arc1911")).version,"arc1911");
await assert.rejects(()=>bible.request("Gênesis 1:1","unknown"));
simulateFailure=true;
await assert.rejects(()=>bible.request("Gênesis 1:1","ntbbr"));
assert.equal((await bible.request("Gênesis 1:1")).version,"ntbbr");
assert.equal(bible.extractBase("Salmos 47:7-9","Salmos 47:1",p,"blivre"),null);
console.log("2.378 chapters with exact selected editions; split verse mapping, retry, invalid references and punctuation passed.");
