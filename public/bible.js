// Public-domain Almeida Revista e Corrigida (1911), bundled chapters and Bible API fallback.
// See https://bible-api.com/ — public endpoint, CORS supported.
(function(){
  "use strict";
  const names={
    "salmos":"Psalms","proverbios":"Proverbs","eclesiastes":"Ecclesiastes","isaias":"Isaiah",
    "mateus":"Matthew","marcos":"Mark","lucas":"Luke","joao":"John","romanos":"Romans",
    "galatas":"Galatians","efesios":"Ephesians","filipenses":"Philippians","colossenses":"Colossians",
    "1 tessalonicenses":"1 Thessalonians","hebreus":"Hebrews","tiago":"James","1 pedro":"1 Peter","1 joao":"1 John"
  };
  const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  const cache=new Map();
  function parse(ref){
    const m=String(ref||"").match(/^(.+?)\s+(\d+):(\d+)(?:-(\d+))?$/);
    if(!m)return null;
    const name=names[normalize(m[1])],chapter=Number(m[2]),start=Number(m[3]),end=Number(m[4]||m[3]);
    if(!name||chapter<1||start<1||end<start||end-start>50)return null;
    return {name,chapter,start,end,query:name+" "+chapter+":"+start+(start===end?"":"-"+end)};
  }
  async function request(ref){
    const parsed=parse(ref);
    if(!parsed)throw Error("Referência não suportada");
    const localKey=String(ref).split(":")[0];
    const chapter=window.SELA_BIBLE_LOCAL?.[localKey];
    if(chapter){
      const verses=Array.from({length:parsed.end-parsed.start+1},(_,i)=>{
        const verse=parsed.start+i;
        return {verse,chapter:parsed.chapter,text:chapter[verse]};
      });
      if(verses.every(v=>typeof v.text==="string"&&v.text.trim()))return {translation:"Almeida Revista e Corrigida (1911)",ref,verses};
    }
    if(cache.has(parsed.query))return cache.get(parsed.query);
    const task=(async()=>{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
      try{
        const response=await fetch("https://bible-api.com/"+encodeURIComponent(parsed.query)+"?translation=arc1911",{
          signal:controller.signal,headers:{Accept:"application/json"}
        });
        if(!response.ok)throw Error("Texto indisponível");
        const json=await response.json();
        // Do not silently substitute an edition, a chapter or a different verse.
        if(json.translation_id!=="arc1911"||!Array.isArray(json.verses))throw Error("Tradução não confirmada");
        const verses=json.verses.filter(v=>Number(v.chapter)===parsed.chapter&&Number(v.verse)>=parsed.start&&Number(v.verse)<=parsed.end&&typeof v.text==="string"&&v.text.trim()).map(v=>({verse:Number(v.verse),chapter:Number(v.chapter),text:v.text.replace(/\s+/g," ").trim()}));
        if(verses.length!==parsed.end-parsed.start+1||verses.some((v,i)=>v.verse!==parsed.start+i))throw Error("Passagem incompleta");
        return {translation:"Almeida Revista e Corrigida (1911)",ref,verses};
      }finally{clearTimeout(timer);}
    })();
    if(cache.size>=75)cache.delete(cache.keys().next().value);
    cache.set(parsed.query,task);
    try{return await task;}catch(error){cache.delete(parsed.query);throw error;}
  }
  function extractBase(studyRef,baseRef,passage){
    const st=parse(studyRef),base=parse(baseRef);
    if(!st||!base||st.name!==base.name||st.chapter!==base.chapter||base.start<st.start||base.end>st.end)return null;
    return passage.verses.filter(v=>v.verse>=base.start&&v.verse<=base.end).map(v=>v.text).join(" ");
  }
  window.SELA_BIBLE={parse,request,extractBase};
})();
