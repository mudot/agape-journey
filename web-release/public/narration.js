/* Ágape Journey — on-device PT-BR narration, optional Tiny-Voca and quiet prayer music. */
(()=>{
  "use strict";
  const byId=id=>document.getElementById(id);
  const tracks={piano:{name:"Piano sereno",file:"piano.mp3"},cordas:{name:"Cordas de paz",file:"cordas.mp3"},aurora:{name:"Aurora suave",file:"aurora.mp3"},none:{name:"Sem música"}};
  const getPrefs=()=>({engine:byId("readerEngine")?.value||"kokoro",preload:byId("readerPreload")?.value||"auto",systemVoice:byId("readerSystemVoice")?.value||"",voice:byId("readerVoice")?.value==="male"?"male":"female",music:tracks[byId("readerMusic")?.value]?byId("readerMusic").value:"piano"});
  let prefs=getPrefs(),context=null,engine=null,engineMode=null,ready=null,resolveReady,rejectReady,timer=null,serial=0,active=null,musicPreview=null,idleTimer=null,warmPending=false,prefetchPromise=null,resolvePrefetch=null,backgroundStatus="",warmTimer=null,autoAttempt=0;
  const warmRequested=new Map(),preparedAudio=new Map(),preparation=new Map();
  let generating=false,generatedReading=false,warmAgain=false,warmWatch=null,warmRetries=0,warmBlocked=false,recoveryMode=false;
  const warming=new Set();
  const CACHE_VERSION="agape-a456470",CACHE_NAME="tiny-voca-ptbr-"+CACHE_VERSION;
  const memory=navigator.deviceMemory||0,connection=navigator.connection;
  const preparedLimit=(memory&&memory<=2?24:!memory||memory<=4?32:40)*1024*1024;
  const signatureFor=(voice,speed,text)=>JSON.stringify([voice,speed,text]);
  const isMobile=()=>navigator.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(matchMedia("(pointer:coarse)").matches&&innerWidth<=1024);
  function preferredProvider(){
    // The smaller CPU/SIMD runtime is normally much quicker to start on phones and constrained connections.
    return isMobile()||(memory&&memory<=4)||connection?.saveData||/^[23]g$|^slow-2g$/.test(connection?.effectiveType||"")||!navigator.gpu?"wasm":"webgpu";
  }
  const cacheURL=path=>new URL("/voice/"+path+"?v="+CACHE_VERSION,location.origin).href;
  async function cachedVoice(provider){
    try{
      const cache=await caches.open(CACHE_NAME);
      const has=async path=>{const value=await cache.match(cacheURL(path));return !!value;};
      const results=await Promise.all([has("assets/model.onnx"),has("assets/model.onnx.s4.gz"),
        has("assets/dizione/data/lexicon.tsv"),has("assets/dizione/data/open_table.json"),
        has(provider==="webgpu"?"ort/ort-wasm-simd-threaded.jsep.wasm":"ort/ort-wasm-simd-threaded.wasm")]);
      return (results[0]||(typeof DecompressionStream==="function"&&results[1]))&&results.slice(2).every(Boolean);
    }catch{return false;}
  }
  function usedVoice(){try{return localStorage.getItem("agape.voice.used.v1")==="1";}catch{return false;}}
  function markUsed(){try{localStorage.setItem("agape.voice.used.v1","1");}catch{}}
  function releaseIdle(){
    clearTimeout(idleTimer);
    idleTimer=setTimeout(()=>{if(!active&&engine)terminateEngine(new Error("Sessão de voz ociosa"));},
      memory&&memory<=2?240000:isMobile()?480000:600000);
  }
  function backgroundText(message){
    backgroundStatus=message;setText("voicePreparationStatus",message);renderPreparation();
  }
  function canAutoDownload(){
    return !connection?.saveData&&!/^[23]g$|^slow-2g$/.test(connection?.effectiveType||"")&&connection?.type!=="cellular";
  }
  async function cachedKokoro(){
    try{
      const old=await caches.open("kokoro-ptbr-1939ad2-v1"),cached=await old.match("https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx");if(cached)return true;
      const c=await caches.open("kokoro-ptbr-1939ad2-pack-v2");
      return (await Promise.all([1,2,3,4].map(n=>c.match(new URL("/voice/kokoro/packed/model-q8-0"+n+".bin",location.origin).href)))).every(Boolean);
    }catch{return false;}
  }
  function canWarmSession(){return !(memory&&memory<=2)||generating||generatedReading;}
  function renderPreparation(){
    const el=byId("audioPreparationSummary");if(!el)return;
    el.hidden=getPrefs().engine!=="kokoro"||getPrefs().preload==="off"||!generatedReading;
    if(el.hidden)return;
    const prayer=preparation.get("prayer"),dev=preparation.get("dev");
    el.textContent=prayer||dev?"Oração: "+(prayer||"em fila")+" · Devocional: "+(dev||"em fila"):(backgroundStatus||"Preparando áudio automaticamente…");
  }
  function setPreparation(scope,message){preparation.set(scope,message);renderPreparation();}
  function cancelWarmWatch(){clearTimeout(warmWatch);warmWatch=null;warming.clear();}
  function pendingStatus(message,label){
    for(const scope of ["prayer","dev"]){if(preparedAudio.has(scope))continue;setPreparation(scope,label);if(!active||active.kind!==scope)setText(ids[scope].status,message);}
  }
  function recoverWarm(){
    const retry=warmRetries++===0;recoveryMode=true;warmBlocked=!retry;
    terminateEngine(new Error("Síntese neural sem resposta"));
    pendingStatus(retry?"Reiniciando voz neural em modo leve…":"Não foi possível preparar o áudio. Toque para tentar novamente.",retry?"reiniciando":"toque para tentar");
    if(retry){autoAttempt=0;scheduleWarm(0);}
  }
  function watchWarm(){
    clearTimeout(warmWatch);warmWatch=null;if(!warming.size||active||document.hidden)return;
    warmWatch=setTimeout(()=>{if(warming.size&&!active&&!document.hidden)recoverWarm();},45000);
  }
  function watchSpeak(s){
    clearTimeout(s.synthesisTimer);if(s.done||s.started)return;
    s.synthesisTimer=setTimeout(()=>{
      if(active!==s||s.done||s.started)return;
      recoveryMode=true;warmBlocked=true;
      terminateEngine(new Error("Síntese neural sem resposta"));
      pendingStatus("Preparo interrompido. Toque para tentar novamente.","toque para tentar");
      fail(s,{message:"Síntese sem resposta",publicMessage:"A voz neural não respondeu. Toque para tentar novamente em modo leve."});
    },60000);
  }
  function resetWarm(clearClips=false){
    clearTimeout(warmTimer);cancelWarmWatch();warmRequested.clear();if(clearClips){preparedAudio.clear();preparation.clear();warmRetries=0;warmBlocked=false;renderPreparation();}
    engine?.postMessage({type:clearClips?"resetReading":"cancelWarm"});
  }
  function readingVisible(){return !byId("createView")?.hidden;}
  function bibleLoading(){return /^Carregando /i.test(byId("passageStatus")?.textContent||"");}
  function generationBusy(){return byId("generationWait")&&!byId("generationWait").hidden;}
  function scheduleWarmClip(){
    clearTimeout(warmTimer);
    if(!engine||engineMode!=="kokoro"||resolveReady||!ready||active||document.hidden||!readingVisible()||!generatedReading||generating||generationBusy()||warmBlocked||getPrefs().preload==="off")return;
    warmTimer=setTimeout(()=>{
      if(!engine||engineMode!=="kokoro"||active||document.hidden||!readingVisible()||!generatedReading||generating||generationBusy()||warmBlocked||getPrefs().preload==="off")return;
      const p=getPrefs(),voice=p.voice==="male"?1:0;
      const warm=(scope,text,speed)=>{
        if(!text)return;
        const signature=signatureFor(voice,speed,text);
        if(preparedAudio.get(scope)?.signature===signature||warmRequested.get(scope)===signature)return;
        preparedAudio.delete(scope);
        warmRequested.set(scope,signature);warming.add(scope);watchWarm();
        engine.postMessage({type:"warm",text,voice,speed,scope,signature,handoff:true,maxPreparedBytes:scope==="prayer"?8*1024*1024:preparedLimit-8*1024*1024});
        setPreparation(scope,"em fila");
        const state=byId(ids[scope].play)?.dataset.state;
        if(!state||state==="idle")setText(ids[scope].status,"Preparando áudio em segundo plano…");
      };
      // Prepare the complete prayer first. Then fill the bounded PCM cache
      // with the entire devotional, in order, without discarding its beginning.
      warm("prayer",content("prayer").trim(),.92);
      if(p.music!=="none"&&canAutoDownload())primeMusic(p.music).catch(()=>{});
      if(!bibleLoading()&&canWarmSession())warm("dev",content("dev").trim(),1);
    },generatedReading?0:60);
  }
  async function maybeWarm(force=false){
    const mode=getPrefs().engine;
    if(active||document.hidden||(!force&&getPrefs().preload==="off"&&mode==="kokoro"))return;
    if(mode==="device"||mode==="kokoro"&&warmBlocked&&!force)return;
    if(force){warmBlocked=false;warmRetries=0;}
    if(warmPending){if(generatedReading||generating)warmAgain=true;return;}
    if(mode==="kokoro"&&engineMode==="kokoro"&&ready){if(force&&!resolveReady)backgroundText("Voz pronta para ouvir.");if(!resolveReady)scheduleWarmClip();return;}
    if(!force&&Date.now()-autoAttempt<15000)return;
    warmPending=true;autoAttempt=Date.now();
    try{
      if(mode==="kokoro"){
        const cached=await cachedKokoro();
        if(!force&&!cached&&!canAutoDownload()){backgroundText("Aguardando conexão rápida ou preparo manual.");return;}
        if(active||getPrefs().engine!=="kokoro"||document.hidden)return;
        if(force||canWarmSession()){
          backgroundText("Preparando voz em segundo plano…");
          await loadEngine("wasm","kokoro",!force);if(!active){backgroundText("Voz pronta para ouvir.");scheduleWarmClip();releaseIdle();}
        }else{
          backgroundText("Baixando arquivos em segundo plano…");
          const prepared=await prefetchKokoro();if(!active){backgroundText(prepared?.cached?"Arquivos prontos. A voz inicia ao ouvir.":"Preparo indisponível. Tente ao ouvir.");releaseIdle();}
        }
      }else if(!engine&&usedVoice()&&!connection?.saveData&&!(memory&&memory<=2)&&await cachedVoice(preferredProvider())){
        await loadEngine(preferredProvider(),"tiny",true);if(!active)releaseIdle();
      }
    }catch{if(mode==="kokoro"&&!active){warmBlocked=true;pendingStatus("Não foi possível preparar a voz. Toque para tentar novamente.","toque para tentar");backgroundText("Não foi possível preparar em segundo plano. Tente ao ouvir.");}}
    finally{warmPending=false;if(warmAgain){warmAgain=false;autoAttempt=0;scheduleWarm(0);}}
  }
  function scheduleWarm(delay=120){
    if(document.hidden)return;
    // Do not wait for all images or a long idle callback to start the network fetch.
    setTimeout(()=>void maybeWarm(),delay);
  }
  const decodedMusic=new Map(),musicFiles=new Map();
  const setText=(id,text)=>{const el=byId(id);if(el&&el.textContent!==text)el.textContent=text;};
  const ids={dev:{play:"devAudioPlay",stop:"devAudioStop",progress:"devAudioProgress",status:"devAudioStatus",label:"devocional"},prayer:{play:"prayerAudioPlay",stop:"prayerAudioStop",progress:"prayerAudioProgress",status:"prayerAudioStatus",label:"oração"},preview:{play:"testVoice",status:"audioPreviewStatus",label:"voz"}};
  function ui(kind,state,message,progress){
    const i=ids[kind];if(!i)return;
    const b=byId(i.play);const stop=byId(i.stop),bar=byId(i.progress);
    if(b){
      const playing=state==="playing"||state==="buffering",busy=state==="loading",paused=state==="paused";
      if(kind==="preview")b.textContent=playing?"Pausar voz":busy?"Cancelar prévia":paused?"Continuar voz":"Ouvir voz";
      else{
        b.querySelector(".audio-icon").textContent=playing?"❚❚":busy?"…":"▶";
        b.setAttribute("aria-label",(playing?"Pausar ":busy?"Cancelar preparação: ":paused?"Continuar ":"Reproduzir ")+i.label);
        b.setAttribute("aria-pressed",String(playing));
      }
      b.dataset.state=state;
    }
    if(stop)stop.disabled=!(["playing","loading","buffering","paused"].includes(state));
    if(bar&&Number.isFinite(progress))bar.value=Math.min(1,Math.max(0,progress));
    if(message!==undefined)setText(i.status,message);
    if(kind==="dev"){
      const t=byId("listenDevotional");if(t)t.setAttribute("aria-pressed",String(state==="playing"||state==="loading"||state==="buffering"));
    }
  }
  function unlock(){
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtx)throw new Error("Web Audio não disponível");
    if(!context||context.state==="closed")context=new AudioCtx();
    // Called synchronously by a click before downloads or inference.
    if(context.state!=="running")return context.resume();
    return Promise.resolve();
  }
  function instantStop(node){try{node?.stop();}catch{}try{node?.disconnect();}catch{}}
  function haltMusicPreview(message=""){
    if(!musicPreview)return;let old=musicPreview;musicPreview=null;instantStop(old.source);try{old.gain?.disconnect();}catch{}
    byId("testMusic").textContent="Ouvir trilha";if(message)setText("audioPreviewStatus",message);
  }
  function terminateEngine(error){
    clearTimeout(timer);timer=null;clearTimeout(idleTimer);idleTimer=null;clearTimeout(warmTimer);cancelWarmWatch();warmRequested.clear();
    if(rejectReady)rejectReady(error);resolveReady=null;rejectReady=null;
    resolvePrefetch?.({cached:false});resolvePrefetch=null;prefetchPromise=null;
    engine?.terminate();engine=null;engineMode=null;ready=null;
  }
  function ensureEngine(mode){
    if(engine&&engineMode===mode)return;
    if(engine)terminateEngine(new Error("Motor alterado"));
    engineMode=mode;
    engine=new Worker(mode==="kokoro"?"/voice/kokoro-worker.js?v=42":"/voice/worker.js?v=33",{type:"module",name:"agape-"+mode});
    const worker=engine;
    engine.onmessage=({data:m})=>{
      if(engine!==worker)return;const s=active;
      if(m.type==="status"){
        const pct=Number.isFinite(m.progress)?" · "+Math.round(m.progress*100)+"%":"";
        if(s&&!s.started&&!s.done)ui(s.kind,s.paused?"paused":"loading",m.text+pct,0);
        if(mode==="kokoro")backgroundText(m.text+pct);
        return;
      }
      if(m.type==="prefetched"){resolvePrefetch?.(m);resolvePrefetch=null;if(mode==="kokoro"&&!s)backgroundText(m.cached?"Arquivos prontos. A voz inicia ao ouvir.":"Preparo indisponível. Tente ao ouvir.");return;}
      if(m.type==="warmProgress"||m.type==="warmFailed"){
        if(warmRequested.get(m.scope)!==m.signature||!ids[m.scope])return;
        if(m.type==="warmFailed"){recoverWarm();return;}
        const label=m.completed===0?"sintetizando 1/"+m.total:Math.min(99,Math.round(100*m.completed/Math.max(1,m.total)))+"%";
        setPreparation(m.scope,label);watchWarm();
        if(!s)setText(ids[m.scope].status,"Preparando áudio em segundo plano · "+label);
        releaseIdle();return;
      }
      if(m.type==="warmed"){
        if(warmRequested.get(m.scope)!==m.signature){if(m.audio)engine?.postMessage({type:"handoffRejected",scope:m.scope,signature:m.signature});return;}
        warming.delete(m.scope);watchWarm();
        if(m.complete&&m.audio instanceof Float32Array&&m.audio.length&&m.sampleRate===24000&&Number.isInteger(m.total)&&m.total>0){
          const other=[...preparedAudio].filter(([scope])=>scope!==m.scope).reduce((n,[,clip])=>n+clip.audio.byteLength,0);
          if(other+m.audio.byteLength<=preparedLimit){
            preparedAudio.set(m.scope,{signature:m.signature,audio:m.audio,total:m.total,sampleRate:m.sampleRate});
            engine?.postMessage({type:"handoffAccepted",scope:m.scope,signature:m.signature});
          }else engine?.postMessage({type:"handoffRejected",scope:m.scope,signature:m.signature});
        }
        setPreparation(m.scope,preparedAudio.has(m.scope)?"pronta":m.complete?"processada · toque para ouvir":"parte preparada · toque para concluir");
        if(!s&&ids[m.scope]){
          const state=byId(ids[m.scope].play)?.dataset.state;
          if(!state||state==="idle")setText(ids[m.scope].status,preparedAudio.has(m.scope)?(m.scope==="prayer"?"Oração pronta para ouvir":"Devocional pronto para ouvir"):m.complete?"Áudio processado · toque para ouvir":"Parte do áudio preparada · toque para concluir");
          releaseIdle();
        }
        return;
      }
      if(m.type==="ready"){
        clearTimeout(timer);timer=null;resolveReady?.(m);resolveReady=null;rejectReady=null;
        if(mode==="kokoro")backgroundText("Voz pronta para ouvir.");
        if(!active){releaseIdle();scheduleWarmClip();}
        return;
      }
      if(m.type==="error"&&m.id==null){const e=new Error(m.message||"Falha no modelo");terminateEngine(e);if(s)fail(s,e);else if(mode==="kokoro"){warmBlocked=true;pendingStatus("Não foi possível preparar a voz. Toque para tentar novamente.","toque para tentar");backgroundText("Não foi possível preparar a voz.");}return;}
      if(!s||m.id!==s.id)return;
      if(m.type==="sentence"){
        if(!m.audio?.length||m.index!==s.queue.length||!Number.isInteger(m.total)||m.total<=m.index||(s.expectedTotal!==undefined&&s.expectedTotal!==m.total)||!Number.isFinite(m.sampleRate)||m.sampleRate<=0||(s.sampleRate&&s.sampleRate!==m.sampleRate)){
          fail(s,{message:"Trecho inválido ou ausente",publicMessage:"Não foi possível preparar o áudio completo. Tente novamente."});return;
        }
        s.sampleRate=m.sampleRate;s.sampleCount+=m.audio.length;
        if(s.sampleCount*4>96*1024*1024){fail(s,{message:"Áudio grande demais",publicMessage:"O texto é longo demais para preparar integralmente neste aparelho."});return;}
        s.queue.push({samples:m.audio,sampleRate:m.sampleRate,index:m.index,total:m.total,provider:m.provider,prewarmed:m.prewarmed});
        s.expectedTotal=m.total;if(mode==="kokoro")watchSpeak(s);
        // Credit on receipt, not playback: synthesize every chunk before sound starts, without deadlocking after the third.
        engine?.postMessage({type:"credit",id:s.id});
        const pct=Math.min(99,Math.round(100*s.queue.length/Math.max(1,m.total)));
        ui(s.kind,"loading","Preparando áudio completo · "+pct+"%",0);
      }else if(m.type==="done"){
        if(!s.queue.length||s.queue.length!==m.total||s.queue.length!==s.expectedTotal){fail(s,{message:"Síntese incompleta",publicMessage:"Não foi possível preparar todo o áudio. Tente novamente."});return;}
        clearTimeout(s.synthesisTimer);s.done=true;s.synthesisMs=m.modelMs??m.modelTime;s.reused=m.reused??0;
        if(!s.paused)playNext(s);
      }
      else if(m.type==="error")fail(s,new Error(m.message||"Falha de síntese"));
    };
    engine.onerror=e=>{if(engine!==worker)return;const err=new Error(e?.message||"Não foi possível iniciar o motor de voz");terminateEngine(err);if(active)fail(active,err);else if(mode==="kokoro"){warmBlocked=true;pendingStatus("Não foi possível preparar a voz. Toque para tentar novamente.","toque para tentar");backgroundText("Não foi possível preparar a voz.");}};
    engine.onmessageerror=()=>{if(engine!==worker)return;terminateEngine(new Error("Não foi possível receber o áudio."));if(active)fail(active,new Error("Não foi possível receber o áudio."));else{warmBlocked=true;pendingStatus("Não foi possível receber o áudio. Toque para tentar novamente.","toque para tentar");}};
  }
  function prefetchKokoro(){
    ensureEngine("kokoro");if(prefetchPromise)return prefetchPromise;
    prefetchPromise=new Promise(resolve=>resolvePrefetch=resolve);
    engine.postMessage({type:"prefetch",voice:getPrefs().voice==="male"?1:0});
    return prefetchPromise;
  }
  function loadEngine(provider=preferredProvider(),mode=getPrefs().engine,background=false){
    clearTimeout(idleTimer);idleTimer=null;
    if(engine&&engineMode===mode&&ready){if(!background)engine.postMessage({type:"priority"});return ready;}
    try{ensureEngine(mode);}catch(e){terminateEngine(e);return Promise.reject(e);}
    ready=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
    ready.catch(()=>{});
    engine.postMessage({type:"load",provider,background,compact:isMobile()||memory&&memory<=4,recovery:recoveryMode,voice:getPrefs().voice==="male"?1:0});
    timer=setTimeout(()=>{const e=new Error("Tempo de carregamento excedido");terminateEngine(e);if(active)fail(active,e);},mode==="kokoro"?240000:150000);
    return ready;
  }
  function stopActive(message="Pronto para ouvir",completed=false,abortLoading=false){
    const s=active;if(!s)return;active=null;
    clearInterval(s.tick);clearTimeout(s.synthesisTimer);clearTimeout(s.nativeTimer);clearTimeout(s.musicWait);if(s.native){s.nativeToken++;try{speechSynthesis.cancel();}catch{}}if(engine)engine.postMessage({type:"cancel",id:s.id});for(const item of s.scheduled)instantStop(item.source);s.scheduled.length=0;instantStop(s.musicSource);
    try{s.musicGain?.disconnect();s.musicFilter?.disconnect();for(const node of s.voiceNodes||[])node.disconnect();}catch{}
    s.queue.length=0;
    ui(s.kind,completed?"finished":"idle",message,completed?1:0);
    if(abortLoading&&!s.started&&engine&&(resolveReady||engineMode==="kokoro"))terminateEngine(new Error("Preparação cancelada"));else releaseIdle();
    if(!abortLoading&&!document.hidden){warmRequested.clear();scheduleWarmClip();}
  }
  function fail(s,error){
    if(active!==s)return;
    console.warn("Ágape áudio:",error?.message||error);
    stopActive(error?.publicMessage||"Não foi possível preparar o áudio. Tente novamente.");
  }
  function primeMusic(key){
    if(!tracks[key]?.file)return Promise.resolve(null);
    if(!musicFiles.has(key)){
      const data=fetch("/prayer/"+tracks[key].file,{cache:"force-cache"}).then(response=>{if(!response.ok)throw new Error("Trilha indisponível");return response.arrayBuffer();});
      musicFiles.set(key,data);data.catch(()=>musicFiles.delete(key));
    }
    return musicFiles.get(key);
  }
  async function getMusic(key){
    if(!tracks[key]?.file)return null;
    if(!decodedMusic.has(key)){
      const result=primeMusic(key).then(data=>context.decodeAudioData(data.slice(0)));
      decodedMusic.set(key,result);result.catch(()=>decodedMusic.delete(key));
    }
    return decodedMusic.get(key);
  }
  function startPrayerMusic(s){
    if(s.kind!=="prayer"||s.musicSource||s.musicKey==="none"||s.musicFailed||!s.musicBuffer||!s.started||s.paused||active!==s)return;
    const source=context.createBufferSource(),gain=context.createGain(),filter=context.createBiquadFilter();
    filter.type="lowpass";filter.frequency.value=3400;filter.Q.value=.5;
    source.buffer=s.musicBuffer;source.loop=true;gain.gain.setValueAtTime(0,context.currentTime);
    const at=s.audioStart??context.currentTime,finish=s.audioEnd;
    gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.16,at+.7);
    if(finish&&finish>at+1){gain.gain.setValueAtTime(.16,Math.max(at+.7,finish-.6));gain.gain.linearRampToValueAtTime(0,finish);}
    source.connect(filter).connect(gain).connect(context.destination);
    s.musicSource=source;s.musicGain=gain;s.musicFilter=filter;source.start(at);
  }
  function spokenRef(text){return text.replace(/(\d+)\s*:\s*(\d+)\s*[-–]\s*(\d+)/g,"capítulo $1, versículos $2 a $3").replace(/(\d+)\s*:\s*(\d+)/g,"capítulo $1, versículo $2");}
  function content(kind){
    if(kind==="preview")return "A paz esteja com você. Que a Palavra de Deus ilumine seu coração e guie cada passo da sua caminhada.";
    const prayer=byId("prayerSection")?.querySelector("[data-reading-prayer]")?.textContent?.trim().replace(/^\s*(?:\*\*)?oraç[aã]o(?:\*\*)?\s*[:—–-]\s*/i,"")||"";
    if(kind==="prayer")return prayer;
    const d=window.AGAPE?.current;if(!d)return "";
    const reflection=Array.from(document.querySelectorAll("#devText p")).map(p=>p.dataset.readingPrayer?"Oração. "+prayer:p.textContent.trim());
    const verse=window.AGAPE.base||byId("verseText")?.textContent||"";
    const scripture=Array.from(document.querySelectorAll("#passageText p")).map(p=>p.textContent.trim());
    const extras=Array.from(document.querySelectorAll("#extraStudy .extra-passage")).map(x=>Array.from(x.querySelectorAll(":scope > p")).map(p=>p.textContent.trim()).join(" ")).filter(Boolean);
    return [d.title,"Versículo base. "+spokenRef(window.AGAPE.baseRef)+".",verse,"Reflexão.",...reflection,"Estudo bíblico. "+spokenRef(d.study)+".",...scripture,"Contexto da passagem.",d.context,...extras].filter(Boolean).map(x=>/[.!?…]$/.test(x)?x:x+".").join(" ");
  }
  function updateProgress(s){
    if(active!==s||!s.started||s.paused||!s.audioEnd)return;
    const elapsed=Math.max(0,context.currentTime-s.audioStart);
    s.progress=Math.max(s.progress,Math.min(.999,elapsed/Math.max(.001,s.audioEnd-s.audioStart)));
    const bar=byId(ids[s.kind].progress);if(bar)bar.value=s.progress;
  }
  function playNext(s){
    if(active!==s||s.paused||!s.unlocked||!s.done||s.started)return;
    try{
      // Music gets a short bounded wait only before narration, never starts mid-prayer.
      if(s.musicKey!=="none"&&!s.musicSettled){
        if(!s.musicWait){ui(s.kind,"loading","Áudio pronto · preparando trilha…",0);
          s.musicWait=setTimeout(()=>{if(active!==s)return;s.musicFailed=true;s.musicSettled=true;playNext(s);},2000);}
        return;
      }
      clearTimeout(s.musicWait);
      // A single AudioBufferSource, exactly one start, no runtime dependency on inference.
      // The complete ordered audio is copied once and the temporary chunks are released.
      const buffer=context.createBuffer(1,s.sampleCount,s.sampleRate);
      let offset=0;
      for(const chunk of s.queue){buffer.copyToChannel(chunk.samples,0,offset);offset+=chunk.samples.length;}
      const provider=s.queue[0]?.provider,prewarmed=s.queue.every(c=>c.prewarmed);
      s.queue.length=0;
      const source=context.createBufferSource();source.buffer=buffer;source.connect(s.voiceBus||context.destination);
      const at=context.currentTime+.025,slot={source,at,end:at+buffer.duration};
      s.scheduled.push(slot);s.audioStart=at;s.audioEnd=slot.end;s.started=true;markUsed();
      const control=byId(ids[s.kind].play);
      if(control){control.dataset.firstAudioMs=String(Math.round(performance.now()-s.requestTime));control.dataset.provider=provider||"";control.dataset.runtime=s.runtime||"";control.dataset.prewarmed=String(prewarmed);control.dataset.durationSeconds=String(buffer.duration.toFixed(2));control.dataset.synthesisMs=String(Math.round(s.synthesisMs||0));control.dataset.chunks=String(s.expectedTotal);control.dataset.reused=String(s.reused||0);}
      source.onended=()=>{if(active===s){s.scheduled.length=0;source.disconnect();stopActive(s.kind==="preview"?"Prévia concluída.":"Áudio concluído",true);}};
      source.start(at);
      s.tick=setInterval(()=>updateProgress(s),180);
      ui(s.kind,"playing",s.kind==="preview"?"Reproduzindo prévia…":"Em reprodução"+(s.musicFailed?" · sem música":""),0);
      startPrayerMusic(s);
    }catch(e){fail(s,e);}
  }
  const nativeSpeech=window.speechSynthesis;
  function localVoices(){
    return (nativeSpeech?.getVoices()||[]).filter(v=>v.localService===true&&/^pt[-_]br$/i.test(v.lang))
      .sort((a,b)=>Number(/premium|enhanced|natural|melhorada|aprimorada/i.test(b.name))-Number(/premium|enhanced|natural|melhorada|aprimorada/i.test(a.name))||Number(b.default)-Number(a.default));
  }
  function storedVoice(){try{return localStorage.getItem("agape.voice.local.v1")||"";}catch{return "";}}
  function updateVoiceChoices(){
    const mode=getPrefs().engine,select=byId("readerSystemVoice"),voices=localVoices(),previous=select.value||storedVoice();
    byId("systemVoiceField").hidden=mode!=="device";byId("modelVoiceField").hidden=mode==="device";byId("neuralVoiceField").hidden=mode!=="kokoro";
    select.replaceChildren(new Option(voices.length?"Automática (melhor disponível)":"Nenhuma voz local encontrada",""));
    for(const voice of voices)select.append(new Option(voice.name,voice.voiceURI));
    if(voices.some(v=>v.voiceURI===previous))select.value=previous;
    setText("systemVoiceStatus",voices.length?"Voz instalada no aparelho, sem download do aplicativo.":"Instale ou ative uma voz PT-BR offline nas configurações de acessibilidade do aparelho, ou escolha outro motor.");
  }
  function nativeChunks(text){
    let chunks;
    try{chunks=Array.from(new Intl.Segmenter("pt-BR",{granularity:"sentence"}).segment(text),x=>x.segment.trim());}
    catch{chunks=text.match(/[^.!?…]+[.!?…]*/g)||[text];}
    // Some Android speech engines stop unexpectedly on very long utterances.
    return chunks.flatMap(chunk=>{
      if(chunk.length<=260)return [chunk];
      const parts=[];let part="";
      for(const word of chunk.split(/\s+/)){if(part&&part.length+word.length>240){parts.push(part);part=word;}else part+=(part?" ":"")+word;}
      if(part)parts.push(part);return parts;
    }).filter(Boolean);
  }
  function playNative(s){
    if(active!==s||s.paused)return;
    if(s.nativeIndex>=s.nativeChunks.length){stopActive(s.kind==="preview"?"Prévia concluída.":"Áudio concluído",true);return;}
    const token=++s.nativeToken,chunk=s.nativeChunks[s.nativeIndex],utterance=new SpeechSynthesisUtterance(chunk);
    s.utterance=utterance;utterance.lang="pt-BR";utterance.voice=s.nativeVoice;
    utterance.pitch=1;utterance.rate=s.kind==="prayer"?.90:.96;utterance.volume=1;
    const valid=()=>active===s&&!s.paused&&token===s.nativeToken;
    const mark=()=>{if(!valid())return;clearTimeout(s.nativeTimer);if(!s.started){
      s.started=true;const control=byId(ids[s.kind].play);if(control){control.dataset.firstAudioMs=String(Math.round(performance.now()-s.requestTime));control.dataset.provider="device";control.dataset.runtime="local";}
    }ui(s.kind,"playing","Em reprodução",s.progress);startPrayerMusic(s);};
    utterance.onstart=mark;
    utterance.onboundary=e=>{if(!valid())return;mark();s.progress=Math.max(s.progress,(s.nativeIndex+Math.min(.95,e.charIndex/Math.max(1,chunk.length)))/s.nativeChunks.length);const bar=byId(ids[s.kind].progress);if(bar)bar.value=s.progress;};
    utterance.onend=()=>{if(!valid())return;clearTimeout(s.nativeTimer);s.nativeIndex++;s.progress=s.nativeIndex/s.nativeChunks.length;playNative(s);};
    utterance.onerror=e=>{if(!valid())return;clearTimeout(s.nativeTimer);fail(s,{message:e.error,publicMessage:"Não foi possível usar esta voz local. Experimente outra voz nas configurações."});};
    s.nativeTimer=setTimeout(()=>{if(valid())fail(s,{message:"Voz local sem resposta",publicMessage:"A voz local não respondeu. Experimente outra voz nas configurações."});},12000);
    try{nativeSpeech.speak(utterance);}catch(e){fail(s,e);}
  }
  function startNative(s,text){
    const voices=localVoices(),voice=voices.find(v=>v.voiceURI===prefs.systemVoice)||voices[0];
    if(!voice){fail(s,{message:"Sem voz PT-BR local",publicMessage:"Nenhuma voz PT-BR local disponível. Ative uma voz offline no aparelho ou escolha Kokoro ou Tiny-Voca nas configurações."});return;}
    s.native=true;s.nativeVoice=voice;s.nativeChunks=nativeChunks(text);s.nativeIndex=0;s.nativeToken=0;
    // Start speech synchronously inside the click, independent of music loading.
    playNative(s);
    if(s.musicKey!=="none"){
      try{unlock().then(()=>getMusic(s.musicKey)).then(buffer=>{if(active===s){s.musicBuffer=buffer;startPrayerMusic(s);}}).catch(()=>{s.musicFailed=true;});}catch{s.musicFailed=true;}
    }
  }
  function modelVoiceBus(s){
    const input=context.createBiquadFilter(),soften=context.createBiquadFilter(),limit=context.createDynamicsCompressor();
    input.type="highpass";input.frequency.value=55;input.Q.value=.5;
    soften.type="highshelf";soften.frequency.value=4200;soften.gain.value=prefs.engine==="kokoro"?-1.5:-3;
    limit.threshold.value=-14;limit.knee.value=16;limit.ratio.value=1.7;limit.attack.value=.012;limit.release.value=.12;
    input.connect(soften).connect(limit).connect(context.destination);s.voiceBus=input;s.voiceNodes=[input,soften,limit];
  }
  async function start(kind){
    const text=content(kind).trim();
    if(!text){ui(kind,"idle","Não há texto disponível para narrar.",0);return;}
    haltMusicPreview();stopActive();clearTimeout(warmTimer);prefs=getPrefs();
    const s={id:++serial,kind,queue:[],scheduled:[],done:false,paused:false,started:false,progress:0,requestTime:performance.now(),musicKey:kind==="prayer"?prefs.music:"none",unlocked:false,sampleCount:0,sampleRate:0,musicSettled:kind!=="prayer"||prefs.music==="none"};
    active=s;clearTimeout(idleTimer);cancelWarmWatch();warmRequested.clear();ui(kind,"loading","Preparando voz no aparelho…",0);
    if(prefs.engine==="device"){startNative(s,text);return;}
    try{
      const unlocked=unlock();
      const voice=prefs.voice==="male"?1:0,speed=kind==="prayer"?.92:1,prepared=preparedAudio.get(kind);
      const local=prefs.engine==="kokoro"&&prepared?.signature===signatureFor(voice,speed,text)?prepared:null;
      const modelReady=local?null:loadEngine();
      if(s.musicKey!=="none")getMusic(s.musicKey).then(buffer=>{if(active!==s||s.musicFailed)return;s.musicBuffer=buffer;s.musicSettled=true;playNext(s);}).catch(()=>{if(active===s){s.musicFailed=true;s.musicSettled=true;playNext(s);}});
      if(local){
        // The full PCM is already in the page, independent of a busy WASM worker.
        engine?.postMessage({type:"cancelWarm"});
        await unlocked;if(active!==s)return;
        s.unlocked=true;s.runtime="wasm";modelVoiceBus(s);
        s.queue.push({samples:local.audio,sampleRate:local.sampleRate,provider:"kokoro",prewarmed:true});
        s.sampleRate=local.sampleRate;s.sampleCount=local.audio.length;s.expectedTotal=local.total;s.reused=local.total;s.synthesisMs=0;s.done=true;
        playNext(s);return;
      }
      const [,loaded]=await Promise.all([unlocked,modelReady]);if(active!==s)return;s.unlocked=true;s.runtime=loaded.runtime;modelVoiceBus(s);
      ui(kind,s.paused?"paused":"loading","Preparando áudio completo…",0);
      if(prefs.engine==="kokoro")watchSpeak(s);engine.postMessage({type:"speak",id:s.id,text,voice,speed,scope:kind});
    }catch(e){fail(s,e);}
  }
  async function toggle(kind){
    const s=active;
    if(!s||s.kind!==kind){void start(kind);return;}
    // A second click during initial preparation cancels instead of silently running in background.
    if(!s.started){stopActive("Preparação cancelada",false,true);return;}
    if(s.native){
      if(s.paused){s.paused=false;if(s.musicSource)context?.resume().catch(()=>{});playNative(s);}
      else{s.paused=true;s.nativeToken++;clearTimeout(s.nativeTimer);nativeSpeech.cancel();if(s.musicSource)context?.suspend().catch(()=>{});ui(kind,"paused","Pausado",s.progress);}
      return;
    }
    if(s.paused){
      try{await unlock();if(active!==s)return;s.paused=false;ui(kind,"playing","Em reprodução",s.progress);startPrayerMusic(s);playNext(s);}
      catch(e){fail(s,e);}
    }else{
      s.paused=true;try{await context.suspend();if(active===s&&s.paused)ui(kind,"paused","Pausado",s.progress);}
      catch(e){fail(s,e);}
    }
  }
  async function previewTrack(){
    if(musicPreview){haltMusicPreview("Prévia encerrada.");return;}
    const key=getPrefs().music;
    if(key==="none"){setText("audioPreviewStatus","Sem música selecionada.");return;}
    stopActive();const s={};musicPreview=s;
    byId("testMusic").textContent="Parar trilha";setText("audioPreviewStatus","Preparando trilha…");
    try{
      await unlock();const buffer=await getMusic(key);if(musicPreview!==s)return;
      const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;gain.gain.value=.23;const filter=context.createBiquadFilter();filter.type="lowpass";filter.frequency.value=3400;filter.Q.value=.5;source.connect(filter).connect(gain).connect(context.destination);s.source=source;s.gain=gain;
      source.onended=()=>{if(musicPreview===s)haltMusicPreview("Prévia concluída.");};
      source.start();setText("audioPreviewStatus","Ouvindo "+tracks[key].name+"…");
    }catch(e){if(musicPreview===s)haltMusicPreview("Não foi possível ouvir a trilha.");}
  }
  function configure(){window.AGAPE.switchView("settings");byId("audioPreferences").scrollIntoView({behavior:"smooth",block:"center"});}
  function bindPrayer(){
    if(!byId("prayerAudioPlay"))return;
    byId("prayerAudioPlay").onclick=()=>toggle("prayer");byId("prayerAudioStop").onclick=()=>{if(active?.kind==="prayer")stopActive(active.started?"Pronto para ouvir":"Preparação cancelada",false,true);};
    byId("prayerAudioSettings").onclick=configure;
    setText("prayerAudioTrack",tracks[prefs.music].name);
  }
  byId("listenDevotional").onclick=()=>{
    byId("devAudioPanel").hidden=false;byId("listenDevotional").setAttribute("aria-expanded","true");void toggle("dev");
  };
  byId("devAudioPlay").onclick=()=>toggle("dev");
  byId("devAudioStop").onclick=()=>{if(active?.kind==="dev")stopActive(active.started?"Pronto para ouvir":"Preparação cancelada",false,true);};
  byId("testVoice").onclick=()=>toggle("preview");byId("testMusic").onclick=previewTrack;
  document.addEventListener("agape:audioPrefs",()=>{
    const next=getPrefs();if(next.engine!==prefs.engine||next.systemVoice!==prefs.systemVoice||next.voice!==prefs.voice||next.music!==prefs.music){stopActive("Configurações atualizadas");haltMusicPreview("Configurações atualizadas.");}
    const changedEngine=next.engine!==prefs.engine,changedPreload=next.preload!==prefs.preload,changedVoice=next.voice!==prefs.voice;
    prefs=next;updateVoiceChoices();prefs=getPrefs();if(engine&&engineMode!==prefs.engine)terminateEngine(new Error("Motor alterado"));
    if(changedPreload&&prefs.preload==="off"&&!active&&engine&&(resolveReady||resolvePrefetch))terminateEngine(new Error("Preparo automático desativado"));
    if(changedEngine||changedPreload){autoAttempt=0;if(prefs.engine==="kokoro"&&prefs.preload==="auto")scheduleWarm(450);}
    if(changedVoice||changedPreload){warmBlocked=false;warmRetries=0;resetWarm(changedVoice);scheduleWarmClip();}if(changedEngine||changedPreload)renderPreparation();
    setText("prayerAudioTrack",tracks[prefs.music].name);
  });
  document.addEventListener("agape:reading",()=>{
    generatedReading=!generating;stopActive();resetWarm(true);haltMusicPreview();byId("devAudioPanel").hidden=true;byId("listenDevotional").setAttribute("aria-expanded","false");ui("dev","idle","Pronto para ouvir",0);bindPrayer();scheduleWarmClip();scheduleWarm(80);
  });
  document.addEventListener("agape:passage",()=>{
    const p=getPrefs(),signature=signatureFor(p.voice==="male"?1:0,1,content("dev").trim());
    if(preparedAudio.get("dev")?.signature!==signature)preparedAudio.delete("dev");
    if(warmRequested.has("dev")&&warmRequested.get("dev")!==signature)resetWarm();
    scheduleWarmClip();
  });
  document.addEventListener("agape:view",()=>{stopActive("Pronto para ouvir",false,true);haltMusicPreview();if(readingVisible()){scheduleWarmClip();scheduleWarm(80);}else resetWarm();});
  window.addEventListener("pagehide",()=>{stopActive();haltMusicPreview();if(engine)terminateEngine(new Error("Página fechada"));});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){scheduleWarm(80);scheduleWarmClip();}else resetWarm();});
  connection?.addEventListener?.("change",()=>{autoAttempt=0;scheduleWarm(750);});
  document.addEventListener("agape:generationEnd",()=>{generating=false;scheduleWarmClip();scheduleWarm(80);});
  // All valid submission paths, including theme chips and journeys, start model loading.
  document.addEventListener("agape:audioGenerationStart",()=>{generating=true;resetWarm();autoAttempt=0;scheduleWarm(0);});
  document.addEventListener("agape:audioGenerationReady",()=>{generating=false;generatedReading=true;autoAttempt=0;renderPreparation();scheduleWarmClip();scheduleWarm(0);});
  // Start after the page is usable, including first visits. No download on a known slow or metered connection.
  if("IntersectionObserver" in window){
    const warmObserver=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))scheduleWarm(500);},{rootMargin:"420px"});
    warmObserver.observe(byId("result"));
  }
  // The defer script executes after parsing: warm immediately, independently of images.
  scheduleWarm(80);
  byId("prepareVoice").onclick=()=>{autoAttempt=0;void maybeWarm(true);};
  byId("readerSystemVoice").onchange=()=>{try{localStorage.setItem("agape.voice.local.v1",byId("readerSystemVoice").value);}catch{}document.dispatchEvent(new CustomEvent("agape:audioPrefs"));};
  nativeSpeech?.addEventListener?.("voiceschanged",()=>{updateVoiceChoices();prefs=getPrefs();});
  updateVoiceChoices();prefs=getPrefs();
  bindPrayer();
})();
