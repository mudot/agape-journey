// 52 weekly themes × 7 independent reading exercises, plus a closing day.
(function(){
  const weeks=["Fé","Oração","Graça","Esperança","Amor ao próximo","Gratidão","Confiança","Sabedoria","Paz","Perdão","Humildade","Coragem","Perseverança","Alegria","Serviço","Generosidade","Paciência","Misericórdia","Justiça","Verdade","Compaixão","Família","Amizade","Comunidade","Propósito","Descanso","Silêncio","Escuta","Discernimento","Renovação","Liberdade","Fidelidade","Mansidão","Domínio próprio","Bondade","Santidade","Caridade","Arrependimento","Consolação","Providência","Espírito Santo","Jesus","Maria","Evangelho","Cruz","Ressurreição","Recomeço","Liderança servidora","Reconciliação","Cuidado da criação","Missão","Vida com Deus"];
  const angles=["Compreender a Palavra","Reconhecer a presença de Deus","Examinar o coração","Aprender com as Escrituras","Praticar no cotidiano","Orar com intenção","Retomar o aprendizado"];
  function info(day){
    if(!Number.isInteger(day)||day<1||day>365)return null;
    if(day===365)return {day,title:"Encerrar e recomeçar",week:53,theme:"Gratidão pelo caminho percorrido"};
    const w=Math.floor((day-1)/7),a=(day-1)%7;
    return {day,title:weeks[w]+" · "+angles[a],week:w+1,theme:weeks[w]};
  }
  function topic(day,plan){const i=info(day);return i.title+(plan?" · Jornada: "+plan:"");}
  const months=[31,28,31,30,31,30,31,31,30,31,30,31];
  const ranges=months.map((length,index)=>({index,start:months.slice(0,index).reduce((a,b)=>a+b,0)+1,end:months.slice(0,index+1).reduce((a,b)=>a+b,0)}));
  window.SELA_JOURNEY={info,topic,ranges};
})();
