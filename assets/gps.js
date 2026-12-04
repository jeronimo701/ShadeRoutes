'use strict';
(function(root){
 const rad=Math.PI/180, cap=(n,a,b)=>Math.max(a,Math.min(b,n));
 const valid=n=>typeof n==='number'&&Number.isFinite(n);
 const norm=n=>(n%360+360)%360;
 const icons=new Set(['arrow','car','bike','wheel','walk','eva','rocket']);
 const cleanIcon=n=>icons.has(n)?n:'arrow';
 function gap(a,b){
  const x=(b.lon-a.lon)*Math.cos((a.lat+b.lat)*.5*rad)*111320,y=(b.lat-a.lat)*111132;
  return {distance:Math.hypot(x,y),bearing:norm(Math.atan2(x,y)/rad)};
 }
 function tracker(){
  let last=null,anchor=null,from=null,started=0,paused=false;
  function sample(now){
   if(!last)return null;
   const u=cap((now-started)/400,0,1),t=u*u*(3-2*u),stale=paused||now-last.time>14000;
   return {...last,lat:from.lat+(last.lat-from.lat)*t,lon:from.lon+(last.lon-from.lon)*t,bearing:stale?null:last.bearing,stale,animating:u<1&&!paused};
  }
  function push(f,now){
   if(!f||!valid(f.lat)||!valid(f.lon)||Math.abs(f.lat)>90||Math.abs(f.lon)>180)return false;
   const time=valid(f.time)?Math.min(now,f.time):now;
   if(now-time>30000||(last&&time<last.time))return false;
   const accuracy=valid(f.accuracy)&&f.accuracy>0?f.accuracy:0;
   const previous=sample(now), newFix={lat:f.lat,lon:f.lon,time,accuracy,bearing:null};
   const accurate=accuracy>0&&accuracy<=45;
   if(!anchor||time-anchor.time>20000)anchor=newFix;
   const moved=gap(anchor,newFix), secs=Math.max(.001,(time-anchor.time)/1000);
   const goodSpeed=valid(f.speed)&&f.speed>=.65&&(!valid(f.speedAccuracy)||f.speedAccuracy<Math.max(.8,f.speed*.75));
   if(accurate&&goodSpeed&&valid(f.bearing)&&(!valid(f.bearingAccuracy)||f.bearingAccuracy<=45))newFix.bearing=norm(f.bearing);
   else if(accurate&&anchor.accuracy>0&&anchor.accuracy<=45&&moved.distance>Math.max(5,.7*(accuracy+anchor.accuracy))&&moved.distance/secs>=.55)newFix.bearing=moved.bearing;
   if(moved.distance>Math.max(5,accuracy*.7))anchor=newFix;
   const jump=previous&&gap(previous,newFix).distance;
   from=previous&&jump<Math.max(95,accuracy*2)?previous:newFix;
   last=newFix;started=now;paused=false;return true;
  }
  return {push,sample,pause(){paused=true;},clear(){last=null;anchor=null;from=null;paused=false;}};
 }

 const portraits={calm:null,wink:null};
 let portraitChanged=null;
 const onPortraitReady=callback=>{portraitChanged=typeof callback==='function'?callback:null;};
 function portrait(wink){
  const key=wink?'wink':'calm';
  if(!portraits[key]&&typeof root.Image==='function'){
   const img=new root.Image(), record=portraits[key]={img,ready:false};
   img.onload=()=>{record.ready=img.naturalWidth===192&&img.naturalHeight===236;portraitChanged?.();};
   img.src=wink?'/eva-wink.png':'/eva-calm.png';
  }
  return portraits[key]?.ready?portraits[key].img:null;
 }
 function icon(ctx,kind,{angle=null,stale=false,scale=1,wink=false}={}){
  kind=cleanIcon(kind);
  const dark=stale?'#394b60':'#152b48', rim=stale?'#687f93':'#1762ae', sky=stale?'#afbecb':'#72cfff',
   blue=stale?'#70879c':'#2d83d6', shade=stale?'#53687c':'#2255a1', white='#f7fbff';
  const start=()=>ctx.beginPath();
  const fill=c=>{ctx.fillStyle=c;ctx.fill();};
  const stroke=(c,w=1.2)=>{ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke();};
  const gradient=(x,y,h,a,b)=>{
   const g=ctx.createLinearGradient?.(x,y,x+3,y+h);
   if(!g?.addColorStop)return a;
   g.addColorStop(0,a);g.addColorStop(1,b);return g;
  };
  const poly=(p,f,s,w)=>{start();p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(f)fill(f);if(s)stroke(s,w);};
  const oval=(x,y,rx,ry,c,s,w)=>{
   start();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
   if(c)fill(c);if(s)stroke(s,w);
  };
  const dot=(x,y,r,c,s,w)=>oval(x,y,r,r,c,s,w);
  const line=(p,c,w=1.5)=>{start();p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));stroke(c,w);};
  function tire(x,y,r,vertical=false){
   const ry=vertical?r*1.13:r;
   oval(x+.65,y+.85,r,ry,'#173047');
   oval(x,y,r,ry,gradient(x,y-ry,ry*2,'#5d6d82','#142130'));
   oval(x,y,r*.57,ry*.57,'#b0d2e8','#405c77',.65);
   dot(x,y,.58,dark);
  }
  ctx.save();ctx.scale(scale,scale);ctx.lineCap='round';ctx.lineJoin='round';
  if(kind==='arrow'){
   oval(1,8,10,4,'rgba(17,38,63,.20)');
   if(valid(angle)){
    ctx.save();ctx.rotate(angle);
    const a=[[0,-15],[10,9],[0,5],[-10,9]];
    poly(a.map(([x,y])=>[x,y+2.6]),shade,dark,1.05);
    poly(a,gradient(-5,-15,24,sky,blue),white,1.35);
    poly([[0,-13],[8.45,7.4],[0,4]],shade);
    line([[0,-11],[0,2]],'rgba(240,250,255,.48)',.8);
    ctx.restore();
   }else{
    oval(0,2,9.3,9.3,shade,dark,.9);
    dot(0,0,9.3,gradient(-4,-9,18,sky,shade),white,1.4);
    dot(-.9,-1.2,3.1,'#def6ff');
   }
   ctx.restore();return;
  }
  const avatar=kind==='eva', sz=avatar?15:14, inside=avatar?'#f8f6fc':'#e9f5ff';
  oval(0,sz+.7,sz+1.4,4.6,'rgba(17,36,58,.21)');
  oval(0,1.8,sz,sz,dark);
  oval(0,-.2,sz,sz,gradient(-5,-sz,sz*2,sky,rim),dark,1.15);
  oval(0,-.55,sz-1.7,sz-1.7,inside,white,.85);
  if(kind!=='eva')oval(.9,5.8,8.2,2.4,'rgba(26,79,126,.14)');
  if(kind==='car'){
   tire(-6.1,4.5,2.15,true);tire(7,2.9,2.15,true);
   poly([[-9,1],[-6.8,-4],[-2,-7.2],[5.8,-7.2],[8,-3.8],[10,-2],[9.3,3],[5,5.7],[-7.8,5.7],[-9.4,3.4]],gradient(-5,-7,12,sky,blue),dark,.85);
   poly([[-7.8,3.1],[4.8,3.1],[9.8,.6],[9.3,3],[5,5.7],[-7.8,5.7]],shade);
   poly([[-5.4,-3.2],[-1.7,-6.1],[4.1,-6.1],[4.6,-3.4],[2.4,-2.1],[-6.2,-2.1]],gradient(-2,-6,4,'#e6f7ff','#719aca'),dark,.65);
   poly([[5.2,-5.8],[7.4,-3.3],[6,-2.2],[3.8,-2.2]],'#345d85',dark,.5);
   line([[-6.8,1.6],[-4.7,1.6]],'#fff3b9',1.35);line([[2.6,1.6],[4.8,1.6]],'#fff3b9',1.35);
  }else if(kind==='bike'){
   tire(-6.7,3.4,3.55);tire(6.3,3.2,3.55);
   const frame=[[-6.6,3.4],[-2.6,-2.5],[1.8,3.1],[-6.6,3.4]];
   line(frame,dark,2.15);line(frame,sky,1.25);
   line([[1.8,3.1],[4.5,-4.7],[6.3,3.2]],dark,1.7);
   line([[3.5,-4.8],[6.7,-5.6]],shade,1.5);line([[-4.1,-3.7],[-1.3,-3.7]],dark,1.45);
   dot(1.8,3.1,.82,white);
  }else if(kind==='wheel'){
   oval(1.4,1,6.4,8.2,dark);
   oval(0,.5,6.4,8.2,gradient(-3,-8,16,sky,shade),dark,.85);
   oval(-.4,1.2,4.5,5.9,gradient(-2,-4,12,'#74899f','#223449'),'#14273c',.75);
   oval(-.6,1.3,2.25,3.7,gradient(-1,-2,7,'#cbecff','#4e89c7'));
   line([[-2.3,-5.2],[1.5,-5.2]],white,1.05);
   poly([[-8,4],[-5,2.9],[-4.5,5.5],[-7.6,6]],'#7c91ad',dark,.55);
   poly([[4.5,4.4],[7.9,3.8],[8,5.7],[5.2,6]],'#7c91ad',dark,.55);
  }else if(kind==='walk'){
   const legs=[[[-1.4,1.5],[-2.7,4],[-5.7,6.8]],[[.6,1.6],[3.7,3.8],[5.4,7]]];
   legs.forEach(p=>line(p,dark,2.2));
   line([[-5.7,6.9],[-4.25,6.9]],shade,1.25);line([[5.4,7],[6.8,7]],shade,1.25);
   line([[-4.5,.7],[-3.5,-2.1],[-1.4,-3.3]],dark,1.85);
   poly([[-2.3,-4],[.4,-4.6],[2.8,-2.6],[1.6,2.1],[-2.6,1.2]],gradient(-2,-5,7,sky,shade),dark,.72);
   line([[1.3,-3],[3.8,-.8],[5.2,-.6]],blue,1.6);
   dot(.6,-6.3,2.15,gradient(0,-8,4,'#ffe6ca','#d69770'),dark,.55);
  }else if(kind==='rocket'){
   poly([[0,4],[2.7,6],[0,9],[-2.7,6]],gradient(-1,3,6,'#ffe7a7','#e67a43'));
   poly([[-3,-.5],[-6,4],[-2.8,3.1],[-1.5,4],[1.5,4],[2.8,3.1],[6,4],[3,-.5]],'#7448a8',dark,.7);
   poly([[0,-9],[2.5,-6.4],[4,-1.3],[2.9,3.7],[0,2.9],[-2.9,3.7],[-4,-1.3],[-2.4,-6.3]],gradient(-3,-9,12,'#e5d1ff','#855abf'),dark,.8);
   dot(0,-2.45,1.7,'#bdedff','#4a397d',.65);
  }else{
   const img=portrait(wink);
   if(img&&typeof ctx.drawImage==='function'){
    ctx.save();oval(0,-.7,13,13,null);ctx.clip();
    ctx.drawImage(img,4,11,184,188,-12.6,-13.6,25.2,25.75);
    ctx.restore();
   }else{
    // Use an initial rather than inventing an alternate Eva face while loading.
    ctx.fillStyle=stale?shade:'#6c3d9c';ctx.font='bold 13px Ubuntu,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('Е',0,.25);
   }
  }
  if(valid(angle)){
   ctx.save();ctx.rotate(angle);
   const a=[[0,-sz-6],[4,-sz+.3],[-4,-sz+.3]];
   poly(a.map(([x,y])=>[x,y+1]),dark);
   poly(a,gradient(-2,-sz-6,7,sky,blue),white,.95);
   ctx.restore();
  }
  ctx.restore();
 }
 const api={tracker,gap,icon,cleanIcon,onPortraitReady};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.ShadeGps=api;
})(typeof window==='object'?window:globalThis);

