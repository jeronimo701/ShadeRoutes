'use strict';
(function(){
 const q=id=>document.getElementById(id), main=q('map').parentElement, body=document.body;
 const dial=q('time-dial'), dialHome=q('dial-home'), flex=q('flex-deck'), panel=q('controls-sheet');
 const shell=q('layout-mode'), settings=q('primary-settings'), flexSettings=q('flex-settings'), settingsPane=q('settings-pane');
 const clock=q('map-time'), quick=q('flex-quick-time');
 const preferenceKey='shade-layout-mode-v1';
 let preference='auto', posture=null, current='', collapsed=false, settingsOpen=false, frame=0, held=null, heldAt=0, suppress=null;
 try{const found=localStorage.getItem(preferenceKey);if(['auto','normal','flex'].includes(found))preference=found;}catch{}
 shell.value=preference;
 function number(v){return typeof v==='number'&&Number.isFinite(v);}
 function parse(payload){
  try{
   const p=typeof payload==='string'?JSON.parse(payload):payload;
   if(!p||!['FLAT','HALF_OPENED','UNKNOWN'].includes(p.state)||!['HORIZONTAL','VERTICAL','UNKNOWN'].includes(p.orientation))return null;
   const v=p.viewport,b=p.bounds;
   const viewport=v&&number(v.width)&&number(v.height)&&v.width>0&&v.height>0?v:null;
   const bounds=viewport&&b&&['left','top','right','bottom'].every(k=>number(b[k]))&&b.left>=0&&b.top>=0&&b.right>=b.left&&b.bottom>=b.top&&b.right<=viewport.width+1&&b.bottom<=viewport.height+1?b:null;
   return {state:p.state,orientation:p.orientation,viewport,bounds};
  }catch{return null;}
 }
 const queue=()=>{if(!frame)frame=requestAnimationFrame(apply);};
 window.shadeFoldPosture=packet=>{posture=parse(packet);queue();};
 function classify(w,h,r){
  const p=posture, b=p?.bounds, v=p?.viewport;
  const nearHorizontal=b&&b.right-b.left>=v.width*.65&&b.bottom-b.top<v.height*.16;
  // Native bounds use WebView-local units. Offset out the document header.
  const top=nearHorizontal?b.top/v.height*document.documentElement.clientHeight-r.top:null;
  const gap=nearHorizontal?Math.max(0,(b.bottom-b.top)/v.height*document.documentElement.clientHeight):0;
  // Avoid splitting an already cropped or implausibly shallow window.
  const fits=top!==null&&top>=h*.25&&top+gap<=h*.75;
  const autoFlex=preference==='auto'&&p?.state==='HALF_OPENED'&&p.orientation==='HORIZONTAL'&&fits;
  if(preference==='flex'||autoFlex)return {mode:'flex', top:fits?top:h*.5,gap:fits?gap:0};
  if(w>=860&&w>=h*1.18)return {mode:'tablet'};
  if(w>=610&&h>=365&&w>=h*.72)return {mode:'book'};
  return {mode:'phone'};
 }
 function attachDial(next){
  const host=next==='flex'?q('flex-wheel'):next==='tablet'?q('tablet-time'):next==='book'&&!collapsed?q('book-time'):null;
  if(host){if(dial.parentNode!==host)host.append(dial);}
  else if(dial.previousElementSibling!==dialHome)dialHome.after(dial);
 }
 function apply(){
  frame=0;
  const r=main.getBoundingClientRect(), next=classify(r.width,r.height,r), wide=next.mode==='tablet'||next.mode==='book';
  if(next.mode==='flex'){
   main.style.setProperty('--flex-top',next.top+'px');
   main.style.setProperty('--flex-gap',next.gap+'px');
  }
  if(current===next.mode){
   syncSettings();
   return;
  }
  const hadFocus=panel.contains(document.activeElement);
  current=next.mode;body.dataset.adaptive=next.mode;
  if(wide&&hadFocus)collapsed=false;
  body.dataset.panelCollapsed=String(wide&&collapsed);
  q('tablet-time').hidden=next.mode!=='tablet';
  q('book-time').hidden=next.mode!=='book';
  q('wide-route-title').hidden=!wide;
  flex.hidden=next.mode!=='flex';
  body.dataset.flexSettings='false';
  attachDial(next.mode);
  window.MapSheet?.setDocked?.(wide);
  if(settingsOpen&&next.mode==='flex'&&!window.MapSheet?.state())window.MapSheet?.open('settings');
  if(!settingsOpen&&next.mode==='flex'&&window.MapSheet?.state())window.MapSheet?.compact();
  syncSettings();
  updatePanel();
 }
 function togglePanel(on){
  collapsed=!on;body.dataset.panelCollapsed=String(collapsed);attachDial(current);updatePanel();
 }
 function updatePanel(){
  const active=current==='tablet'||current==='book';
  if(active)panel.inert=collapsed;
 }
 function syncSettings(){
  if(settingsOpen&&current!=='book'&&current!=='tablet'&&panel.dataset.level==='0')settingsOpen=false;
  body.dataset.settingsOpen=String(settingsOpen);
  body.dataset.flexSettings=String(settingsOpen&&current==='flex');
  settingsPane.hidden=!settingsOpen;
  for(const button of [settings,flexSettings])button.setAttribute('aria-expanded',String(settingsOpen));
 }
 function showSettings(open,returnFocus=true,focusClose=true){
  if(open){
   settingsOpen=true;
   if(collapsed&&(current==='book'||current==='tablet'))togglePanel(true);
   window.MapSheet?.open('settings');
   syncSettings();
   q('sheet-content').scrollTop=0;
   if(focusClose)q('settings-close').focus({preventScroll:true});
  }else{
   if(!q('area-panel').hidden)q('area-close').click();
   settingsOpen=false;syncSettings();
   if(current==='flex')window.MapSheet?.compact();
   if(returnFocus)(current==='flex'?flexSettings:settings).focus({preventScroll:true});
  }
 }
 shell.addEventListener('change',()=>{
  preference=shell.value;
  try{localStorage.setItem(preferenceKey,preference);}catch{}
  queue();
 });
 for(const button of [settings,flexSettings])button.addEventListener('click',()=>showSettings(!settingsOpen));
 q('settings-close').addEventListener('click',()=>showSettings(false));
 window.ShadeShowAreaPane=()=>{if(!settingsOpen)showSettings(true,false,false);};
 window.ShadeSettingsBack=()=>{if(!settingsOpen)return false;showSettings(false);return true;};
 window.ShadeAdaptiveBack=()=>{
  if(window.ShadeSettingsBack())return true;
  return false;
 };
 window.ShadeMainRoute=()=>{
  if(settingsOpen)showSettings(false,false);
  if(collapsed&&(current==='book'||current==='tablet'))togglePanel(true);
  else if(current==='phone')window.MapSheet?.compact();
  q('route').click();
 };
 q('primary-route').addEventListener('click',window.ShadeMainRoute);
 q('flex-route').addEventListener('click',window.ShadeMainRoute);
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('dialog[open]')&&window.shadeHandleBack?.())event.preventDefault();
 });
 new MutationObserver(syncSettings).observe(panel,{attributes:true,attributeFilter:['data-level']});
 const prefShort=q('layout-flex-exit');
 prefShort.addEventListener('click',()=>{
  preference='normal';shell.value=preference;
  try{localStorage.setItem(preferenceKey,preference);}catch{}
  queue();
 });
 const go=id=>q(id)?.click();
 document.querySelectorAll('[data-map-click]').forEach(button=>button.addEventListener('click',()=>go(button.dataset.mapClick)));
 function perform(button){
  const name=button.dataset.flexAction;
  if(name==='pan')window.ShadeLayoutActions?.pan(+button.dataset.dx,+button.dataset.dy);
  if(name==='rotate')window.ShadeLayoutActions?.rotate(+button.dataset.delta);
 }
 function stopHold(){
  if(!held)return;
  clearTimeout(heldAt);
  if(held.repeated)suppress={button:held.button,expires:performance.now()+420};
  held=null;
 }
 function tickHold(){
  if(!held||current!=='flex'){stopHold();return;}
  held.repeated=true;perform(held.button);heldAt=setTimeout(tickHold,84);
 }
 document.querySelectorAll('[data-flex-action]').forEach(button=>{
  button.addEventListener('click',()=>{
   if(suppress?.button===button&&performance.now()<suppress.expires){suppress=null;return;}
   perform(button);
  });
  if(button.dataset.flexAction!=='pan')return;
  button.addEventListener('pointerdown',event=>{
   if(event.button!==0||event.isPrimary===false)return;
   suppress=null;stopHold();held={button,id:event.pointerId,repeated:false};
   button.setPointerCapture?.(event.pointerId);heldAt=setTimeout(tickHold,340);
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])
   button.addEventListener(name,event=>{if(event.pointerId===held?.id)stopHold();});
 });
 function emit(kind){const event=new Event(kind,{bubbles:true});event.shadeDial=true;clock.dispatchEvent(event);}
 quick.value=clock.value;
 const syncQuick=()=>{quick.value=clock.value;quick.setAttribute('aria-valuetext',clock.getAttribute('aria-valuetext')||'');};
 quick.addEventListener('pointerdown',()=>emit('dialstart'));
 quick.addEventListener('input',()=>{clock.value=quick.value;emit('input');});
 quick.addEventListener('change',()=>emit('change'));
 clock.addEventListener('input',syncQuick);clock.addEventListener('change',syncQuick);
 new MutationObserver(syncQuick).observe(clock,{attributes:true,attributeFilter:['aria-valuetext']});
 const mirror=()=>{
  const view=q('view'), target=q('flex-view');target.textContent=view.textContent;
  target.setAttribute('aria-label',view.getAttribute('aria-label')+' — '+view.textContent);
  const locate=q('locate'), flexLocate=q('flex-locate');
  flexLocate.setAttribute('aria-pressed',locate.getAttribute('aria-pressed')==='true'?'true':'false');
 };
 const reflect=new MutationObserver(mirror);reflect.observe(q('view'),{childList:true,attributes:true});reflect.observe(q('locate'),{attributes:true,attributeFilter:['aria-pressed']});
 new ResizeObserver(queue).observe(main);
 window.addEventListener('resize',queue);
 window.addEventListener('blur',stopHold);
 apply();mirror();syncQuick();
})();



/* WebView's native select popup ignores most CSS sizing. Keep the native value
   and events, but use a consistent, accessible picker with full-height rows. */
(function(){
 const host=document.createElement('dialog');
 if(typeof host.showModal!=='function')return;
 host.className='touch-option-dialog';
 const panel=document.createElement('div'), header=document.createElement('div');
 panel.className='touch-option-panel';header.className='touch-option-header';
 const title=document.createElement('strong'), done=document.createElement('button'), list=document.createElement('div');
 title.id='touch-option-title';done.type='button';done.textContent='Закрыть';
 list.className='touch-option-list';list.setAttribute('role','group');
 list.setAttribute('aria-labelledby',title.id);host.setAttribute('aria-labelledby',title.id);
 header.append(title,done);panel.append(header,list);host.append(panel);document.body.append(host);
 let previous=null;
 const close=()=>{
  if(!host.open)return false;
  host.close();return true;
 };
 window.shadeTouchMenuClose=close;
 done.addEventListener('click',close);
 host.addEventListener('click',e=>{if(e.target===host)close();});
 host.addEventListener('close',()=>{
  const returnTo=previous;previous=null;
  if(returnTo?.isConnected&&!returnTo.disabled)returnTo.focus({preventScroll:true});
 });
 function show(select){
  if(select.disabled||select.multiple||select.size>1||host.open)return;
  const options=Array.from(select.options).filter(o=>!o.hidden);
  previous=select;
  title.textContent=select.getAttribute('aria-label')||select.dataset.touchLabel||
    select.closest('label')?.childNodes[0]?.textContent.trim()||'Выбери вариант';
  list.replaceChildren();
  let focus=null, lastGroup=null;
  for(const option of options){
   const group=option.parentElement.tagName==='OPTGROUP'?option.parentElement:null;
   if(group?.hidden)continue;
   if(group!==lastGroup&&group){
    const label=document.createElement('div');label.className='touch-option-group';
    label.textContent=group.label;list.append(label);
   }
   lastGroup=group;
   const item=document.createElement('button');item.type='button';item.textContent=option.label;
   item.disabled=option.disabled||Boolean(group?.disabled);
   item.setAttribute('aria-pressed',String(option.selected));
   if(!item.disabled&&(option.selected||!focus))focus=item;
   item.addEventListener('click',()=>{
    const index=option.index;
    if(index>=0&&select.options[index]===option&&index!==select.selectedIndex){
     select.selectedIndex=index;
     select.dispatchEvent(new Event('input',{bubbles:true}));
     select.dispatchEvent(new Event('change',{bubbles:true}));
    }
    close();
   });
   list.append(item);
  }
  host.showModal();
  (focus||done).focus({preventScroll:true});
  if(focus)focus.scrollIntoView({block:'nearest'});
 }
 for(const select of document.querySelectorAll('#controls-sheet select')){
  if(select.multiple||select.size>1)continue;
  select.setAttribute('aria-haspopup','dialog');
  select.addEventListener('mousedown',e=>{if(e.button===0)e.preventDefault();});
  select.addEventListener('click',e=>{e.preventDefault();show(select);});
  select.addEventListener('keydown',e=>{
   if(e.key==='Enter'||e.key===' '||e.key==='F4'||(e.altKey&&e.key==='ArrowDown')){
    e.preventDefault();show(select);
   }
  });
 }
})();

