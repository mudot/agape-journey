// Catálogo pesquisado em resultados públicos do YouTube. IDs e títulos
// correspondem a vídeos reais; o player usa exclusivamente a incorporação oficial.
(function(){
  const bp="BibleProject – Português";
  const records=[
    ["iDrLfXvAaRM","Fidelidade",bp,"fé confiança confiar fidelidade deus esperança perseverança"],
    ["yt4uHfHfixY","Hebreus",bp,"fé confiança jesus perseverança esperança deus"],
    ["lnDJJedD6z4","O caráter de Deus",bp,"deus caráter fidelidade graça amor compaixão perdão"],
    ["fOPF8khGeII","Salmos",bp,"deus oração louvor gratidão tristeza alegria paz força esperança"],
    ["5PPjtZlOBeE","Estudo do Salmo 23","Pr. Nilton Conegero","deus salmos 23 cuidado pastor confiança força paz"],
    ["ANGNpF6Y3CQ","O nascimento de Jesus: Lucas 1–2",bp,"jesus maria anunciação natal nascimento advento esperança família"],
    ["IYwDnZNQ3co","Maria no Evangelho de Lucas: O Magnificat","Pe. Célio Lopes","maria mãe magnificat humildade oração louvor gratidão natal"],
    ["EOT1Mo_YERM","Marcos",bp,"jesus evangelho serviço propósito coragem cruz ressurreição"],
    ["r-OlaxprZ4M","A ressurreição de Jesus: Lucas 24",bp,"jesus ressurreição páscoa esperança fé coragem luto"],
    ["MJPRcf579UU","Yakhal: Esperança",bp,"esperança perseverança paciência confiança fé natal advento"],
    ["SOe8Rfjxq7A","Amor",bp,"amor perdão bondade amizade família serviço generosidade"],
    ["v3gniVUrE6Q","Shalom: Paz",bp,"paz ansiedade medo preocupação angústia esperança família perdão"],
    ["JeOGVAxTSCo","Chara: Alegria",bp,"alegria gratidão esperança natal louvor fé contentamento"],
    ["NdQdS5aeGX8","Aprofunde-se no significado da oração do Pai Nosso",bp,"oração pai nosso rezar paz gratidão perdão deus jesus"],
    ["Mgf8zfoy6Jc","Graça",bp,"graça perdão amor gratidão santidade arrependimento deus misericórdia"],
    ["HgQeAMIJZ8Q","Efésios",bp,"perdão amor amizade família santidade humildade serviço dons comunidade"],
    ["OtJkruVf4b0","Filipenses",bp,"humildade alegria paz gratidão propósito serviço paciência generosidade jesus"],
    ["Xt5llOKnvrQ","Justiça",bp,"justiça amor servir serviço propósito humildade solidariedade"],
    ["ZIoa1bub_rA","O livro de Provérbios",bp,"sabedoria decisão propósito família amizade paciência humildade"],
    ["W2zeUOSXMjA","Provérbios: visão geral",bp,"sabedoria escolhas decisão amizade família humildade"],
    ["tf2JOY-VBiU","O livro de Eclesiastes",bp,"sabedoria propósito tempo paciência perseverança desânimo trabalho amizade"],
    ["jkMUhg4pqSk","Tiago",bp,"sabedoria fé perseverança paciência provação humildade serviço"],
    ["UdP2LsHsAyY","Gálatas",bp,"espírito santo santidade fruto amor paciência perseverança serviço"],
    ["ljnuAMhCVBg","O Espírito Santo",bp,"espírito santo presença deus frutos consolador pentecostes santidade"],
    ["ckVR3YJUTXY","1 Pedro",bp,"esperança força perseverança propósito serviço sofrimento santidade paciência"],
    ["25udRufsBzE","Colossenses",bp,"família amor jesus santidade gratidão humildade amizade"],
    ["w5rkwQb3cFM","Romanos 5–16",bp,"esperança paciência fé perseverança serviço família amor graça"],
    ["tAWKUvWe5JI","Isaías 40–66",bp,"força esperança coragem deus confiança perseverança"],
    ["C4ESqtwjqQo","O que é a Bíblia? – Série Como Ler a Bíblia",bp,"biblia estudo palavra leitura orientação geral"],
    ["lDWvkSP2_Ss","O que é a Bíblia? – Parte 1","Sociedade Bíblica do Brasil","biblia palavra estudo leitura orientação geral"]
  ];
  function normalize(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
  const stop=new Set(["o","a","os","as","um","uma","de","da","do","das","dos","e","com","em","para","por","sobre","biblico","biblica","reflexao","estudo","versiculo","palavra"]);
  const tokens=s=>normalize(s).split(" ").filter(w=>w.length>1&&!stop.has(w));
  const catalog=records.map(([id,title,channel,tags])=>({id,title,channel,tags,source:"catalog",platform:"youtube"}));
  function search(topic,themes=[],references=[]){
    const query=tokens(topic), refs=references.map(x=>normalize(x).replace(/\d.+$/,"").trim()).filter(Boolean);
    const t=themes.map(normalize);
    const scored=catalog.map((v,i)=>{
      const tags=" "+normalize(v.tags)+" ";
      const words=new Set(tokens(v.tags+" "+v.title));
      let score=0;
      t.forEach((x,index)=>{if(tags.includes(" "+x+" "))score+=index===0?14:9;});
      query.forEach(w=>{if(words.has(w))score+=6;});
      refs.forEach(ref=>{if((" "+normalize(v.title)+" ").includes(" "+ref+" "))score+=6;});
      return{v,i,score};
    }).sort((a,b)=>b.score-a.score||a.i-b.i);
    // When multiple themes are requested, include at least one result per
    // recognized theme before filling the remaining slots by overall relevance.
    const matched=[];
    for(const theme of t){
      const best=catalog.filter(v=>(" "+normalize(v.tags)+" ").includes(" "+theme+" "))
        .sort((a,b)=>{
          const rank=v=>(normalize(v.tags).startsWith(theme+" ")?20:0)+((" "+normalize(v.title)+" ").includes(" "+theme+" ")?10:0)+(scored.find(x=>x.v.id===v.id)?.score||0)/10;
          return rank(b)-rank(a);
        }).find(v=>!matched.some(x=>x.id===v.id));
      if(best)matched.push(best);
    }
    for(const x of scored.filter(x=>x.score>0)){
      if(matched.length>=6)break;
      if(!matched.some(v=>v.id===x.v.id))matched.push(x.v);
    }
    if(matched.length)return {videos:matched,matched:true};
    return {videos:["C4ESqtwjqQo","lnDJJedD6z4","fOPF8khGeII"].map(id=>catalog.find(v=>v.id===id)),matched:false};
  }
  window.SELA_VIDEO_CATALOG={search,catalog};
})();
