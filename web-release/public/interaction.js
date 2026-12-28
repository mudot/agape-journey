(function(){
  "use strict";
  // Only real interactive controls: never illuminate a surrounding content panel.
  // Delegation includes dynamically inserted menu items, buttons and selectors.
  const controls='button:not(:disabled),nav a[href],a[role="button"],[role="button"],[role="menuitem"],[role="option"],[role="checkbox"],[role="radio"],[role="switch"],summary,.file-label,select:not(:disabled),input[type="checkbox"]:not(:disabled),input[type="radio"]:not(:disabled)';
  const matches=controls;
  let active=null,frame=0,point=null,pressing=null;
  function pick(el){const control=el instanceof Element?el.closest(matches):null;return control&&!control.matches(":disabled,[aria-disabled=true]")?control:null}
  function decorate(el){
    if(!el.classList.contains("agape-glow-target")){
      if(getComputedStyle(el).position==="static")el.classList.add("agape-glow-static");
      el.classList.add("agape-glow-target");
      if(el.matches("select,input[type=checkbox],input[type=radio]"))el.classList.add("agape-glow-native");
    }
  }
  function switchTo(el){
    if(el===active)return;
    if(active)active.classList.remove("agape-glowing");
    active=el;
    if(active){decorate(active);active.classList.add("agape-glowing");}
  }
  function paint(){
    frame=0;if(!active||!point||!active.isConnected)return;
    const b=active.getBoundingClientRect();
    active.style.setProperty("--glow-x",Math.max(0,Math.min(b.width,point.x-b.left))+"px");
    active.style.setProperty("--glow-y",Math.max(0,Math.min(b.height,point.y-b.top))+"px");
  }
  function move(e){
    if(e.pointerType==="touch")return;
    const el=pick(e.target);switchTo(el);
    if(!el)return;point={x:e.clientX,y:e.clientY};
    if(!frame)frame=requestAnimationFrame(paint);
  }
  document.addEventListener("pointermove",move,{passive:true});
  document.addEventListener("pointerout",e=>{if(e.pointerType!=="touch"&&active&&!active.contains(e.relatedTarget instanceof Node?e.relatedTarget:null))switchTo(pick(e.relatedTarget));},{passive:true});
  document.addEventListener("pointerdown",e=>{
    const el=pick(e.target);if(!el)return;
    if(pressing)pressing.classList.remove("agape-pressing");
    pressing=el;switchTo(el);point={x:e.clientX,y:e.clientY};paint();el.classList.add("agape-pressing");
  },{passive:true});
  function release(e){if(pressing){pressing.classList.remove("agape-pressing");pressing=null;}if(e?.pointerType==="touch")switchTo(null);}
  document.addEventListener("pointerup",release,{passive:true});
  document.addEventListener("pointercancel",e=>{release(e);switchTo(null)},{passive:true});
  document.addEventListener("focusin",e=>{const el=pick(e.target);if(el?.matches(controls))decorate(el);});
  window.addEventListener("blur",()=>{release();switchTo(null);});
})();
