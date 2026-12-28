// Public-domain Almeida Revista e Corrigida (1911), bundled chapters and Bible API fallback.
// See https://bible-api.com/ — public endpoint, CORS supported.
(function(){
  "use strict";
  const names={"genesis":"Genesis","exodo":"Exodus","levitico":"Leviticus","numeros":"Numbers","deuteronomio":"Deuteronomy","josue":"Joshua","juizes":"Judges","rute":"Ruth","1 samuel":"1 Samuel","2 samuel":"2 Samuel","1 reis":"1 Kings","2 reis":"2 Kings","1 cronicas":"1 Chronicles","2 cronicas":"2 Chronicles","esdras":"Ezra","neemias":"Nehemiah","ester":"Esther","jo":"Job","salmos":"Psalms","proverbios":"Proverbs","eclesiastes":"Ecclesiastes","canticos":"Song of Solomon","isaias":"Isaiah","jeremias":"Jeremiah","lamentacoes":"Lamentations","ezequiel":"Ezekiel","daniel":"Daniel","oseias":"Hosea","joel":"Joel","amos":"Amos","obadias":"Obadiah","jonas":"Jonah","miqueias":"Micah","naum":"Nahum","habacuque":"Habakkuk","sofonias":"Zephaniah","ageu":"Haggai","zacarias":"Zechariah","malaquias":"Malachi","mateus":"Matthew","marcos":"Mark","lucas":"Luke","joao":"John","atos":"Acts","romanos":"Romans","1 corintios":"1 Corinthians","2 corintios":"2 Corinthians","galatas":"Galatians","efesios":"Ephesians","filipenses":"Philippians","colossenses":"Colossians","1 tessalonicenses":"1 Thessalonians","2 tessalonicenses":"2 Thessalonians","1 timoteo":"1 Timothy","2 timoteo":"2 Timothy","tito":"Titus","filemom":"Philemon","hebreus":"Hebrews","tiago":"James","1 pedro":"1 Peter","2 pedro":"2 Peter","1 joao":"1 John","2 joao":"2 John","3 joao":"3 John","judas":"Jude","apocalipse":"Revelation","salmo":"Psalms","cantares":"Song of Solomon","cantico dos canticos":"Song of Solomon","canticos dos canticos":"Song of Solomon","atos dos apostolos":"Acts","filemon":"Philemon"};
  const blivreBooks={"genesis":"Gen","exodo":"Exod","levitico":"Lev","numeros":"Num","deuteronomio":"Deut","josue":"Josh","juizes":"Judg","rute":"Ruth","1 samuel":"1Sam","2 samuel":"2Sam","1 reis":"1Kgs","2 reis":"2Kgs","1 cronicas":"1Chr","2 cronicas":"2Chr","esdras":"Ezra","neemias":"Neh","ester":"Esth","jo":"Job","salmos":"Ps","proverbios":"Prov","eclesiastes":"Eccl","canticos":"Song","isaias":"Isa","jeremias":"Jer","lamentacoes":"Lam","ezequiel":"Ezek","daniel":"Dan","oseias":"Hos","joel":"Joel","amos":"Amos","obadias":"Obad","jonas":"Jonah","miqueias":"Mic","naum":"Nah","habacuque":"Hab","sofonias":"Zeph","ageu":"Hag","zacarias":"Zech","malaquias":"Mal","mateus":"Matt","marcos":"Mark","lucas":"Luke","joao":"John","atos":"Acts","romanos":"Rom","1 corintios":"1Cor","2 corintios":"2Cor","galatas":"Gal","efesios":"Eph","filipenses":"Phil","colossenses":"Col","1 tessalonicenses":"1Thess","2 tessalonicenses":"2Thess","1 timoteo":"1Tim","2 timoteo":"2Tim","tito":"Titus","filemom":"Phlm","hebreus":"Heb","tiago":"Jas","1 pedro":"1Pet","2 pedro":"2Pet","1 joao":"1John","2 joao":"2John","3 joao":"3John","judas":"Jude","apocalipse":"Rev","salmo":"Ps","cantares":"Song","cantico dos canticos":"Song","canticos dos canticos":"Song","atos dos apostolos":"Acts","filemon":"Phlm"};
  const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  const ntbBooks={"genesis":"GEN","exodo":"EXO","levitico":"LEV","numeros":"NUM","deuteronomio":"DEU","josue":"JOS","juizes":"JDG","rute":"RUT","1 samuel":"1SA","2 samuel":"2SA","1 reis":"1KI","2 reis":"2KI","1 cronicas":"1CH","2 cronicas":"2CH","esdras":"EZR","neemias":"NEH","ester":"EST","jo":"JOB","salmos":"PSA","proverbios":"PRO","eclesiastes":"ECC","canticos":"SNG","isaias":"ISA","jeremias":"JER","lamentacoes":"LAM","ezequiel":"EZK","daniel":"DAN","oseias":"HOS","joel":"JOL","amos":"AMO","obadias":"OBA","jonas":"JON","miqueias":"MIC","naum":"NAM","habacuque":"HAB","sofonias":"ZEP","ageu":"HAG","zacarias":"ZEC","malaquias":"MAL","mateus":"MAT","marcos":"MRK","lucas":"LUK","joao":"JHN","atos":"ACT","romanos":"ROM","1 corintios":"1CO","2 corintios":"2CO","galatas":"GAL","efesios":"EPH","filipenses":"PHP","colossenses":"COL","1 tessalonicenses":"1TH","2 tessalonicenses":"2TH","1 timoteo":"1TI","2 timoteo":"2TI","tito":"TIT","filemom":"PHM","hebreus":"HEB","tiago":"JAS","1 pedro":"1PE","2 pedro":"2PE","1 joao":"1JN","2 joao":"2JN","3 joao":"3JN","judas":"JUD","apocalipse":"REV","salmo":"PSA","cantares":"SNG","cantico dos canticos":"SNG","canticos dos canticos":"SNG","atos dos apostolos":"ACT","filemon":"PHM"};
  const credit="Bíblia Sagrada, Nova Tradução BibliaTodo (NTB-BR). Publicada por BibliaTodo Bible Society, selo editorial da BibliaTodo LLC.";
  const labels={arc1911:"Almeida 1911",ntbbr:"NTB-BR",blivre:"Bíblia Livre (BLIVRE)"};
  const cache=new Map(),ntbCache=new Map(),blivreCache=new Map();
  function parse(ref,version="arc1911"){
    const m=String(ref||"").match(/^(.+?)\s+(\d+):(\d+)(?:-(\d+))?$/);
    if(!m)return null;
    const name=(version==="ntbbr"?ntbBooks:version==="blivre"?blivreBooks:names)[normalize(m[1])],chapter=Number(m[2]),start=Number(m[3]),end=Number(m[4]||m[3]);
    if(!name||chapter<1||start<1||end<start||end-start>50)return null;
    return {name,chapter,start,end,query:name+" "+chapter+":"+start+(start===end?"":"-"+end)};
  }
  async function requestNTB(ref){
    const p=parse(ref,"ntbbr");if(!p)throw Error("Referência não suportada");
    if(!ntbCache.has(p.name)){
      const task=fetch("/bible/ntb-br/"+p.name+".json").then(r=>{if(!r.ok)throw Error("Texto indisponível");return r.json()});
      ntbCache.set(p.name,task);task.catch(()=>ntbCache.delete(p.name));
    }
    const book=await ntbCache.get(p.name);
    if(book.codigo!==p.name)throw Error("Livro não confirmado");
    const chapter=book.capitulos.find(c=>c.numero===p.chapter);
    const verses=chapter?.versiculos.filter(v=>v.numero>=p.start&&v.numero<=p.end).map(v=>({verse:v.numero,chapter:p.chapter,text:v.texto}))||[];
    if(verses.length!==p.end-p.start+1||verses.some((v,i)=>v.verse!==p.start+i||typeof v.text!=="string"||!v.text.trim()))throw Error("Passagem incompleta");
    return {translation:"Nova Tradução BibliaTodo (NTB-BR)",version:"ntbbr",ref,verses};
  }
  async function requestBLivre(ref){
    const p=parse(ref,"blivre");if(!p)throw Error("Referência não suportada");
    if(!blivreCache.has(p.name)){
      const task=fetch("/bible/almeida-livre/"+p.name+".json").then(r=>{if(!r.ok)throw Error("Texto indisponível");return r.json()});
      blivreCache.set(p.name,task);task.catch(()=>blivreCache.delete(p.name));
    }
    const book=await blivreCache.get(p.name);
    if(book.book!==p.name||book.version!=="almeida-livre")throw Error("Livro ou edição não confirmada");
    const chapter=book.chapters.find(c=>c.chapter===p.chapter);
    const verses=chapter?.verses.filter(v=>v.number>=p.start&&v.number<=p.end).map(v=>({verse:v.number,chapter:p.chapter,text:v.text}))||[];
    if(verses.length!==p.end-p.start+1||verses.some((v,i)=>v.verse!==p.start+i||typeof v.text!=="string"||!v.text.trim()))throw Error("Passagem incompleta");
    return {translation:labels.blivre,version:"blivre",ref,verses};
  }
  async function request(ref,version="arc1911"){
    if(version==="ntbbr")return requestNTB(ref);
    if(version==="blivre")return requestBLivre(ref);
    const parsed=parse(ref);
    if(!parsed)throw Error("Referência não suportada");
    const localKey=String(ref).split(":")[0];
    const chapter=window.SELA_BIBLE_LOCAL?.[localKey];
    if(chapter){
      const verses=Array.from({length:parsed.end-parsed.start+1},(_,i)=>{
        const verse=parsed.start+i;
        return {verse,chapter:parsed.chapter,text:chapter[verse]};
      });
      if(verses.every(v=>typeof v.text==="string"&&v.text.trim()))return {translation:"Almeida Revista e Corrigida (1911)",version:"arc1911",ref,verses};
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
        return {translation:"Almeida Revista e Corrigida (1911)",version:"arc1911",ref,verses};
      }finally{clearTimeout(timer);}
    })();
    if(cache.size>=75)cache.delete(cache.keys().next().value);
    cache.set(parsed.query,task);
    try{return await task;}catch(error){cache.delete(parsed.query);throw error;}
  }
  function extractBase(studyRef,baseRef,passage){
    const st=parse(studyRef,passage.version),base=parse(baseRef,passage.version);
    if(!st||!base||st.name!==base.name||st.chapter!==base.chapter||base.start<st.start||base.end>st.end)return null;
    return passage.verses.filter(v=>v.verse>=base.start&&v.verse<=base.end).map(v=>v.text).join(" ");
  }
  window.SELA_BIBLE={parse,request,extractBase,labels,credit};
})();
