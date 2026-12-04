'use strict';
/* Bearings are degrees clockwise from north; the Canvas rotation has the opposite sign. */
(function(root){
 const modes=new Set(['north','compass','gps']);
 const number=n=>typeof n==='number'&&Number.isFinite(n);
 const normalize=n=>((n%360)+360)%360;
 const signed=n=>normalize(n+180)-180;
 const delta=(from,to)=>signed(to-from);
 const storageKey='shade-orientation-v1';
 function load(storage){
  try{const saved=storage?.getItem(storageKey);return modes.has(saved)?saved:null;}catch{return null;}
 }
 function store(storage,mode){
  if(!modes.has(mode))return false;
  try{storage?.setItem(storageKey,mode);return true;}catch{return false;}
 }
 function filtered(old,target,fraction,deadband){
  if(!number(old))return normalize(target);
  const d=delta(old,target);
  if(Math.abs(d)<deadband)return old;
  return normalize(old+d*(Math.abs(d)>52?Math.max(.68,fraction):fraction));
 }
 function create(initial='north'){
  let mode=modes.has(initial)?initial:'north',manual=false;
  let compass=null,course=null,candidate=null;
  let compassState='waiting',gpsState='waiting';
  function select(next){if(!modes.has(next))return false;mode=next;manual=false;return true;}
  function compassSample(sample,now){
   if(!sample||!number(sample.heading)||!number(now))return false;
   const time=number(sample.time)?Math.min(now,sample.time):now;
   if(now-time>4500||compass&&time<compass.time)return false;
   const reference=sample.reference==='true'?'true':'magnetic';
   const prev=compass&&compass.reference===reference&&time-compass.time<4500?compass.value:null;
   compass={value:filtered(prev,sample.heading,.32,1.1),time,reference,low:sample.low===true};
   compassState='active';
   return true;
  }
  function courseSample(fix,raw,now){
   if(!number(now)||!fix)return false;
   const time=number(fix.time)?Math.min(now,fix.time):now;
   if(now-time>14000||course&&time<course.time)return false;
   const speed=number(raw?.speed)?raw.speed:null;
   if(speed!==null&&speed<.65){candidate=null;gpsState='stationary';return false;}
   if(fix.stale||!number(fix.bearing)||!number(fix.accuracy)||fix.accuracy<=0||fix.accuracy>45){
    if(candidate&&now-candidate.time>12000)candidate=null;
    gpsState=fix.stale?'paused':'waiting';return false;
   }
   // GPS course is trustworthy only with motion. For a displacement-derived course
   // (no reliable speed), two agreeing readings rule out a single stationary jump.
   const confirmedSpeed=speed!==null&&speed>=.65&&(!number(raw?.speedAccuracy)||raw.speedAccuracy<Math.max(.8,speed*.75));
   if(!confirmedSpeed){
    const goodPair=candidate&&time>candidate.time&&time-candidate.time<=12000&&Math.abs(delta(candidate.bearing,fix.bearing))<=35;
    candidate={bearing:normalize(fix.bearing),time};
    if(!goodPair){gpsState='waiting';return false;}
   }else candidate=null;
   const prev=course&&time-course.time<25000?course.value:null;
   course={value:filtered(prev,fix.bearing,.43,2.2),time};
   gpsState='active';
   return true;
  }
  function status(source,state){
   if(source==='compass')compassState=state||'waiting';
   if(source==='gps'){gpsState=state||'waiting';if(gpsState!=='active')candidate=null;}
  }
  function view(now){
   const reading=mode==='compass'?compass:mode==='gps'?course:null;
   let reason=mode==='north'?'active':mode==='compass'?compassState:gpsState;
   if(reason==='active'&&reading&&now-reading.time>(mode==='compass'?2800:14000))reason='stale';
   if(reason==='active'&&mode!=='north'&&!reading)reason='waiting';
   const heading=mode==='north'?0:reading?.value??null;
   return {mode,manual,heading,reason,reference:reading?.reference??null,low:reading?.low??false};
  }
  return {select,compassSample,courseSample,status,view,hold(){manual=true;},resume(){manual=false;}};
 }
 const api={create,load,store,signed,delta,cameraBearing:heading=>signed(-heading)};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.ShadeCompass=api;
})(typeof window==='object'?window:globalThis);

