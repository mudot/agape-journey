// Public search trends, mapped locally to general Christian reflection themes.
// No user content or account data is submitted to Google.
const source="https://trends.google.com/trending/rss?geo=BR";
const mapping=[
 {terms:/natal|ano novo|réveillon|reveillon|festa|família|familia|feriado|ceia/i,topic:"Gratidão e comunhão",reason:"Celebrações e vida em família"},
 {terms:/chuva|enchente|temporal|incêndio|incendio|seca|calor|frio|tempestade|clima|desastre/i,topic:"Esperança e solidariedade",reason:"Cuidado com o próximo"},
 {terms:/economia|emprego|inflação|inflacao|salário|salario|trabalho|concurso|desemprego|preços|precos/i,topic:"Sabedoria e confiança em Deus",reason:"Desafios do cotidiano"},
 {terms:/saúde|saude|hospital|doença|doenca|vacina|cuidado|bem-estar/i,topic:"Fé e cuidado com a vida",reason:"Cuidado e acolhimento"},
 {terms:/esporte|futebol|campeonato|copa|jogo|olimpíada|olimpiada|seleção|selecao/i,topic:"Perseverança e humildade",reason:"Esforço e respeito"},
 {terms:/educação|educacao|escola|enem|vestibular|estudo|universidade/i,topic:"Sabedoria e aprendizado",reason:"Educação e crescimento"},
 {terms:/paz|guerra|conflito|violência|violencia|refugiado/i,topic:"Oração pela paz",reason:"Paz e reconciliação"},
 {terms:/tecnologia|inteligência artificial|inteligencia artificial|internet|inovação|inovacao/i,topic:"Discernimento e responsabilidade",reason:"Mudanças na sociedade"},
 {terms:/volunt|doação|doacao|solidariedade|caridade/i,topic:"Amor ao próximo",reason:"Solidariedade"}
];
let cached:{at:number;data:unknown}|null=null;
export async function GET(){
 if(cached&&Date.now()-cached.at<900000)return Response.json(cached.data,{headers:{"Cache-Control":"public,max-age=300"}});
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),6000);
 try{
  const res=await fetch(source,{signal:ctl.signal,headers:{Accept:"application/rss+xml, application/xml, text/xml"}});
  if(!res.ok)throw Error("feed");
  const xml=await res.text();if(xml.length>2000000||!xml.includes("<rss"))throw Error("bad_feed");
  const items=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,40);
  const topics=new Map<string,{topic:string;reason:string;count:number}>();
  for(const [,item] of items){
   // Search titles + news titles, only emit broad themes, not original headlines.
   const labels=[...item.matchAll(/<(?:title|ht:news_item_title)>([\s\S]*?)<\/(?:title|ht:news_item_title)>/gi)].map(x=>x[1].replace(/<!\[CDATA\[|\]\]>/g,"").replace(/<[^>]+>/g," ")).join(" ");
   for(const m of mapping)if(m.terms.test(labels)){const prior=topics.get(m.topic);topics.set(m.topic,{topic:m.topic,reason:m.reason,count:(prior?.count||0)+1});}
  }
  const suggestions=[...topics.values()].sort((a,b)=>b.count-a.count).slice(0,4).map(({topic,reason})=>({topic,reason}));
  const data={status:suggestions.length?"ok":"no_matches",suggestions,updatedAt:new Date().toISOString(),source:"Google Trends Brasil",sourceUrl:"https://trends.google.com/trending?geo=BR"};
  cached={at:Date.now(),data};return Response.json(data,{headers:{"Cache-Control":"public,max-age=300"}});
 }catch{return Response.json({status:"unavailable",suggestions:[]},{headers:{"Cache-Control":"public,max-age=60"}});}finally{clearTimeout(timer);}
}
