(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const storageKey="sela.devocionais.v1";
  const T=window.THEMES;
  const normalize=(s)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const tokens=s=>normalize(s).split(" ").filter(Boolean);
  let translationId="ntbbr";
  const translationName=()=>window.SELA_BIBLE.labels[translationId];
  const bibleLink=ref=>translationId==="ntbbr"?"https://www.bibliatodo.org/pt/ntb-br/":translationId==="blivre"?"https://ebible.org/details.php?id=porbr2018":"https://www.biblegateway.com/passage/?search="+encodeURIComponent(ref)+"&version=ARC";
  const titleCase=s=>s.charAt(0).toLocaleUpperCase("pt-BR")+s.slice(1);
  const stop=new Set(["a","o","e","de","da","do","das","dos","com","em","para","por","um","uma","sobre","me","que","no","na","nos","nas","minha","meu","hoje","devocional","biblia","biblico"]);
  function getPreference(key,fallback){try{return localStorage.getItem(key)||fallback;}catch{return fallback;}}
  function setPreference(key,value){try{localStorage.setItem(key,value);return true;}catch{return false;}}
  const preferred=()=>matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
  const themeNames={light:"Tema claro",dark:"Tema escuro",seasonal:"Tema sazonal"};
  const validTheme=value=>Object.hasOwn(themeNames,value);
  function updateTheme(value,save=false){
    const theme=validTheme(value)?value:preferred(),root=document.documentElement;
    root.dataset.theme=theme;
    if(theme!=="seasonal")delete root.dataset.season;
    else if(!root.dataset.season)root.dataset.season=window.AGAPE_CALENDAR.season().id;
    $("themeLabel").textContent=themeNames[theme];
    $("themeToggle").setAttribute("aria-label","Escolher aparência. Atual: "+themeNames[theme]);
    for(const choice of $("themeOptions").querySelectorAll("[data-theme-choice]"))choice.setAttribute("aria-pressed",String(choice.dataset.themeChoice===theme));
    $("appearanceTheme").value=theme;
    if(save)setPreference("sela.theme",theme);
    document.dispatchEvent(new CustomEvent("agape:theme",{detail:theme}));
    $("themeColor").setAttribute("content",getComputedStyle(root).getPropertyValue("--bg").trim()||(theme==="dark"?"#15161a":"#f7f5f2"));
  }
  const storedTheme=getPreference("sela.theme","");
  updateTheme(validTheme(storedTheme)?storedTheme:preferred());
  function openThemeMenu(open){
    $("themeOptions").hidden=!open;$("themeToggle").setAttribute("aria-expanded",String(open));
    if(open)$("themeOptions").querySelector('[aria-pressed="true"]')?.focus();
  }
  $("themeToggle").onclick=()=>openThemeMenu($("themeOptions").hidden);
  for(const choice of $("themeOptions").querySelectorAll("[data-theme-choice]"))choice.onclick=()=>{updateTheme(choice.dataset.themeChoice,true);openThemeMenu(false);$("themeToggle").focus();};
  $("appearanceTheme").onchange=()=>updateTheme($("appearanceTheme").value,true);
  document.addEventListener("click",e=>{if(!$("themePicker").contains(e.target))openThemeMenu(false);});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("themeOptions").hidden){openThemeMenu(false);$("themeToggle").focus();}});
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",()=>{if(!getPreference("sela.theme",""))updateTheme(preferred());});
  const fontScales=[0.9,1,1.12,1.25,1.4];
  let fontIndex=Number(getPreference("sela.fontIndex","1"));
  if(!Number.isInteger(fontIndex)||fontIndex<0||fontIndex>=fontScales.length)fontIndex=1;
  function updateFont(){
    document.documentElement.style.setProperty("--reading-size",(1.125*fontScales[fontIndex])+"rem");
    $("fontValue").textContent=Math.round(fontScales[fontIndex]*100)+"%";
    $("fontDown").disabled=fontIndex===0;$("fontUp").disabled=fontIndex===fontScales.length-1;
    if(!window.AGAPE||accountMode!=="online")setPreference("sela.fontIndex",String(fontIndex));
  }
  $("fontDown").onclick=()=>{if(fontIndex>0){fontIndex--;updateFont();document.dispatchEvent(new CustomEvent("agape:font",{detail:fontIndex}));}};
  $("fontUp").onclick=()=>{if(fontIndex<fontScales.length-1){fontIndex++;updateFont();document.dispatchEvent(new CustomEvent("agape:font",{detail:fontIndex}));}};
  updateFont();
  const notesKey="sela.notes.v1",journeyKey="sela.journey.v1";
  let accountMode="guest", accountName="", accountLoaded=false;
  const readLocalNotes=()=>{try{const data=JSON.parse(getPreference(notesKey,"{}"));return data&&typeof data==="object"&&!Array.isArray(data)?data:{};}catch{return {};}};
  let notes=readLocalNotes();
  const pendingNotes=new Map(),noteWrites=new Map(),noteRevision=new Map();
  async function accountRequest(op,data={}){
    const res=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({op,...data})});
    const result=await res.json();
    if(!res.ok||result.status!=="ok")throw Error("account operation failed");
    return result;
  }
  const storageDescription=()=>accountMode==="online"?"na sua conta":"neste dispositivo";
  function flushNote(id){
    const pending=pendingNotes.get(id);if(!pending)return;
    clearTimeout(pending.timer);pendingNotes.delete(id);
    const before=noteWrites.get(id)||Promise.resolve();
    const write=before.catch(()=>{}).then(()=>accountRequest("note",{id,note:pending.text}));
    noteWrites.set(id,write);
    write.then(()=>{if(current.id===id&&noteRevision.get(id)===pending.rev)$("noteStatus").textContent=pending.text?"Anotação salva na sua conta.":"Anotação vazia.";}).catch(()=>{if(current.id===id&&noteRevision.get(id)===pending.rev)$("noteStatus").textContent="Não foi possível sincronizar. Edite novamente para tentar.";}).finally(()=>{if(noteWrites.get(id)===write)noteWrites.delete(id);});
  }
  const getNote=id=>typeof notes[id]==="string"?notes[id]:"";
  function showNote(d){$("noteInput").value=getNote(d.id);$("noteStatus").textContent=getNote(d.id)?"Anotação salva "+storageDescription()+".":"Salvas "+storageDescription()+"."; }
  $("noteInput").addEventListener("input",()=>{
    if(!accountLoaded){$("noteInput").value=getNote(current.id);return;}
    const text=$("noteInput").value.slice(0,4000),id=current.id;
    if(text.trim())notes[id]=text;else delete notes[id];
    if(accountMode==="online"){
      const old=pendingNotes.get(id);if(old)clearTimeout(old.timer);
      $("noteStatus").textContent="Salvando na sua conta…";
      const rev=(noteRevision.get(id)||0)+1;noteRevision.set(id,rev);
      pendingNotes.set(id,{text,rev,timer:setTimeout(()=>flushNote(id),500)});
    }else $("noteStatus").textContent=setPreference(notesKey,JSON.stringify(notes))?(text.trim()?"Anotação salva neste dispositivo.":"Anotação vazia."):"Não foi possível salvar neste navegador.";
  });
  $("noteInput").addEventListener("blur",()=>flushNote(current.id));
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
    $("saveBtn").setAttribute("aria-pressed",String(isSaved));$("saveBtn").setAttribute("aria-label",isSaved?"Remover devocional dos salvos":"Salvar devocional");$("saveText").textContent=isSaved?"Salvo":"Salvar";
    $("savedCount").textContent=saved.length;$("savedCount").hidden=!saved.length;
  }
  let saveInFlight=false;
  async function persist(next){
    if(saveInFlight||!accountLoaded)return false;saveInFlight=true;
    try{
      if(accountMode==="online"){
        const removed=saved.filter(d=>!next.some(x=>x.id===d.id));
        const added=next.filter(d=>!saved.some(x=>x.id===d.id));
        for(const d of removed)await accountRequest("remove",{id:d.id});
        for(const d of added)await accountRequest("save",{devotional:d});
      }else localStorage.setItem(storageKey,JSON.stringify(next));
      saved=next;updateSave();updateAccountUI();return true;
    }catch{notify(accountMode==="online"?"Não foi possível salvar na sua conta. Tente novamente.":"Não foi possível salvar neste navegador.");return false;}
    finally{saveInFlight=false;}
  }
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
    const refs=d.fallback&&d.source!=="study"&&d.source!=="editorial"?[]:[d.study,...extras.map(ex=>ex.ref)];
    const local=window.SELA_VIDEO_CATALOG.search(d.topic,matchedThemes,refs);
    $("videoTopic").textContent=local.matched?"Vídeos para estudar e refletir sobre "+d.topic+".":"Estudos gerais para complementar o tema "+d.topic+".";
    putVideos(local.videos);
    const localStatus=local.matched?"Seleção de vídeos por tema.":"Estudos gerais: sem correspondência específica no catálogo.";
    $("videoStatus").textContent=localStatus;
    if(apiDisabled){$("videoStatus").textContent=localStatus+" Busca online ainda não configurada.";return;}
    // Only fixed, public editorial themes are sent to video search, never the personal narrative.
    const q=T.find(t=>normalize(t.t)===normalize(d.theme))?.t||"Reflexão bíblica", cacheKey=normalize(q);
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
  const originalLabel=d=>d.sourceTranslation?window.SELA_BIBLE.labels[d.sourceTranslation]||"Edição da reflexão":d.source==="ai"?"Almeida 1911":"Paráfrase";
  const fallbackText=d=>d.verse||"Versículo indisponível.";
  const displayedText=d=>currentBase||fallbackText(d);
  const displayedLabel=d=>currentBase?translationName():originalLabel(d)+" · edição da reflexão";
  function showVerses(container,passage){
    const rows=passage.verses.map(v=>{
      const p=document.createElement("p");
      p.append(textEl("span",String(v.verse),"verse-num"),document.createTextNode(v.text));
      return p;
    });
    container.replaceChildren(...rows);
  }
  async function loadBible(d){
    const seq=++bibleSequence,version=translationId,label=translationName(),bible=window.SELA_BIBLE;
    const source=d.sourceTranslation||undefined;
    const mappedStudy=bible.mapReference(d.study,version,source),mappedBase=bible.mapReference(d.ref,version,source);
    currentPassage=null;currentBase=null;
    $("studyRef").textContent=mappedStudy;$("verseRef").textContent=mappedBase;
    $("passageStatus").textContent="Carregando "+label+"…";$("passageText").replaceChildren();$("retryPassage").hidden=true;
    $("verseText").textContent="Carregando versículo…";$("verseTranslation").textContent=label;
    const active=()=>seq===bibleSequence;
    function setBase(text,ref){currentBase=text;$("verseText").textContent="“"+text+"”";$("verseTranslation").textContent=label;$("verseRef").textContent=ref;}
    try{
      const passage=await bible.request(d.study,version,source);
      if(!active())return;
      currentPassage=passage;
      $("passageStatus").textContent=passage.translation+(version==="arc1911"?" · domínio público":version==="ntbbr"?" · BibliaTodo Bible Society":" · CC BY 4.0 BR");
      $("studyRef").textContent=passage.ref;showVerses($("passageText"),passage);
      const base=bible.extractBase(d.study,d.ref,passage,source);
      if(base)setBase(base,mappedBase);
    }catch{
      if(!active())return;
      $("passageStatus").textContent="Passagem indisponível em "+label+".";
      $("passageText").append(textEl("p","Tente novamente, consulte a fonte ou escolha outra tradução nas configurações."));
      $("retryPassage").hidden=false;
    }
    if(!currentBase&&active()){
      try{const exact=await bible.request(d.ref,version,source);if(!active())return;setBase(exact.verses.map(v=>v.text).join(" "),exact.ref);}catch{
        if(!active())return;
        $("verseText").textContent="“"+bible.cleanText(fallbackText(d))+"”";
        $("verseRef").textContent=d.ref;
        $("verseTranslation").textContent=displayedLabel(d)+" (tradução selecionada indisponível)";
        $("retryPassage").hidden=false;
      }
    }
    if(active())document.dispatchEvent(new Event("agape:passage"));
  }
  $("retryPassage").onclick=()=>loadBible(current);
  function extraPassage(ex,source){
    const version=translationId,reference=window.SELA_BIBLE.mapReference(ex.ref,version,source);
    const box=document.createElement("div");box.className="extra-passage";
    const actions=document.createElement("div");actions.className="extra-actions";
    const a=textEl("a","Consultar passagem","text-link");a.href=bibleLink(ex.ref);a.target="_blank";a.rel="noopener noreferrer";
    const read=textEl("button","Ler aqui","action");read.type="button";read.setAttribute("aria-expanded","false");
    const passageBox=document.createElement("div");passageBox.className="scripture-box";passageBox.hidden=true;
    const status=textEl("div",translationName(),"passage-header"),content=document.createElement("div");content.className="verse-list";passageBox.append(status,content);
    read.onclick=async()=>{
      if(!passageBox.hidden){passageBox.hidden=true;read.textContent="Ler aqui";read.setAttribute("aria-expanded","false");return;}
      passageBox.hidden=false;read.textContent="Recolher";read.setAttribute("aria-expanded","true");
      status.textContent="Carregando "+translationName()+"…";content.replaceChildren();
      try{const data=await window.SELA_BIBLE.request(ex.ref,version,source);if(!box.isConnected||version!==translationId)return;status.textContent=data.translation;showVerses(content,data);}
      catch{if(box.isConnected)status.textContent="Texto indisponível. Use o link de consulta.";}
    };
    actions.append(read,a);
    box.append(textEl("strong",reference),textEl("p",cleanProse(ex.context)),passageBox,actions);
    return box;
  }
  function refreshBibleLinks(d){
    $("verseRef").href=bibleLink(d.ref);$("studyLink").href=bibleLink(d.study);
    const extras=Array.isArray(d.extra)?d.extra:d.extra?[d.extra]:[];
    $("extraStudy").replaceChildren(...extras.map(ex=>extraPassage(ex,d.sourceTranslation)));$("extraStudy").hidden=!extras.length;
    $("siteList").replaceChildren(...[
      {href:"https://www.gutenberg.org/ebooks/62383",title:"Almeida 1911",desc:"Edição integral · Project Gutenberg",mark:"A"},
      {href:"https://www.bibliatodo.org/pt/ntb-br/",title:"NTB-BR",desc:"BibliaTodo Bible Society · edição oficial",mark:"N"},
      {href:"https://ebible.org/details.php?id=porbr2018",title:"Bíblia Livre",desc:"BLIVRE · CC BY 4.0 BR",mark:"L"},
      {href:"https://www.bibliaonline.com.br/",title:"Bíblia Online",desc:"Consultar Bíblia em português",mark:"▤"},
      {href:"https://bibleproject.com/pt/",title:"BibleProject",desc:"Estudos e materiais bíblicos",mark:"BP"}
    ].map(link));
  }
  function setTranslation(value){
    if(!["arc1911","ntbbr","blivre"].includes(value)||value===translationId)return;
    translationId=value;if(current){refreshBibleLinks(current);loadBible(current);}
  }
  // Separate from the Bible edition text: fix malformed AI prose, including saved readings.
  const cleanProse=s=>String(s??"").replace(/\s+/g," ").trim()
    .replace(/^[,;:.!?\s]+/u,"").replace(/\s+([,.;:!?])/g,"$1")
    .replace(/^([“"‘'«(]*)(\p{Ll})/u,(_,prefix,letter)=>prefix+letter.toLocaleUpperCase("pt-BR"));
  const normalizeDevotional=d=>({...d,title:cleanProse(d.title),topic:cleanProse(d.topic),context:cleanProse(d.context),
    paragraphs:d.paragraphs.map(p=>cleanProse(p).replace(/^(Oração:\s*)[,;:.!?\s]+/iu,"$1")).map(p=>p.replace(/^(Oração:\s*)(\p{Ll})/u,(_,prefix,letter)=>prefix+letter.toLocaleUpperCase("pt-BR"))),
    extra:Array.isArray(d.extra)?d.extra.map(x=>({...x,context:cleanProse(x.context)})):d.extra?{...d.extra,context:cleanProse(d.extra.context)}:[]});
  const thematicPrayers={
    "fe":"Senhor, quando eu quiser controlar todos os resultados, ensina-me a confiar em Ti. Que a minha fé não se limite às palavras, mas se revele na honestidade, na coragem e no amor com que dou o próximo passo. Dá-me serenidade para aceitar o que não posso mudar e sabedoria para agir no que depende de mim. Amém.",
    "jesus":"Jesus, manso e humilde de coração, acolhe meu cansaço e ensina-me a caminhar contigo. Liberta-me da necessidade de provar meu valor a cada instante. Que eu aprenda de Ti a servir sem orgulho, a descansar sem culpa e a tratar os outros com misericórdia. Amém.",
    "maria":"Senhor, assim como Maria ouviu a Tua Palavra com humildade e coragem, abre meu coração para acolher a Tua vontade. Que eu não fuja do bem por medo do desconhecido. Ensina-me a dizer sim à verdade, à justiça e ao serviço, mesmo nas pequenas escolhas. Amém.",
    "oracao":"Pai, ajuda-me a fazer silêncio diante de Ti, sem esconder minhas dúvidas ou apressar as respostas. Ensina-me a escutar a Tua Palavra, a reconhecer minhas faltas e a levar contigo as necessidades dos outros. Que a oração transforme meu modo de viver. Amém.",
    "esperanca":"Deus da esperança, sustenta-me nos dias em que não percebo caminhos de saída. Que eu não confunda a demora com abandono. Dá-me perseverança, pessoas com quem dividir os pesos e olhos atentos às possibilidades de fazer o bem hoje. Amém.",
    "gratidao":"Pai, obrigado pelos dons que tantas vezes deixo passar despercebidos. Ensina-me a agradecer sem ignorar a dor de quem sofre. Que a gratidão me livre da comparação e me torne mais generoso com o tempo, o cuidado e os recursos que recebi. Amém."
  };
  const prayerMatch=s=>/^\s*(?:\*\*)?oraç[aã]o(?:\*\*)?\s*[:—–-]\s*/i.test(s);
  const defaultPrayer=d=>thematicPrayers[normalize(d.theme||d.topic)]||"Senhor Deus, ilumina minha consciência com a Tua Palavra e ensina-me a reconhecer o que precisa mudar em mim. Que eu não procure apenas respostas confortáveis, mas tenha coragem de viver a verdade com amor. Concede-me discernimento para dar um passo concreto de fidelidade hoje, paciência com minhas limitações e um coração disponível para servir. Amém.";
  function prayerSection(text){
    const node=$("prayerTemplate").content.firstElementChild.cloneNode(true);
    const prayer=textEl("p",cleanProse(text));prayer.dataset.readingPrayer="true";
    node.querySelector(".prayer-text").append(prayer);return node;
  }
  function render(d,first=false){
    d=normalizeDevotional(d);current=d;
    $("generationSource").textContent=d.source==="editorial"?"Devocional bíblico · acervo":d.source==="study"?"Estudo bíblico anterior · sem IA":d.source==="ai"?"Devocional contextual"+(d.provider==="gemini"?" · Gemini":""):d.fallback?"Reflexão geral":"Reflexão temática";
    $("topicTag").textContent=d.topic;
    $("devTitle").textContent=d.title;
    $("verseText").textContent="“"+d.verse+"”";
    $("verseRef").textContent=d.ref;$("verseRef").href=bibleLink(d.ref);
    let hasPrayer=false;
    const paragraphs=d.paragraphs.map((p,i)=>{if(!hasPrayer&&prayerMatch(p)){hasPrayer=true;return prayerSection(p);}return textEl("p",cleanProse(p),i===d.paragraphs.length-1?"practice":"");});
    if(!hasPrayer)paragraphs.push(prayerSection(defaultPrayer(d)));
    $("devText").replaceChildren(...paragraphs);
    $("studyRef").textContent=d.study;$("studyText").textContent=cleanProse(d.context);$("studyLink").href=bibleLink(d.study);
    const extras=Array.isArray(d.extra)?d.extra:d.extra?[d.extra]:[];
    refreshBibleLinks(d);
    loadBible(d);
    showNote(d);
    $("readTime").textContent=Math.max(1,Math.ceil((d.paragraphs.join(" ").split(/\s+/).length+d.context.split(/\s+/).length+extras.reduce((n,ex)=>n+ex.context.split(/\s+/).length,0))/125))+" min de leitura";
    renderVideos(d);
    $("modeNote").textContent=d.source==="editorial"?"A geração personalizada não foi concluída. Esta reflexão do acervo explica a passagem bíblica relacionada ao seu relato; não foi escrita pela IA para você. Seu relato foi mantido.":d.source==="study"?"A IA não concluiu uma reflexão válida. Este estudo usa a passagem selecionada pelo índice bíblico, sem texto gerado por IA. Seu relato foi mantido; você pode tentar gerar novamente.":d.fallback?"Reflexão geral. Confira a passagem e seu contexto.":d.source==="ai"?"Reflexão elaborada por IA. A passagem é consultada separadamente; verifique seu contexto.":"Reflexão autoral baseada na passagem indicada.";
    document.querySelectorAll(".chip").forEach(ch=>ch.classList.toggle("selected",normalize(ch.dataset.topic)===normalize(d.topic)));
    updateSave();document.dispatchEvent(new CustomEvent("agape:reading",{detail:d}));
  }
  function switchView(which,keepJourney=false){
    const library=which==="saved",annual=which==="journey",groups=which==="groups",settings=which==="settings";
    const views={create:"createView",saved:"savedView",journey:"journeyView",groups:"groupsView",settings:"settingsView"};
    for(const [name,id] of Object.entries(views))$(id).hidden=which!==name;
    for(const [id,active] of [["navCreate",which==="create"],["navSaved",library],["navJourney",annual],["navGroups",groups],["navAccount",settings]]){
      $(id).classList.toggle("active",active);$(id).setAttribute("aria-current",active?"page":"false");
    }
    if(!keepJourney){activeDay=null;$("journeyReadBanner").hidden=true;}
    if(which!=="create"){cancelGeneration();closeVideo();if(library)renderSaved();else if(annual)renderJourney();}
    const view=$(views[which]||views.create);
    document.dispatchEvent(new CustomEvent("agape:view",{detail:which}));
    view.classList.remove("view-enter");void view.offsetWidth;view.classList.add("view-enter");
    window.scrollTo({top:0,behavior:"auto"});
  }
  function renderSaved(){
    const list=$("savedList");list.replaceChildren();
    const keyword=normalize($("savedSearch").value);
    const matches=saved.filter(d=>!keyword||normalize(d.title+" "+d.topic+" "+d.ref+" "+getNote(d.id)).includes(keyword));
    if(!saved.length){let box=document.createElement("div");box.className="empty";let b=textEl("button","Criar devocional","primary");b.onclick=()=>switchView("create");box.append(textEl("h2","Nenhum devocional salvo"),textEl("p","Salve uma reflexão para encontrá-la novamente na sua biblioteca."),b);list.append(box);return;}
    if(!matches.length){let box=document.createElement("div");box.className="empty";const b=textEl("button","Limpar busca","primary");b.onclick=()=>{$("savedSearch").value="";renderSaved();};box.append(textEl("h2","Nenhum resultado"),textEl("p","Tente outra palavra na biblioteca."),b);list.append(box);return;}
    for(const d of matches){
      const card=document.createElement("article");card.className="saved-card";let date;
      try{date=new Intl.DateTimeFormat("pt-BR",{dateStyle:"medium"}).format(new Date(d.created))}catch{date=""}
      const actions=document.createElement("div");actions.className="saved-actions";
      const open=textEl("button","Ler","primary");open.onclick=()=>{switchView("create");$("topic").value=d.topic;render(d);$("result").scrollIntoView({behavior:"smooth"});};
      const del=textEl("button","Remover","action");del.onclick=async()=>{if(await persist(saved.filter(x=>x.id!==d.id))){renderSaved();notify("Devocional removido.");}};
      actions.append(open,del);card.append(textEl("span",d.topic,"tag"),textEl("h2",d.title),textEl("p",d.ref+(date?" · "+date:"")));if(getNote(d.id))card.append(textEl("p","Anotação: "+getNote(d.id),"saved-note"));card.append(actions);list.append(card);
    }
  }
  let generationSequence=0,generationAbort=null,pendingLocalJob=null,generationTimer=null;
  const isPublicTheme=topic=>T.some(t=>normalize(t.t)===normalize(topic.trim()));
  const updateConsent=()=>{$("contextMemoryLabel").hidden=!$("topic").value.trim()||isPublicTheme($("topic").value);};
  function resetGenerationUI(){clearInterval(generationTimer);generationTimer=null;$("generationWait").hidden=true;$("generateButton").disabled=false;$("generateButton").textContent="Gerar devocional";}
  $("cancelGeneration").onclick=()=>{cancelGeneration();notify("Geração cancelada.");};
  function cancelGeneration(){
    generationSequence++;
    generationAbort?.abort();generationAbort=null;
    if(pendingLocalJob){const id=pendingLocalJob;pendingLocalJob=null;fetch("/api/devotional/poll",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({jobId:id,action:"cancel"}),keepalive:true}).catch(()=>{});}
    resetGenerationUI();document.dispatchEvent(new CustomEvent("agape:generationEnd"));
  }
  async function submit(topic,options={}){
    if(!options.journey){activeDay=null;$("journeyReadBanner").hidden=true;}
    const clean=topic.trim(),publicTheme=isPublicTheme(clean);
    if(!clean||!/\p{L}/u.test(clean)){$("inputError").textContent="Escreva um tema ou conte o que está vivendo.";$("inputError").hidden=false;$("topic").focus();return;}
    if(clean.length>4000){$("inputError").textContent="Digite até 4.000 caracteres.";$("inputError").hidden=false;return;}
    $("inputError").hidden=true;$("topic").value=clean;updateConsent();cancelGeneration();
    const seq=generationSequence;
    if(seq!==generationSequence)return;
    let devotional=null;
    if(accountMode==="online"||publicTheme||options.journey)document.dispatchEvent(new CustomEvent("agape:audioGenerationStart"));
    if(accountMode==="online"){
      $("generateButton").disabled=true;$("generateButton").textContent="Criando devocional…";
      $("generationWait").hidden=false;const startTime=performance.now();
      const updateWait=()=>{$("generationElapsed").textContent="Geração em andamento · "+Math.floor((performance.now()-startTime)/1000)+" s";};updateWait();generationTimer=setInterval(updateWait,1000);
      generationAbort=new AbortController();
      try{
        const res=await fetch("/api/devotional",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({topic:clean,consent:true,memory:!publicTheme&&$("contextMemory").checked}),signal:generationAbort.signal});
        let data=await res.json();
        if(seq!==generationSequence)return;
        if(data.status==="queued"&&typeof data.jobId==="string"){
          const jobId=data.jobId;pendingLocalJob=jobId;
          const signal=generationAbort.signal;
          while(data.status==="queued"&&!signal.aborted&&seq===generationSequence){
            $("generateButton").textContent=data.stage==="plan"?"Encontrando passagens…":"Preparando sua reflexão…";
            await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{signal.removeEventListener("abort",onAbort);resolve();},1000);const onAbort=()=>{clearTimeout(timer);reject(new DOMException("Aborted","AbortError"));};signal.addEventListener("abort",onAbort,{once:true});});
            if(signal.aborted||seq!==generationSequence)return;
            const poll=await fetch("/api/devotional/poll",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({jobId}),signal});
            data=await poll.json();
          }
          if(pendingLocalJob===jobId)pendingLocalJob=null;
        }
        if(seq!==generationSequence)return;
        const g=data?.devotional;
        if((data.status==="ok"||data.status==="devotional_available"&&g?.source==="editorial")&&g&&typeof g.title==="string"&&typeof g.topic==="string"&&Array.isArray(g.paragraphs)&&typeof g.ref==="string"&&typeof g.study==="string"){
          devotional={...g,id:options.id||crypto.randomUUID(),extra:Array.isArray(g.extra)?g.extra:[],created:new Date().toISOString()};
        }else{
          const hints={draft_shape:"A IA não conseguiu completar todos os campos da reflexão. Seu texto foi mantido; tente novamente.",invalid_response:"A IA retornou uma reflexão inválida. Seu texto foi mantido; tente novamente.",incomplete:"A IA não concluiu a reflexão. Seu texto foi mantido; tente novamente.",empty_response:"A IA não retornou uma reflexão. Tente novamente.",service:"O serviço de geração está temporariamente indisponível. Tente novamente em instantes.",connection:"Não foi possível conectar ao motor de IA. Tente novamente.",request:"O modelo não aceitou a solicitação. Tente novamente.",provider:"Nenhum motor de geração está disponível.",quota:"Limite ou saldo da API atingido.",authentication:"A chave da API não foi aceita.",model_access:"Modelo indisponível para o projeto.",permission:"A API precisa de permissão.",rate_limit:"Limite de solicitações atingido.",daily_limit:"Limite diário de gerações atingido.",timeout:"A solicitação demorou demais.",storage:"Não foi possível acessar a conta.",repeated:"A reflexão ficou semelhante às anteriores. Tente novamente.",editorial_quality:"A reflexão não atingiu o padrão de qualidade. Tente novamente.",private_provider_required:"A geração pessoal ainda precisa de um provedor autorizado.",free_provider_required:"O motor de IA gratuito ainda não está disponível.",free_quota:"A franquia diária gratuita da IA foi atingida. Tente novamente amanhã.",no_context:"Não encontrei uma passagem adequada ao relato. Acrescente algum contexto.",local_busy:"O motor local está ocupado. Aguarde alguns minutos.",local_service:"O motor local não conseguiu concluir. Verifique se o computador está ligado.",job_not_found:"A geração local expirou. Tente novamente."};
          const msg=data.status==="sign_in_required"?"Entre na sua conta para usar a IA.":hints[data.reason]||"Não foi possível concluir a geração. Seu texto foi mantido; tente novamente.";
          $("inputError").textContent=msg;$("inputError").hidden=false;return;
        }
      }catch(err){if(seq!==generationSequence)return;$("inputError").textContent="Não foi possível gerar sua reflexão. Tente novamente."; $("inputError").hidden=false;return;}
      finally{if(seq===generationSequence){resetGenerationUI();generationAbort=null;document.dispatchEvent(new CustomEvent("agape:generationEnd"));}}
      if(seq!==generationSequence)return;
    }else if(publicTheme||options.journey&&accountMode!=="online"){
      devotional=generate(clean);devotional.id=options.id||crypto.randomUUID();
      notify("Reflexão temática do catálogo, sem IA.");
    }else{
      $("inputError").textContent="Entre na sua conta para gerar um devocional a partir do seu relato.";
      $("inputError").hidden=false;
      if(accountMode!=="online")openAccount();
      return;
    }
    if(devotional.source==="editorial"){render(devotional);document.dispatchEvent(new CustomEvent("agape:audioGenerationReady"));$("result").scrollIntoView({behavior:"smooth",block:"start"});notify("Devocional bíblico do acervo disponível. A personalização por IA não foi concluída.");return null;}
    $("contextMemory").checked=false;
    render(devotional);document.dispatchEvent(new CustomEvent("agape:audioGenerationReady"));document.dispatchEvent(new CustomEvent("agape:generated",{detail:devotional}));$("result").scrollIntoView({behavior:"smooth",block:"start"});if(devotional.source==="ai")notify("Seu devocional contextual está pronto.");
    return devotional;
  }
  const journeyTools=window.SELA_JOURNEY;
  function readLocalJourney(){try{const p=JSON.parse(getPreference(journeyKey,"null"));return p&&typeof p.id==="string"&&typeof p.topic==="string"&&Array.isArray(p.days)?p:null;}catch{return null;}}
  let journey=readLocalJourney(),activeDay=null,journeyMonth=0,journeyBusy=false;
  const dayRecord=day=>journey?.days.find(x=>x.day===day);
  const localDate=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
  const localJourneySave=()=>setPreference(journeyKey,JSON.stringify(journey));
  function updateAccountUI(){
    const logged=accountMode==="online";
    $("accountName").textContent=logged?accountName:"Sua conta";
    $("accountStatus").textContent=logged?"Sincronização ativa":accountLoaded?"Entrar ou cadastrar":"Verificando conta…";
    $("libraryStatus").textContent=logged?"Salvos e anotações sincronizados na sua conta.":"Salvos e anotações neste dispositivo.";
    $("importLocal").hidden=!logged||(!readSaved().length&&!Object.keys(readLocalNotes()).length);
    $("journeySetupStatus").textContent=logged?"Sua jornada será salva na sua conta.":"Entre em sua conta para continuar em outros dispositivos.";
    $("authGuest").hidden=logged;$("authMember").hidden=!logged;
    $("authMemberEmail").textContent=logged?accountName:"";
    $("navAccount").setAttribute("aria-label",logged?"Minha conta":"Entrar ou criar conta");
  }
  function clearAccount(){
    cancelGeneration();closeVideo();
    for(const pending of pendingNotes.values())clearTimeout(pending.timer);
    pendingNotes.clear();noteWrites.clear();noteRevision.clear();
    accountMode="guest";accountName="";
    saved=readSaved();notes=readLocalNotes();journey=readLocalJourney();
    activeDay=null;journeyMonth=0;journeyBusy=false;
    $("journeyReadBanner").hidden=true;
    $("topic").value="";$("savedSearch").value="";
    render(generate("Fé"));switchView("create");document.dispatchEvent(new Event("agape:account"));
  }
  async function loadAccount(){
    let ok=false;
    try{
      const res=await fetch("/api/account",{headers:{Accept:"application/json"},cache:"no-store"}),data=await res.json();
      if(res.ok&&data.status==="ok"){
        if(accountMode!=="online"){activeDay=null;journeyMonth=0;$("journeyReadBanner").hidden=true;}
        accountMode="online";accountName=data.name||"Minha conta";
        saved=Array.isArray(data.saved)?data.saved:[];notes=data.notes&&typeof data.notes==="object"?data.notes:{};journey=data.journey||null;
        ok=true;
      }else if(data.status==="guest"){
        if(accountMode==="online")clearAccount();
        ok=true;
      }else notify("Conta temporariamente indisponível; dados do dispositivo preservados.");
    }catch{notify("Não foi possível verificar sua conta.");}
    accountLoaded=true;updateAccountUI();document.dispatchEvent(new Event("agape:account"));updateSave();showNote(current);
    if(!$("savedView").hidden)renderSaved();
    if(!$("journeyView").hidden)renderJourney();
    if(activeDay)updateJourneyBanner();
    return ok;
  }
  let authMode="login",authBusy=false;
  function showAuthError(message,member=false){const el=$(member?"memberError":"authError");el.textContent=message;el.hidden=!message;}
  function authModeTo(mode){
    authMode=mode;const signup=mode==="signup";
    $("authTitle").textContent=signup?"Crie sua conta":"Entre na sua conta";
    $("authIntro").textContent=signup?"Comece sua jornada e leve seus estudos com você.":"Guarde seus devocionais, anotações e progresso em um só lugar.";
    $("authPassword").value="";$("authPassword").type="password";$("showPassword").textContent="Mostrar";$("showPassword").setAttribute("aria-pressed","false");
    $("showPassword").setAttribute("aria-label","Mostrar senha");
    $("authPassword").autocomplete=signup?"new-password":"current-password";
    $("authPassword").minLength=signup?6:1;
    $("passwordHint").hidden=!signup;$("authBetaNote").hidden=!signup;
    $("authSubmitText").textContent=signup?"Criar conta":"Entrar";
    $("authAlternateText").textContent=signup?"Já tem uma conta?":"Ainda não tem conta?";
    $("authAlternate").textContent=signup?"Entrar":"Criar conta";
    showAuthError("");
  }
  function openAccount(){
    if(!accountLoaded){notify("Verificando sua conta…");return;}
    if($("accountDialog").open)return;
    authModeTo("login");showAuthError("",true);updateAccountUI();
    $("accountDialog").showModal();
    if(accountMode!=="online")$("authEmail").focus();
  }
  function setAuthBusy(busy){
    authBusy=busy;
    for(const id of ["authSubmit","authAlternate","authEmail","authPassword","closeAccount","logoutAccount","showPassword"])$(id).disabled=busy;
  }
  async function authRequest(op,fields={}){
    const res=await fetch("/api/auth",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({op,...fields})});
    return {ok:res.ok,data:await res.json()};
  }
  $("accountAction").onclick=()=>switchView("settings");$("navAccount").onclick=()=>switchView("settings");$("navGroups").onclick=()=>switchView("groups");
  $("closeAccount").onclick=()=>{$("accountDialog").close();};
  $("accountDialog").addEventListener("cancel",e=>{if(authBusy)e.preventDefault();});
  $("accountDialog").addEventListener("close",()=>{$("authPassword").value="";$("authPassword").type="password";});
  $("authAlternate").onclick=()=>authModeTo(authMode==="login"?"signup":"login");
  $("showPassword").onclick=()=>{const revealed=$("authPassword").type==="password";$("authPassword").type=revealed?"text":"password";$("showPassword").textContent=revealed?"Ocultar":"Mostrar";$("showPassword").setAttribute("aria-pressed",String(revealed));$("showPassword").setAttribute("aria-label",revealed?"Ocultar senha":"Mostrar senha");};
  $("authForm").onsubmit=async e=>{
    e.preventDefault();if(authBusy)return;showAuthError("");
    const email=$("authEmail").value.trim(),password=$("authPassword").value,mode=authMode;
    if(mode==="signup"&&password.length<6){showAuthError("Escolha uma senha com pelo menos 6 caracteres.");return;}
    setAuthBusy(true);$("authSubmitText").textContent=mode==="signup"?"Criando conta…":"Entrando…";
    try{
      const result=await authRequest(mode,{email,password});
      $("authPassword").value="";
      if(!result.ok){
        const messages={invalid_credentials:"E-mail ou senha incorretos.",account_unavailable:"Não foi possível criar a conta. Se já se cadastrou, tente entrar.",weak_password:"Escolha uma senha com pelo menos 6 caracteres.",rate_limit:"Muitas tentativas. Aguarde alguns minutos para tentar novamente.",unavailable:"Não foi possível acessar sua conta agora. Tente novamente.",invalid:"Confira o e-mail e a senha."};
        showAuthError(messages[result.data.status]||"Não foi possível continuar.");return;
      }
      if(!await loadAccount()||accountMode!=="online"){showAuthError("A sessão foi criada, mas seus dados não carregaram. Recarregue a página para continuar.");return;}
      $("accountDialog").close();notify(mode==="signup"?"Conta criada. Bem-vindo à Jornada!":"Bem-vindo de volta!");
    }catch{showAuthError("Não foi possível conectar. Tente novamente.");}
    finally{setAuthBusy(false);$("authSubmitText").textContent=mode==="signup"?"Criar conta":"Entrar";}
  };
  $("logoutAccount").onclick=async()=>{
    if(authBusy)return;showAuthError("",true);
    if(saveInFlight||journeyBusy||$("importLocal").disabled){showAuthError("Aguarde a sincronização em andamento.");return;}
    setAuthBusy(true);
    try{
      for(const id of [...pendingNotes.keys()])flushNote(id);
      const writes=await Promise.allSettled([...noteWrites.values()]);
      if(writes.some(x=>x.status==="rejected")){showAuthError("Uma anotação não sincronizou. Edite e salve antes de sair.");return;}
      const result=await authRequest("logout");if(!result.ok)throw Error("logout failed");
      $("accountDialog").close();clearAccount();updateAccountUI();notify("Você saiu da sua conta.");
    }catch{showAuthError("Não foi possível sair. Tente novamente.");}
    finally{setAuthBusy(false);}
  };
  $("importLocal").onclick=async()=>{
    if(accountMode!=="online")return;
    if(!confirm("Importar devocionais salvos e anotações deste dispositivo para sua conta?"))return;
    $("importLocal").disabled=true;
    try{
      const localSaved=readSaved(),localNotes=Object.entries(readLocalNotes());
      for(let i=0;i<Math.max(localSaved.length,localNotes.length);i+=100){
        await accountRequest("import",{saved:localSaved.slice(i,i+100),notes:Object.fromEntries(localNotes.slice(i,i+100))});
      }
      await loadAccount();notify("Dados do dispositivo importados.");
    }catch{notify("Importação incompleta. Você pode tentar novamente sem duplicar registros.");}
    finally{$("importLocal").disabled=false;}
  };
  function fmtDate(value){try{return new Intl.DateTimeFormat("pt-BR",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));}catch{return value;}}
  function renderJourney(){
    $("journeySetup").hidden=!!journey;$("journeyActive").hidden=!journey;
    if(!journey)return;
    const total=journey.days.filter(x=>x.completed).length,next=Array.from({length:365},(_,i)=>i+1).find(d=>!dayRecord(d)?.completed)||365;
    $("journeyPlanTitle").textContent=journey.topic;
    $("journeyStartDate").textContent="Iniciada em "+fmtDate(journey.startDate);
    $("journeyProgressText").textContent=total+" de 365 dias concluídos · "+(total/365).toLocaleString("pt-BR",{style:"percent",maximumFractionDigits:1});
    $("journeyProgress").value=total;
    $("resumeJourney").textContent=total===365?"Rever última leitura":"Continuar · Dia "+next;
    $("resumeJourney").onclick=()=>openJourneyDay(next);
    const select=$("monthSelect");
    if(!select.options.length){
      for(const r of journeyTools.ranges){
        const op=document.createElement("option");op.value=r.index;op.textContent="Mês "+(r.index+1)+" · Dias "+r.start+"–"+r.end;select.append(op);
      }
    }
    select.value=String(journeyMonth);
    const range=journeyTools.ranges[journeyMonth],rows=[];
    for(let d=range.start;d<=range.end;d++){
      const info=journeyTools.info(d),record=dayRecord(d),button=document.createElement("button");
      button.type="button";button.className="journey-day"+(record?.completed?" completed":"");button.disabled=journeyBusy;
      const num=textEl("span",record?.completed?"✓":String(d),"journey-day-mark");
      const body=document.createElement("span");body.className="journey-day-content";
      body.append(textEl("strong",info.title),textEl("small",record?.completed?"Concluído":record?"Leitura disponível":"Gerar devocional"));
      button.append(num,body);button.onclick=()=>openJourneyDay(d);rows.push(button);
    }
    $("journeyDays").replaceChildren(...rows);
    $("journeySyncStatus").textContent=accountMode==="online"?"Progresso salvo na sua conta.":"Progresso salvo neste dispositivo.";
  }
  $("monthSelect").onchange=()=>{journeyMonth=Number($("monthSelect").value);renderJourney();};
  $("journeyForm").onsubmit=async e=>{
    e.preventDefault();const topic=$("journeyTopic").value.trim();
    if(!topic||topic.length>80){notify("Informe um tema de até 80 caracteres.");return;}
    if(!accountLoaded){notify("Aguarde a verificação da conta.");return;}
    $("startJourney").disabled=true;
    try{
      if(accountMode==="online")journey=(await accountRequest("plan",{topic,startDate:localDate()})).journey;
      else{
        journey={id:crypto.randomUUID(),topic,startDate:localDate(),days:[]};
        if(!localJourneySave())throw Error("Não foi possível salvar");
      }
      journeyMonth=0;renderJourney();notify("Sua jornada está pronta.");
    }catch{notify("Não foi possível criar a jornada. Tente novamente.");}
    finally{$("startJourney").disabled=false;}
  };
  function updateJourneyBanner(){
    if(!activeDay||!journey){$("journeyReadBanner").hidden=true;return;}
    const record=dayRecord(activeDay);$("journeyReadBanner").hidden=false;$("journeyDayLabel").textContent="Jornada 365 · Dia "+activeDay;
    $("journeyDayTitle").textContent=journeyTools.info(activeDay).title;
    $("completeDay").textContent=record?.completed?"Desmarcar leitura":"Marcar como lido";
    $("completeDay").disabled=!record||journeyBusy;
  }
  async function openJourneyDay(day){
    if(!journey||journeyBusy)return;
    journeyMonth=journeyTools.ranges.findIndex(r=>day>=r.start&&day<=r.end);
    const planId=journey.id,record=dayRecord(day);
    activeDay=day;switchView("create",true);updateJourneyBanner();
    if(record?.devotional){render(record.devotional);$("result").scrollIntoView({behavior:"smooth",block:"start"});return;}
    journeyBusy=true;updateJourneyBanner();
    try{
      const info=journeyTools.info(day),input=journeyTools.topic(day,journey.topic).slice(0,120);
      const devotional=await submit(input,{journey:true,id:"journey-"+planId+"-"+day});
      if(!devotional||journey?.id!==planId)return;
      let entry={day,devotional,completed:false};
      if(accountMode==="online")entry=(await accountRequest("day",{planId,day,devotional})).day;
      journey.days=journey.days.filter(x=>x.day!==day);journey.days.push(entry);
      if(accountMode!=="online"&&!localJourneySave())throw Error("save failed");
      if(activeDay===day&&current.id===devotional.id&&entry.devotional)render(entry.devotional);
    }catch{notify("A leitura não foi sincronizada. Abra o dia novamente para tentar.");}
    finally{journeyBusy=false;updateJourneyBanner();if(!$("journeyView").hidden)renderJourney();}
  }
  $("completeDay").onclick=async()=>{
    if(!journey||!activeDay||journeyBusy)return;const day=activeDay,record=dayRecord(day);if(!record)return;
    const done=!record.completed;journeyBusy=true;updateJourneyBanner();
    try{
      if(accountMode==="online")await accountRequest("complete",{planId:journey.id,day,completed:done});
      record.completed=done;if(accountMode!=="online"&&!localJourneySave()){record.completed=!done;throw Error("save failed");}
      notify(done?"Leitura concluída.":"Leitura desmarcada.");
    }catch{notify("Não foi possível atualizar o progresso.");}
    finally{journeyBusy=false;updateJourneyBanner();}
  };
  $("backJourney").onclick=()=>switchView("journey");
  $("savedSearch").addEventListener("input",renderSaved);
  $("generateForm").addEventListener("submit",e=>{e.preventDefault();submit($("topic").value)});
  $("topic").addEventListener("input",()=>{$("inputError").hidden=true;$("contextMemory").checked=false;updateConsent();});
  document.querySelectorAll(".chip").forEach(ch=>ch.onclick=()=>submit(ch.dataset.topic));
  $("navCreate").onclick=()=>switchView("create");$("newDev").onclick=()=>{switchView("create");$("topic").focus()};
  $("navSaved").onclick=()=>switchView("saved");$("navJourney").onclick=()=>switchView("journey");$("home").onclick=e=>{e.preventDefault();switchView("create")};
  $("saveBtn").onclick=async()=>{const exists=saved.some(x=>x.id===current.id);if(await persist(exists?saved.filter(x=>x.id!==current.id):[{...current,created:new Date().toISOString()},...saved]))notify(exists?"Removido dos salvos.":"Devocional salvo "+storageDescription()+".");};
  $("copyBtn").onclick=async()=>{
    const d=current;
    const value=[d.title,"Tema: "+d.topic,"\nVersículo base: "+$("verseRef").textContent,"“"+displayedText(d)+"” ("+displayedLabel(d)+")",...d.paragraphs,...(d.paragraphs.some(prayerMatch)?[]:["Oração: "+defaultPrayer(d)]),"\nEstudo bíblico: "+(currentPassage?.ref||d.study),...(currentPassage?[currentPassage.translation,...currentPassage.verses.map(v=>v.verse+" "+v.text)]:[]),d.context,bibleLink(d.study),...(Array.isArray(d.extra)?d.extra:d.extra?[d.extra]:[]).flatMap(ex=>[ex.ref,ex.context,bibleLink(ex.ref)]),"\nVídeos relacionados:",...currentVideoResults.map(v=>decodeTitle(v.title)+" — "+videoURL(v)),...(displayedLabel(d).includes("BLIVRE")||currentPassage?.version==="blivre"?["Bíblia Livre (BLIVRE), © 2018 Diego Santos, Mario Sérgio e Marco Teles. Fonte: https://ebible.org/details.php?id=porbr2018 · CC BY 4.0 BR: https://creativecommons.org/licenses/by/4.0/br/"]:[]),"\nReferências: https://www.bibliaonline.com.br/ | https://bibleproject.com/pt/"].join("\n\n");
    try{await navigator.clipboard.writeText(value);notify("Devocional copiado.");}catch{const area=document.createElement("textarea");area.value=value;area.style.position="fixed";area.style.opacity="0";document.body.append(area);area.select();let ok=false;try{ok=document.execCommand("copy");}catch{}area.remove();notify(ok?"Devocional copiado.":"Seu navegador não permitiu copiar.");}
  };
  window.AGAPE={get current(){return current},get base(){return displayedText(current)},get translation(){return displayedLabel(current)},get baseRef(){return $("verseRef").textContent},setTranslation,get online(){return accountMode==="online"},get loaded(){return accountLoaded},get email(){return accountName},get fontIndex(){return fontIndex},setFont(index){if(Number.isInteger(index)&&index>=0&&index<fontScales.length){fontIndex=index;updateFont();}},openAccount,loadAccount,switchView,notify,generateTopic(topic){switchView("create");return submit(topic);},openDevotional(d){switchView("create");$("topic").value=d.topic;render(d);$("result").scrollIntoView({behavior:"smooth",block:"start"});}};
  render(current,true);updateAccountUI();loadAccount();
})();
