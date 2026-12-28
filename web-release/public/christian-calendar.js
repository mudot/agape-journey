(function(){
 const date=(y,m,d)=>new Date(y,m-1,d,12);
 const shift=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,12);
 const code=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 function easter(y){
  // Gregorian Meeus/Jones/Butcher computus.
  const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;
  return date(y,Math.floor(n/31),n%31+1);
 }
 function year(y){
  const p=easter(y),advent=date(y,11,27),a=shift(advent,(7-advent.getDay())%7);
  return [
   [date(y,1,6),"Epifania","Epifania","Manifestação de Cristo",6,1],
   [shift(p,-46),"Quarta-feira de Cinzas","Quarta-feira de Cinzas","Início da Quaresma",0,7],
   [shift(p,-7),"Domingo de Ramos","Domingo de Ramos","Início da Semana Santa",2,0],
   [shift(p,-3),"Quinta-feira Santa","Quinta-feira Santa","Ceia e serviço",0,0],
   [shift(p,-2),"Sexta-feira Santa","Sexta-feira Santa","Paixão de Cristo",1,0],
   [p,"Páscoa","Ressurreição","Esperança da ressurreição",0,7],
   [shift(p,39),"Ascensão","Ascensão","Ascensão de Cristo",2,1],
   [shift(p,49),"Pentecostes","Espírito Santo","Vinda do Espírito Santo",4,3],
   [shift(p,60),"Corpus Christi","Corpus Christi","Tradição católica",3,1],
   [date(y,10,31),"Reforma Protestante","Reforma Protestante","Memória da Reforma",5,1],
   [date(y,11,1),"Todos os Santos","Todos os Santos","Tradições cristãs",2,1],
   [a,"Advento","Advento","Preparação para o Natal",3,21],
   [date(y,12,25),"Natal","Natal","Celebração do nascimento de Cristo",7,12]
  ].map(([day,name,topic,description,before,after])=>({date:day,day:code(day),name,topic,description,before,after})).sort((a,b)=>a.date-b.date);
 }
 function get(now=new Date()){
  const today=date(now.getFullYear(),now.getMonth()+1,now.getDate()),all=[...year(today.getFullYear()-1),...year(today.getFullYear()),...year(today.getFullYear()+1)];
  const relevant=all.filter(x=>today>=shift(x.date,-x.before)&&today<=shift(x.date,x.after)).sort((a,b)=>Math.abs(a.date-today)-Math.abs(b.date-today));
  return {current:relevant[0]||null,upcoming:all.filter(x=>x.date>=today).slice(0,8),year:year(today.getFullYear())};
 }
 const seasons={
  ordinary:"Tempo comum",advent:"Advento",christmas:"Natal",epiphany:"Epifania",lent:"Quaresma","holy-week":"Semana Santa",easter:"Páscoa",ascension:"Ascensão",pentecost:"Pentecostes","corpus-christi":"Corpus Christi",reformation:"Reforma Protestante","all-saints":"Todos os Santos"
 };
 function season(now=new Date()){
  const y=now.getFullYear(),today=date(y,now.getMonth()+1,now.getDate()),p=easter(y);
  const adventStart=date(y,11,27),advent=shift(adventStart,(7-adventStart.getDay())%7);
  const eq=d=>code(d)===code(today);
  let id="ordinary";
  // Western Christian calendar: specific celebrations take precedence over longer periods.
  if(eq(date(y,1,6)))id="epiphany";
  else if(eq(shift(p,60)))id="corpus-christi";
  else if(eq(shift(p,49)))id="pentecost";
  else if(eq(shift(p,39)))id="ascension";
  else if(eq(date(y,10,31)))id="reformation";
  else if(eq(date(y,11,1)))id="all-saints";
  else if(today>=date(y,12,25)||today<=date(y,1,5))id="christmas";
  else if(today>=advent&&today<date(y,12,25))id="advent";
  else if(today>=shift(p,-7)&&today<p)id="holy-week";
  else if(today>=shift(p,-46)&&today<shift(p,-7))id="lent";
  else if(today>=p&&today<shift(p,49))id="easter";
  return {id,label:seasons[id]};
 }
 window.AGAPE_CALENDAR={get,year,easter,code,season,seasons};
})();
