(function(){
"use strict";
const A=window.AGAPE,C=window.AGAPE_CALENDAR,$=id=>document.getElementById(id);
if(!A||!C)return;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,fn,cls="action")=>{const b=el("button",text,cls);b.type="button";b.onclick=fn;return b;};
const local=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const saveLocal=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v));return true}catch{return false}};
const dateLabel=d=>{try{return new Intl.DateTimeFormat("pt-BR",{dateStyle:"long"}).format(new Date(d+"T12:00:00"));}catch{return d}};
const failText={invalid:"Confira os dados informados.",invalid_credentials:"Senha atual incorreta.",account_unavailable:"E-mail indisponível ou conta já existente.",weak_password:"A senha precisa ter pelo menos 6 caracteres.",rate_limit:"Muitas tentativas. Aguarde alguns minutos.",sign_in_required:"Entre na sua conta para continuar.",not_found:"Este conteúdo não está disponível.",limit:"O limite deste recurso foi atingido.",owner_cannot_leave:"O administrador não pode sair do grupo.",unavailable:"Serviço indisponível. Tente novamente."};
const errorText=e=>failText[e.message]||"Não foi possível concluir. Tente novamente.";
async function request(view,data){
 const url="/api/experience"+(typeof view==="string"?"?"+view:"");
 const res=await fetch(url,data?{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(data),cache:"no-store"}:{headers:{Accept:"application/json"},cache:"no-store"});
 const v=await res.json();if(!res.ok||v.status!=="ok")throw Error(v.status||"unavailable");return v;
}
const get=(view,p={})=>request(new URLSearchParams({view,...p}).toString()),post=(op,p={})=>request(null,{op,...p});
async function copy(value){try{await navigator.clipboard.writeText(value);A.notify("Copiado.");return true;}catch{const t=el("textarea");t.value=value;t.style.position="fixed";t.style.opacity="0";document.body.append(t);t.select();let success=false;try{success=document.execCommand("copy")}catch{}t.remove();A.notify(success?"Copiado.":"Não foi possível copiar automaticamente.");return success;}}
const link=(key,value)=>{const u=new URL(location.origin+location.pathname);u.searchParams.set(key,value);return u.href};
function dialog(id){const d=$(id);if(!d.open)d.showModal();}
function formBusy(f,busy){for(const x of f.querySelectorAll("button"))x.disabled=busy;}
let epoch=0,profile={displayName:"",avatar:false},settingsTimer=null,settingsRevision=0;
const defaults={font:"georgia",scale:1,leading:"comfortable",spacing:"normal",surface:"auto",width:"normal",translation:"ntbbr",season:"auto",engine:"kokoro",engineVersion:"2",preload:"auto",voice:"female",music:"piano"};
const fonts={georgia:'Georgia,"Times New Roman",serif',palatino:'"Palatino Linotype",Palatino,"Book Antiqua",serif',sans:'Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif',times:'"Times New Roman",Times,serif'};
const prefIds={font:"readerFont",scale:"readerScale",leading:"readerLeading",spacing:"readerSpacing",surface:"readerSurface",width:"readerWidth",translation:"readerTranslation",season:"readerSeason",engine:"readerEngine",preload:"readerPreload",voice:"readerVoice",music:"readerMusic"};
// Version 28 stored the old device default even when the user never chose it.
function audioDefaults(previous={}){const next={...previous};if(next.engineVersion!=="2"){if(!next.engine||next.engine==="device")next.engine="kokoro";next.engineVersion="2";}return next;}
let prefs={...defaults,scale:A.fontIndex,...audioDefaults(local("agape.reader.v1",{}))};
let previewVersion="",previewSequence=0;
// Each celebration has its own devotional focus and a discoverable symbolic detail.
const seasonStories={
 ordinary:{title:"A graça no cotidiano",message:"Reconheça a presença de Deus nas pequenas coisas e cultive uma fé que frutifica.",topic:"Fé",mark:"❧",symbol:"O ramo de oliveira",meaning:"O ramo verde lembra a vida que cresce com paciência, mesmo nos dias aparentemente comuns.",ref:"Salmos 1:3"},
 advent:{title:"A esperança se aproxima",message:"Prepare o coração, em oração e vigilância, para a chegada de Cristo.",topic:"Advento",mark:"✧",symbol:"As quatro velas",meaning:"As velas da coroa recordam os quatro domingos de preparação: a luz cresce à medida que o Natal se aproxima.",ref:"Isaías 9:2"},
 christmas:{title:"A luz veio ao mundo",message:"Celebre o nascimento de Jesus: Deus se aproxima de nós na simplicidade e no amor.",topic:"Natal",mark:"✦",symbol:"A estrela e a manjedoura",meaning:"A estrela lembra a luz que guiou os magos; a manjedoura recorda a humildade na qual Cristo nasceu.",ref:"Mateus 2:9–11 · Lucas 2:7"},
 epiphany:{title:"Uma luz para todos os povos",message:"Siga a luz de Cristo, que se revela às nações e convida todos a encontrá-lo.",topic:"Epifania",mark:"✵",symbol:"Os presentes dos magos",meaning:"O ouro, o incenso e a mirra são os presentes trazidos ao menino Jesus pelos magos.",ref:"Mateus 2:11"},
 lent:{title:"Voltar o coração a Deus",message:"Viva um tempo de oração, arrependimento e renovação, preparando-se para a Páscoa.",topic:"Oração",mark:"✝",symbol:"As cinzas",meaning:"As cinzas convidam à humildade e recordam a fragilidade da vida; a Quaresma abre espaço para a conversão.",ref:"Joel 2:12–13"},
 "holy-week":{title:"Até o fim, o amor",message:"Acompanhe, em silêncio e reverência, o caminho de Cristo até a cruz.",topic:"Sexta-feira Santa",mark:"✝",symbol:"O ramo e os espinhos",meaning:"Os ramos recordam a entrada de Jesus em Jerusalém; os espinhos remetem à sua paixão.",ref:"João 12:13 · João 19:2"},
 easter:{title:"Ele vive!",message:"A ressurreição anuncia que a morte não tem a palavra final. Renove sua esperança.",topic:"Ressurreição",mark:"✺",symbol:"A pedra removida",meaning:"O túmulo aberto evoca a descoberta das mulheres na manhã da ressurreição.",ref:"Lucas 24:1–6"},
 ascension:{title:"Os olhos voltados ao céu",message:"Contemple a ascensão de Cristo e a vocação de continuar sua missão no mundo.",topic:"Ascensão",mark:"✧",symbol:"A nuvem de luz",meaning:"As nuvens remetem à ascensão de Jesus diante dos discípulos.",ref:"Atos 1:9"},
 pentecost:{title:"Vem, Espírito Santo",message:"Abra o coração à presença de Deus, que inspira coragem, comunhão e renovação.",topic:"Espírito Santo",mark:"✦",symbol:"A chama",meaning:"As línguas como de fogo recordam a descida do Espírito Santo sobre os discípulos.",ref:"Atos 2:1–4"},
 "corpus-christi":{title:"O pão da vida",message:"Medite sobre a entrega de Cristo e o chamado à comunhão com ele.",topic:"Corpus Christi",mark:"✧",symbol:"O trigo e o cálice",meaning:"O pão e o cálice remetem à Ceia do Senhor e memorial de sua entrega.",ref:"1 Coríntios 11:23–26"},
 reformation:{title:"A Palavra que renova",message:"Reflita sobre a centralidade das Escrituras e a graça recebida pela fé.",topic:"Reforma Protestante",mark:"✥",symbol:"O livro aberto",meaning:"O livro aberto simboliza o valor das Escrituras na tradição reformada.",ref:"Romanos 1:16–17"},
 "all-saints":{title:"Uma grande nuvem de testemunhas",message:"Recorde os exemplos de fé e perseverança que inspiram nossa caminhada cristã.",topic:"Todos os Santos",mark:"✧",symbol:"As pequenas luzes",meaning:"As velas lembram o testemunho de vidas dedicadas a Deus e convidam à perseverança.",ref:"Hebreus 12:1"}
};
let visibleSeason="";
function applySeason(){
 const root=document.documentElement,active=root.dataset.theme==="seasonal",automatic=C.season();
 const selected=C.seasons[prefs.season]?prefs.season:"auto",id=selected==="auto"?automatic.id:selected;
 $("seasonChoice").hidden=!active;
 $("seasonalHero").hidden=!active;$("seasonVerseMark").hidden=!active;
 if(!active){delete root.dataset.season;visibleSeason="";return;}
 root.dataset.season=id;
 $("seasonStatus").textContent=(selected==="auto"?"Tema atual: ":"Tema escolhido: ")+C.seasons[id]+".";
 const story=seasonStories[id];
 $("seasonalKicker").textContent=(selected==="auto"?"Calendário cristão · ":"Tema escolhido · ")+C.seasons[id];
 $("seasonalTitle").textContent=story.title;$("seasonalMessage").textContent=story.message;
 $("seasonalReflect").onclick=()=>A.generateTopic(story.topic);
 $("seasonalSymbolMark").textContent=story.mark;$("seasonVerseMark").textContent=story.mark;
 $("seasonalSymbolName").textContent=story.symbol;$("seasonalSymbolMeaning").textContent=story.meaning;$("seasonalSymbolReference").textContent=story.ref;
 if(visibleSeason!==id){$("seasonalMeaning").hidden=true;$("seasonalSymbol").setAttribute("aria-expanded","false");visibleSeason=id;}
 $("themeColor").setAttribute("content",getComputedStyle(root).getPropertyValue("--bg").trim());
}
$("seasonalSymbol").onclick=()=>{const open=$("seasonalMeaning").hidden;$("seasonalMeaning").hidden=!open;$("seasonalSymbol").setAttribute("aria-expanded",String(open));};
document.addEventListener("agape:theme",()=>{applySeason();renderSeason();});
function applyTranslation(){
 const version=["arc1911","ntbbr","blivre"].includes(prefs.translation)?prefs.translation:"ntbbr";A.setTranslation(version);
 if(previewVersion===version)return;previewVersion=version;
 const seq=++previewSequence;
 $("previewVerse").textContent="Carregando versículo…";
 $("previewReference").textContent="Salmos 23:1 · "+window.SELA_BIBLE.labels[version];
 window.SELA_BIBLE.request("Salmos 23:1",version).then(p=>{if(seq===previewSequence)$("previewVerse").textContent=p.verses.map(v=>v.text).join(" ");}).catch(()=>{if(seq===previewSequence)$("previewVerse").textContent="Prévia indisponível nesta tradução.";});
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)applySeason();});
let seasonDay=C.code(new Date());
setInterval(()=>{const today=C.code(new Date());if(today!==seasonDay){seasonDay=today;applySeason();renderSeason();}},60000);
function applyPrefs(){
 const root=document.documentElement;root.style.setProperty("--reading-font",fonts[prefs.font]||fonts.georgia);root.style.setProperty("--reading-leading",({compact:"1.55",comfortable:"1.85",relaxed:"2.1"})[prefs.leading]||"1.85");root.style.setProperty("--reading-paragraph",prefs.spacing==="wide"?"27px":"17px");root.dataset.readerSurface=prefs.surface;root.dataset.readerWidth=prefs.width;
 if(prefs.season!=="auto"&&!C.seasons[prefs.season])prefs.season="auto";
 for(const [k,id] of Object.entries(prefIds))$(id).value=String(prefs[k]);
 A.setFont(Number(prefs.scale));applySeason();applyTranslation();document.dispatchEvent(new CustomEvent("agape:audioPrefs",{detail:{engine:prefs.engine,preload:prefs.preload,voice:prefs.voice,music:prefs.music}}));
}
async function saveSettings(){
 const rev=++settingsRevision,session=epoch;
 if(!A.online){saveLocal("agape.reader.v1",prefs);$("readerStatus").textContent="Preferências salvas neste dispositivo.";return;}
 $("readerStatus").textContent="Salvando…";
 try{await post("settings",{displayName:profile.displayName,reader:prefs});if(rev===settingsRevision&&session===epoch)$("readerStatus").textContent="Preferências sincronizadas.";}catch(e){if(rev===settingsRevision&&session===epoch)$("readerStatus").textContent=errorText(e);}
}
function scheduleSettings(){clearTimeout(settingsTimer);settingsTimer=setTimeout(saveSettings,300);}
for(const [key,id] of Object.entries(prefIds))$(id).onchange=()=>{prefs[key]=key==="scale"?Number($(id).value):$(id).value;applyPrefs();scheduleSettings();};
document.addEventListener("agape:font",e=>{prefs.scale=e.detail;$(prefIds.scale).value=String(e.detail);scheduleSettings();});
$("resetReader").onclick=()=>{prefs={...defaults};applyPrefs();scheduleSettings();};
$("readerSettings").onclick=()=>{A.switchView("settings");$("readerPreferences").scrollIntoView({behavior:"smooth"});};
function showProfile(){
 $("guestSettings").hidden=A.online;$("memberSettings").hidden=!A.online;
 $("profileEmail").textContent=A.online?A.email:"";$("displayName").value=profile.displayName||"";
 $("removeAvatar").hidden=!profile.avatar;
 $("profileAvatar").replaceChildren();
 if(profile.avatar&&A.online){const img=el("img");img.alt="Sua foto de perfil";img.src="/api/experience?view=avatar&t="+Date.now();$("profileAvatar").append(img);}
 else $("profileAvatar").textContent=(profile.displayName||A.email||"A").charAt(0).toUpperCase();
 const sidebar=document.querySelector(".account-avatar");if(sidebar){let old=sidebar.querySelector("img");old?.remove();if(profile.avatar&&A.online){let img=el("img");img.alt="";img.src="/api/experience?view=avatar&t="+Date.now();sidebar.append(img);}}
}
async function loadProfile(){
 const seq=epoch;showProfile();
 if(!A.online){profile={displayName:"",avatar:false};prefs={...defaults,scale:A.fontIndex,...audioDefaults(local("agape.reader.v1",{}))};applyPrefs();showProfile();return;}
 try{const result=await get("profile");if(seq!==epoch)return;profile=result.profile;const has=Object.keys(profile.reader||{}).length; prefs={...defaults,...(has?audioDefaults(profile.reader):{scale:A.fontIndex})};applyPrefs();showProfile();$("readerStatus").textContent="Preferências da sua conta.";}catch(e){if(seq===epoch)$("profileStatus").textContent=errorText(e);}
}
$("nameForm").onsubmit=async e=>{e.preventDefault();if(!A.online)return;formBusy(e.target,true);const before=profile.displayName;profile.displayName=$("displayName").value.trim();try{await post("settings",{displayName:profile.displayName,reader:prefs});showProfile();$("profileStatus").textContent="Perfil atualizado.";}catch(err){profile.displayName=before;$("profileStatus").textContent=errorText(err);}finally{formBusy(e.target,false);}};
$("avatarFile").onchange=async e=>{const f=e.target.files?.[0];e.target.value="";if(!f||!A.online)return;if(!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size>15*1024*1024){$("profileStatus").textContent="Escolha uma foto JPG, PNG ou WebP de até 15 MB.";return;}
 $("profileStatus").textContent="Enviando foto…";
 try{const image=await createImageBitmap(f);const canvas=document.createElement("canvas");canvas.width=canvas.height=320;const c=canvas.getContext("2d");c.fillStyle="#f4f0ea";c.fillRect(0,0,320,320);const n=Math.min(image.width,image.height);c.drawImage(image,(image.width-n)/2,(image.height-n)/2,n,n,0,0,320,320);image.close();const data=canvas.toDataURL("image/jpeg",.83).split(",")[1];await post("avatar",{image:data});profile.avatar=true;showProfile();$("profileStatus").textContent="Foto atualizada.";}catch(err){$("profileStatus").textContent=errorText(err);}
};
$("removeAvatar").onclick=async()=>{try{await post("avatar_remove");profile.avatar=false;showProfile();$("profileStatus").textContent="Foto removida.";}catch(e){$("profileStatus").textContent=errorText(e);}};
async function credentialChange(form,op,fields,status){
 formBusy(form,true);$(status).textContent="Atualizando…";
 try{const res=await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,...fields})});const result=await res.json();if(!res.ok||result.status!=="ok")throw Error(result.status);form.reset();await A.loadAccount();$(status).textContent="Alteração salva. Outras sessões foram encerradas.";A.notify("Conta atualizada.");}catch(e){$(status).textContent=errorText(e);}finally{for(const x of form.querySelectorAll('input[type="password"]'))x.value="";formBusy(form,false);}
}
$("emailForm").onsubmit=e=>{e.preventDefault();credentialChange(e.target,"change_email",{email:$("newEmail").value,password:$("emailPassword").value},"emailStatus");};
$("passwordForm").onsubmit=e=>{e.preventDefault();if($("newPassword").value!==$("confirmPassword").value){$("passwordStatus").textContent="As novas senhas não conferem.";return;}credentialChange(e.target,"change_password",{password:$("oldPassword").value,newPassword:$("newPassword").value},"passwordStatus");};
$("settingsLogin").onclick=A.openAccount;$("groupsLogin").onclick=A.openAccount;
$("settingsLogout").onclick=()=>A.openAccount();
applyPrefs();
// History, separate from voluntary bookmarks.
let historyMode="list",historyMonth=C.code(new Date()).slice(0,7),historyDay=null,historyOffset=0,historyEntries=[],historyCounts=[],historyMore=false,historySeq=0,historyTab=false,pendingHistory=[],historyWrites=Promise.resolve();
function localHistory(){return local("agape.history.v1",[]);}
async function recordHistory(d){
 const entry={devotional:d,day:C.code(new Date()),createdAt:Date.now()};
 if(A.online){
   const owner=A.email;try{await post("history",{devotional:d,day:entry.day});}catch(e){if(A.online&&A.email===owner){pendingHistory.push(entry);A.notify("Não foi possível sincronizar o histórico. Tente novamente na biblioteca.");}}
 }else{const items=[entry,...localHistory().filter(x=>x.devotional?.id!==d.id)].slice(0,400);if(!saveLocal("agape.history.v1",items))A.notify("Não foi possível salvar o histórico neste dispositivo.");}
}
document.addEventListener("agape:generated",e=>{const write=recordHistory(e.detail);historyWrites=Promise.allSettled([historyWrites,write]);});
async function loadHistory(append=false){
 if(!historyTab)return;const seq=++historySeq,month=historyMode==="calendar"?historyMonth:null;
 if(!append){historyOffset=0;historyEntries=[];historyCounts=[];historyMore=false;}
 $("historyStatus").textContent="Carregando histórico…";
 if(A.online){
  try{
   await historyWrites;if(seq!==historySeq)return;
   const owner=A.email;for(const p of pendingHistory.slice()){if(owner!==A.email)break;await post("history",{devotional:p.devotional,day:p.day});pendingHistory=pendingHistory.filter(x=>x!==p);}
   const result=await get("history",{...(month?{month}:{}),offset:String(historyOffset)});if(seq!==historySeq)return;
   historyEntries.push(...result.entries.filter(x=>x.devotional));historyCounts=result.counts;historyMore=result.more;historyOffset+=result.entries.length;$("historyStatus").textContent="Histórico da sua conta";
  }catch(e){if(seq!==historySeq)return;$("historyStatus").textContent=errorText(e);}
 }else{const rows=localHistory().filter(x=>!month||x.day.startsWith(month));historyEntries=rows;historyCounts=Object.entries(rows.reduce((o,x)=>(o[x.day]=(o[x.day]||0)+1,o),{})).map(([day,count])=>({day,count}));$("historyStatus").textContent="Histórico neste dispositivo. Entre para sincronizar novas leituras.";}
 drawHistory();
}
function drawHistory(){
 $("historyItems").replaceChildren();$("historyMore").hidden=!historyMore;
 if(historyMode==="calendar"){drawCalendar();$("historyCalendar").hidden=false;}else $("historyCalendar").hidden=true;
 const rows=historyEntries.filter(x=>!historyDay||historyDay===x.day);let prior="";
 if(!rows.length){const box=el("div",undefined,"empty");box.append(el("h2","Nenhuma leitura encontrada"),el("p","Os devocionais gerados a partir desta atualização aparecem aqui."),button("Criar devocional",()=>A.switchView("create"),"primary"));$("historyItems").append(box);return;}
 for(const row of rows){if(row.day!==prior){$("historyItems").append(el("h3",dateLabel(row.day),"history-date"));prior=row.day;}const d=row.devotional,b=button("",()=>A.openDevotional(d),"history-row");const t=el("div");t.append(el("strong",d.title),el("small",d.ref+" · "+d.topic));b.append(t,el("span","Ler","row-cta"));$("historyItems").append(b);}
}
function drawCalendar(){
 const [y,m]=historyMonth.split("-").map(Number),first=new Date(y,m-1,1),days=new Date(y,m,0).getDate(),grid=$("calendarGrid"),counts=Object.fromEntries(historyCounts.map(x=>[x.day,x.count]));grid.replaceChildren();
 $("calendarMonth").textContent=new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric"}).format(first);
 for(const d of ["D","S","T","Q","Q","S","S"])grid.append(el("span",d,"calendar-weekday"));
 for(let i=0;i<first.getDay();i++)grid.append(el("span",""));
 for(let n=1;n<=days;n++){const day=historyMonth+"-"+String(n).padStart(2,"0"),count=counts[day]||0,b=button(String(n),()=>{historyDay=day;drawHistory();},"calendar-day"+(day===historyDay?" selected":""));b.setAttribute("aria-label",dateLabel(day)+": "+count+" devocionais");if(count){b.classList.add("has-readings");b.append(el("small",String(count)));}grid.append(b);}
}
function setHistoryTab(on){historyTab=on;$("favoritesPanel").hidden=on;$("historyPanel").hidden=!on;$("favoritesTab").classList.toggle("active",!on);$("historyTab").classList.toggle("active",on);if(on)loadHistory();}
$("favoritesTab").onclick=()=>setHistoryTab(false);$("historyTab").onclick=()=>setHistoryTab(true);
function setHistoryMode(mode){historyMode=mode;historyDay=null;$("historyListMode").classList.toggle("active",mode==="list");$("historyCalendarMode").classList.toggle("active",mode==="calendar");loadHistory();}
$("historyListMode").onclick=()=>setHistoryMode("list");$("historyCalendarMode").onclick=()=>setHistoryMode("calendar");
function monthShift(delta){const [y,m]=historyMonth.split("-").map(Number);historyMonth=C.code(new Date(y,m-1+delta,1)).slice(0,7);historyDay=null;loadHistory();}
$("prevMonth").onclick=()=>monthShift(-1);$("nextMonth").onclick=()=>monthShift(1);$("allMonth").onclick=()=>{historyDay=null;drawHistory();};$("historyMore").onclick=()=>loadHistory(true);
// Select text natively using mouse drag or touch selection handles.
let marks=[],markEntry="",markSeq=0,selection=null;
function blocks(){const result=[];for(const [selector,key] of [["#verseText","base"],["#devText p","reflection"],["#passageText p","scripture"],["#studyText","context"],["#extraStudy .extra-passage>p","extra"]]){document.querySelectorAll(selector).forEach((node,i)=>result.push({node,key:key+"-"+i}));}return result;}
function localMarks(id){return local("agape.marks.v1",{})[id]||[];}
function storeMarks(id,list){const all=local("agape.marks.v1",{});all[id]=list;return saveLocal("agape.marks.v1",all);}
function removeWrappers(){for(const tag of document.querySelectorAll("#reading .reader-mark")){tag.replaceWith(document.createTextNode(tag.textContent));}for(const {node} of blocks())node.normalize();}
function paintMarks(){
 removeWrappers();if(markEntry!==A.current.id)return;
 for(const {node,key} of blocks()){
  const value=node.textContent,segments=[];
  for(const mark of marks)for(const segment of mark.segments||[])if(segment.block===key&&value.slice(segment.start,segment.end)===segment.quote)segments.push({...segment,id:mark.id,kind:mark.kind});
  if(!segments.length)continue;
  const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);let text,offset=0;const nodes=[];while(text=walker.nextNode()){nodes.push({text,start:offset,end:offset+text.length});offset+=text.length;}
  for(const n of nodes){const matches=segments.filter(s=>s.start<n.end&&s.end>n.start);if(!matches.length)continue;const points=[...new Set([n.start,n.end,...matches.flatMap(s=>[Math.max(n.start,s.start),Math.min(n.end,s.end)])])].sort((a,b)=>a-b),frag=document.createDocumentFragment();
   for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1],piece=value.slice(a,b),mark=matches.filter(s=>s.start<=a&&s.end>=b).at(-1);if(!mark)frag.append(document.createTextNode(piece));else{const tag=el("span",piece,"reader-mark "+mark.kind);tag.dataset.markId=mark.id;frag.append(tag);}}
   n.text.replaceWith(frag);
  }
 }
}
async function loadMarks(){
 const id=A.current.id,seq=++markSeq;markEntry=id;marks=A.online?[]:localMarks(id);paintMarks();
 if(A.online)try{const result=await get("marks",{entry:id});if(seq!==markSeq||A.current.id!==id)return;marks=result.marks;paintMarks();}catch{}
}
function captureSelection(){
 const s=window.getSelection();if(!s||s.isCollapsed||!s.rangeCount||$("createView").hidden){$("selectionBar").hidden=true;return;}
 const r=s.getRangeAt(0),reading=$("reading");if(!reading.contains(r.startContainer)||!reading.contains(r.endContainer)){selection=null;$("selectionBar").hidden=true;return;}
 const segments=[];
 for(const {node,key} of blocks()){
  if(!r.intersectsNode(node))continue;const value=node.textContent;let start=0,end=value.length;
  if(node.contains(r.startContainer)){const pre=document.createRange();pre.selectNodeContents(node);pre.setEnd(r.startContainer,r.startOffset);start=pre.toString().length;}
  if(node.contains(r.endContainer)){const pre=document.createRange();pre.selectNodeContents(node);pre.setEnd(r.endContainer,r.endOffset);end=pre.toString().length;}
  if(end>start&&value.slice(start,end).trim())segments.push({block:key,start,end,quote:value.slice(start,end)});
 }
 if(!segments.length||segments.length>20||segments.some(s=>s.quote.length>6000)){selection=null;$("selectionBar").hidden=true;return;}
 selection={entry:A.current.id,segments};$("selectionBar").hidden=false;
}
let selectionTimer;document.addEventListener("selectionchange",()=>{clearTimeout(selectionTimer);selectionTimer=setTimeout(captureSelection,110);});
document.addEventListener("pointerup",()=>{clearTimeout(selectionTimer);selectionTimer=setTimeout(captureSelection,120);});
$("selectionBar").addEventListener("pointerdown",e=>e.preventDefault());
async function addMark(kind){
 const captured=selection;if(!captured||captured.entry!==A.current.id)return;
 const mark={id:crypto.randomUUID(),kind,segments:captured.segments};
 try{if(A.online)await post("mark",{entry:captured.entry,mark});else if(!storeMarks(captured.entry,[...marks,mark]))throw Error("unavailable");
  if(A.current.id===captured.entry){marks.push(mark);window.getSelection()?.removeAllRanges();selection=null;$("selectionBar").hidden=true;paintMarks();A.notify("Trecho marcado.");}
 }catch(e){A.notify(errorText(e));}
}
$("highlightText").onclick=()=>addMark("highlight");$("underlineText").onclick=()=>addMark("underline");$("cancelSelection").onclick=()=>{selection=null;window.getSelection()?.removeAllRanges();$("selectionBar").hidden=true;};
async function unmark(id){try{if(A.online)await post("unmark",{entry:markEntry,id});else if(!storeMarks(markEntry,marks.filter(m=>m.id!==id)))throw Error("unavailable");marks=marks.filter(m=>m.id!==id);paintMarks();drawMarks();}catch(e){A.notify(errorText(e));}}
function drawMarks(){const list=$("marksList");list.replaceChildren();if(!marks.length){list.append(el("p","Selecione um trecho da leitura para começar."));return;}for(const m of marks){const row=el("div",undefined,"mark-row");row.append(el("p",m.segments.map(s=>s.quote).join(" … "),m.kind==="underline"?"underlined-preview":"highlight-preview"),button("Remover",()=>unmark(m.id)));list.append(row);}}
$("marksButton").onclick=()=>{drawMarks();dialog("marksDialog");};$("closeMarks").onclick=()=>$("marksDialog").close();
$("reading").addEventListener("click",e=>{if(e.target.closest(".reader-mark")&&window.getSelection()?.isCollapsed){drawMarks();dialog("marksDialog");}});
document.addEventListener("agape:reading",()=>{selection=null;$("selectionBar").hidden=true;loadMarks();});document.addEventListener("agape:passage",paintMarks);
// Story maker. Original photographic backgrounds, rendered locally as a 9:16 PNG.
let shared=null,shareToken=null,storyBg=0,storyImage=new Image(),storyReady=false;
storyImage.onload=()=>{storyReady=true;if($("shareDialog").open)drawStory();};storyImage.src="/story-backgrounds.jpg";
function wrap(ctx,text,width){const lines=[];for(const paragraph of String(text).replace(/[ \t]+([,.;:!?])/g,"$1").split("\n")){let line="";for(const word of paragraph.split(/\s+/)){const next=line?line+" "+word:word;if(ctx.measureText(next).width>width&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);}return lines;}
function drawStory(){
 if(!shared)return;const canvas=$("storyCanvas"),ctx=canvas.getContext("2d"),w=1080,h=1920;ctx.fillStyle="#343039";ctx.fillRect(0,0,w,h);
 if(storyBg<3&&storyReady){const sw=storyImage.width/3,sh=storyImage.height,dh=sw*h/w;ctx.drawImage(storyImage,storyBg*sw,(sh-dh)/2,sw,dh,0,0,w,h);const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,"rgba(15,13,18,.40)");grad.addColorStop(.42,"rgba(15,13,18,.59)");grad.addColorStop(1,"rgba(15,13,18,.35)");ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);}
 else{const grad=ctx.createLinearGradient(0,0,w,h);grad.addColorStop(0,"#514052");grad.addColorStop(1,"#29262d");ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);}
 ctx.fillStyle="#f8f1e9";ctx.textAlign="center";ctx.font="500 34px system-ui";ctx.fillText("ÁGAPE  JOURNEY",w/2,235);ctx.strokeStyle="#dfba91";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(480,285);ctx.lineTo(600,285);ctx.stroke();
 const verse=$("storyContent").value==="verse";let text=verse?"“"+shared.base+"”":shared.devotional.title+"\n"+shared.devotional.paragraphs[0];
 const ref=verse?(shared.baseRef||shared.devotional.ref)+" · "+shared.translation:shared.devotional.topic;
 let size=verse?66:60,lines=[];for(;size>=29;size-=3){ctx.font=size+"px Georgia";lines=wrap(ctx,text,850);if(lines.length*size*1.37<1090)break;}
 if(lines.length*size*1.37>1090){const max=Math.floor(1090/(size*1.37));lines=lines.slice(0,max);lines[max-1]=lines[max-1].replace(/\s+\S*$/,"")+"…";}
 const step=size*1.37,start=910-(lines.length*step)/2;
 ctx.font=size+"px Georgia";lines.forEach((line,i)=>ctx.fillText(line,w/2,start+i*step,890));ctx.font="500 36px system-ui";ctx.fillStyle="#f3d9bd";ctx.fillText(ref,w/2,start+lines.length*step+60,870);ctx.fillStyle="#f8f1e9";ctx.font="30px system-ui";ctx.fillText("Um momento com a Palavra",w/2,1707);if(verse&&shared.translation.includes("BLIVRE")){ctx.font="21px system-ui";ctx.fillText("BLIVRE © 2018 Diego Santos, Mario Sérgio e Marco Teles",w/2,1755,960);ctx.fillText("ebible.org/details.php?id=porbr2018 · CC BY 4.0 BR",w/2,1784,960);}
}
function shareUi(){const yes=!!shareToken;$("makeShare").hidden=yes;$("shareUrl").hidden=!yes;$("copyShare").hidden=!yes;$("revokeShare").hidden=!yes;$("shareUrl").value=yes?link("share",shareToken):"";}
$("shareBtn").onclick=async()=>{shared={devotional:A.current,base:A.base,baseRef:A.baseRef,translation:A.translation};shareToken=null;shareUi();$("shareStatus").textContent="O site ainda está em beta privado; o link funciona para quem tem acesso.";dialog("shareDialog");drawStory();if(A.online)try{const id=shared.devotional.id,result=await get("share_owned",{entry:id});if(shared?.devotional.id===id){shareToken=result.token;shareUi();}}catch{}};
$("closeShare").onclick=()=>$("shareDialog").close();$("storyContent").onchange=drawStory;for(const b of document.querySelectorAll(".background-option"))b.onclick=()=>{storyBg=Number(b.dataset.bg);for(const other of document.querySelectorAll(".background-option"))other.classList.toggle("active",other===b);drawStory();};
const storyFile=()=>new Promise((resolve,reject)=>{$("storyCanvas").toBlob(b=>b?resolve(new File([b],"agape-journey-story.png",{type:"image/png"})):reject(Error("unavailable")),"image/png");});
function download(file){const a=el("a");a.download=file.name;a.href=URL.createObjectURL(file);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);}
let cachedStory=null;function prepareStoryFile(){cachedStory=null;storyFile().then(f=>cachedStory=f).catch(()=>{});}
const origDraw=drawStory;
drawStory=function(){origDraw();prepareStoryFile();};
$("downloadStory").onclick=async()=>{try{download(cachedStory||await storyFile());A.notify("Imagem pronta para publicar nos Stories.");}catch(e){A.notify(errorText(e));}};
$("shareStory").onclick=()=>{const file=cachedStory;if(file&&navigator.canShare?.({files:[file]})&&navigator.share){navigator.share({files:[file],title:shared.devotional.title}).catch(e=>{if(e.name!=="AbortError")download(file);});}else $("downloadStory").click();};
$("makeShare").onclick=async()=>{if(!A.online){$("shareDialog").close();A.openAccount();return;}$("makeShare").disabled=true;try{const r=await post("share",{devotional:shared.devotional});shareToken=r.token;shareUi();$("shareStatus").textContent="Link criado. Compartilhe com quem tem acesso ao aplicativo.";}catch(e){$("shareStatus").textContent=errorText(e);}finally{$("makeShare").disabled=false;}};
$("copyShare").onclick=()=>copy($("shareUrl").value);
$("revokeShare").onclick=async()=>{if(!shareToken||!confirm("Desativar este link? Quem o possui não poderá mais abrir a leitura por ele."))return;try{await post("revoke_share",{token:shareToken});shareToken=null;shareUi();$("shareStatus").textContent="Link desativado.";}catch(e){$("shareStatus").textContent=errorText(e);}};
// Reading groups: explicit joining, sharing and per-member progress.
let selectedGroup=null,groupData=null,groupSeq=0,pendingInvite=new URLSearchParams(location.search).get("group");
async function groupHome(){
 const seq=++groupSeq;selectedGroup=null;groupData=null;$("groupsGuest").hidden=A.online;$("groupsMember").hidden=!A.online;$("groupHome").hidden=false;$("groupDetail").hidden=true;$("groupList").replaceChildren();$("groupStatus").textContent="";
 if(!A.online)return;
 if(pendingInvite)$("groupInvite").value=pendingInvite;
 try{const r=await get("groups");if(seq!==groupSeq)return;if(!r.groups.length)$("groupList").append(el("p","Nenhum grupo ainda. Crie um ou aceite um convite.","small-note"));for(const g of r.groups){const b=button("",()=>openGroup(g.id),"group-card");b.append(el("span",g.name.charAt(0).toUpperCase(),"group-avatar"));const data=el("div");data.append(el("strong",g.name),el("small",g.members+" participante"+(g.members===1?"":"s")));b.append(data,el("span","Abrir","row-cta"));$("groupList").append(b);}}catch(e){if(seq===groupSeq)$("groupStatus").textContent=errorText(e);}
}
async function openGroup(id){
 const seq=++groupSeq;selectedGroup=id;$("groupStatus").textContent="Carregando grupo…";
 try{const data=await get("group",{group:id});if(seq!==groupSeq)return;groupData=data;$("groupHome").hidden=true;$("groupDetail").hidden=false;$("groupTitle").textContent=data.group.name;
  $("groupMembers").textContent=data.members.length+" participantes · "+data.members.map(m=>m.name+(m.self?" (você)":"")).join(", ");
  $("copyInvite").hidden=$("rotateInvite").hidden=!data.group.owner;$("leaveGroup").hidden=data.group.owner;
  $("groupReadings").replaceChildren();
  if(!data.readings.length)$("groupReadings").append(el("p","Compartilhe a primeira leitura para começar.","small-note"));
  for(const r of data.readings){const row=el("div",undefined,"group-reading");const d=r.devotional;row.append(el("h3",d.title),el("p",d.ref+" · "+r.author,"small-note"));const actions=el("div",undefined,"group-actions");actions.append(button("Ler",()=>A.openDevotional(d),"primary"),button(r.mine?"Desmarcar":"Marcar como lido",async()=>{try{await post("group_complete",{group:id,reading:r.id,completed:!r.mine});openGroup(id);}catch(e){A.notify(errorText(e));}}));row.append(actions,el("p",r.completed+" de "+data.members.length+" concluíram","small-note"));const progress=el("progress");progress.max=Math.max(1,data.members.length);progress.value=r.completed;row.append(progress);$("groupReadings").append(row);}
  $("groupStatus").textContent="";
 }catch(e){if(seq===groupSeq)$("groupStatus").textContent=errorText(e);}
}
$("createGroupForm").onsubmit=async e=>{e.preventDefault();formBusy(e.target,true);try{const r=await post("group_create",{name:$("groupName").value});e.target.reset();openGroup(r.id);}catch(err){$("groupStatus").textContent=errorText(err);}finally{formBusy(e.target,false);}};
$("joinGroupForm").onsubmit=async e=>{e.preventDefault();formBusy(e.target,true);let invite=$("groupInvite").value.trim();try{invite=new URL(invite).searchParams.get("group")||invite;}catch{}try{const r=await post("group_join",{invite});pendingInvite=null;e.target.reset();if(new URLSearchParams(location.search).has("group"))history.replaceState(null,"",location.pathname);openGroup(r.id);}catch(err){$("groupStatus").textContent=errorText(err);}finally{formBusy(e.target,false);}};
$("backGroups").onclick=groupHome;$("copyInvite").onclick=()=>{if(groupData?.group.invite)copy(link("group",groupData.group.invite));};
$("rotateInvite").onclick=async()=>{if(!selectedGroup||!confirm("Gerar um novo convite e invalidar o anterior?"))return;try{await post("group_rotate",{group:selectedGroup});openGroup(selectedGroup);A.notify("Convite renovado.");}catch(e){A.notify(errorText(e));}};
$("leaveGroup").onclick=async()=>{if(!selectedGroup||!confirm("Sair deste grupo de leitura?"))return;try{await post("group_leave",{group:selectedGroup});groupHome();}catch(e){A.notify(errorText(e));}};
$("addGroupReading").onclick=async()=>{if(!selectedGroup||!confirm("Compartilhar “"+A.current.title+"” com este grupo? Suas anotações e marcações não serão enviadas."))return;try{await post("group_add",{group:selectedGroup,devotional:A.current});openGroup(selectedGroup);A.notify("Leitura compartilhada.");}catch(e){A.notify(errorText(e));}};
// The calendar adjusts to the visitor's date; live suggestions are independent of it.
function renderSeason(){
 const data=C.get(),period=C.season();
 const periodTopics={advent:"Advento",christmas:"Natal",lent:"Fé","holy-week":"Sexta-feira Santa",easter:"Ressurreição"};
 const periodDescriptions={advent:"Preparação para o nascimento de Cristo",christmas:"Celebração do nascimento de Cristo",lent:"Tempo de oração, arrependimento e renovação", "holy-week":"Memória da paixão de Cristo",easter:"Esperança da ressurreição"};
 const current=data.current;
 const feature=periodTopics[period.id]?{name:period.label,topic:periodTopics[period.id],description:periodDescriptions[period.id],day:null}:current;
 $("seasonFeature").hidden=!feature||document.documentElement.dataset.theme==="seasonal";
 if(feature){$("seasonName").textContent=feature.name;$("seasonDate").textContent=feature.day?dateLabel(feature.day):"Tempo litúrgico atual";$("seasonDesc").textContent=feature.description;$("seasonRead").onclick=()=>A.generateTopic(feature.topic);}
 $("christianDates").replaceChildren();
 const rows=[...data.year];if(data.upcoming.length&&data.upcoming[0].date.getFullYear()!==new Date().getFullYear())rows.push(...data.upcoming.slice(0,4));
 for(const item of rows){const row=button("",()=>{$("calendarDialog").close();A.generateTopic(item.topic);},"history-row");const t=el("div");t.append(el("strong",item.name),el("small",dateLabel(item.day)+" · "+item.description));row.append(t,el("span","Refletir","row-cta"));$("christianDates").append(row);}
}
$("openCalendar").onclick=()=>{renderSeason();dialog("calendarDialog");};$("closeCalendar").onclick=()=>$("calendarDialog").close();
async function loadTrends(){
 const list=$("trendsList");
 list.setAttribute("aria-busy","true");
 let rows=[];
 try{const r=await fetch("/api/discover"),v=await r.json();if(v.status==="ok"&&v.suggestions?.length)rows=v.suggestions;}catch{}
 if(!rows.length)rows=[{topic:"Esperança em tempos de mudança",reason:"Reflexão para hoje"},{topic:"Paz e cuidado com o próximo",reason:"Vida em comunidade"},{topic:"Gratidão e recomeços",reason:"Caminhada espiritual"}];
 list.replaceChildren();for(const x of rows){const b=button("",()=>A.generateTopic(x.topic),"trend-card");b.append(el("span",x.reason,"trend-reason"),el("strong",x.topic),el("span","Gerar leitura","trend-action"));list.append(b);}
 list.setAttribute("aria-busy","false");
}
renderSeason();loadTrends();
let lastRefresh=Date.now();document.addEventListener("visibilitychange",()=>{if(!document.hidden){renderSeason();if(Date.now()-lastRefresh>900000){lastRefresh=Date.now();loadTrends();}}});
document.addEventListener("agape:view",e=>{if(e.detail==="saved"&&historyTab)loadHistory();if(e.detail==="settings")showProfile();if(e.detail==="groups")groupHome();});
let lastAccount="";
function accountChanged(){
 const key=A.online?A.email:"guest";if(key!==lastAccount){lastAccount=key;epoch++;clearTimeout(settingsTimer);pendingHistory=[];historyEntries=[];historySeq++;groupData=null;selectedGroup=null;groupSeq++;profile={displayName:"",avatar:false};$("profileStatus").textContent="";loadProfile();loadMarks();if(historyTab&&!$("savedView").hidden)loadHistory();if(!$("groupsView").hidden)groupHome();}
 if(pendingInvite&&A.loaded&&$("groupsView").hidden)A.switchView("groups");
}
document.addEventListener("agape:account",accountChanged);
if(A.loaded)accountChanged();else loadMarks();
const incomingShare=new URLSearchParams(location.search).get("share");
if(incomingShare)get("share",{token:incomingShare}).then(r=>{if(r.devotional){A.openDevotional(r.devotional);A.notify("Devocional compartilhado.");}}).catch(()=>A.notify("O link está indisponível ou foi desativado."));
})();
