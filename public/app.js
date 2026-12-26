(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const storageKey="sela.devocionais.v1";
  const T=window.THEMES;
  const normalize=(s)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const tokens=s=>normalize(s).split(" ").filter(Boolean);
  const bibleLink=ref=>"https://www.biblegateway.com/passage/?search="+encodeURIComponent(ref)+"&version=ARC";
  const titleCase=s=>s.charAt(0).toLocaleUpperCase("pt-BR")+s.slice(1);
  const stop=new Set(["a","o","e","de","da","do","das","dos","com","em","para","por","um","uma","sobre","me","que","no","na","nos","nas","minha","meu","hoje","devocional","biblia","biblico"]);
  function getPreference(key,fallback){try{return localStorage.getItem(key)||fallback;}catch{return fallback;}}
  function setPreference(key,value){try{localStorage.setItem(key,value);return true;}catch{return false;}}
  const preferred=()=>matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
  function updateTheme(value,save=false){
    const theme=value==="dark"?"dark":"light";
    document.documentElement.dataset.theme=theme;
    $("themeToggle").setAttribute("aria-pressed",String(theme==="dark"));
    $("themeToggle").setAttribute("aria-label",theme==="dark"?"Ativar modo claro":"Ativar modo escuro");
    $("themeLabel").textContent=theme==="dark"?"Modo claro":"Modo escuro";
    $("themeToggle").querySelector(".theme-icon").textContent=theme==="dark"?"☀":"☾";
    $("themeColor").setAttribute("content",theme==="dark"?"#141a17":"#f3f5f4");
    if(save)setPreference("sela.theme",theme);
  }
  const storedTheme=getPreference("sela.theme","");
  updateTheme(storedTheme==="light"||storedTheme==="dark"?storedTheme:preferred());
  $("themeToggle").onclick=()=>updateTheme(document.documentElement.dataset.theme==="dark"?"light":"dark",true);
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",()=>{if(!getPreference("sela.theme",""))updateTheme(preferred());});
  const fontScales=[0.9,1,1.12,1.25,1.4];
  let fontIndex=Number(getPreference("sela.fontIndex","1"));
  if(!Number.isInteger(fontIndex)||fontIndex<0||fontIndex>=fontScales.length)fontIndex=1;
  function updateFont(){
    document.documentElement.style.setProperty("--reading-size",(1.125*fontScales[fontIndex])+"rem");
    $("fontValue").textContent=Math.round(fontScales[fontIndex]*100)+"%";
    $("fontDown").disabled=fontIndex===0;$("fontUp").disabled=fontIndex===fontScales.length-1;
    setPreference("sela.fontIndex",String(fontIndex));
  }
  $("fontDown").onclick=()=>{if(fontIndex>0){fontIndex--;updateFont();}};
  $("fontUp").onclick=()=>{if(fontIndex<fontScales.length-1){fontIndex++;updateFont();}};
  updateFont();
  const notesKey="sela.notes.v1";
  let notes={};
  try{const data=JSON.parse(getPreference(notesKey,"{}"));if(data&&typeof data==="object"&&!Array.isArray(data))notes=data;}catch{}
  const getNote=id=>typeof notes[id]==="string"?notes[id]:"";
  function showNote(d){$("noteInput").value=getNote(d.id);$("noteStatus").textContent=getNote(d.id)?"Anotação salva neste dispositivo.":"Salvas apenas neste dispositivo.";}
  $("noteInput").addEventListener("input",()=>{
    const text=$("noteInput").value;
    if(text.trim())notes[current.id]=text.slice(0,4000);else delete notes[current.id];
    $("noteStatus").textContent=setPreference(notesKey,JSON.stringify(notes))?(text.trim()?"Anotação salva neste dispositivo.":"Anotação vazia."):"Não foi possível salvar neste navegador.";
  });
  function findThemes(topic) {
    const n=normalize(topic), words=tokens(topic).filter(w=>!stop.has(w));
    if(!words.length)return [];
    const exact=T.map(th=>({th,i:(" "+n+" ").indexOf(" "+normalize(th.t)+" ")})).filter(x=>x.i>=0).sort((a,b)=>a.i-b.i||b.th.t.length-a.th.t.length);
    const found=exact.map(x=>x.th);
    const covered=new Set(exact.flatMap(x=>tokens(x.th.t)));
    for(const w of words.filter(w=>!covered.has(w))){
      const candidates=T.filter(th=>tokens(th.k).includes(w));
      if(candidates.length&&!found.some(th=>candidates.includes(th)))found.push(candidates[0]);
    }
    return found.slice(0,4);
  }
  function generate(topic){
    const clean=topic.trim().replace(/\s+/g," ");
    const found=findThemes(clean);
    let main=found[0],more=found.slice(1),fallback=!main;
    if(!main){
      main={
        title:"Levar o tema à presença de Deus",
        ref:"Salmos 119:105",
        verse:"A tua palavra é lâmpada para os meus pés e luz para o meu caminho.",
        study:"Salmos 119:97-112",
        context:"O salmista celebra a instrução divina como fonte de sabedoria e orientação. Leia os versículos no contexto da meditação sobre a Palavra e considere quais princípios ajudam a pensar no seu tema.",
        p:[`Ao pensar em “${clean}”, comece buscando a direção de Deus com sinceridade. Nem todo assunto tem uma resposta direta em um único versículo; a Palavra oferece princípios que podem iluminar nossas escolhas e a maneira como tratamos as pessoas.`,"Reserve alguns minutos para examinar esse tema: quais atitudes promovem amor, verdade e responsabilidade? Qual parte da situação você pode compreender melhor antes de agir? Leve essas perguntas à oração e busque orientação nas Escrituras."],
        action:`Como você pode aplicar um princípio bíblico ao tema “${clean}” hoje?`
      };
    }
    const isMulti=more.length>0;
    const names=found.map(th=>th.t).join(", ");
    return {
      id:normalize(clean)||clean,
      topic:titleCase(clean),theme:main.t||"Reflexão geral",
      title:fallback?titleCase(clean)+": à luz da Palavra":isMulti?names+": um caminho com Deus":main.title,
      ref:main.ref,verse:main.verse,
      paragraphs:[...main.p,...more.map(th=>`Em relação ao tema “${th.t}”, considere também: ${th.p[0]}`),main.action],
      study:main.study,context:main.context,
      extra:more.map(th=>({ref:th.study,context:th.context})),
      video:main.video||more.find(th=>th.video)?.video||null,
      fallback,
      created:new Date().toISOString()
    };
  }
  function readSaved(){
    try {const raw=JSON.parse(localStorage.getItem(storageKey)||"[]");return Array.isArray(raw)?raw.filter(x=>typeof x.id==="string"&&typeof x.topic==="string"&&typeof x.title==="string"&&Array.isArray(x.paragraphs)&&typeof x.ref==="string"):[];}catch{return [];}
  }
  let saved=readSaved();
  let current=generate("Fé");
  let toastTimer;
  function notify(s){clearTimeout(toastTimer);$("toast").textContent=s;$("toast").hidden=false;toastTimer=setTimeout(()=>$("toast").hidden=true,3500);}
  function textEl(tag,text,className){let e=document.createElement(tag);e.textContent=text;if(className)e.className=className;return e;}
  function updateSave(){
    const isSaved=saved.some(d=>d.id===current.id);
    $("saveBtn").setAttribute("aria-pressed",String(isSaved));$("saveBtn").setAttribute("aria-label",isSaved?"Remover devocional dos salvos":"Salvar devocional");$("heart").textContent=isSaved?"♥":"♡";$("saveText").textContent=isSaved?"Salvo":"Salvar";
    $("savedCount").textContent=saved.length;$("savedCount").hidden=!saved.length;
  }
  function persist(next){try{localStorage.setItem(storageKey,JSON.stringify(next));saved=next;updateSave();return true;}catch{notify("Não foi possível salvar neste navegador.");return false;}}
  function link({href,title,desc,kind,mark}){
    let a=document.createElement("a");a.className="resource-link";a.href=href;a.target="_blank";a.rel="noopener noreferrer";
    let p=textEl("span",mark,"platform "+(kind||""));p.setAttribute("aria-hidden","true");
    let info=document.createElement("span");info.className="link-info";info.append(textEl("span",title,"link-title"),textEl("span",desc,"link-sub"));let ext=textEl("span","↗","ext");ext.setAttribute("aria-hidden","true");
    a.append(p,info,ext);return a;
  }
  let currentVideoResults=[], selectedVideo=null, videoSequence=0, videoAbort=null, apiDisabled=false;
  const liveVideoCache=new Map();
  const validVideo=v=>v && /^[A-Za-z0-9_-]{11}$/.test(v.id) && typeof v.title==="string";
  const videoURL=v=>"https://www.youtube.com/watch?v="+v.id;
  function decodeTitle(s){return String(s).replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">");}
  function closeVideo(){
    $("playerFrame").replaceChildren();
    $("videoPlayer").hidden=true;
    selectedVideo=null;
    document.querySelectorAll(".video-card.selected").forEach(el=>el.classList.remove("selected"));
    document.querySelectorAll(".video-trigger[aria-pressed=true]").forEach(el=>el.setAttribute("aria-pressed","false"));
  }
  function openVideo(v){
    if(!validVideo(v))return;
    closeVideo();
    selectedVideo=v.id;
    const frame=document.createElement("iframe");
    frame.title=decodeTitle(v.title)+" – YouTube";
    frame.src="https://www.youtube-nocookie.com/embed/"+v.id+"?autoplay=1&rel=0";
    frame.allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share";
    frame.setAttribute("allowfullscreen","");
    frame.referrerPolicy="strict-origin-when-cross-origin";
    $("playerTitle").textContent=decodeTitle(v.title);
    $("playerChannel").textContent=v.channel+" · YouTube";
    $("watchPlatform").href=videoURL(v);
    $("playerFrame").replaceChildren(frame);
    $("videoPlayer").hidden=false;
    document.querySelectorAll(".video-card").forEach(el=>{
      const active=el.dataset.videoId===v.id;
      el.classList.toggle("selected",active);
      el.querySelector(".video-trigger").setAttribute("aria-pressed",String(active));
    });
    $("playerTitle").focus({preventScroll:true});
    $("videoPlayer").scrollIntoView({behavior:"smooth",block:"start"});
  }
  function videoCard(v){
    const card=document.createElement("article");card.className="video-card";card.dataset.videoId=v.id;
    card.classList.toggle("selected",v.id===selectedVideo);
    const button=document.createElement("button");button.className="video-trigger";button.type="button";
    button.setAttribute("aria-label","Assistir: "+decodeTitle(v.title));
    button.setAttribute("aria-pressed",String(v.id===selectedVideo));
    const thumb=document.createElement("span");thumb.className="video-thumb";
    const image=document.createElement("img");image.src="https://i.ytimg.com/vi/"+v.id+"/hqdefault.jpg";
    image.alt="";image.loading="lazy";image.decoding="async";image.referrerPolicy="no-referrer";
    image.onerror=()=>{image.hidden=true;thumb.append(textEl("span","Miniatura indisponível","thumb-error"));};
    const play=textEl("span","▶","play-indicator");play.setAttribute("aria-hidden","true");
    const provider=document.createElement("span");provider.className="video-platform";provider.append(textEl("b","▶"),document.createTextNode("YouTube"));
    thumb.append(image,play,provider);
    const info=document.createElement("span");info.className="video-info";
    info.append(textEl("strong",decodeTitle(v.title)),textEl("small",v.channel+(v.source==="live"?" · Pesquisa atualizada":" · Seleção temática")));
    button.append(thumb,info);button.addEventListener("click",()=>openVideo(v));card.append(button);
    return card;
  }
  function putVideos(results){
    const seen=new Set();
    currentVideoResults=results.filter(validVideo).filter(v=>!seen.has(v.id)&&seen.add(v.id)).slice(0,6);
    $("videoList").replaceChildren(...currentVideoResults.map(videoCard));
  }
  function renderVideos(d){
    closeVideo();
    const seq=++videoSequence;
    if(videoAbort)videoAbort.abort();
    const matchedThemes=[...new Set([...findThemes(d.topic).map(t=>t.t),...(d.source==="ai"?[d.theme]:[])])];
    const extras=Array.isArray(d.extra)?d.extra:d.extra?[d.extra]:[];
    const refs=d.fallback?[]:[d.study,...extras.map(ex=>ex.ref)];
    const local=window.SELA_VIDEO_CATALOG.search(d.topic,matchedThemes,refs);
    $("videoTopic").textContent=local.matched?"Vídeos para estudar e refletir sobre "+d.topic+".":"Estudos gerais para complementar o tema "+d.topic+".";
    putVideos(local.videos);
    const localStatus=local.matched?"Seleção de vídeos por tema.":"Estudos gerais: sem correspondência específica no catálogo.";
    $("videoStatus").textContent=localStatus;
    if(apiDisabled){$("videoStatus").textContent=localStatus+" Busca online ainda não configurada.";return;}
    const q=d.topic.trim(), cacheKey=normalize(q);
    const applyLive=(data)=>{
      if(seq!==videoSequence)return;
      if(data.status==="ok"&&Array.isArray(data.videos)&&data.videos.some(validVideo)){
        const playing=selectedVideo?currentVideoResults.find(v=>v.id===selectedVideo):null;
        putVideos([...(playing?[playing]:[]),...data.videos,...local.videos]);
        $("videoTopic").textContent="Resultados da pesquisa sobre "+d.topic+".";
        $("videoStatus").textContent="Pesquisa do YouTube em tempo real • os vídeos são reproduzidos pelo player oficial.";
      }else if(data.status==="not_configured"){
        apiDisabled=true;
        $("videoStatus").textContent=localStatus+" Busca online ainda não configurada.";
      }else if(data.status==="empty"){
        $("videoStatus").textContent="A pesquisa online não retornou vídeos. "+localStatus;
      }else{
        $("videoStatus").textContent="Pesquisa online indisponível agora. "+localStatus;
      }
    };
    const cached=liveVideoCache.get(cacheKey);
    if(cached&&Date.now()-cached.time<600000){applyLive(cached.data);return;}
    videoAbort=new AbortController();
    $("videoStatus").textContent=localStatus+" Verificando pesquisa online…";
    fetch("/api/videos?q="+encodeURIComponent(q),{signal:videoAbort.signal,headers:{Accept:"application/json"}})
      .then(r=>{if(!r.ok)throw Error("search unavailable");return r.json();})
      .then(data=>{
        if(seq!==videoSequence)return;
        if(data.status==="ok"||data.status==="empty"){
          if(liveVideoCache.size>=50)liveVideoCache.delete(liveVideoCache.keys().next().value);
          liveVideoCache.set(cacheKey,{time:Date.now(),data});
        }
        applyLive(data);
      })
      .catch(err=>{if(seq===videoSequence&&err.name!=="AbortError")applyLive({status:"provider_unavailable"});});
  }
  $("closePlayer").addEventListener("click",()=>{
    const prev=selectedVideo;
    closeVideo();
    const card=[...document.querySelectorAll(".video-card")].find(el=>el.dataset.videoId===prev);
    card?.querySelector("button").focus();
  });
  let bibleSequence=0, currentPassage=null, currentBase=null;
  function showVerses(container,passage){
    const rows=passage.verses.map(v=>{
      const p=document.createElement("p");
      p.append(textEl("span",String(v.verse),"verse-num"),document.createTextNode(v.text));
      return p;
    });
    container.replaceChildren(...rows);
  }
  async function loadBible(d){
    const seq=++bibleSequence;
    currentPassage=null;currentBase=null;
    $("passageStatus").textContent="Carregando Almeida 1911…";$("passageText").replaceChildren();$("retryPassage").hidden=true;
    $("verseText").textContent="“"+d.verse+"”";$("verseTranslation").textContent="Paráfrase para reflexão";
    const bible=window.SELA_BIBLE;
    try{
      const passage=await bible.request(d.study);
      if(seq!==bibleSequence)return;
      currentPassage=passage;
      $("passageStatus").textContent="Almeida Revista e Corrigida (1911) · domínio público";
      showVerses($("passageText"),passage);
      const base=bible.extractBase(d.study,d.ref,passage);
      if(base){currentBase=base;$("verseText").textContent="“"+base+"”";$("verseTranslation").textContent="Almeida 1911";}
      else{
        try{const exact=await bible.request(d.ref);if(seq!==bibleSequence)return;currentBase=exact.verses.map(v=>v.text).join(" ");$("verseText").textContent="“"+currentBase+"”";$("verseTranslation").textContent="Almeida 1911";}catch{}
      }
    }catch{
      if(seq!==bibleSequence)return;
      $("passageStatus").textContent="Texto bíblico indisponível no momento.";
      $("passageText").append(textEl("p","Consulte a passagem completa pelo link abaixo."));
      $("retryPassage").hidden=false;
    }
  }
  $("retryPassage").onclick=()=>loadBible(current);
  function extraPassage(ex){
    const box=document.createElement("div");box.className="extra-passage";
    const actions=document.createElement("div");actions.className="extra-actions";
    const a=textEl("a","Consultar passagem","text-link");a.href=bibleLink(ex.ref);a.target="_blank";a.rel="noopener noreferrer";
    const read=textEl("button","Ler aqui","action");read.type="button";read.setAttribute("aria-expanded","false");
    const passageBox=document.createElement("div");passageBox.className="scripture-box";passageBox.hidden=true;
    const status=textEl("div","Almeida 1911","passage-header"),content=document.createElement("div");content.className="verse-list";passageBox.append(status,content);
    read.onclick=async()=>{
      if(!passageBox.hidden){passageBox.hidden=true;read.textContent="Ler aqui";read.setAttribute("aria-expanded","false");return;}
      passageBox.hidden=false;read.textContent="Recolher";read.setAttribute("aria-expanded","true");
      status.textContent="Carregando Almeida 1911…";content.replaceChildren();
      try{const data=await window.SELA_BIBLE.request(ex.ref);if(!box.isConnected)return;status.textContent="Almeida Revista e Corrigida (1911)";showVerses(content,data);}
      catch{if(box.isConnected)status.textContent="Texto indisponível. Use o link de consulta.";}
    };
    actions.append(read,a);
    box.append(textEl("strong",ex.ref),textEl("p",ex.context),passageBox,actions);
    return box;
  }
  function render(d,first=false){
    current=d;
    $("generationSource").textContent=d.source==="ai"?"Reflexão por IA":d.fallback?"Reflexão geral":"Reflexão temática";
    $("topicTag").textContent=d.topic;
    $("devTitle").textContent=d.title;
    $("verseText").textContent="“"+d.verse+"”";
    $("verseRef").textContent=d.ref;$("verseRef").href=bibleLink(d.ref);
    $("devText").replaceChildren(...d.paragraphs.map((p,i)=>textEl("p",p,i===d.paragraphs.length-1?"practice":"")));
    $("studyRef").textContent=d.study;$("studyText").textContent=d.context;$("studyLink").href=bibleLink(d.study);
    const extras=Array.isArray(d.extra)?d.extra:d.extra?[d.extra]:[];
    $("extraStudy").replaceChildren();$("extraStudy").hidden=!extras.length;
    for(const ex of extras)$("extraStudy").append(extraPassage(ex));
    loadBible(d);
    showNote(d);
    $("readTime").textContent=Math.max(1,Math.ceil((d.paragraphs.join(" ").split(/\s+/).length+d.context.split(/\s+/).length+extras.reduce((n,ex)=>n+ex.context.split(/\s+/).length,0))/125))+" min de leitura";
    renderVideos(d);
    $("siteList").replaceChildren(...[
      {href:"https://www.gutenberg.org/ebooks/62383",title:"Almeida 1911",desc:"Edição integral · Project Gutenberg",mark:"A"},
      {href:bibleLink(d.study),title:"Bible Gateway",desc:d.study+" · consulta",mark:"B"},
      {href:"https://www.bibliaonline.com.br/",title:"Bíblia Online",desc:"Consultar Bíblia em português",mark:"▤"},
      {href:"https://bibleproject.com/pt/",title:"BibleProject",desc:"Estudos e materiais bíblicos",mark:"BP"}
    ].map(link));
    $("modeNote").textContent=d.fallback?"Reflexão geral. Confira a passagem e seu contexto.":d.source==="ai"?"Reflexão elaborada por IA. A passagem é consultada separadamente; verifique seu contexto.":"Reflexão autoral baseada na passagem indicada.";
    document.querySelectorAll(".chip").forEach(ch=>ch.classList.toggle("selected",normalize(ch.dataset.topic)===normalize(d.topic)));
    updateSave();
  }
  function switchView(which){
    const library=which==="saved";$("createView").hidden=library;$("savedView").hidden=!library;
    $("navCreate").classList.toggle("active",!library);$("navSaved").classList.toggle("active",library);
    $("navCreate").setAttribute("aria-current",library?"false":"page");$("navSaved").setAttribute("aria-current",library?"page":"false");
    if(library){cancelGeneration();closeVideo();renderSaved();}
    window.scrollTo({top:0,behavior:"auto"});
  }
  function renderSaved(){
    const list=$("savedList");list.replaceChildren();
    const keyword=normalize($("savedSearch").value);
    const matches=saved.filter(d=>!keyword||normalize(d.title+" "+d.topic+" "+d.ref+" "+getNote(d.id)).includes(keyword));
    if(!saved.length){let box=document.createElement("div");box.className="empty";let b=textEl("button","Criar devocional","primary");b.onclick=()=>switchView("create");box.append(textEl("h2","Nenhum devocional salvo"),textEl("p","Salve uma reflexão para encontrá-la novamente neste dispositivo."),b);list.append(box);return;}
    if(!matches.length){let box=document.createElement("div");box.className="empty";const b=textEl("button","Limpar busca","primary");b.onclick=()=>{$("savedSearch").value="";renderSaved();};box.append(textEl("h2","Nenhum resultado"),textEl("p","Tente outra palavra na biblioteca."),b);list.append(box);return;}
    for(const d of matches){
      const card=document.createElement("article");card.className="saved-card";let date;
      try{date=new Intl.DateTimeFormat("pt-BR",{dateStyle:"medium"}).format(new Date(d.created))}catch{date=""}
      const actions=document.createElement("div");actions.className="saved-actions";
      const open=textEl("button","Ler","primary");open.onclick=()=>{switchView("create");$("topic").value=d.topic;render(d);$("result").scrollIntoView({behavior:"smooth"});};
      const del=textEl("button","Remover","action");del.onclick=()=>{if(persist(saved.filter(x=>x.id!==d.id))){renderSaved();notify("Devocional removido.");}};
      actions.append(open,del);card.append(textEl("span",d.topic,"tag"),textEl("h2",d.title),textEl("p",d.ref+(date?" · "+date:"")));if(getNote(d.id))card.append(textEl("p","Anotação: "+getNote(d.id),"saved-note"));card.append(actions);list.append(card);
    }
  }
  let aiReady=false,generationSequence=0,generationAbort=null;
  fetch("/api/devotional",{headers:{Accept:"application/json"}}).then(r=>r.ok?r.json():null).then(data=>aiReady=data?.status==="configured").catch(()=>{});
  function cancelGeneration(){
    generationSequence++;
    generationAbort?.abort();generationAbort=null;
    $("generateButton").disabled=false;$("generateButton").textContent="Gerar devocional";
  }
  async function submit(topic){
    let clean=topic.trim();
    if(!clean||!/[\p{L}]/u.test(clean)){$("inputError").textContent="Digite pelo menos uma palavra para criar seu devocional.";$("inputError").hidden=false;$("topic").focus();return;}
    if(clean.length>120){$("inputError").textContent="Digite até 120 caracteres.";$("inputError").hidden=false;return;}
    $("inputError").hidden=true;$("topic").value=clean;cancelGeneration();
    const seq=generationSequence;
    let devotional=generate(clean);
    if(aiReady){
      $("generateButton").disabled=true;$("generateButton").textContent="Gerando…";
      generationAbort=new AbortController();
      try{
        const res=await fetch("/api/devotional",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({topic:clean}),signal:generationAbort.signal});
        const data=await res.json();
        if(seq!==generationSequence)return;
        const g=data?.devotional;
        if(data.status==="ok"&&g&&typeof g.title==="string"&&Array.isArray(g.paragraphs)&&typeof g.ref==="string"&&typeof g.study==="string"){
          devotional={...devotional,...g,id:devotional.id,topic:devotional.topic,extra:devotional.extra.filter(x=>x.ref!==g.study),created:new Date().toISOString()};
        }else if(data.status==="not_configured")aiReady=false;
        else {
          const hints={quota:"Limite ou saldo da API atingido.",authentication:"A chave da API não foi aceita.",model_access:"Modelo indisponível para o projeto.",permission:"A API precisa de permissão.",rate_limit:"Limite de solicitações atingido.",timeout:"A solicitação demorou demais."};
          notify((hints[data.reason]||"Geração online indisponível.")+" Usando reflexão temática.");
        }
      }catch(err){if(seq!==generationSequence)return;notify("Geração online indisponível. Usando reflexão temática.");}
      finally{if(seq===generationSequence){$("generateButton").disabled=false;$("generateButton").textContent="Gerar devocional";generationAbort=null;}}
      if(seq!==generationSequence)return;
    }
    render(devotional);$("result").scrollIntoView({behavior:"smooth",block:"start"});if(devotional.source==="ai"||!aiReady)notify("Seu devocional está pronto.");
  }
  $("savedSearch").addEventListener("input",renderSaved);
  $("generateForm").addEventListener("submit",e=>{e.preventDefault();submit($("topic").value)});
  $("topic").addEventListener("input",()=>{$("inputError").hidden=true;});
  document.querySelectorAll(".chip").forEach(ch=>ch.onclick=()=>submit(ch.dataset.topic));
  $("navCreate").onclick=()=>switchView("create");$("newDev").onclick=()=>{switchView("create");$("topic").focus()};
  $("navSaved").onclick=()=>switchView("saved");$("home").onclick=e=>{e.preventDefault();switchView("create")};
  $("saveBtn").onclick=()=>{const exists=saved.some(x=>x.id===current.id);if(persist(exists?saved.filter(x=>x.id!==current.id):[{...current,created:new Date().toISOString()},...saved]))notify(exists?"Removido dos salvos.":"Devocional salvo neste dispositivo.");};
  $("copyBtn").onclick=async()=>{
    const d=current;
    const value=[d.title,"Tema: "+d.topic,"\nVersículo base: "+d.ref,"“"+(currentBase||d.verse)+"” ("+(currentBase?"Almeida 1911":"paráfrase")+")",...d.paragraphs,"\nEstudo bíblico: "+d.study,...(currentPassage?["Almeida 1911",...currentPassage.verses.map(v=>v.verse+" "+v.text)]:[]),d.context,bibleLink(d.study),...(Array.isArray(d.extra)?d.extra:d.extra?[d.extra]:[]).flatMap(ex=>[ex.ref,ex.context,bibleLink(ex.ref)]),"\nVídeos relacionados:",...currentVideoResults.map(v=>decodeTitle(v.title)+" — "+videoURL(v)),"\nReferências: https://www.bibliaonline.com.br/ | https://bibleproject.com/pt/"].join("\n\n");
    try{await navigator.clipboard.writeText(value);notify("Devocional copiado.");}catch{const area=document.createElement("textarea");area.value=value;area.style.position="fixed";area.style.opacity="0";document.body.append(area);area.select();let ok=false;try{ok=document.execCommand("copy");}catch{}area.remove();notify(ok?"Devocional copiado.":"Seu navegador não permitiu copiar.");}
  };
  render(current,true);
})();
