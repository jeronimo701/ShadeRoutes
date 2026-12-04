'use strict';
const $=id=>document.getElementById(id), E=window.Engine, C=$('canvas'), ctx=C.getContext('2d'), G=window.ShadeGps, M=window.ShadeGpsMarkers;
const Compass=window.ShadeCompass;
const compassStorage=()=>{try{return typeof localStorage==='undefined'?null:localStorage;}catch{return null;}};
let knownOrientationMode=Compass?.load(compassStorage())||null;
const mapOrientation=Compass?.create(knownOrientationMode||'north')||null;
const demoBox=[55.666,37.877,55.715,37.969];
const state={map:null,x:0,y:0,lat:55.679,lon:37.9025,k:.39,p:0,b:0,w:0,h:0,screen:1,mode:'walk',a:null,bp:null,select:0,paths:null,gpx:null,selected:0,reading:false,via:[]};
const speed=()=>({walk:1.35,cycle:4.4,wheel:4.8})[state.mode], deg=Math.PI/180;
const f=(n)=>String(n).padStart(2,'0');
function copyPhoneTime(d=new Date()){
 $('day').value=d.getFullYear()+'-'+f(d.getMonth()+1)+'-'+f(d.getDate());
 $('zone').value=String(-d.getTimezoneOffset()/60);
 $('map-time').value=String(d.getHours()*60+d.getMinutes());
}
copyPhoneTime();
function time(){return new Date($('day').value+'T00:00:00Z').getTime()+(+$('map-time').value)*60000-(+$('zone').value||0)*3600000;}
function message(s){$('mapnote').textContent=s;}
function transform(useGL=false){
 const a=state.b*deg, c=Math.cos(a),s=Math.sin(a), p=state.p*deg, tilt=Math.cos(p), height=Math.sin(p), k=state.k;
 const forward=(v,z=0,ground=true)=>{const x=v[0]-state.x,y=v[1]-state.y;
   if(ground&&state.map?.relief&&height)z+=state.map.relief.surfaceHeight(v[0],v[1],state.k);
   return [state.w/2+k*(x*c+y*s),state.h/2-k*((y*c-x*s)*tilt+z*height)];};
 const marker=(v,z=0)=>useGL?(glAdapter.project(v,z,true)||forward(v,z)):forward(v,z);
 const markerDepth=(v,z)=>((v[1]-state.y)*c-(v[0]-state.x)*s)*height-z*tilt;
 const back=(u,v)=>{const rx=(u-state.w/2)/k,ry=(state.h/2-v)/k/tilt;return [state.x+rx*c-ry*s,state.y+rx*s+ry*c];};
 return {marker,markerDepth,forward:useGL?(v,z,ground)=>glAdapter.project(v,z)||forward(v,z,ground):forward,back:useGL?(x,y)=>glAdapter.unproject([x,y])||back(x,y):back,matrix:[k*c,k*s*tilt,k*s,-k*c*tilt,state.w/2-k*(state.x*c+state.y*s),state.h/2+k*(state.y*c-state.x*s)*tilt],depth:v=>(v[1]-state.y)*c-(v[0]-state.x)*s};
}
let glAdapter=null,glModel=null,glMetadata=null,glSunTime=null,glTrees=null;
function glBadge(label){$('renderer-chip').hidden=!label;$('renderer-chip').textContent=label;}
function bootGL(){
 if(!window.SHADE_GL)return;
 const host=$('gl-map');host.hidden=false;glBadge('GL · загрузка');
 const include=(url,style=false)=>new Promise((ok,bad)=>{
  const n=document.createElement(style?'link':'script');if(style){n.rel='stylesheet';n.href=url;}else n.src=url;
  n.onload=ok;n.onerror=bad;document.head.append(n);
 });
 (async()=>{
  try{
   await include('/maplibre-gl.css',true);await include('/maplibre-gl.js');await include('/gl-terrain.js');await include('/gl.js');
   host.addEventListener('shadeglready',drawSoon);host.addEventListener('shadeglerror',drawSoon);
   glAdapter=window.ShadeGL?.create(host);
   if(!glAdapter)throw Error('WebGL init');
   drawSoon();
  }catch{glBadge('GL недоступен · Canvas');host.hidden=true;drawSoon();}
 })();
}
let scheduled=false;
const viewportKey='shade-view-08';
const demoNames=new Set(['lubertsy','abkhazia','mashuk','zheleznovodsk','tiergarten','zaryadye','galitsky']);
function cleanView(v){
 if(!v||typeof v!=='object'||!v.selection||!demoNames.has(v.selection.demoFile))return null;
 const a=v.selection.saved;
 if(a!==false&&a!==true&&!(typeof a==='string'&&/^r[0-9a-f]{16}$/.test(a)))return null;
 const values=[v.lat,v.lon,v.scale,v.pitch,v.last3d,v.bearing];
 if(!values.every(Number.isFinite)||Math.abs(v.lat)>85||Math.abs(v.lon)>180)return null;
 return {selection:{saved:a,demoFile:v.selection.demoFile},lat:v.lat,lon:v.lon,scale:Math.min(3.2,Math.max(.035,v.scale)),
  pitch:Math.min(60,Math.max(0,v.pitch)),last3d:Math.min(60,Math.max(1,v.last3d||52)),bearing:Math.min(180,Math.max(-180,v.bearing)),chosen:!!v.chosen};
}
let last3dPitch=52,camChosen=false,restoreViewport=null,viewTimer=null,viewPacked='',startupMap=false;
function readViewport(){
 for(const read of [()=>window.Shade?.getViewState?.(),()=>localStorage.getItem(viewportKey)]){
  try{const view=cleanView(JSON.parse(read()||'null'));if(view)return view;}catch{}
 }
 return null;
}
function saveViewport(){
 if(!state.map||!activeSelection||activeSelection.saved==='online')return;
 const [lat,lon]=center(), snapshot=cleanView({selection:activeSelection,lat,lon,scale:state.k,pitch:state.p,last3d:last3dPitch,bearing:state.b,chosen:camChosen});
 if(!snapshot)return;
 const next=JSON.stringify(snapshot);if(next===viewPacked)return;
 viewPacked=next;
 try{localStorage.setItem(viewportKey,next);}catch{}
 try{window.Shade?.setViewState?.(next);}catch{}
}
function scheduleViewSave(){
 if(viewTimer!==null||typeof setTimeout!=='function')return;
 viewTimer=setTimeout(()=>{viewTimer=null;saveViewport();},320);
}
function drawSoon(){if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;draw();scheduleViewSave();});}}
G?.onPortraitReady?.(drawSoon);
// Rasterized Canvas labels do not redraw themselves when web fonts finish loading.
if(document.fonts?.load){
 const sample='Маршруты АБ 123';
 Promise.allSettled([400,500,700].map(weight=>document.fonts.load(weight+' 11px Ubuntu',sample))).then(drawSoon);
}
function bbox(t,pad=0){
 const a=[t.back(0,0),t.back(state.w,0),t.back(0,state.h),t.back(state.w,state.h)];
 return [Math.min(...a.map(p=>p[0]))-pad,Math.min(...a.map(p=>p[1]))-pad,Math.max(...a.map(p=>p[0]))+pad,Math.max(...a.map(p=>p[1]))+pad];
}
function show(b,v){return b[2]>=v[0]&&b[0]<=v[2]&&b[3]>=v[1]&&b[1]<=v[3];}
function path(points,t,z=0,close=false){
 if(!points.length)return;for(let i=0;i<points.length;i++){const p=t.forward(points[i],z);i?ctx.lineTo(...p):ctx.moveTo(...p);}if(close)ctx.closePath();
}
function fill(points,t,color,z=0){ctx.beginPath();path(points,t,z,true);ctx.fillStyle=color;ctx.fill();}
function line(points,t,color,width){
 ctx.beginPath();path(points,t);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function rect(b){return [[b[0],b[1]],[b[2],b[1]],[b[2],b[3]],[b[0],b[3]]];}
function quad(a,b,v,t){
 const pts=[a,b,[b[0]+v[0],b[1]+v[1]],[a[0]+v[0],a[1]+v[1]]];
 const cross=(b[0]-a[0])*v[1]-(b[1]-a[1])*v[0];if(cross>0)pts.reverse();path(pts,t,0,true);
}
function marker(p,t,label,color){
 if(!p)return;const q=t.forward(p);ctx.beginPath();ctx.arc(q[0],q[1],12,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='white';ctx.font='bold 12px Ubuntu, sans-serif';ctx.textAlign='center';ctx.fillText(label,q[0],q[1]+4);ctx.textAlign='start';
}
function pin(p,t,label,kind){
 if(!p)return;const [x,y]=t.forward(p),r=kind==='via'?9:12;
 ctx.save();ctx.translate(x,y);ctx.beginPath();
 if(kind==='via')ctx.arc(0,0,r,0,Math.PI*2);
 else if(kind==='finish'){ctx.rect(-r,-r,r*2,r*2);}
 else {ctx.moveTo(0,-r-3);ctx.lineTo(r+2,0);ctx.lineTo(0,r+3);ctx.lineTo(-r-2,0);ctx.closePath();}
 ctx.fillStyle=kind==='via'?'#684b8b':kind==='finish'?'#1b704e':'#215b71';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
 ctx.font='bold 11px Ubuntu, sans-serif';ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,0,.5);ctx.restore();
}
const mainRoad=new Set(['primary','secondary','tertiary','trunk','motorway','primary_link','secondary_link','tertiary_link','motorway_link','trunk_link']);
const minorRoad=new Set(['steps','footway','path','cycleway','service','track']);
const roadGroup=r=>mainRoad.has(r.t.highway)?0:minorRoad.has(r.t.highway)?2:1;
const stringWidths=new Map(), roadObjects=new WeakMap(), buildingLooks=new WeakMap(), sortedPlaces=new WeakMap();
function labelWidth(n){
 const key=ctx.font+"\u0000"+n;
 if(!stringWidths.has(key)){if(stringWidths.size>1000)stringWidths.clear();stringWidths.set(key,ctx.measureText(n).width);}
 return stringWidths.get(key);
}
function roadLabels(roads,t,w,h,theme) {
 const names=new Set(), busy=[];
 ctx.font=theme?.deepDark?'700 11px Ubuntu, sans-serif':'500 10px Ubuntu, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.strokeStyle=theme?.halo||'#fffbec';ctx.lineWidth=theme?.deepDark?3.5:2.5;ctx.fillStyle=theme?.text||'#46534b';
 for(const group of [0,1,2]) for(const o of roads){
  const n=o.t.name;if(roadGroup(o)!==group||!n||names.has(n)||names.size>=24)continue;
  const tw=labelWidth(n), half=tw/2+5;
  let best=null, a=t.forward(o.pts[0]),total=0,base=a,last=a;
  for(let i=1;i<o.pts.length;i++){
   const b=t.forward(o.pts[i]),dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
   total+=len;last=b;
   if(len>=2*half){
    const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
    const hx=half*Math.abs(dx)/len+7,hy=half*Math.abs(dy)/len+7;
    const box=[x-hx,y-hy,x+hx,y+hy];
    if(box[0]>=6&&box[1]>=37&&box[2]<=w-8&&box[3]<=h-24&&
       !(box[2]>w-70&&box[3]>100)&&!busy.some(b=>show(b,box))&&(!best||len>best.len)){
     const angle=Math.atan2(dy,dx);
     best={x,y,a:angle>Math.PI/2?angle-Math.PI:angle< -Math.PI/2?angle+Math.PI:angle,box,len};
    }
   }
   a=b;
  }
  if(!best&&group<2&&total>=Math.max(31,tw*.52)&&o.pts.length>1){
   const middle=t.forward(o.pts[Math.floor((o.pts.length-1)/2)]);
   const x=o.pts.length===2?(base[0]+last[0])/2:middle[0],y=(o.pts.length===2?(base[1]+last[1])/2:middle[1])-7;
   const box=[x-half,y-7,x+half,y+7];
   if(box[0]>=8&&box[1]>=42&&box[2]<=w-8&&box[3]<=h-65&&
      !(box[2]>w-70&&box[3]>100)&&!busy.some(b=>show(b,box)))best={x,y,a:0,box};
  }
  if(best){names.add(n);busy.push(best.box);ctx.save();ctx.translate(best.x,best.y);ctx.rotate(best.a);ctx.strokeText(n,0,0);ctx.fillText(n,0,0);ctx.restore();}
 }
 ctx.textAlign='start';ctx.textBaseline='alphabetic';
 return busy;
}
function drawHouseNumbers(map,t,v,mix,roadBoxes,useGL,theme){
 if(state.k<.58||!map.houseLabels?.length)return;
 const count=[],w=state.w,h=state.h;
 ctx.save();ctx.font=theme?.deepDark?'700 11px Ubuntu, sans-serif':'600 10px Ubuntu, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.lineWidth=theme?.deepDark?3.5:2.5;ctx.lineJoin='round';ctx.strokeStyle=theme?.halo||'#fff9ee';ctx.fillStyle=theme?.text||'#594941';
 for(const r of map.houseLabels){
  if(count.length>=60)break;
  if(!show(r.box,v))continue;
  const z=state.p>0?(useGL?r.h:r.h*mix):0;
  const [x,y]=t.forward(r.p,z), width=ctx.measureText(r.n).width;
  if(x<20||x>w-22||y<44||y>h-67||(x>w-70&&y>70))continue;
  const q=[x-width/2-4,y-7,x+width/2+4,y+7];
  const pixels=rect(r.box).map(p=>t.forward(p,z));
  const spanX=Math.max(...pixels.map(p=>p[0]))-Math.min(...pixels.map(p=>p[0]));
  const spanY=Math.max(...pixels.map(p=>p[1]))-Math.min(...pixels.map(p=>p[1]));
  if(spanX<width+3||spanY<8||count.some(b=>show(b,q))||roadBoxes.some(b=>show(b,q)))continue;
  count.push(q);ctx.strokeText(r.n,x,y);ctx.fillText(r.n,x,y);
 }
 ctx.restore();
}
let shadowMemo=null, wallSunMemo=null;
const facadeMemo=new WeakMap(),facadeColors=new Map();
function surfaceSun(map){
 const stamp=time();
 if(wallSunMemo?.map===map&&wallSunMemo.stamp===stamp)return wallSunMemo;
 const sun=E.sun(stamp,map.proj.lat,map.proj.lon),strength=Math.min(1,Math.max(0,sun.alt/(8*deg)));
 return wallSunMemo={map,stamp,x:Math.sin(sun.az),y:Math.cos(sun.az),strength};
}
function facadeNormals(o){
 if(facadeMemo.has(o))return facadeMemo.get(o);
 const ring=o.pts;let a=0;for(let i=1;i<ring.length;i++)a+=ring[i-1][0]*ring[i][1]-ring[i][0]*ring[i-1][1];
 const sign=a<0?-1:1, normals=[];
 for(let i=1;i<ring.length;i++){const dx=ring[i][0]-ring[i-1][0],dy=ring[i][1]-ring[i-1][1],l=Math.hypot(dx,dy)||1;normals.push([sign*dy/l,-sign*dx/l]);}
 facadeMemo.set(o,normals);return normals;
}
function wallAmount(normal,sun){
 if(!normal)return 0;
 return E.clamp(.10+sun.strength*.88*Math.max(0,normal[0]*sun.x+normal[1]*sun.y),0,1);
}
function blendFacade(shade,bright,amount){
 const i=Math.round(amount*10), key=shade+bright+i;
 if(facadeColors.has(key))return facadeColors.get(key);
 if(!/^#[0-9a-f]{6}$/i.test(shade)||!/^#[0-9a-f]{6}$/i.test(bright))return i>=5?bright:shade;
 const a=parseInt(shade.slice(1),16),b=parseInt(bright.slice(1),16);
 const c=[16,8,0].map(k=>Math.round((a>>k&255)*(1-i/10)+(b>>k&255)*i/10));
 const color='rgb('+c.join(',')+')'; if(facadeColors.size>400)facadeColors.clear();facadeColors.set(key,color);return color;
}
// Cull only a conservative envelope: terrain ray casts are capped at 260 m,
 // and their signed motion is along the sun's ground direction even on slopes.
 function visibleTreeShadows(sh,v,full=false){
  if(full&&sh.allTrees)return sh.allTrees;
  const crowns=[],bare=[];
  if(sh.sol.alt>=3*deg&&sh.trees){
   const relief=typeof sh.map.relief?.elevation==='function', winter=sh.season==='winter';
   const flatFactor=sh.sol.alt<Math.PI/2?1/Math.tan(sh.sol.alt):0;
   for(const tr of sh.map.trees){
    const [x,y]=tr.p,bareTree=winter&&!tr.ever;
    if(!full){
     const fraction=relief?1:Math.min(1,tr.h*(bareTree?1:.72)*flatFactor/260);
     const dx=sh.castX*fraction,dy=sh.castY*fraction;
     const pad=tr.r+(bareTree?1.4:Math.min(17,260*fraction*.28))+1e-7;
     // Flat leafy shadows are centered at the end of the ray; on relief
     // the ray can intersect anywhere from its source to the 260 m cap.
     const tip=!relief&&!bareTree;
     if(x+(tip?dx:Math.max(0,dx))+pad<v[0]||x+(tip?dx:Math.min(0,dx))-pad>v[2]||
        y+(tip?dy:Math.max(0,dy))+pad<v[1]||y+(tip?dy:Math.min(0,dy))-pad>v[3])continue;
    }
    let shapes=sh.treeRings.get(tr);
    if(!shapes){
     const rings=E.treeVisualShadowRings?.(sh.sol,tr,sh.map.relief,sh.season)||[E.treeShadow(sh.sol,tr,sh.map.relief)];
     shapes=rings.filter(pts=>pts.length>=3).map(pts=>({pts,box:E.ringBox(pts)}));
     sh.treeRings.set(tr,shapes);
    }
    const target=bareTree?bare:crowns;
    for(const shape of shapes)if(full||show(shape.box,v))target.push(shape);
   }
  }
  const result={crowns,bare};
  if(full)sh.allTrees=result;
  return result;
 }
 function drawShadows(map,t,v,background,theme){
 const moment=time(),season=E.treeSeason($('day').value,map.proj.lat);
 if(!shadowMemo||shadowMemo.map!==map||shadowMemo.moment!==moment||shadowMemo.trees!==map.showTrees||shadowMemo.season!==season){
  const sol=E.sun(moment,map.proj.lat,map.proj.lon), items=[];
  if(!map.relief&&sol.alt>=3*deg)for(const b of map.buildings){
   const vec=E.shadowVector(sol,b.h), q=b.box;
   items.push({b,vec,box:[q[0]+Math.min(0,vec[0]),q[1]+Math.min(0,vec[1]),q[2]+Math.max(0,vec[0]),q[3]+Math.max(0,vec[1])]});
  }
  const reliefGround=map.relief&&sol.alt>=0?(E.terrainShadeRuns?.(map,sol)||[]).map(box=>({box,pts:rect(box)})):[];
  const reliefCast=map.relief&&sol.alt>=3*deg?map.buildings.flatMap(b=>(E.buildingShadowRings?.(sol,b,map.relief)||[]).map(pts=>({pts,box:E.ringBox(pts)}))):[];
  shadowMemo={map,moment,sol,items,path:null,trees:map.showTrees,treePath:null,barePath:null,season,reliefGround,reliefCast,
   treeRings:new WeakMap(),allTrees:null,castX:-260*Math.sin(sol.az),castY:-260*Math.cos(sol.az)};
 }
 const sh=shadowMemo;
 if(sh.sol.alt<0&&(mapLightActive()||theme?.deepDark))return;
 if(sh.sol.alt<0){ctx.beginPath();for(const bounds of map.coverage||[map.bounds])if(show(bounds,v)){
  const r=rect(bounds);path(map.relief&&state.p>0?map.relief.drapeRing(r,state.k):r,t,0,true);
 }ctx.fillStyle='rgba(62,82,108,.22)';ctx.fill();return;}
 if(map.relief){
  const {crowns,bare}=visibleTreeShadows(sh,v);
  const paintGround=shapes=>{
   if(!shapes.length)return;
   ctx.beginPath();for(const {pts,box} of shapes)if(pts.length&&show(box,v)){
    path(state.p>0?map.relief.drapeRing(pts,state.k):pts,t,0,true);
   }
   ctx.fill();
  };
  ctx.fillStyle='rgba(36,65,82,.31)';paintGround(sh.reliefGround);
  ctx.fillStyle='rgba(37,91,92,.34)';paintGround(sh.reliefCast);
  ctx.fillStyle='rgba(28,95,57,.31)';paintGround(crowns);
  ctx.fillStyle='rgba(74,78,66,.22)';paintGround(bare);
  return;
 }
 if(sh.sol.alt<3*deg)return;
 ctx.fillStyle='rgba(37,91,92,.27)';
 if(!(glAdapter?.ready&&!glAdapter.failed)&&state.k<=.28&&typeof Path2D==='function'){
  const {crowns,bare}=visibleTreeShadows(sh,v,true);
  if(!sh.path){
   const p=new Path2D();
   for(const {b,vec} of sh.items)for(let i=1;i<b.pts.length;i++){
    const a=b.pts[i-1],z=b.pts[i],c=[z[0]+vec[0],z[1]+vec[1]],d=[a[0]+vec[0],a[1]+vec[1]];
    const ring=(z[0]-a[0])*vec[1]-(z[1]-a[1])*vec[0]>0?[d,c,z,a]:[a,z,c,d];
    p.moveTo(...ring[0]);for(let j=1;j<4;j++)p.lineTo(...ring[j]);p.closePath();
   }
   sh.path=p;
   function treePath(shapes){
    const p=new Path2D();
    for(const {pts} of shapes){p.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)p.lineTo(...pts[i]);p.closePath();}
    return p;
   }
   sh.treePath=treePath(crowns);sh.barePath=treePath(bare);
  }
  ctx.save();ctx.transform(...t.matrix);ctx.fill(sh.path);if(crowns.length){ctx.fillStyle='rgba(28,95,57,.27)';ctx.fill(sh.treePath);}if(bare.length){ctx.fillStyle='rgba(74,78,66,.20)';ctx.fill(sh.barePath);}ctx.restore();
 }else{
  ctx.beginPath();
  for(const {b,vec,box} of sh.items)if(show(box,v))for(let i=1;i<b.pts.length;i++)quad(b.pts[i-1],b.pts[i],vec,t);
  ctx.fill();
  const {crowns,bare}=visibleTreeShadows(sh,v);
  ctx.beginPath();for(const {pts} of crowns)path(pts,t,0,true);
  ctx.fillStyle='rgba(28,95,57,.27)';ctx.fill();
  if(bare.length){ctx.beginPath();for(const {pts} of bare)path(pts,t,0,true);
   ctx.fillStyle='rgba(74,78,66,.20)';ctx.fill();}
 }
}
const treeArtCache=new WeakMap();
function treeArt(tr,season){
 const previous=treeArtCache.get(tr);
 if(previous?.season===season)return previous;
 const art={...E.treeVisual(tr,season),season,shades:[]};
 for(let i=0;i<8;i++)art.shades[i]=blendFacade('#2e2a24',art.color,.50+.47*(Math.cos((i+.5)*Math.PI/4)+1)/2);
 treeArtCache.set(tr,art);return art;
}
function treeLine(a,b,width,color){
 ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
function crownEllipse(p,rx,ry,color){
 ctx.beginPath();ctx.ellipse(p[0],p[1],rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
}
function treeCrownMesh(tr,art,t){
 const rings=art.bands.map(([z,radius])=>Array.from({length:8},(_,i)=>{
  const a=i*Math.PI/4, q=[tr.p[0]+tr.r*radius*Math.cos(a),tr.p[1]+tr.r*radius*Math.sin(a)];
  return {screen:t.forward(q,tr.h*z),depth:t.depth(q)};
 }));
 const faces=[];
 for(let j=0;j+1<rings.length;j++)for(let i=0;i<8;i++){
  const next=(i+1)%8,vertices=[rings[j][i],rings[j][next],rings[j+1][next],rings[j+1][i]];
  faces.push({vertices,depth:vertices.reduce((n,v)=>n+v.depth,0),color:art.shades[i]});
 }
 faces.sort((a,b)=>b.depth-a.depth);
 for(const f of faces){
  ctx.beginPath();ctx.moveTo(...f.vertices[0].screen);
  for(let i=1;i<4;i++)ctx.lineTo(...f.vertices[i].screen);
  ctx.closePath();ctx.fillStyle=f.color;ctx.fill();
  ctx.strokeStyle=f.color;ctx.lineWidth=.65;ctx.stroke();
 }
}
function drawTrees(map,t,v){
 const fade=detail();
 if(!map.showTrees||fade<=0||!E.treeVisual)return;
 const season=E.treeSeason($('day').value,map.proj.lat), tilt=state.p>=9, visible=[];
 for(const tr of map.trees){
  if(tr.p[0]<v[0]-55||tr.p[0]>v[2]+55||tr.p[1]<v[1]-55||tr.p[1]>v[3]+55)continue;
  const base=t.forward(tr.p),top=tilt?t.forward(tr.p,tr.h):base;
  const estimatedR=Math.max(1.35,tr.r*state.k),padding=estimatedR*2.2+5;
  if(!base.every(Number.isFinite)||!top.every(Number.isFinite)||Math.min(base[0],top[0])>state.w+padding||
     Math.max(base[0],top[0])< -padding||Math.min(base[1],top[1])>state.h+padding||Math.max(base[1],top[1])< -padding)continue;
  visible.push({tr,base,top,r:estimatedR,depth:t.depth(tr.p)});
 }
 if(tilt)visible.sort((a,b)=>b.depth-a.depth);
 // Preserve the usual full mesh at rest; during dense interaction use
 // existing simplified crowns for distant trees instead of dozens of facet paints.
 const moving=fastUntil!==null&&visible.length>=96;
 const fineStart=Math.max(0,visible.length-(moving?20:160));
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 for(let i=0;i<visible.length;i++){
  const {tr,base,top,r}=visible[i],art=treeArt(tr,season), h=Math.abs(top[1]-base[1]);
  ctx.globalAlpha=fade*(tr.estimated?.79:.96);
  if(!tilt||h<2){
   if(art.kind==='bare'){
    treeLine([base[0]-r*.5,base[1]-r*.46],[base[0]+r*.48,base[1]+r*.43],1.15,art.color);
    treeLine([base[0],base[1]+r*.17],[base[0]+r*.37,base[1]-r*.56],.95,art.color);
   }else crownEllipse(base,r,Math.max(1.05,r*.78),art.color);
   continue;
  }
  // Trunk and branches are world-space segments and stay rooted when the camera rotates.
  const stem=t.forward(tr.p,art.kind==='bare'?tr.h*.97:tr.h*.60);
  const width=Math.max(.78,Math.min(4.4,r*.23));
  treeLine(base,stem,width,'#684e40');
  if(r>3&&!moving)treeLine([base[0]-width*.18,base[1]],[stem[0]-width*.18,stem[1]],Math.max(.55,width*.25),'#b2966e');
  if(art.kind==='bare'){
   const branchDetail=r>=3&&!moving;
   for(let k=0;k<(branchDetail?5:3);k++){
    const theta=(art.seed%64)/16+k*2.4;
    const at=.39+k*.082, spread=tr.r*(.74-.064*k);
    const root=t.forward(tr.p,tr.h*at);
    const q=[tr.p[0]+Math.cos(theta)*spread,tr.p[1]+Math.sin(theta)*spread];
    const tip=t.forward(q,tr.h*(at+.25));
    treeLine(root,tip,Math.max(.52,width*.56*(1-k*.10)),art.color);
    if(branchDetail){
     const join=[(root[0]+tip[0])*.50,(root[1]+tip[1])*.50];
     const angle=theta+(k%2?.53:-.53), sub=[(tr.p[0]+q[0])*.50+Math.cos(angle)*spread*.48,(tr.p[1]+q[1])*.50+Math.sin(angle)*spread*.48];
     treeLine(join,t.forward(sub,tr.h*(at+.30)),Math.max(.4,width*.31),art.color);
    }
   }
  }else if(i>=fineStart&&r>=2.55&&h>=4.5)treeCrownMesh(tr,art,t);
  else if(art.kind==='needle'){
   for(let step=0;step<3;step++){
    const p=t.forward(tr.p,tr.h*(.38+step*.15)),tip=t.forward(tr.p,tr.h*Math.min(1,.69+step*.155));
    const span=r*(1-step*.22);
    ctx.beginPath();ctx.moveTo(...tip);ctx.lineTo(p[0]+span,p[1]);ctx.lineTo(p[0]-span,p[1]);ctx.closePath();
    ctx.fillStyle=art.shades[2+step];ctx.fill();
   }
  }else{
   const p=t.forward(tr.p,tr.h*.69);
   crownEllipse(p,r,Math.max(r*.60,h*.23),art.shades[2]);crownEllipse([p[0]-r*.17,p[1]-r*.11],r*.80,Math.max(r*.50,h*.18),art.color);
  }
 }
 ctx.restore();
}
function routeStroke(pieces,t,keep,color,width){
 ctx.beginPath();
 for(const p of pieces)if(keep(p))path(p.slice(0,2),t);
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function detail(){const a=E.clamp((state.k-.21)/.24,0,1);return a*a*(3-2*a);}
const themedPlaces=new WeakMap();
function placeLabels(map,t,theme){
 if(state.k<.045)return;
 const cells=new Set();ctx.save();ctx.font='bold 11px Ubuntu, sans-serif';ctx.textAlign='center';ctx.strokeStyle=theme?.halo||'#fffdf3';ctx.lineWidth=theme?.deepDark?3.5:3;
 let items=sortedPlaces.get(map);
 if(!items){items=(map.places||[]).slice().sort((a,b)=>Number(b.kind==='station')-Number(a.kind==='station'));sortedPlaces.set(map,items);}
 if(theme){
  if(!themedPlaces.has(map))themedPlaces.set(map,items.concat((map.land||[]).filter(o=>o.water&&typeof o.t?.name==='string'&&o.t.name.trim()).slice(0,128).map(o=>({p:[(o.box[0]+o.box[2])/2,(o.box[1]+o.box[3])/2],n:o.t.name,kind:'water'}))));
  items=themedPlaces.get(map);
 }
 for(const {p,n,kind} of items){if(kind==='park'&&state.k<(theme?.29:.39))continue;const [x,y]=t.forward(p);if(x<32||x>state.w-50||y<54||y>state.h-30)continue;const key=Math.floor(x/110)+':'+Math.floor(y/31);if(cells.has(key))continue;cells.add(key);const name=(kind==='station'?'M · ':'')+n;ctx.fillStyle=(kind==='water'?theme?.accent:theme?.text)||(kind==='park'?'#386943':'#284058');ctx.strokeText(name,x,y);ctx.fillText(name,x,y);}
 ctx.restore();
}
function drawThemeContours(map,t,v,theme,useGL){
 if(!theme?.contours||!map.relief||state.k<.052)return;
 const data=window.ShadeMapThemes?.contoursFor(glMetadata?.shadeTerrain,map.proj);if(!data)return;
 ctx.save();ctx.strokeStyle=theme.contour;ctx.lineCap='round';
 for(const [segments,width,alpha] of [[data.minor,.64,useGL?.28:.43],[data.major,1.1,useGL?.43:.65]]){
  if(width<1&&state.k<.11)continue;
  ctx.beginPath();
  for(const [a,b] of segments){
   if(Math.max(a[0],b[0])<v[0]||Math.min(a[0],b[0])>v[2]||Math.max(a[1],b[1])<v[1]||Math.min(a[1],b[1])>v[3])continue;
   const A=t.forward(a,.3),B=t.forward(b,.3);ctx.moveTo(...A);ctx.lineTo(...B);
  }
  ctx.lineWidth=width;ctx.globalAlpha=alpha;ctx.stroke();
 }
 ctx.restore();
}
function draw(){
 const {map,w,h}=state;ctx.setTransform(state.screen,0,0,state.screen,0,0);ctx.clearRect(0,0,w,h);
 if(glAdapter&&map){
  glAdapter.setTheme?.(window.ShadeMapThemes?.current());
  if(glModel!==map){glModel=map;glAdapter.setMap(map,glMetadata||{});glSunTime=null;glTrees=null;}
  const [lat,lon]=center();glAdapter.sync({lat,lon,k:state.k,p:state.p,b:state.b,width:w,height:h});
  if(glAdapter.ready&&!glAdapter.failed){
   glAdapter.setSunShadows?.(map,time(),map.showTrees,E.treeSeason($('day').value,map.proj.lat));
   if(glSunTime!==time()){glSunTime=time();glAdapter.update(E.sun(glSunTime,map.proj.lat,map.proj.lon));}
   // Both modes share the camera-projected seasonal geometry in the overlay.
  if(glTrees!==false){glTrees=false;glAdapter.setTrees?.(false);}
  }
 }
 const useGL=!!(glAdapter?.ready&&!glAdapter.failed);
 const chosenTheme=window.ShadeMapThemes?.current(), theme=chosenTheme&&chosenTheme.id!=='baseline'?chosenTheme:null;
 if(window.SHADE_GL&&glAdapter){$('gl-map').hidden=!!glAdapter.failed;glBadge(glAdapter.failed?'GL недоступен · Canvas':useGL?'MapLibre GL':'GL · загрузка');}
 if(!useGL){ctx.fillStyle=theme?.bg||'#e9eeea';ctx.fillRect(0,0,w,h);}
 if(!map)return;
 daylightLabels();
 const t=transform(useGL), v=bbox(t,3),mix=detail(),background=rect(map.bounds),style=window.MapStyle;
 const coverage=map.coverage||[map.bounds];
 if(!useGL){
 if(map.relief&&state.p)map.relief.draw(ctx,t,v,state.k,state.p,theme);
 else {ctx.beginPath();for(const b of coverage)if(show(b,v))path(rect(b),t,0,true);ctx.fillStyle=theme?.bg||'#f0eee3';ctx.fill();}
 for(const l of map.land)if(show(l.box,v))fill(l.pts,t,style?.land(l,theme)||(l.water?'#9dccdb':l.woodland?'#afd1aa':'#cee3be'));
 if(theme?.contours){
  drawThemeContours(map,t,v,theme,false);
  for(const l of map.land)if(l.water&&show(l.box,v))fill(l.pts,t,theme.water);
 }
 if(style)for(const q of map.waterways||[])if(show(q.box,v)){
  const st=style.waterway(q.t,theme);if(!st)continue;
  line(q.pts,t,st.casing,Math.max(1.7,state.k*(st.width+2.5)));
  line(q.pts,t,st.fill,Math.max(1.25,state.k*st.width));
 }
 }
 const roads=map.roads.filter(o=>show(o.box,v));
 if(!useGL){
 ctx.lineJoin='round';ctx.lineCap='round';
 const groups=style?[new Map(),new Map(),new Map()]:null;
 if(groups)for(const road of roads){
  let cached=roadObjects.get(road);
  if(!cached||cached.theme!==theme){cached={theme,look:style.road(road.t,theme)};roadObjects.set(road,cached);}
  const look=cached.look;
  if(look.group===2&&mix<=0)continue;
  const group=groups[look.group];
  if(!group.has(look))group.set(look,[]);
  group.get(look).push(road);
 }
 for(const group of [2,1,0]){
  if(mix<=0&&group===2)continue;
  ctx.save();if(group===2)ctx.globalAlpha=mix;
  const main=group===0,little=group===2;
  if(style){
    for(const [look,items] of groups[group]){
    const width=Math.max(.75,state.k*look.width);
    ctx.beginPath();for(const item of items)path(item.pts,t);
    if(look.solid!==false){ctx.strokeStyle=look.casing;ctx.lineWidth=width+Math.min(1.7,width*.34);ctx.stroke();}
    if(look.dash?.length)ctx.setLineDash(look.dash);
    ctx.strokeStyle=look.fill;ctx.lineWidth=width;ctx.stroke();
    if(look.dash?.length)ctx.setLineDash([]);
   }
   ctx.restore();continue;
  }
  ctx.beginPath();
  for(const r of roads)if(roadGroup(r)===group)path(r.pts,t);
  ctx.strokeStyle=main?'#e2caa6':little?'#c8cbb9':'#d4d1be';
  ctx.lineWidth=Math.max(.9,state.k*(main?15:little?3:9));ctx.stroke();
  if(!little){ctx.strokeStyle='#fffbec';ctx.lineWidth=Math.max(.6,state.k*(main?11:6));ctx.stroke();}
  ctx.restore();
 }
 }
 if(!useGL)drawShadows(map,t,v,background,theme);
 else if(useGL&&!theme?.deepDark&&!mapLightActive()&&E.sun(time(),map.proj.lat,map.proj.lon).alt<0){
  ctx.beginPath();for(const b of coverage)if(show(b,v))path(rect(b),t,0,true);
  ctx.fillStyle='rgba(62,82,108,.19)';ctx.fill();
 }
 if(!useGL){
 const extrude=state.p>0&&mix>0, buildingView=extrude?bbox(t,400*Math.tan(state.p*deg)*mix+3):v;
 const buildings=map.buildings.filter(o=>show(o.box,buildingView));
 if(extrude){
  const drawOrder=buildings.map(o=>[o,t.depth([(o.box[0]+o.box[2])/2,(o.box[1]+o.box[3])/2])]).sort((a,b)=>b[1]-a[1]);
   const wallSun=surfaceSun(map), relief=!!map.relief;
   const cameraSin=Math.sin(state.b*deg),cameraCos=Math.cos(state.b*deg);
   const hScale=state.k*Math.sin(state.p*deg);
   for(const [o] of drawOrder){
    if(!relief){
     const [a,b,c,d]=o.box;
     const p0=t.forward([a,b]),p1=t.forward([a,d]),p2=t.forward([c,b]),p3=t.forward([c,d]);
     if(Math.min(p0[0],p1[0],p2[0],p3[0])>w||Math.max(p0[0],p1[0],p2[0],p3[0])<0||
        Math.min(p0[1],p1[1],p2[1],p3[1])-o.h*mix*hScale>h||Math.max(p0[1],p1[1],p2[1],p3[1])<0)continue;
    }
    let look=buildingLooks.get(o);
    if(!look||look.theme!==theme){look={theme,st:style?.building(o.t||{},o.heightSource,o.h,theme),roof:undefined};buildingLooks.set(o,look);}
    const st=look.st,normals=facadeNormals(o);
    if(st&&mix>.75&&look.roof===undefined)look.roof=style.roofRidge(o.pts,o.t||{})||null;
    const roof=st&&mix>.75?look.roof:null, roofDelta=roof?Math.min(o.h*.60,roof.delta)*E.clamp((mix-.75)/.25,0,1):0, baseH=(o.h-roofDelta)*mix;
    const ground=o.pts.map(a=>t.forward(a)), tops=o.pts.map(a=>t.forward(a,baseH));
    const col=st?.roof||(o.heightSource==='unknown'?'#dddad0':o.heightSource==='levels'?'#dbc9b8':'#d4c2b4');
    const edge=style?.buildingOutline(theme,col)||'#78665c', roofWidth=Math.min(1.65,Math.max(.85,state.k*1.45));
    for(let i=1;i<o.pts.length;i++){
     const norm=normals[i-1];
     if(!relief&&norm&&(-cameraSin*norm[0]+cameraCos*norm[1])>=0)continue;
     const aa=ground[i-1],bb=ground[i],a=tops[i-1],b=tops[i];
     ctx.beginPath();ctx.moveTo(...aa);ctx.lineTo(...bb);ctx.lineTo(...b);ctx.lineTo(...a);
     ctx.closePath();ctx.fillStyle=blendFacade(st?.wall||'#879794',st?.wallLight||'#a9b1a8',wallAmount(norm,wallSun));ctx.fill();
     if(theme&&Math.hypot(b[0]-a[0],b[1]-a[1])>1.5){
      ctx.strokeStyle=edge+'a8';ctx.lineWidth=Math.max(.70,roofWidth*.74);ctx.stroke();
     }
    }
   ctx.strokeStyle=edge;ctx.lineWidth=roofWidth;ctx.lineJoin='round';
   if(roof&&roofDelta>0){
    const planes=roof.planes.map(plane=>plane.map(p=>t.forward(p,baseH+(roof.ridge.includes(p)?roofDelta*mix:0))));
    function trace(points){
     ctx.moveTo(...points[0]);for(let j=1;j<points.length;j++)ctx.lineTo(...points[j]);ctx.closePath();
    }
    for(let i=0;i<planes.length;i++){ctx.beginPath();trace(planes[i]);ctx.fillStyle=i%2?st.wallLight:col;ctx.fill();}
    if(theme){ctx.beginPath();for(const plane of planes)trace(plane);ctx.stroke();}
    }else if(tops.length){
     ctx.beginPath();ctx.moveTo(...tops[0]);
     for(let i=1;i<tops.length;i++)ctx.lineTo(...tops[i]);
     ctx.closePath();ctx.fillStyle=col;ctx.fill();if(theme)ctx.stroke();
    }
   }
  }else{
  if(style?.drawFootprints)style.drawFootprints(ctx,buildings,t,state.k,{overview:state.p>0,theme});
  else {ctx.beginPath();for(const o of buildings)path(o.pts,t,0,true);ctx.fillStyle='#c4b5a3';ctx.fill('nonzero');ctx.strokeStyle='#756b5e';ctx.lineWidth=.7;ctx.stroke();}
 }
 }
 if(useGL&&theme?.contours)drawThemeContours(map,t,v,theme,true);
 drawTrees(map,t,v);
 const paintedLight=paintMapLight(map,w,h,theme);
 let roadsInk=[];
 if(state.k>.12){ctx.save();ctx.globalAlpha=theme?.deepDark?1:E.clamp((state.k-.12)/.23,.52,1);roadsInk=roadLabels(roads,t,w,h,theme);ctx.restore();}
 drawHouseNumbers(map,t,v,mix,roadsInk,useGL,theme);
 placeLabels(map,t,theme);
 if(state.paths?.length>1)state.paths.forEach((other,i)=>{if(i!==state.selected)routeStroke(other.pieces,t,()=>true,theme?theme.accent+(theme.deepDark?'95':'55'):'rgba(64,79,75,.24)',3);});
 const selected=state.paths?.[state.selected];
 if(selected){
  routeStroke(selected.pieces,t,()=>true,theme?.routeHalo||'#fffdf1',theme?8:7);
  for(const [mark,color] of [[null,theme?.route||'#858c98'],[true,theme?.dark?'#55d4a2':'#167963'],[false,theme?.dark?'#ffb261':'#ce7525']])routeStroke(selected.pieces,t,p=>p[2]===mark,color,4);
 }
 pin(state.a,t,'А','start');pin(state.bp,t,'Б','finish');
 state.via.forEach((way,i)=>pin(way,t,String(i+1),'via'));
 drawArea(t);renderGps(t);
 const meters=state.k<.35?200:state.k<.8?100:50;
 const scaleInk=paintedLight?.night>.28?'#d6e5f7':(window.ShadeMapThemes?.current()?.id!=='baseline'&&window.ShadeMapThemes?.current()?.text)||'#31564d';
 ctx.strokeStyle=scaleInk;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(14,h-18);ctx.lineTo(14+meters*state.k,h-18);ctx.stroke();
 ctx.fillStyle=scaleInk;ctx.font=theme?.deepDark?'700 11px Ubuntu, sans-serif':'10px Ubuntu, sans-serif';ctx.fillText(meters+' м',15,h-23);
}
let lastViewportRecovery=-Infinity;
function size(){
 let r=C.getBoundingClientRect();
 const host=C.parentElement;
 // Android WebView can leave every early child of a newly docked grid item
 // without a layout box, even though the map section itself has a size.
 // Reestablish the map's formatting context only for that broken state.
 if((r.width<=0||r.height<=0)&&host?.clientWidth>0&&host.clientHeight>0&&performance.now()-lastViewportRecovery>350){
  lastViewportRecovery=performance.now();
  host.style.display='none';
  void host.offsetHeight;
  host.style.display='flow-root';
  r=C.getBoundingClientRect();
 }
 state.w=r.width;state.h=r.height;resizeBacking(!!fastUntil);
}
let fastUntil=null;
function resizeBacking(fast=false){
 state.screen=Math.min(fast?1.4:2,globalThis.devicePixelRatio||1);
 const bw=Math.max(1,Math.round(state.w*state.screen)),bh=Math.max(1,Math.round(state.h*state.screen));
 if(C.width!==bw)C.width=bw;if(C.height!==bh)C.height=bh;
 drawSoon();
}
function canvasInteraction(){
 const layered=!!(glAdapter?.ready&&!glAdapter.failed);
 if(fastUntil===null&&!layered)resizeBacking(true);
 clearTimeout(fastUntil);
 fastUntil=setTimeout(()=>{
  fastUntil=null;
  // GL also shares the Canvas tree overlay and needs a full-resolution idle repaint.
  if(layered&&glAdapter?.ready&&!glAdapter.failed)drawSoon();else resizeBacking();
 },140);
}
const mapResizeObserver=new ResizeObserver(size);
mapResizeObserver.observe(C);
if(C.parentElement)mapResizeObserver.observe(C.parentElement);
let graphMemo=new Map(), version=0, recalcTimer,loadSerial=0, worker=null,workSeq=0, activeKey=null,activeSelection=null;
const workPending=new Map(), mapFormat='078a';
if(typeof Worker==='function')try{
 worker=new Worker('/map-worker.js');
 worker.onmessage=e=>{
  const job=workPending.get(e.data.id);if(!job)return;
  if(e.data.progress){job.progress?.(e.data.progress);return;}
  workPending.delete(e.data.id);e.data.error?job.reject(Error(e.data.error)):job.resolve(e.data.result);
 };
 worker.onerror=()=>{for(const job of workPending.values())job.reject(Error('Фоновый модуль недоступен'));workPending.clear();worker?.terminate();worker=null;};
}catch{}
function work(op,input,progress){
 if(!worker)return Promise.reject(Error('Фоновый модуль недоступен'));
 return new Promise((resolve,reject)=>{const id=++workSeq;workPending.set(id,{resolve,reject,progress});worker.postMessage({id,op,...input});});
}
function along(a,b){return validBox(a)&&validBox(b)&&a[0]<=b[2]+.00018&&a[2]>=b[0]-.00018&&a[1]<=b[3]+.00025&&a[3]>=b[1]-.00025;}
function validBox(b){return Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]<b[2]&&b[1]<b[3];}
function areaInputs(saved,demoFile){
 const path=saved==='online'?'/user/preview.json':typeof saved==='string'?'/user/'+saved+'.json':saved?'/user/area.json':'/'+demoFile+'.json';
 const all=storedAreas(), start=all.find(x=>x.id===saved), join=!saved&&demoFile==='lubertsy'||Boolean(start&&validBox(start.bounds)), found=[];
 if(join){
  const candidates=[{path:'/lubertsy.json',bounds:demoBox,revision:mapFormat},...all.filter(x=>validBox(x.bounds)).map(x=>({path:'/user/'+x.id+'.json',bounds:x.bounds,revision:x.revision??'legacy'}))];
  const bounds=[start?.bounds||demoBox], seen=new Set([path]);
  for(let changed=true;changed&&found.length<5;){
   changed=false;
   for(const x of candidates){
    if(seen.has(x.path)||!bounds.some(b=>along(b,x.bounds)))continue;
    seen.add(x.path);found.push(x);bounds.push(x.bounds);changed=true;if(found.length>=5)break;
   }
  }
 }
 const main={path,revision:start?.revision??(saved===true||saved==='online'?Date.now():mapFormat)};
 const rows=[main,...found],key=mapFormat+'|'+rows.map(x=>[x.path,x.revision].join('@')).sort().join('|');
 return {urls:rows.map(x=>x.path).sort(),key,join:rows.length>1};
}
function progressText(s){$('area-progress').hidden=!s;$('area-progress').textContent=s;}
function inCoverage(p){return E.covered?E.covered(state.map,p):!outside(p,state.map.bounds);}

function clearRoutes(){
 if(evaKind==='route')hideEva();
 departureSeq++;departureView=null;routeStart=null;
 state.a=null;state.bp=null;state.via=[];state.gpx=null;state.paths=null;state.select=0;state.selected=0;version++;stats();drawSoon();
}
async function loadMap(saved=false,retain=false,demoFile='lubertsy',keep=false){
 const local=++loadSerial,input=areaInputs(saved,demoFile), oldMap=state.map;
 const oldCenter=oldMap?center():null, remembered=oldMap?waypoints().map(p=>oldMap.proj.from(...p)):[], oldGpx=oldMap&&state.gpx?state.gpx.map(line=>line.map(p=>oldMap.proj.from(...p))):null;
 try{
  let model,raw,prepared=false;
  if(worker){
   const res=await work('prepare',{...input,fallback:demoBox},p=>{if(local===loadSerial)progressText(({fetch:'Читаю участки…',restore:'Открываю готовую карту…',prepare:'Готовлю карту и сеть дорог…',save:'Сохраняю готовые данные…'})[p]||'Готовлю район…');});
   model=res.model;raw=res.meta||{};model.proj=E.projection(model.proj.lat,model.proj.lon);model.cache=new Map();prepared=res.persisted!==false;
  }else{
   const bases=await Promise.all(input.urls.map(async url=>{const r=await fetch(url,{cache:'no-store'});return r.json();}));
   raw=input.join&&E.merge?E.merge(bases):bases[0];if(!raw?.elements?.length)throw Error('Участок ещё не скачан');model=E.data(raw,demoBox);
  }
  if(local!==loadSerial)return;
  state.map=model;glMetadata=raw;activeKey=input.key;activeSelection={saved,demoFile};graphMemo=new Map();version++;
  state.map.relief=window.Terrain?.create(raw.shadeTerrain,state.map.proj)||null;
  $('terrain-note').hidden=!state.map.relief;
  if(state.map.relief)$('terrain-note').textContent='Рельеф: '+(raw.shadeTerrain.source||'цифровая модель высот')+'. Тени склонов и объектов на земле приблизительны; учитываем шаг модели высот.';
  const counts={tag:0,levels:0,unknown:0};
  for(const h of state.map.buildings)counts[h.heightSource]=(counts[h.heightSource]||0)+1;
  $('height-note').textContent='Высота задана у '+counts.tag+' зданий, оценена по этажам у '+counts.levels+', условная у '+counts.unknown+'.';
  $('edge-load').hidden=true;edgePoint=null;
  state.map.showTrees=$('trees').checked;treeNote();
  const home=demoFile==='lubertsy'&&!saved?[55.6905,37.923]:!saved&&Array.isArray(raw.shadeHome)&&raw.shadeHome.length===2&&raw.shadeHome.every(Number.isFinite)?raw.shadeHome:state.map.proj.from(0,0);
  const landing=storedAreas().find(x=>x.id===saved)?.bounds;
  const restore=restoreViewport&&restoreViewport.selection.saved===saved&&restoreViewport.selection.demoFile===demoFile?restoreViewport:null;
  restoreViewport=null;
  const [lat,lon]=restore?[restore.lat,restore.lon]:keep&&oldCenter?oldCenter:validBox(landing)?[(landing[0]+landing[2])/2,(landing[1]+landing[3])/2]:home;
  [state.x,state.y]=state.map.proj.to(lat,lon);state.lat=lat;state.lon=lon;
  if(!saved&&!keep){
   const b=state.map.bounds;
   state.k=Number.isFinite(raw.shadeStartScale)?E.clamp(raw.shadeStartScale,.035,1):E.clamp(Math.min((state.w||370)*.88/(b[2]-b[0]),(state.h||360)*.79/(b[3]-b[1])),.035,.2);
   if(!camChosen&&!restore)setPitch(state.map.relief?49:['tiergarten','zaryadye','galitsky'].includes(demoFile)?46:0,false);
  }
  if(restore){
   state.k=restore.scale;restoreMapBearing(restore.bearing);
   camChosen=restore.chosen;last3dPitch=restore.last3d;setPitch(restore.pitch,false);
  }
  $('lat').value=lat.toFixed(5);$('lon').value=lon.toFixed(5);
  const demoName=raw.shadeName||(demoFile==='abkhazia'?'Озеро Рица':demoFile==='mashuk'?'Пятигорск · Машук':null)||'Люберцы и Некрасовка';
  $('region').textContent=saved==='online'?'Участок открыт онлайн':input.join&&input.urls.length>1?'Соседние участки · офлайн':saved?'Ваш скачанный район · офлайн':demoName+' · офлайн-демо';
  if(keep&&oldMap){
   const kept=remembered.map(p=>state.map.proj.to(...p)),finish=!!state.bp;
   state.a=kept[0]??null;state.bp=finish&&kept.length>1?kept.at(-1):null;state.via=kept.slice(1,state.bp?-1:undefined);state.paths=null;
   state.gpx=oldGpx?.map(line=>line.map(p=>state.map.proj.to(...p)))||null;
   saveRoute();reportPaths();stats();
  }else{clearRoutes();restoreRoute();}
  progressText(prepared?'':worker?'Карта открыта. Не удалось сохранить подготовленные данные.':'');
  message(saved==='online'?'Онлайн-участок. Нажми «Район», чтобы сохранить его.':retain?'Район готов. Интернет больше не нужен.':saved?'Открыт скачанный район':demoName+' · карта уже на устройстве');
  if(state.w<=0||state.h<=0)size();
  saveViewport();welcomeTip();nightTip();drawSoon();return true;
 }catch(e){if(local===loadSerial){progressText('');message(e.message||'Не удалось открыть участок');if(!oldMap&&!worker)drawSoon();}return false;}
}
const localTime=(n)=>Number.isFinite(n)?f(Math.floor(n/60))+':'+f(n%60):'—';
let lastDayKey='',lastDayResult=null;
function daylightLabels(){
 if(!E.daylight)return;
 const [lat,lon]=center(),date=$('day').value,zone=+$('zone').value;
 const a=Math.round(lat*100)/100,b=Math.round(lon*100)/100,key=date+'|'+zone+'|'+a+'|'+b;
 if(key===lastDayKey)return;
 const solar=E.daylight(date,zone,a,b);lastDayKey=key;lastDayResult=solar;
 $('map-rise').textContent=solar.state==='alwaysDay'?'Полярный день':solar.state==='alwaysNight'?'Полярная ночь':'Восход '+localTime(solar.rise);
 $('map-set').textContent=solar.state==='alwaysDay'||solar.state==='alwaysNight'?'':'Закат '+localTime(solar.set);
 window.MapTimeDial?.draw(+$('map-time').value,solar);
}
function clock(){
 const units=+$('map-time').value;
 daylightLabels();window.MapTimeDial?.draw(units,lastDayResult);
 nightTip();drawSoon();
}
function details(p){const km=p.dist>=1000?(p.dist/1000).toFixed(1).replace('.',',')+' км':Math.round(p.dist)+' м';
 return km+' · '+Math.max(1,Math.round(p.dist/p.speed/60))+' мин';}
const minutes=(d,s)=>{const n=Math.round(d/s/60);return d>0&&n===0?'< 1 мин':n+' мин';};
const routeStateKey='shade-route-04';
function waypoints(){return [state.a,...state.via,state.bp].filter(Boolean);}
function saveRoute(){
 if(!activeSelection||!state.map)return;
 try{localStorage.setItem(routeStateKey,JSON.stringify({selection:activeSelection,hasFinish:!!state.bp,points:waypoints().map(p=>state.map.proj.from(...p))}));}catch{}
}
function restoreRoute(){
 try{
  const saved=JSON.parse(localStorage.getItem(routeStateKey)||'null'), picks=saved?.points;
  if(!Array.isArray(picks)||!picks.length||picks.length>12||JSON.stringify(saved.selection)!==JSON.stringify(activeSelection))return;
  const points=picks.filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)).map(p=>state.map.proj.to(...p));
  state.a=points[0]||null;state.bp=saved.hasFinish&&points.length>1?points.at(-1):null;
  state.via=state.bp?points.slice(1,-1):points.slice(1);reportPaths();stats();drawSoon();
 }catch{}
}
function routePoints(){
 const target=$('route-points');target.replaceChildren();
 $('via').disabled=!state.a||!state.bp||state.via.length>=10;
 if(!state.a)return;
 const pick=(title,fn)=>{const b=document.createElement('button');b.textContent=title;b.onclick=fn;return b;};
 waypoints().forEach((p,i)=>{
  const row=document.createElement('div');row.className='point-row';
  const caption=document.createElement('small'), name=i===0?'А · Старт':i===state.via.length+1&&state.bp?'Б · Финиш':i+' · Остановка';
  const [lat,lon]=state.map.proj.from(...p);
  caption.textContent=name+' · '+lat.toFixed(4)+', '+lon.toFixed(4);row.append(caption);
  row.append(pick('К точке',()=>moveTo(lat,lon)));
  if(i>0&&i<=state.via.length){
   if(i>1)row.append(pick('↑',()=>{[state.via[i-2],state.via[i-1]]=[state.via[i-1],state.via[i-2]];saveRoute();stats();reportPaths();drawSoon();}));
   row.append(pick('×',()=>{state.via.splice(i-1,1);saveRoute();stats();reportPaths();drawSoon();}));
  }
  target.append(row);
 });
}
let routeStart=null, departureView=null, departureSeq=0;
const routeMetrics=r=>{
 const part=x=>Number.isFinite(x)?Math.max(0,x):0;
 return {
  total:part(r.totalTime??r.dist/r.speed),
  sun:part(r.sunTime??r.sun/r.speed),
  shade:part(r.shadeTime??r.shade/r.speed),
  unknown:part(r.unknownTime??r.unknown/r.speed),
  longest:part(r.longestSun)
 };
};
function routeBreakdown(parent,r,add){
 const m=routeMetrics(r);
 const bar=add('div','',parent);bar.className='exposure-bar';bar.setAttribute('aria-hidden','true');
 const key=add('div','',parent);key.className='exposure-key';
 for(const [css,label,sec] of [['sunny','Солнце',m.sun],['shade','Тень',m.shade],['unknown','Нет данных',m.unknown]]){
  if(sec>0&&m.total>0){const segment=add('i','',bar);segment.className=css;segment.style.flex=String(sec);}
  const x=add('span',label+' '+minutes(sec,1),key);x.className='exposure-'+css;
 }
}
function drawDeparture(target,route,add){
 const box=add('section','',target);box.className='departure-card';
 const row=add('div','',box);row.className='departure-head';
 add('b','Когда лучше стартовать?',row);
 const button=add('button','Сравнить время',row);button.setAttribute('type','button');
 const caption=add('small','Тот же путь, старт на 30 или 60 минут раньше или позже.',box);
 if(!route.lines||!routeStart||state.map?.relief||route.dist>75000){
  button.disabled=true;
  caption.textContent=state.map?.relief?'Для горной тени пока нет расчёта.':route.dist>75000?'Сравнение времени доступно на маршрутах до 75 км.':'Дождись расчёта маршрута.';
  return;
 }
 const current=departureView?.route===route?departureView:null;
 button.disabled=current?.loading===true;
 if(current?.loading)button.textContent='Считаю…';
 if(current?.results)button.textContent='Обновить';
 button.onclick=()=>compareDeparture(route);
 if(current?.error)add('small',current.error,box);
 if(!current?.results?.length)return;
 const results=current.results,base=results.find(x=>x.offset===0);
 const comparable=x=>x.totalTime>0&&x.unknownTime/x.totalTime<=.15;
 const best=base&&comparable(base)?results.filter(comparable).reduce((a,b)=>a.sunTime<=b.sunTime?a:b,base):null;
 if(best&&base.sunTime-best.sunTime>=30)caption.textContent='Меньше солнца в '+localTime(best.minute)+': на '+minutes(base.sunTime-best.sunTime,1)+' меньше на том же пути.';
 else if(!best)caption.textContent='Мало данных для рекомендации. Серое не считается тенью.';
 else caption.textContent='Заметной экономии солнца в этом диапазоне нет.';
 const list=add('div','',box);list.className='departure-list';
 for(const res of results){
  const line=add('div','',list);line.className='departure-row'+(res===best&&base.sunTime-best.sunTime>=30?' best':'');
  add('strong',localTime(res.minute)+(res.offset===0?' · текущее':''),line);
  add('span',minutes(res.sunTime,1)+' на солнце'+(res.unknownTime>=3?' · '+minutes(res.unknownTime,1)+' без данных':''),line);
  const apply=add('button',res.offset===0?'Выбрано':'Выбрать',line);apply.disabled=res.offset===0;apply.setAttribute('aria-label','Выбрать старт в '+localTime(res.minute));
  apply.onclick=()=>{if(departureView!==current)return;uiFeedback(true);$('map-time').value=String(res.minute);clock();reportPaths();};
 }
}
async function compareDeparture(route){
 const token=++departureSeq, start=routeStart, map=state.map;
 if(!start||!route.lines||state.paths?.[state.selected]!==route)return;
 if(start.ms!==time()){reportPaths();return;}
 departureView={route,loading:true};stats();
 const input={key:activeKey,lines:route.lines,ms:start.ms,minute:start.minute,speed:route.speed,showTrees:map.showTrees};
 const valid=()=>token===departureSeq&&start===routeStart&&map===state.map&&state.paths?.[state.selected]===route;
 try{
  const result=worker&&activeKey?await work('departures',input):await new Promise(resolve=>setTimeout(()=>resolve(E.departureTimes(map,route.lines,start.ms,route.speed,start.minute)),30));
  if(!valid())return;
  departureView={route,results:result};
 }catch{
  if(!valid())return;
  departureView={route,error:'Не удалось пересчитать время. Попробуй ещё раз.'};
 }
 stats();
}

function stats(){
 routePoints();
 const target=$('stats');target.replaceChildren();
 const add=(tag,val,par=target)=>{const x=document.createElement(tag);x.textContent=val;par.append(x);return x;};
 if(!state.paths?.length){add('b',state.select===1?'Коснись карты для точки А':state.select===2?'Коснись карты для точки Б':state.select===3?'Выбери промежуточную остановку':'Сравни маршруты');
   add('span','Выбери А → Б, добавь остановки или открой GPX.');return;
 }
 const route=state.paths[state.selected]||state.paths[0],m=routeMetrics(route);
 const overview=add('div','');overview.className='route-overview';
 add('b',route.title+' · '+details(route),overview);
 if(routeStart)add('small','Старт '+localTime(routeStart.minute)+(m.longest>0?' · без тени подряд до '+minutes(m.longest,1):''),overview);
 routeBreakdown(overview,route,add);
 if(state.paths.length>1){
  const choices=add('div','');choices.className='route-choices';
  state.paths.forEach((option,i)=>{
   const copy=routeMetrics(option);
   const button=add('button',option.title+' · '+minutes(copy.total,1),choices);
   button.className=i===state.selected?'selected':'';button.setAttribute('aria-pressed',String(i===state.selected));
   button.onclick=()=>{if(i===state.selected)return;departureSeq++;departureView=null;state.selected=i;stats();drawSoon();routeTip();};
  });
  const base=routeMetrics(state.paths[0]),more=m.total-base.total,less=base.sun-m.sun;
  if(route!==state.paths[0]&&less>20&&m.unknown<=base.unknown+20)add('small',(more>=30?'+'+minutes(more,1)+' пути · ':'')+minutes(less,1)+' меньше на солнце.');
 }else if(!state.gpx)add('small','Подходящей альтернативы на этой карте нет.');
 drawDeparture(target,route,add);
}
function reportPaths(){
 clearTimeout(recalcTimer);const local=++version;
 departureSeq++;departureView=null;routeStart=null;
 if(state.paths?.length)stats();
 if(!state.map||(!state.gpx&&(!state.a||!state.bp)))return;
 message('Сравниваю маршруты…');
 const run=async()=>{
  if(local!==version)return;
  try{
   const req={key:activeKey,points:waypoints(),mode:state.mode,ms:time(),minute:+$('map-time').value,speed:speed(), showTrees:state.map.showTrees,lines:state.gpx||undefined};
   let result;
   if(worker&&activeKey){
    result=await work('routes',req);
    if(result.reason==='none'&&activeSelection&&local===version){
     const sel=activeSelection,input=areaInputs(sel.saved,sel.demoFile);
     if(input.key===req.key){await work('prepare',{...input,fallback:demoBox});result=await work('routes',req);}
    }
   }
   else{
    const m=state.map, report=E.reportTimed||E.report;
    if(!graphMemo.has(state.mode))graphMemo.set(state.mode,E.graph(m,state.mode));
    const g=graphMemo.get(state.mode);
    let routes=[];
    if(req.lines)routes=[{...report(m,req.lines,req.ms,req.speed),title:'GPX',lines:req.lines}];
    else for(const [weight,title] of [[0,'Быстрее'],[2.8,'Тенистее'],[1.25,'Компромисс']]){
     const path=E.routeVia(m,g,req.points,req.ms,req.speed,weight);
     if(path?.length>1){const value=report(m,[path],req.ms,req.speed);if(!routes.some(x=>Math.abs(x.dist-value.dist)<5&&Math.abs(x.sun-value.sun)<5))routes.push({...value,title,lines:[path]});}
    }
    result={routes,reason:'no_path'};
   }
   if(local!==version)return;
   state.paths=result.routes?.length?result.routes:null;
    routeStart=state.paths?{minute:req.minute,ms:req.ms}:null;
   state.selected=Math.min(state.selected,Math.max(0,(state.paths?.length??0)-1));
   stats();drawSoon();routeTip();message(state.paths?'Тень по времени прибытия на каждый отрезок':result.reason==='coverage'?'Для части маршрута не хватает скачанной карты':'Связного пути нет. Проверь точки и режим передвижения.');
  }catch(e){if(local===version){state.paths=null;stats();drawSoon();message(e.message||'Не удалось построить маршрут');}}
 };
 recalcTimer=setTimeout(run,30);
}
$('route').onclick=()=>{clearRoutes();saveRoute();state.select=1;stats();message('Нажми на карту: сначала А, потом Б');};
$('via').onclick=()=>{if(state.a&&state.bp&&state.via.length<10){state.select=3;stats();message('Выбери остановку перед финишем');}};
$('clear').onclick=()=>{clearRoutes();saveRoute();message('Маршрут очищен');};
$('mode').onchange=(e)=>{state.mode=e.target.value;reportPaths();};
let lastDialHaptic=0,lastDialBucket=null;
$('map-time').addEventListener?.('dialstart',()=>{lastDialBucket=Math.floor(+$('map-time').value/5);});
$('map-time').addEventListener?.('dialfine',()=>uiFeedback(false));
$('map-time').oninput=e=>{
 const bucket=Math.floor(+$('map-time').value/5),now=Date.now();
 if((e?.isTrusted||e?.shadeDial)&&lastDialBucket!==null&&bucket!==lastDialBucket&&now-lastDialHaptic>=95){
  lastDialHaptic=now;uiFeedback(false);
 }
 if(e?.isTrusted||e?.shadeDial)canvasInteraction();
 lastDialBucket=bucket;clock();
};
$('map-time').onchange=()=>{clock();reportPaths();};
for(const id of ['day','zone'])$(id).onchange=()=>{clock();reportPaths();};
$('demo').onclick=()=>loadMap(false);$('saved').onclick=()=>{const last=storedAreas()[0];if(last){chooseArea(false);loadMap(last.id);}else message('Нет скачанных районов. Нажми «Скачать» или «Из файла».');};
$('gpx').onclick=()=>{if(window.Shade)Shade.openGpx();else{const i=document.createElement('input');i.type='file';i.accept='.gpx';i.onchange=async()=>{if(i.files[0])window.importGpx(await i.files[0].text());};i.click();}};
window.importGpx=(text)=>{
 if(!state.map)return message('Сначала открой область карты под маршрутом');
 try{
  if(/<!DOCTYPE/i.test(text))throw Error('GPX с DTD не поддерживается');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.querySelector('parsererror')||doc.documentElement.localName!=='gpx')throw Error('Проверь формат файла GPX');
  const lines=E.gpx(doc,state.map.proj);if(!lines.length)throw Error('В GPX нет линий маршрута');
  clearRoutes();state.gpx=lines;
  const p=lines[0][0];state.x=p[0];state.y=p[1];
  reportPaths();message('GPX наложен. Серым: нет расчёта для участка.');
 }catch(e){message(e.message||'Не удалось открыть GPX');}
};
window.nativeError=(text)=>{if(areaTransfer){areaTransfer=false;if(!selectingArea)chooseArea(true);}$('area-import').disabled=false;$('area-save').disabled=false;$('online').disabled=false;message(text);};
window.areaSaved=(id)=>{$('area-save').disabled=false;$('online').disabled=false;loadMap(id||true,true);};
window.areaPreview=()=>{areaTransfer=false;$('area-save').disabled=false;$('online').disabled=false;loadMap('online');};
function requestArea(save){
 if(!window.Shade)return message('Скачивание доступно в Android-версии');
 const [south,west,north,east]=areaBounds();
 if(south < -82 || north > 82 || west < -180 || east > 180)return message('Границы участка выходят за пределы карты');
 for(const id of ['area-save','online'])$(id).disabled=true;
 message('Загружаю выбранный участок из OpenStreetMap…');
 areaTransfer=true;Shade.download(south,west,north,east,save);
}
$('download').onclick=()=>chooseArea(!selectingArea);
$('area-save').onclick=()=>requestArea(true);
$('online').onclick=()=>requestArea(false);
function center(){return state.map?state.map.proj.from(state.x,state.y):[state.lat,state.lon];}
$('go').onclick=()=>{
 if(!state.map)return;
 const lat=Number($('lat').value),lon=Number($('lon').value);
 if(!$('lat').value||!$('lon').value||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>82||Math.abs(lon)>179.95)return message('Проверь широту и долготу');
 setFollow(false);const p=state.map.proj.to(lat,lon);state.x=p[0];state.y=p[1];drawSoon();message('Карта по центру точки. Нажми «Район», чтобы загрузить данные.');
};
$('plus').onclick=()=>{state.k=E.clamp(state.k*1.34,.035,3.2);canvasInteraction();drawSoon();};
$('minus').onclick=()=>{state.k=E.clamp(state.k/1.34,.035,3.2);canvasInteraction();drawSoon();};
function setPitch(p,manual=true){
 state.p=E.clamp(p,0,60);if(manual){camChosen=true;if(state.p>0)last3dPitch=state.p;}
 $('pitch').value=state.p;$('pitch').setAttribute?.('aria-valuetext',Math.round(state.p)+'°');
 if($('pitch-value'))$('pitch-value').textContent=Math.round(state.p)+'°';
 $('view').textContent=state.p?'2D':'3D';drawSoon();
}
$('pitch').oninput=(e)=>{canvasInteraction();setPitch(+e.target.value);};
const compassLabels={north:'Север сверху',compass:'Компас',gps:'Курс GPS'};
const compassGlyphs={north:'',compass:'К',gps:'GPS'};
let compassUiStamp='',compassTimeout=null;
function compassStatusLabel(reading){
 if(reading.manual)return 'Ручной поворот. Нажми на стрелку, чтобы вернуть режим «'+compassLabels[reading.mode]+'».';
 if(reading.mode==='north')return 'Географический север сверху.';
 if(reading.mode==='compass'){
  if(reading.reason==='unavailable')return 'На устройстве нет доступного датчика компаса.';
  if(reading.reason==='calibrate')return 'Низкая точность. Откалибруй компас движением телефона в форме восьмёрки.';
  if(reading.reason==='tilt')return 'Держи телефон немного горизонтальнее.';
  if(reading.reason==='unstable')return 'Датчик нестабилен. Держу прежний ракурс.';
  if(reading.reason==='active'){
   const reference=reading.reference==='true'?'Географический азимут телефона.':'Магнитный север. Для поправки нужен доступ к местоположению.';
   return reference+(reading.low?' Точность низкая.':'');
  }
 }else{
  if(reading.reason==='unavailable')return 'Курс GPS доступен в Android-версии.';
  if(reading.reason==='stationary')return reading.heading===null?'Начни движение, чтобы появился курс GPS.':'На стоянке держу последний курс.';
  if(reading.reason==='error')return 'Нет доступа к курсу GPS. Проверь геопозицию и разрешения.';
  if(reading.reason==='active')return 'Направление движения по GPS.';
 }
 if(reading.reason==='paused'||reading.reason==='stale')return reading.heading===null?'Нет свежего направления.':'Нет свежего направления. Держу последний ракурс.';
 return reading.mode==='compass'?'Жду показания компаса.':reading.heading===null?'Жду устойчивого движения по GPS.':'Курс пока неточный. Держу последний ракурс.';
}
function refreshCompassUi(reading){
 const north=$('north'),needle=$('north-needle'),status=$('compass-status'),badge=$('compass-mode-badge');
 if(needle?.style)needle.style.transform='rotate('+state.b+'deg)';
 const stamp=[reading.mode,reading.manual,reading.reason,reading.reference,reading.low,reading.heading===null].join(':');
 if(stamp===compassUiStamp)return;
 compassUiStamp=stamp;
 if(status)status.textContent=compassStatusLabel(reading);
 if(badge)badge.textContent=reading.manual?'Р':compassGlyphs[reading.mode];
 if(north){
  const label=reading.manual?'Вернуть автоориентацию: '+compassLabels[reading.mode]:'Ориентация карты: '+compassLabels[reading.mode];
  north.title=label;north.setAttribute?.('aria-label',label);
 }
 for(const mode of Object.keys(compassLabels))$('compass-'+mode)?.setAttribute?.('aria-pressed',String(mode===reading.mode));
}
function applyMapOrientation(force=false){
 if(!mapOrientation)return;
 const reading=mapOrientation.view(Date.now());
 if(!reading.manual&&(force||!points.size)&&Number.isFinite(reading.heading)){
  const value=Compass.cameraBearing(reading.heading);
  if(Math.abs(Compass.delta(state.b,value))>=(force ? .00001 : .65)){
   state.b=value;$('bearing').value=state.b;drawSoon();
  }
 }
 refreshCompassUi(reading);
}
function setManualBearing(raw){
 state.b=Compass?Compass.signed(raw):((raw+540)%360)-180;
 $('bearing').value=state.b;
 mapOrientation?.hold();
 applyMapOrientation();
}
function restoreMapBearing(bearing){
 state.b=bearing;$('bearing').value=bearing;
 if(mapOrientation&&!knownOrientationMode&&Math.abs(bearing)>.5)mapOrientation.hold();
 applyMapOrientation(true);
}
function syncNativeOrientation(prompt=false){
 if(!mapOrientation)return;
 const mode=mapOrientation.view(Date.now()).mode;
 try{
  const native=window.Shade;
  if(native?.mapCompass)native.mapCompass(mode==='compass');
  else if(mode==='compass')mapOrientation.status('compass','unavailable');
  if(native?.mapCourse)native.mapCourse(mode==='gps',prompt);
  else if(mode==='gps')mapOrientation.status('gps','unavailable');
 }catch{
  if(mode!=='north')mapOrientation.status(mode,'unavailable');
 }
 applyMapOrientation(true);
}
function setCompassMenu(open,restore=false){
 const menu=$('compass-menu'),north=$('north');
 if(!menu)return;
 if(open&&$('relief-demos')&&!$('relief-demos').hidden)setReliefMenu(false);
 menu.hidden=!open;
 north?.setAttribute?.('aria-expanded',String(open));
 north?.parentElement?.classList?.toggle('compass-open',open);
 if(open&&mapOrientation)$('compass-'+mapOrientation.view(Date.now()).mode)?.focus?.({preventScroll:true});
 else if(restore)north?.focus?.({preventScroll:true});
}
function selectCompassMode(mode){
 if(!mapOrientation?.select(mode))return;
 knownOrientationMode=mode;Compass.store(compassStorage(),mode);
 setCompassMenu(false,true);syncNativeOrientation(true);
}
$('bearing').oninput=e=>{setManualBearing(+e.target.value);canvasInteraction();drawSoon();};
$('north').onclick=()=>{
 if(!mapOrientation){state.b=0;$('bearing').value=0;drawSoon();return;}
 if(mapOrientation.view(Date.now()).manual){mapOrientation.resume();syncNativeOrientation(true);return;}
 setCompassMenu(!!$('compass-menu')?.hidden);
};
function setupCompass(){
 if(!mapOrientation)return;
 for(const mode of Object.keys(compassLabels)){
  const button=$('compass-'+mode);
  if(button)button.onclick=()=>selectCompassMode(mode);
 }
 document.addEventListener?.('pointerdown',e=>{
  const menu=$('compass-menu'),north=$('north');
  if(menu&&!menu.hidden&&!menu.contains?.(e.target)&&!north?.contains?.(e.target))setCompassMenu(false);
 });
 document.addEventListener?.('keydown',e=>{
  if(e.key==='Escape'&&$('compass-menu')&&!$('compass-menu').hidden){e.preventDefault?.();setCompassMenu(false,true);}
 });
 window.compassFix=value=>{
  try{
   if(!mapOrientation.compassSample(JSON.parse(value),Date.now()))return;
   if(typeof clearTimeout==='function')clearTimeout(compassTimeout);
   if(typeof setTimeout==='function')compassTimeout=setTimeout(applyMapOrientation,2950);
   applyMapOrientation();
  }catch{}
 };
 window.compassStatus=value=>{
  try{const packet=JSON.parse(value);mapOrientation.status('compass',packet.state);applyMapOrientation();}catch{}
 };
 syncNativeOrientation(false);
}

$('view').onclick=()=>{if(state.p>0){last3dPitch=state.p;setPitch(0);}else setPitch(last3dPitch);};
 // Shared map actions for the lower Flex controls; actual view/zoom/GPS use their original controls.
 window.ShadeLayoutActions={
  pan(dx,dy){
   if(!state.map||!Number.isFinite(dx)||!Number.isFinite(dy))return;
   const t=transform(!!(glAdapter?.ready&&!glAdapter.failed)), mx=state.w/2,my=state.h/2;
   const move=Math.max(28,Math.min(64,Math.min(state.w,state.h)*.19));
   const from=t.back(mx,my), to=t.back(mx+dx*move,my+dy*move);
   if(!from||!to||!from.every(Number.isFinite)||!to.every(Number.isFinite))return;
   setFollow(false);state.x+=to[0]-from[0];state.y+=to[1]-from[1];canvasInteraction();centerFields();drawSoon();
  },
  rotate(delta){if(Number.isFinite(delta)){setManualBearing(state.b+delta);canvasInteraction();drawSoon();}}
 };
 
let points=new Map(), tap=null, gesture=false,two=null,edgePoint=null;
function turnBetween(a,b){return ((b-a+3*Math.PI)%(2*Math.PI))-Math.PI;}
function pair(a,b){return {mid:mid(a,b),len:E.d(a,b),angle:Math.atan2(b[1]-a[1],b[0]-a[0])};}
function outside(p,b){return p[0]<b[0]||p[0]>b[2]||p[1]<b[1]||p[1]>b[3];}
function offerArea(p){edgePoint=state.map.proj.from(...p);$('edge-load').hidden=false;message('Здесь пока нет карты');}
$('edge-load').onclick=()=>{if(!edgePoint)return;const p=edgePoint;edgePoint=null;$('edge-load').hidden=true;if(moveTo(...p)){chooseArea(true);message('Участок выбран. Проверь размер и нажми «Скачать».');}};
function point(ev){const a=C.getBoundingClientRect();return [ev.clientX-a.left,ev.clientY-a.top];}
function mid(a,b){return [(a[0]+b[0])/2,(a[1]+b[1])/2];}
function centerFields(){const [lat,lon]=center();$('lat').value=lat.toFixed(5);$('lon').value=lon.toFixed(5);}
C.onpointerdown=(e)=>{if(!state.map||points.size>=2)return;const p=point(e);C.setPointerCapture(e.pointerId);points.set(e.pointerId,p);if(points.size===1){tap={p,id:e.pointerId};gesture=false;}else{gesture=true;const [a,b]=points.values();two={a,b,start:pair(a,b),pitch:state.p,mode:null};}};
C.onpointermove=(e)=>{
 if(!points.has(e.pointerId))return;const prev=points.get(e.pointerId),p=point(e);
 let before,after;
 if(points.size>=2){
  const [ida,idb]=points.keys(), [oldA,oldB]=points.values();
  const a=e.pointerId===ida?p:oldA,b=e.pointerId===idb?p:oldB, old=pair(oldA,oldB),cur=pair(a,b), initial=two.start;
  points.set(e.pointerId,p);
  if(!two.mode){
   const da=a[1]-two.a[1],db=b[1]-two.b[1], dx=cur.mid[0]-initial.mid[0],dy=cur.mid[1]-initial.mid[1];
   const spread=Math.abs(cur.len-initial.len),twist=Math.abs(turnBetween(initial.angle,cur.angle))*initial.len;
   if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)*1.35&&da*db>0&&Math.min(Math.abs(da),Math.abs(db))>5&&spread<Math.abs(dy)*.68&&twist<Math.abs(dy)*.85)two.mode='pitch';
   else if(spread>22||twist>25||Math.abs(dx)>20)two.mode='move';
   else return;
  }
  $('edge-load').hidden=true;edgePoint=null;
  if(two.mode==='move')setFollow(false);
  if(two.mode==='pitch'){canvasInteraction();setPitch(two.pitch-(cur.mid[1]-initial.mid[1])*.42);return;}
  before=transform().back(...old.mid);
  if(old.len>8&&cur.len>8){
   state.k=E.clamp(state.k*cur.len/old.len,.035,3.2);
   if(!mapOrientation){
    state.b=((state.b+turnBetween(old.angle,cur.angle)/deg+540)%360)-180;$('bearing').value=state.b;
   }else{
    const totalTurn=turnBetween(initial.angle,cur.angle);
    if(two.twist)setManualBearing(state.b+turnBetween(old.angle,cur.angle)/deg);
    else if(Math.abs(totalTurn)>.07&&Math.abs(totalTurn)*initial.len>12){
     two.twist=true;setManualBearing(state.b+totalTurn/deg);
    }
   }
  }
  after=transform().back(...cur.mid);gesture=true;
 }else{
  if(!gesture&&tap&&E.d(tap.p,p)<7)return;
  gesture=true;setFollow(false);$('edge-load').hidden=true;edgePoint=null;const t=transform();before=t.back(...(tap?.id===e.pointerId?tap.p:prev));after=t.back(...p);tap=null;
 }
 points.set(e.pointerId,p);
 state.x+=before[0]-after[0];state.y+=before[1]-after[1];canvasInteraction();drawSoon();
};
function finish(e,allow){
 if(!points.has(e.pointerId))return;
 const p=point(e);points.delete(e.pointerId);two=null;
 if(!points.size){
  if(allow&&!gesture&&tap?.id===e.pointerId){
   const xy=transform(!!(glAdapter?.ready&&!glAdapter.failed)).back(...p);
   if(!inCoverage(xy)){offerArea(xy);return;}
   $('edge-load').hidden=true;edgePoint=null;
   if(!state.select)return;
   if(state.select===1){state.a=xy;state.select=2;message('Укажи точку Б');stats();}
   else if(state.select===3){state.via.push(xy);state.select=0;reportPaths();}
   else {state.bp=xy;state.select=0;reportPaths();}
   saveRoute();stats();drawSoon();
  }else if(gesture){centerFields();applyMapOrientation();}
 }else gesture=true;
}
C.onpointerup=e=>finish(e,true);C.onpointercancel=e=>finish(e,false);
C.onwheel=e=>{e.preventDefault();canvasInteraction();setFollow(false);const p=point(e),before=transform().back(...p);state.k=E.clamp(state.k*Math.exp(-e.deltaY*.0015),.035,3.2);const after=transform().back(...p);state.x+=before[0]-after[0];state.y+=before[1]-after[1];drawSoon();centerFields();};
const areasKey='shade-regions-v1';
let gps=null, waitingGps=false, selectingArea=false, areaTransfer=false, followingGps=false, gpsFrame=false, staleTimer=null;
const gpsTracker=G?.tracker();
function storedAreas(){
 try{return JSON.parse(localStorage.getItem(areasKey)||'[]').filter(a=>/^r[0-9a-f]{16}$/.test(a.id));}catch{return [];}
}
function listAreas(){
 const list=$('area-list'),selected=list.value;list.replaceChildren();
 const base=document.createElement('option');base.value='';base.textContent='Сохранённые участки';list.append(base);
 for(const a of storedAreas()){
  const o=document.createElement('option');o.value=a.id;o.textContent=a.name;list.append(o);
 }
 if(storedAreas().some(a=>a.id===selected))list.value=selected;
 else if(storedAreas().some(a=>a.id===activeSelection?.saved))list.value=activeSelection.saved;
 const exportButton=$('area-export');if(exportButton)exportButton.disabled=!list.value;
}
const areaEdges=new Set([800,1600,2236,3162]);
function selectedAreaEdge(value=$('area-size').value){
 const edge=Number(value);return areaEdges.has(edge)?edge:1600;
}
function areaBounds(){
 const [lat,lon]=center(), span=selectedAreaEdge()/2;
 const dy=span/111132.92,dx=span/(111319.49*Math.cos(lat*deg));
 return [lat-dy,lon-dx,lat+dy,lon+dx];
}
function chooseArea(open){
 if(open)window.ShadeShowAreaPane?.();
 selectingArea=open;
 document.body.dataset.areaSelecting=String(open);
 $('area-panel').hidden=!open;
 if(!open&&$('relief-demos'))setReliefMenu(false);
 $('download').setAttribute('aria-expanded',String(open));
 if(open){setFollow(false);window.MapSheet?.open('areas');listAreas();centerFields();fitArea();message('Перемести карту или задай центр участка');}
 drawSoon();
}
function drawArea(t){
 if(!selectingArea)return;
 const [s,w,n,e]=areaBounds(), box=[state.map.proj.to(s,w),state.map.proj.to(n,e)];
 const corners=rect([...box[0],...box[1]]);
 fill(corners,t,'rgba(22,118,87,.10)');
 ctx.setLineDash([6,4]);line([...corners,corners[0]],t,'#146f53',2);ctx.setLineDash([]);
}
function mapCoordinates(text){
 const v=text.trim();
 const pair=v.match(/^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/);
 if(pair)return [+pair[1],+pair[2]];
 let u;try{u=new URL(v);}catch{return null;}
 if(u.protocol!=='https:')return null;
 const h=u.hostname.toLowerCase();
 let m;
 if(h==='www.openstreetmap.org'||h==='openstreetmap.org'){
  m=u.hash.match(/(?:^#|&)map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/);
  if(u.searchParams.has('mlat')&&u.searchParams.has('mlon'))return [Number(u.searchParams.get('mlat')),Number(u.searchParams.get('mlon'))];
 }else if(h==='www.google.com'||h==='maps.google.com'){
  m=u.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
 }else if(h==='2gis.ru'||h==='www.2gis.ru'||h==='2gis.com'){
  m=(u.searchParams.get('m')||'').match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  return m?[+m[2],+m[1]]:null;
 }
 return m?[+m[1],+m[2]]:null;
}
function moveTo(lat,lon){
 if(!state.map||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>82||Math.abs(lon)>=180)return false;
 [state.x,state.y]=state.map.proj.to(lat,lon);centerFields();drawSoon();return true;
}
function wireNavigationSearch(){
 const dialog=$('map-search-dialog'), input=$('map-search-query'), results=$('map-search-results'), hint=$('map-search-status');
 if(!dialog||typeof dialog.showModal!=='function'||!input||!results||!hint)return;
 let previous=null;
 const info='Поиск без сети: названия и адреса в открытом районе, демо-места, координаты и полные ссылки на карту.';
 const close=()=>{if(!dialog.open)return false;dialog.close();return true;};
 window.shadeSearchClose=close;
 function open(event){
  if(dialog.open)return;
  previous=event.currentTarget;hint.textContent=info;
  results.replaceChildren();dialog.showModal();input.focus();input.select();
 }
 for(const id of ['primary-search','flex-search'])$(id)?.addEventListener('click',open);
 $('map-search-close').addEventListener('click',close);
 dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
 dialog.addEventListener('close',()=>{
  const target=previous;previous=null;if(target?.isConnected)target.focus({preventScroll:true});
 });
 const go=point=>{
  if(!moveTo(...point))return false;
  setFollow(false);window.MapSheet?.compact();
  return true;
 };
 $('map-search-form').addEventListener('submit',event=>{
  event.preventDefault();results.replaceChildren();
  const query=input.value.trim();if(!query){hint.textContent=info;return;}
  const point=mapCoordinates(query);
  if(point){
   if(go(point)){
    close();
    if(state.map&&!E.covered(state.map,state.map.proj.to(...point)))message('В этой точке нет офлайн-карты. Её можно скачать в настройках → Район.');
   }else hint.textContent='Не удалось открыть точку. Проверь координаты.';
   return;
  }
  const found=window.ShadeNavigationSearch?.find(query,state.map,window.Terrain?.demos)||[];
  hint.textContent=found.length?'Найдено: '+found.length:
   'Нет совпадений в офлайн-данных. Попробуй другое название или координаты.';
  const kinds={demo:'Демо-место',place:'Место',street:'Улица',address:'Адрес'};
  for(const row of found){
   const item=document.createElement('button');item.type='button';
   const name=document.createElement('span');name.textContent=row.label;
   const detail=document.createElement('small');detail.textContent=kinds[row.kind];item.append(name,detail);
   item.addEventListener('click',()=>{
    if(row.kind==='demo'){
     if(selectingArea)chooseArea(false);
     setFollow(false);window.MapSheet?.compact();close();loadMap(false,false,row.id);
    }else if(state.map&&go(state.map.proj.from(...row.p)))close();
   });
   results.append(item);
  }
 });
}
function setFollow(on){
 followingGps=!!on;$('locate').setAttribute('aria-pressed',String(followingGps));
}
let gpsPaintFrame=0,gpsPaintTime=0,lastMarkerBearing=0;
function paintGpsLayer(t){
 const layer=$('gps-canvas'), g=layer.getContext('2d');
 if(layer.width!==C.width)layer.width=C.width;if(layer.height!==C.height)layer.height=C.height;
 if(!g)return;
 g.setTransform(state.screen,0,0,state.screen,0,0);g.clearRect(0,0,state.w,state.h);
 return drawGps(t,g);
}
function continueGpsPaint(){
 if(gpsPaintFrame||document.hidden||window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
 gpsPaintFrame=requestAnimationFrame(stamp=>{
  gpsPaintFrame=0;
  if(!state.map||document.hidden||!M?.isAnimated(gpsMarkerStyle.id))return;
  if(stamp-gpsPaintTime<65){continueGpsPaint();return;}
  gpsPaintTime=stamp;
  if(paintGpsLayer(transform(!!(glAdapter?.ready&&!glAdapter.failed))))continueGpsPaint();
 });
}
function renderGps(t){
 if(!M||!$('gps-canvas')){drawGps(t,ctx);return;}
 if(paintGpsLayer(t)&&M.isAnimated(gpsMarkerStyle.id))continueGpsPaint();
}
function drawGps(t,markerCtx){
 const fix=gpsTracker?gpsTracker.sample(Date.now()):gps;if(!fix)return;
 const ctx=markerCtx,p=state.map.proj.to(fix.lat,fix.lon),q=t.forward(p);
 if(q[0]<-64||q[0]>state.w+64||q[1]<-64||q[1]>state.h+64)return false;
 if(fix.accuracy>5){
  const radius=Math.min(Math.max(state.w,state.h)*2,fix.accuracy*state.k);
  ctx.beginPath();ctx.ellipse(q[0],q[1],radius,radius*Math.cos(state.p*deg),0,0,Math.PI*2);
  ctx.fillStyle=fix.stale?'rgba(87,102,124,.15)':'rgba(34,117,217,.17)';ctx.fill();
 }
 const now=Date.now(), moving=!fix.stale&&Number.isFinite(fix.bearing);
 if(moving)lastMarkerBearing=fix.bearing;
 if(M&&M.draw(ctx,{...gpsMarkerStyle,heading:lastMarkerBearing,moving,stale:!!fix.stale,now,paused:!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,pixels:46,project(e,n,z){
  const v=[p[0]+e,p[1]+n], [x,y]=t.marker(v,z);
  return {x,y,depth:t.markerDepth(v,z)};
 }}))return true;
 let angle=null;
 if(Number.isFinite(fix.bearing)){
  const a=fix.bearing*deg, dir=t.forward([p[0]+20*Math.sin(a),p[1]+20*Math.cos(a)]);
  angle=Math.atan2(dir[0]-q[0],q[1]-dir[1]);
 }
 ctx.save();ctx.translate(...q);
 if(G)G.icon(ctx,gpsIcon,{angle,stale:!!fix.stale});
 else{ctx.beginPath();ctx.arc(0,0,6.5,0,Math.PI*2);ctx.fillStyle='#2479d2';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke();}
 ctx.restore();return true;
}
function animateGps(){
 const now=Date.now(),see=gpsTracker?.sample(now);gpsFrame=false;
 if(see&&followingGps&&state.map&&!selectingArea&&!see.stale){
  [state.x,state.y]=state.map.proj.to(see.lat,see.lon);
  if(see.animating)canvasInteraction();else centerFields();
 }
 drawSoon();
 if(see?.animating&&!gpsFrame){gpsFrame=true;requestAnimationFrame(animateGps);}
}
window.gpsFix=(value)=>{
 try{
  const fix=JSON.parse(value),now=Date.now();
  if(!Number.isFinite(fix.lat)||!Number.isFinite(fix.lon)||gpsTracker&&!gpsTracker.push(fix,now))return;
  gps=fix;
  if(mapOrientation){
   mapOrientation.courseSample(gpsTracker?gpsTracker.sample(now):fix,fix,now);
   applyMapOrientation();
  }
  if(typeof clearTimeout==='function')clearTimeout(staleTimer);
  if(typeof setTimeout==='function')staleTimer=setTimeout(()=>{applyMapOrientation();drawSoon();},14500);
  if(waitingGps){
   waitingGps=false;setFollow(true);
   try{
    const ok=moveTo(fix.lat,fix.lon),inside=ok&&inCoverage([state.x,state.y]);
    message(!ok?'Координаты вне поддерживаемых широт':inside?'Следую за тобой · GPS':'Ты вне карты. Нажми «Район», чтобы выбрать участок.');
   }catch{}
  }
  if(!gpsFrame){gpsFrame=true;requestAnimationFrame(animateGps);}
  drawSoon();
 }catch{}
};
window.gpsError=(msg)=>{waitingGps=false;gpsTracker?.pause();mapOrientation?.status("gps","error");applyMapOrientation();setFollow(false);message(msg);drawSoon();};
window.gpsStatus=(value)=>{
 try{
  const d=JSON.parse(value);if(['paused','stopped','error'].includes(d.state)){gpsTracker?.pause();mapOrientation?.status('gps',d.state==='error'?'error':'paused');applyMapOrientation();setFollow(false);waitingGps=false;if(d.state==='paused')message('GPS на паузе. «Где я?» возобновит слежение.');drawSoon();}
 }catch{}
};
window.areaCatalog=(value)=>{
 const result=JSON.parse(value), list=storedAreas().filter(a=>a.id!==result.id);
 result.name=$('area-name').value.trim().slice(0,55)||result.name||result.center;
 list.unshift({id:result.id,name:result.name,bounds:result.bounds,revision:result.revision??Date.now()});
 try{localStorage.setItem(areasKey,JSON.stringify(list));}catch{}
 $('area-name').value='';areaTransfer=false;listAreas();$('area-list').value=result.id;if($('area-export'))$('area-export').disabled=false;chooseArea(false);
 $('area-save').disabled=false;$('online').disabled=false;
 const cur=activeSelection,near=cur&&!cur.saved&&cur.demoFile==='lubertsy'&&along(result.bounds,demoBox)||cur&&cur.saved&&cur.saved!=='online'&&list.some(a=>a.id===cur.saved&&along(a.bounds,result.bounds));
 loadMap(result.id,true,'lubertsy',!!near);

};
window.areaList=(value)=>{
 try{
  const rows=JSON.parse(value), previous=storedAreas();if(!Array.isArray(rows))return;
  const incoming=rows.filter(o=>/^r[0-9a-f]{16}$/.test(o.id)).map(o=>({id:o.id,name:previous.find(p=>p.id===o.id)?.name||o.name||o.center,bounds:o.bounds,revision:o.revision??previous.find(p=>p.id===o.id)?.revision}));
  const cur=activeSelection;
  const missingBounds=previous.some(x=>!validBox(x.bounds));
  try{localStorage.setItem(areasKey,JSON.stringify(incoming));}catch{}
  if(!startupMap)startInitialMap(incoming);
  listAreas();
  if(cur&&missingBounds&&cur.saved!=='online')loadMap(cur.saved,false,cur.demoFile,true);
 }catch{}
};
window.areaTransfer=(value)=>{
 try{
  const v=JSON.parse(value),busy=['queued','downloading','processing','saving','cancelling'].includes(v.state);
  areaTransfer=busy;$('area-save').disabled=busy;$('online').disabled=busy;$('area-import').disabled=busy;
  $('area-resume').hidden=v.state!=='paused';$('area-stop').hidden=!busy&&v.state!=='paused';
  const size=v.received>0&&v.total>0?' '+Math.min(100,Math.floor(v.received/v.total*100))+'%':'';
  if(v.state!=='complete')progressText(v.message?v.message+size:'');
 }catch{}
};
$('area-resume').onclick=()=>window.Shade?.resumeArea?.();
$('area-stop').onclick=()=>window.Shade?.cancelArea?.();
$('locate').onclick=()=>{
 if(!window.Shade)return message('Геопозиция доступна в Android-версии');
 if(selectingArea)chooseArea(false);
 hideEva();waitingGps=true;setFollow(true);message('Ищу местоположение…');window.Shade.locate();
};
$('area-find').onclick=()=>{
 const p=mapCoordinates($('area-query').value);
 if(!p||!moveTo(...p))return message('Вставь координаты или полную ссылку с карты');
 message('Центр выбран. Проверь размер и нажми «Скачать».');
};
$('area-existing').onclick=()=>{const id=$('area-list').value;if(id){chooseArea(false);loadMap(id);}};
if($('area-export')){
 $('area-list').onchange=()=>{$('area-export').disabled=!$('area-list').value;};
 $('area-export').onclick=()=>{
  const id=$('area-list').value;
  if(/^r[0-9a-f]{16}$/.test(id))window.Shade?.exportArea?.(id);
 };
}
window.areaExported=()=>message('Копия района сохранена. После переустановки открой её через «Из файла».');
function fitArea(){
 const edge=selectedAreaEdge(),note=$('area-size-note');
 if(note)note.hidden=edge<3000;
 state.k=Math.min(state.k,Math.max(.035,Math.min(state.w,state.h)*.70/edge));drawSoon();
}
$('area-size').onchange=fitArea;
const reliefList=window.Terrain?.demos||[];
const quickRelief=$('relief-quick'),reliefMenu=$('relief-demos');
function setReliefMenu(open,returnFocus=false){
 reliefMenu.hidden=!open;
 quickRelief.setAttribute('aria-expanded',String(open));
 quickRelief.parentElement?.classList?.toggle('relief-open',open);
 if(open){
  const first=reliefMenu.querySelector?.('button');first?.focus?.({preventScroll:true});
  first?.scrollIntoView?.({block:'nearest'});
 }else if(returnFocus){
  quickRelief.focus?.({preventScroll:true});quickRelief.scrollIntoView?.({block:'nearest'});
 }
}
if(quickRelief&&reliefMenu&&reliefList.length){
 quickRelief.hidden=false;
 quickRelief.title='Готовые офлайн-карты';
 quickRelief.onclick=()=>setReliefMenu(reliefMenu.hidden);
 for(const [file,title,detail] of reliefList){
  const button=document.createElement('button');button.type='button';
  const name=document.createElement('span');name.textContent=title;
  button.append(name);
  if(detail){const note=document.createElement('small');note.textContent=detail;button.append(note);}
  button.onclick=()=>{setReliefMenu(false,true);if(selectingArea)chooseArea(false);window.MapSheet?.compact();loadMap(false,false,file);};
  reliefMenu.append(button);
 }
 document.addEventListener?.('pointerdown',e=>{
  if(!reliefMenu.hidden&&!reliefMenu.contains(e.target)&&!quickRelief.contains(e.target))setReliefMenu(false);
 });
 document.addEventListener?.('keydown',e=>{
  if(e.key==='Escape'&&!reliefMenu.hidden){e.preventDefault();setReliefMenu(false,true);}
 });
}
$('area-close').onclick=()=>chooseArea(false);

function treeNote(){
 const m=state.map;
 if(!m)return;
 const n=m.trees.length, estimated=m.trees.filter(x=>x.estimated).length;
 $('tree-note').textContent=!n?'На участке нет сведений о кронах. Это не значит, что деревьев нет.':n+' крон в модели, из них '+estimated+' с оценкой или по ряду OSM. Тени условны и не учитывают сезонность.';
}
try{$('trees').checked=localStorage.getItem('shade-trees')!=='0';}catch{$('trees').checked=true;}
$('trees').onchange=()=>{
 if(state.map){state.map.showTrees=$('trees').checked;state.map.cache.clear();}
 try{localStorage.setItem('shade-trees',$('trees').checked?'1':'0');}catch{}
 reportPaths();drawSoon();
};
const feedbackKey='shake-feedback-v1', transparencyKey='time-dial-transparency-v1';
let haptic=true,clickSound=false,transparency=80;
try{
 const setting=JSON.parse(localStorage.getItem(feedbackKey)||'null');
 haptic=setting?.haptic!==false;clickSound=setting?.sound===true;
 const saved=localStorage.getItem(transparencyKey);
 if(saved!=null&&saved!==''&&Number.isFinite(Number(saved)))transparency=E.clamp(+saved,0,100);
}catch{}
function uiFeedback(useSound){
 if(!haptic&&!(clickSound&&useSound))return;
 try{window.Shade?.uiFeedback?.(haptic,clickSound&&useSound);}catch{}
}
const syncFeedback=()=>{
 haptic=$('ui-haptic').checked;clickSound=$('ui-sound').checked;
 try{localStorage.setItem(feedbackKey,JSON.stringify({haptic,sound:clickSound}));}catch{}
 uiFeedback(true);
};
$('ui-haptic').checked=haptic;$('ui-sound').checked=clickSound;
$('ui-haptic').onchange=syncFeedback;$('ui-sound').onchange=syncFeedback;
function drawTransparency(){
 const input=$('dial-transparency');
 input.value=String(transparency);input.setAttribute('aria-valuetext',transparency+'%');
 $('dial-transparency-label').textContent=transparency+'%';
 $('time-dial').style.setProperty?.('--dial-alpha',String((100-transparency)/100));
 $('time-dial').setAttribute?.('data-transparent',String(transparency===100));
}
$('dial-transparency').oninput=()=>{
 transparency=E.clamp(+$('dial-transparency').value,0,100);drawTransparency();
};
$('dial-transparency').onchange=()=>{
 try{localStorage.setItem(transparencyKey,String(transparency));}catch{}
};
drawTransparency();
$('time-now').onclick=()=>{copyPhoneTime();clock();reportPaths();uiFeedback(true);};
$('area-import').onclick=()=>{
 if(!window.Shade?.importArea)return message('Импорт карты доступен в Android-версии');
 Shade.importArea();
};
let gpsIcon='arrow', evaEnabled=true, evaKind=null, nightDismissed=false, tipTimer=null,lastRouteTip=0,routeTipKey='';
const evaDoneKey='shade-eva-welcome05', evaPreference='shade-eva-enabled';
try{gpsIcon=G?.cleanIcon(localStorage.getItem('shade-gps-icon'))||'arrow';evaEnabled=localStorage.getItem(evaPreference)!=='0';}catch{}
const gpsMarkerPref='shade-gps-marker080';
let gpsMarkerStyle=null;
if(M&&$('gps-canvas')){
 let saved=null;try{saved=JSON.parse(localStorage.getItem(gpsMarkerPref)||'null');}catch{}
 gpsMarkerStyle=M.normalizeStyle(saved||{id:gpsIcon});
 const select=$('gps-icon'), controls=$('gps-marker-colors');
 select.replaceChildren(...M.models.map(m=>new Option(m.label,m.id)));
 select.value=gpsMarkerStyle.id;
 const selections={};
 function persistMarker(){
  selections[gpsMarkerStyle.id]=gpsMarkerStyle;
  try{localStorage.setItem(gpsMarkerPref,JSON.stringify(gpsMarkerStyle));localStorage.setItem(gpsMarkerPref+'-colors',JSON.stringify(selections));}catch{}
  drawSoon();
 }
 try{const data=JSON.parse(localStorage.getItem(gpsMarkerPref+'-colors')||'{}');for(const m of M.models){if(data?.[m.id])selections[m.id]=M.normalizeStyle({id:m.id,vehicleColor:data[m.id].vehicleColor,garmentColor:data[m.id].garmentColor});}}catch{}
 function markerColors(){
  controls.replaceChildren();
  const m=M.models.find(item=>item.id===gpsMarkerStyle.id);if(!m)return;
  for(const [flag,key,label] of [['vehicle','vehicleColor',m.garment?'Транспорт':'Цвет модели'],['garment','garmentColor','Одежда']]){
   if(!m[flag])continue;
   const group=document.createElement('fieldset'), title=document.createElement('legend');
   title.textContent=label;group.append(title);group.className='gps-colors';
   for(const swatch of [{id:null,label:'Исходный',hex:null},...M.palette]){
    const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label+': '+swatch.label);b.title=swatch.label;
    b.setAttribute('aria-pressed',String(gpsMarkerStyle[key]===swatch.id));
    if(swatch.hex){const dot=document.createElement('i');dot.style.backgroundColor=swatch.hex;b.append(dot);}else b.textContent=swatch.label;
    b.onclick=()=>{gpsMarkerStyle=M.normalizeStyle({...gpsMarkerStyle,[key]:swatch.id});persistMarker();for(const item of group.querySelectorAll('button'))item.setAttribute('aria-pressed',String(item===b));};
    group.append(b);
   }
   controls.append(group);
  }
 }
 select.onchange=()=>{gpsMarkerStyle=M.normalizeStyle(selections[select.value]||{id:select.value});persistMarker();markerColors();};
 markerColors();M.onReady(()=>drawSoon());
}else{
 $('gps-icon').value=gpsIcon;
 $('gps-icon').onchange=e=>{gpsIcon=G?.cleanIcon(e.target.value)||'arrow';try{localStorage.setItem('shade-gps-icon',gpsIcon);}catch{}drawSoon();};
}
const evaMoodForTip=Object.freeze({welcome:'wink',night:'night',sun:'warm',less:'happy',shade:'happy',unknown:'think'});
let tipMood='wink';
const portraitMotion=typeof window.matchMedia==='function'?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
function setEvaPortrait(section,active){
 const img=$(section==='tip'?'eva-tip-portrait':'eva-about-portrait');
 const fallback=$(section==='tip'?'eva-tip-face':'eva-about');
 if(!img||!fallback||typeof img.getAttribute!=='function')return;
 const mood=section==='tip'?tipMood:'calm';
 if(active)fallback.setAttribute('src','/eva-'+mood+'.png');
 const url='/eva-'+mood+'.gif';
 if(!active||portraitMotion?.matches){
  img.hidden=true;fallback.hidden=false;if(img.getAttribute('src'))img.removeAttribute('src');
  return;
 }
 if(img.getAttribute('src')===url)return;
 img.hidden=true;fallback.hidden=false;
 img.onload=()=>{if(img.getAttribute('src')===url&&!portraitMotion?.matches){img.hidden=false;fallback.hidden=true;}};
 img.onerror=()=>{if(img.getAttribute('src')===url){img.hidden=true;fallback.hidden=false;}};
 img.setAttribute('src',url);
}
const aboutEvaLines=Object.freeze([
 "Я тут. Просто стою в теньке.",
 "Ещё тап? Это уже почти азбука Морзе.",
 "Солнце у меня на ползунке. В жизни, увы, всё сложнее.",
 "Мой любимый спецэффект? Тень от дерева.",
 "Хех, пасхалка найдена. Координаты не выдаю.",
 "На карте я инженер. В облачке я отдыхала.",
 "Если что, солнце не зависло. Это мы поставили его на паузу.",
 "Чиби-режим: рост маленький, амбиции картографические.",
 "Между А и Б всегда есть место для маленького приключения.",
 "Деревья не везде нанесены. Зато вся сирень у меня в волосах.",
 "В офлайне я не теряюсь. Особенно если район уже скачан.",
 "Мои наушники солнечные блики не ловят. Проверено на пикселях.",
 "Ракета годится и для пешей прогулки. Главное, не спешить.",
 "Кажется, кто-то ищет секретный маршрут ко мне.",
 "Как тебе моя тень? Проверяла её лично, до последнего пикселя.",
 "Я бы села в тени и посмотрела, как меняется город.",
 "В 3D виднее, где солнце спряталось за домом.",
 "Ммм, пять минут утром иногда меняют всю картинку.",
 "Секрет карты: самая приятная линия обычно кривовата.",
 "А можно обменять один солнечный километр на мороженое?",
 "Не буду спорить с компасом. Он очень принципиальный.",
 "Тени двигаются. Коты на клавиатуре пока нет.",
 "Я не скрепка, но маршрут и настроение скрепить могу.",
 "Ня~ Облако с репликой тоже могло бы давать тень."
]);
let aboutEvaEgg=null;
$('eva-about-tap').onclick=()=>{
 if(!aboutEvaEgg)aboutEvaEgg=globalThis.ShadeEvaEgg.create(aboutEvaLines);
 const line=aboutEvaEgg.tap();
 if(line===null)return;
 const bubble=$('eva-about-speech');
 bubble.hidden=false;
 bubble.textContent=line;
};
function syncEvaPortraits(){
 setEvaPortrait('tip',!$('eva-tip').hidden);setEvaPortrait('about',!!$('about').open);
}
portraitMotion?.addEventListener?.('change',syncEvaPortraits);
function hideEva(){if(typeof clearTimeout==='function')clearTimeout(tipTimer);$('eva-tip').hidden=true;setEvaPortrait('tip',false);evaKind=null;}
function tellEva(kind,s,topic=kind){
 if(!evaEnabled||(followingGps&&kind!=='night')||selectingArea)return false;
 hideEva();evaKind=kind;tipMood=evaMoodForTip[topic]||'wink';$('eva-tip-text').textContent=s;$('eva-tip').hidden=false;setEvaPortrait('tip',true);
 if(kind!=='night'&&typeof setTimeout==='function')tipTimer=setTimeout(()=>{hideEva();nightTip();},kind==='welcome'?16000:13000);
 return true;
}
function welcomeTip(){
 try{if(localStorage.getItem(evaDoneKey))return;}catch{}
 if(tellEva('welcome','Ня~ я Ева! Потяни ручку вверх, чтобы открыть настройки, и вниз, чтобы освободить карту.')){
  try{localStorage.setItem(evaDoneKey,'1');}catch{}
 }
}
function nightTip(){
 if(!state.map)return;
 const sol=E.sun(time(),state.map.proj.lat,state.map.proj.lon);
 if(!Number.isFinite(sol.alt)||sol.alt>=0){
  if(sol.alt>.1*deg)nightDismissed=false;
  if(evaKind==='night')hideEva();
  return;
 }
 if(!nightDismissed&&evaKind!=='welcome'&&evaKind!=='night')
  tellEva('night','На карте ночь: прямого солнца нет. Передвинь время, чтобы увидеть тени днём.');
}
function routeTip(){
 if(!state.paths?.length||state.gpx||state.map.relief||evaKind==='welcome'||evaKind==='night')return;
 const r=state.paths[state.selected], base=state.paths[0], at=Date.now();
 if(!r||at-lastRouteTip<45000||E.sun(time(),state.map.proj.lat,state.map.proj.lon).alt<3*deg)return;
 const duration=r.totalTime??r.dist/r.speed,sun=r.sunTime??r.sun/r.speed,unknown=r.unknownTime??r.unknown/r.speed;
 const saved=(base.sunTime??base.sun/base.speed)-sun;
 if(!(duration>=90))return;
 let tag,copy;
 if(unknown/duration>.25){tag='unknown';copy='Здесь местами не хватает данных. Серые отрезки я не считаю ни солнцем, ни тенью.';}
 else if(saved>=90){tag='less';copy='Вот это удачный обход: примерно на '+minutes(saved,1)+' меньше на солнце.';}
 else if(r.longestSun>=240||sun/duration>=.65){tag='sun';copy='На этом пути много солнца'+(r.longestSun>=90?': до '+minutes(r.longestSun,1)+' подряд.':'.')+' Можно сравнить с тенистым вариантом или сдвинуть время старта.';}
 else if(sun/duration<=.30){tag='shade';copy='Хороший выбор: по расчёту большая часть этого маршрута в тени.';}
 if(!tag||routeTipKey===tag+':'+Math.round(r.dist/200))return;
 if(tellEva('route',copy,tag)){lastRouteTip=at;routeTipKey=tag+':'+Math.round(r.dist/200);}
}
$('eva-tip-close').onclick=()=>{if(evaKind==='night')nightDismissed=true;hideEva();};$('eva-tips').checked=evaEnabled;
$('eva-tips').onchange=e=>{evaEnabled=!!e.target.checked;try{localStorage.setItem(evaPreference,evaEnabled?'1':'0');}catch{}if(!evaEnabled)hideEva();else {nightDismissed=false;nightTip();}};
$('about').ontoggle=()=>{
 const open=!!$('about').open;
 setEvaPortrait('about',open);
 if(!open){
  aboutEvaEgg?.resetTaps();
  $('eva-about-speech').hidden=true;
 }
};
const themeChoices=window.ShadeMapThemes, lightStyle=window.ShadeMapLight;
const lookStorage=()=>{try{return window.localStorage;}catch{return null;}};
let lightPreference=lightStyle?.restore(lookStorage())||{mode:'off',strength:0};
const lightCaptions={night:'Ночь',predawn:'До восхода',twilight:'После заката',dawn:'Восход',dusk:'Закат',day:'День'};
function mapLightActive(){return !!lightStyle&&lightPreference.mode==='auto'&&lightPreference.strength>0;}
function paintMapLight(map,w,h,theme){
 if(!lightStyle)return null;
 const solar=E.sun(time(),map.proj.lat,map.proj.lon);
 const light=lightStyle.sample(solar,state.b,lightPreference,!!theme?.deepDark);
 lightStyle.paint(ctx,w,h,light);
 const caption=$('map-light-caption'), next=light?'Свет: '+lightCaptions[light.phase]:'Художественное освещение выключено';
 if(caption&&caption.textContent!==next)caption.textContent=next;
 return light;
}
// Interface colors persist separately from world cartography and the position of the sun.
function setupInterfaceLook(){
 const select=$('interface-theme'), dataset=document.documentElement?.dataset;
 if(!select||!dataset)return;
 const storage=lookStorage(),key='shade-interface-theme083';
 const clean=v=>v==='dark'||v==='system'?v:'light';
 let pref='light';
 try{pref=clean(storage?.getItem(key));}catch{}
 const system=window.matchMedia?.('(prefers-color-scheme: dark)');
 const apply=()=>{
  dataset.interfaceTheme=pref==='dark'||(pref==='system'&&system?.matches)?'dark':'light';
 };
 select.value=pref;apply();
 select.onchange=()=>{
  pref=clean(select.value);apply();
  try{storage?.setItem(key,pref);}catch{}
 };
 const follow=()=>{if(pref==='system')apply();};
 if(system?.addEventListener)system.addEventListener('change',follow);
 else system?.addListener?.(follow);
}
function setupMapLook(){
 const select=$('map-theme');
 if(themeChoices&&select){
  const storage=lookStorage(), key='shade-map-theme081';
  let savedTheme=null;try{savedTheme=storage?.getItem(key);}catch{}themeChoices.set(themeChoices.clean(savedTheme));
  select.replaceChildren(...themeChoices.list.map(theme=>new Option(theme.label,theme.id)));
  select.value=themeChoices.current().id;
  select.onchange=()=>{
   const theme=themeChoices.set(select.value);
   try{storage?.setItem(key,theme.id);}catch{}drawSoon();
  };
 }
 const mode=$('map-light-mode'),slider=$('map-light-strength'),pct=$('map-light-percent');
 if(!lightStyle||!mode||!slider||!pct)return;
 mode.value=lightPreference.mode;slider.value=lightPreference.strength;
 const set=(persist=true)=>{
  lightPreference={mode:lightStyle.mode(mode.value),strength:lightStyle.strength(Number(slider.value))};
  slider.disabled=mode.value==='off';pct.value=lightPreference.strength+'%';
  if(persist)lightStyle.save(lookStorage(),lightPreference);
  drawSoon();
 };
 mode.onchange=()=>set();slider.oninput=()=>set();set(false);
}
window.shadeHandleBack=()=>{
 if(window.shadeSearchClose?.()||window.shadeTouchMenuClose?.())return true;
 if($('compass-menu')&&!$('compass-menu').hidden){setCompassMenu(false,true);return true;}
 if($('relief-demos')&&!$('relief-demos').hidden){setReliefMenu(false,true);return true;}
 if(selectingArea){chooseArea(false);window.MapSheet?.compact();return true;}
 if(window.ShadeSettingsBack?.())return true;
 if(state.select){state.select=0;stats();drawSoon();return true;}
 if(window.ShadeAdaptiveBack?.())return true;
 if(window.MapSheet?.state()>0){window.MapSheet.compact();return true;}
 if($('eva-tip')&&!$('eva-tip').hidden){if(evaKind==='night')nightDismissed=true;hideEva();return true;}
 return false;
};
wireNavigationSearch();
setupInterfaceLook();
setupMapLook();
bootGL();
stats();clock();
function selectStartup(view,oldRoute,rows){
 const known=x=>typeof x==='string'&&rows.some(r=>r.id===x);
 const choice=s=>s&&demoNames.has(s.demoFile)&&(s.saved===false||s.saved===true||known(s.saved));
 if(choice(view?.selection))return {selection:view.selection,restore:view};
 if(choice(oldRoute)&&(oldRoute.saved||oldRoute.demoFile!=='lubertsy'))return {selection:oldRoute,restore:null};
 if(rows[0])return {selection:{saved:rows[0].id,demoFile:'lubertsy'},restore:null};
 return {selection:{saved:false,demoFile:'lubertsy'},restore:null};
}
function startInitialMap(rows){
 if(startupMap)return;startupMap=true;
 const view=readViewport();let route=null;
 try{route=JSON.parse(localStorage.getItem(routeStateKey)||'null')?.selection;}catch{}
 const initial=selectStartup(view,route,rows);restoreViewport=initial.restore;
 if(view){
  restoreMapBearing(view.bearing);
  last3dPitch=view.last3d;camChosen=view.chosen;setPitch(view.pitch,false);
 }
 loadMap(initial.selection.saved,false,initial.selection.demoFile).then(ok=>{
  if(!ok&&!state.map){restoreViewport=null;loadMap(false,false,'lubertsy');}
 });
}
setupCompass();
window.addEventListener?.('pagehide',saveViewport);
document.addEventListener?.('visibilitychange',()=>{if(document.visibilityState==='hidden')saveViewport();});
try{window.Shade?.areaStatus?.();window.Shade?.listAreas?.();}catch{}
if(window.Shade?.listAreas&&typeof setTimeout==='function')setTimeout(()=>startInitialMap(storedAreas()),1200);
else startInitialMap(storedAreas());

