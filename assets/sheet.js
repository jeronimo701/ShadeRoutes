'use strict';
/* Bottom controls: fixed snap points; only the centered handle starts a drag. */
(function(){
 const q=id=>document.getElementById(id), sheet=q('controls-sheet'), handle=q('sheet-handle'),
       content=q('sheet-content'), main=sheet?.parentElement;
 if(!sheet||!handle||!content||!main)return;
 const labels=['Панель свёрнута','Панель наполовину','Панель раскрыта'];
 const desktop=window.matchMedia('(min-width:700px) and (orientation:landscape)');
 let level=0, drag=null, suppressClickUntil=0, rendered=0, docked=null;
 const isDocked=()=>docked??desktop.matches;
 const apply=(value,{animate=true,returnFocus=true}={})=>{
  level=Math.max(0,Math.min(2,value));
  if(returnFocus&&!isDocked()&&!level&&content.contains(document.activeElement))handle.focus({preventScroll:true});
  sheet.classList.toggle('sheet-no-transition',!animate);
  sheet.dataset.level=String(level);
  sheet.style.removeProperty('--sheet-live');
  content.inert=!isDocked()&&!level;
  handle.setAttribute('aria-expanded',String(level>0));
  handle.setAttribute('aria-label',labels[level]+'. Потяни вверх или вниз либо нажми.');
  handle.title=labels[level];
 };
 const stops=()=>{const h=main.getBoundingClientRect().height;
  return [44,Math.min(Math.max(130,h*.43),Math.max(44,h-130)),Math.min(Math.max(130,h*.72),Math.max(44,h-88))];};
 function scrollTop(){
  if(typeof content.scrollTo==='function')content.scrollTo({top:0,behavior:'instant'});
  else content.scrollTop=0;
 }
 function open(reason){
  if(!isDocked()&&level===0)apply(1);
  if(reason==='areas')scrollTop();
 }
 function live(height){
  sheet.style.setProperty('--sheet-live',height+'px');
  if(height>stops()[0]+8)sheet.dataset.dragOpen='true'; else delete sheet.dataset.dragOpen;
 }
 function pointer(e){return e.isPrimary!==false&&e.button===0&&!isDocked();}
 handle.addEventListener('pointerdown',e=>{
  if(!pointer(e)||drag)return;
  const y=e.clientY;
  drag={id:e.pointerId,y,height:sheet.getBoundingClientRect().height,moved:false,latest:0};
  handle.setPointerCapture?.(e.pointerId);
  sheet.classList.add('sheet-no-transition');
 });
 handle.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dy=drag.y-e.clientY;
  if(Math.abs(dy)>6)drag.moved=true;
  if(!drag.moved)return;
  const sizes=stops(), h=Math.min(sizes[2],Math.max(sizes[0],drag.height+dy));
  drag.latest=h;
  if(!rendered)rendered=requestAnimationFrame(()=>{rendered=0;if(drag?.moved)live(drag.latest);});
 });
 const stop=(e,cancel)=>{
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;drag=null;delete sheet.dataset.dragOpen;
  if(rendered){cancelAnimationFrame(rendered);rendered=0;}
  if(d.moved){
   suppressClickUntil=performance.now()+450;
   const sizes=stops(),dy=d.y-e.clientY;
   let snap=level;
   if(!cancel){
    const current=Math.min(sizes[2],Math.max(sizes[0],d.height+dy));
    snap=sizes.reduce((best,h,i)=>Math.abs(h-current)<Math.abs(sizes[best]-current)?i:best,level);
    if(snap===level&&Math.abs(dy)>24)snap=Math.max(0,Math.min(2,level+Math.sign(dy)));
   }
   apply(snap);
  }else apply(level,{returnFocus:false});
 };
 handle.addEventListener('pointerup',e=>stop(e,false));
 handle.addEventListener('pointercancel',e=>stop(e,true));
 handle.addEventListener('lostpointercapture',e=>stop(e,true));
 handle.addEventListener('click',e=>{
  if(e.detail&&performance.now()<suppressClickUntil){e.preventDefault();return;}
  apply((level+1)%3);
 });
 handle.addEventListener('keydown',e=>{
  const actions={ArrowUp:level+1,ArrowDown:level-1,Home:0,End:2,Escape:0};
  if(!(e.key in actions))return;e.preventDefault();apply(actions[e.key]);
 });
 sheet.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.defaultPrevented&&!isDocked()){e.preventDefault();apply(0);}
 });
 const change=()=>{if(drag){drag=null;delete sheet.dataset.dragOpen;}apply(level,{animate:false,returnFocus:false});};
 if(desktop.addEventListener)desktop.addEventListener('change',change);else desktop.addListener?.(change);
 window.MapSheet={open,compact:()=>apply(0),state:()=>level,setDocked(value){docked=!!value;change();}};
 apply(0,{animate:false,returnFocus:false});
})();

/* Relative camera wheel; hidden native range provides keyboard and spoken controls. */
(function(){
 const q=id=>document.getElementById(id), input=q('map-time'),wheel=q('time-wheel'),
       label=q('map-time-value'),fine=q('wheel-fine'),minor=q('wheel-ticks'),major=q('wheel-major'),labels=q('wheel-labels');
 if(!input||!wheel||!label||!minor||!major||!labels)return;
 const holdMs=360,slop=5,center=160,coarseMinutesPerPixel=4,finePixelsPerMinute=8;
 let drag=null, scrollEnd=0, scrollStarted=null;
 const clamp=value=>Math.max(0,Math.min(1439,Math.round(Number(value)||0)));
 const timeText=value=>String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
 function steps(dx,isFine){
  if(!dx)return 0;
  const px=Math.abs(dx);
  return Math.sign(dx)*Math.round(isFine?px/finePixelsPerMinute:px*coarseMinutesPerPixel);
 }
 function point(minutes,value,depth=0){
  const angle=(minutes-value)*.013;
  const radius=184-depth;
  return [center+radius*Math.sin(angle),206-radius*Math.cos(angle)];
 }
 function draw(value){
  value=clamp(value);
  if(Number(input.value)!==value)input.value=String(value);
  const alt=timeText(value);
  label.textContent=alt;input.setAttribute('aria-valuetext',alt);
  const light=[],strong=[],hours=[];
  const start=Math.max(0,Math.ceil((value-75)/2)*2);
  for(let t=start;t<=Math.min(1439,value+75);t+=2){
   const [x1,y1]=point(t,value,2),big=t%10===0;
   const [x2,y2]=point(t,value,big?12:7);
   (big?strong:light).push('M'+x1.toFixed(1)+' '+y1.toFixed(1)+'L'+x2.toFixed(1)+' '+y2.toFixed(1));
   if(t%30===0&&Math.abs(t-value)>=10){
    const [x,y]=point(t,value,24);
    hours.push('<text x="'+x.toFixed(1)+'" y="'+(y+3).toFixed(1)+'">'+timeText(t)+'</text>');
   }
  }
  minor.setAttribute('d',light.join(''));major.setAttribute('d',strong.join(''));labels.innerHTML=hours.join('');
 }
 function emit(type){const e=new Event(type,{bubbles:true}); e.shadeDial=true;input.dispatchEvent(e);}
 function change(value){
  value=clamp(value);
  if(value===Number(input.value))return;
  input.value=String(value);emit('input');
 }
 function markFine(active){
  wheel.classList.toggle('is-fine',active);
  if(fine)fine.hidden=!active;
 }
 function finishScroll(){
  if(scrollEnd){clearTimeout(scrollEnd);scrollEnd=0;}
  if(scrollStarted!==null){const previous=scrollStarted;scrollStarted=null;if(Number(input.value)!==previous)emit('change');}
 }
 wheel.addEventListener('pointerdown',event=>{
  if(event.isPrimary===false||event.button!==0||drag)return;
  event.preventDefault();finishScroll();
  const start=Number(input.value);
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,initial:start,moved:false,fine:false,hold:0};
  const active=drag;
  active.hold=setTimeout(()=>{
   if(drag!==active||active.moved)return;
   active.fine=true;markFine(true);emit('dialfine');
  },holdMs);
  wheel.classList.toggle('is-dragging',true);wheel.setPointerCapture?.(event.pointerId);emit('dialstart');
 });
 wheel.addEventListener('pointermove',event=>{
  if(!drag||drag.id!==event.pointerId)return;
  const dx=drag.x-event.clientX,dy=drag.y-event.clientY;
  if(!drag.moved){
   if(Math.max(Math.abs(dx),Math.abs(dy))<slop)return;
   drag.moved=true;clearTimeout(drag.hold);
  }
  change(drag.initial+steps(dx,drag.fine));
 });
 function finish(event){
  if(!drag||drag.id!==event.pointerId)return;
  const old=drag.initial;clearTimeout(drag.hold);drag=null;
  wheel.classList.toggle('is-dragging',false);markFine(false);
  if(Number(input.value)!==old)emit('change');
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])wheel.addEventListener(type,finish);
 wheel.addEventListener('wheel',event=>{
  if(event.ctrlKey||drag)return;
  const delta=Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY;
  if(!delta)return;
  event.preventDefault();
  const unit=event.deltaMode===1?16:event.deltaMode===2?160:1;
  if(scrollStarted===null){scrollStarted=Number(input.value);emit('dialstart');}
  change(Number(input.value)+Math.sign(delta)*Math.max(1,Math.min(90,Math.round(Math.abs(delta)*unit/(event.shiftKey?12:3)))));
  if(scrollEnd)clearTimeout(scrollEnd);
  scrollEnd=setTimeout(finishScroll,150);
 },{passive:false});
 input.addEventListener('keydown',event=>{
  const delta=event.key==='PageUp'?60:event.key==='PageDown'?-60:0;
  if(!delta)return;
  event.preventDefault();const previous=Number(input.value);change(previous+delta);if(previous!==Number(input.value))emit('change');
 });
 input.addEventListener('input',()=>draw(input.value));
 window.MapTimeDial={draw};draw(input.value);
})();
