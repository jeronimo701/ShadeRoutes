'use strict';
/* A small world-space atlas palette. Sizes describe display, not survey data. */
(function(root){
 const Themes=typeof module==='object'&&module.exports?require('./map-themes'):root.ShadeMapThemes;
 const themed=t=>t&&t.id!=='baseline';
 const themedCache=new WeakMap();
 function themeCache(theme,base,build){
  let cache=themedCache.get(theme);if(!cache){cache=new Map();themedCache.set(theme,cache);}
  if(!cache.has(base))cache.set(base,Object.freeze(build()));
  return cache.get(base);
 }
 const outlineCache=new Map();
 function buildingOutline(theme,roof) {
  const key=(theme?.id||'baseline')+'/'+roof;
  if(outlineCache.has(key))return outlineCache.get(key);
  const lum=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
   .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
   .reduce((y,v,i)=>y+v*[.2126,.7152,.0722][i],0);
  const base=themed(theme)?theme.edge:'#78665c', y=lum(roof);
  const target=y<.24?'#e3d9c6':'#201c29';
  const contrast=edge=>{const e=lum(edge);return (Math.max(y,e)+.05)/(Math.min(y,e)+.05);};
  let edge=base;
  // Choose a consistently light or dark map-edge ink, even across classes of adjoining buildings.
  for(let n=1;n<=8&&((lum(edge)>y)!==(y<.24)||contrast(edge)<2.55);n++)
   edge=Themes.blend(base,target,n/8);
  outlineCache.set(key,edge);return edge;
 }
 const knownRoofStyles={flat:'flat',gabled:'gabled',pyramidal:'pyramidal'};
 const buildings={
  garage:{roof:'#d8cec0',wall:'#8a8278',wallLight:'#ada598',outline:'#8d8278'},
  cottage:{roof:'#c8947d',wall:'#9f7868',wallLight:'#cbab94',outline:'#ac7d69'},
  residential:{roof:'#e5c5aa',wall:'#a78576',wallLight:'#c5a695',outline:'#9e7d70'},
  civic:{roof:'#c3c6dd',wall:'#858ba9',wallLight:'#a9abc7',outline:'#8388a3'},
  commercial:{roof:'#cbd8dd',wall:'#83989f',wallLight:'#a6b9bf',outline:'#819399'},
  industrial:{roof:'#bcccce',wall:'#829496',wallLight:'#a1b2b1',outline:'#7d9596'},
  landmark:{roof:'#c9b4cd',wall:'#8f7494',wallLight:'#b49cba',outline:'#957c99'},
  other:{roof:'#ddcaba',wall:'#9e8b7d',wallLight:'#bda99a',outline:'#a48e80'}
 };
 const groupTags={
  garage:'garage garages carport shed roof storage_tank',
  cottage:'house detached bungalow hut cabin farm static_caravan terrace',
  residential:'apartments residential dormitory semidetached_house',
  civic:'school university college kindergarten public civic hospital fire_station government',
  commercial:'commercial retail supermarket office hotel train_station',
  industrial:'industrial warehouse manufacture hangar factory',
  landmark:'church chapel cathedral mosque temple synagogue tower cathedral'
 };
 const classification=Object.create(null);
 for(const [g,keys] of Object.entries(groupTags))for(const k of keys.split(' '))classification[k]=g;
 const styled=Object.create(null);
 function building(tags,heightSource,h,theme){
  tags=tags||{};
  const group=classification[tags['building:part']]||classification[tags.building]||
    (Number(h)>=25?'residential':'other');
  const shape=knownRoofStyles[tags['roof:shape']]||null, unknown=heightSource==='unknown';
  const key=[group,shape,unknown].join('/');
  if(!styled[key])styled[key]=Object.freeze({...buildings[group],kind:group,roof:unknown?'#e9ded0':buildings[group].roof,roofShape:shape});
  const base=styled[key];
  if(!themed(theme))return base;
  return themeCache(theme,base,()=>({...base,
   roof:Themes.blend(theme.bld,base.roof,theme.dark?.10:.15),
   wall:Themes.blend(theme.bld,theme.bg,theme.dark?.53:.19),
   wallLight:Themes.blend(theme.bld,theme.text,theme.dark?.13:.12),outline:theme.edge
  }));
 }
 const roads={
  motorway:{group:0,width:16,casing:'#ceae88',fill:'#ffeed1',inner:true,dash:[]},
  primary:{group:0,width:14,casing:'#d6b698',fill:'#fff3d9',inner:true,dash:[]},
  secondary:{group:0,width:12,casing:'#dccaad',fill:'#fffae8',inner:true,dash:[]},
  residential:{group:1,width:8.5,casing:'#d6d0bf',fill:'#fffef6',inner:true,dash:[]},
  service:{group:2,width:4.5,casing:'#c7c9bb',fill:'#eeeae0',inner:true,dash:[]},
  trail:{group:2,width:2.5,casing:'#a6a689',fill:'#a6a689',inner:false,dash:[3,2]},
  steps:{group:2,width:3.3,casing:'#a58b79',fill:'#a58b79',inner:false,dash:[1,2]},
  cycle:{group:2,width:3.5,casing:'#639e96',fill:'#639e96',inner:false,dash:[5,2]}
 };
 function baseRoad(tags){
  const k=String(tags?.highway||'').replace(/_link$/,'');
  if(k==='motorway'||k==='trunk')return roads.motorway;
  if(k==='primary')return roads.primary;
  if(k==='secondary'||k==='tertiary')return roads.secondary;
  if(k==='cycleway'||tags?.bicycle==='designated')return roads.cycle;
  if(k==='steps')return roads.steps;
  if(k==='footway'||k==='path'||k==='track'||k==='bridleway')return roads.trail;
  if(k==='service'||k==='pedestrian'||k==='living_street')return roads.service;
  return roads.residential;
 }
 function road(tags,theme){
  const base=baseRoad(tags);
  if(!themed(theme))return base;
  return themeCache(theme,base,()=>{
   if(base.group===0)return {...base,casing:theme.casing,fill:theme.main};
   if(base.group===1)return {...base,casing:theme.edge2,fill:theme.street};
   if(base===roads.service)return {...base,casing:theme.bg,fill:theme.service,solid:false};
   if(base===roads.trail)return {...base,casing:theme.bg,fill:theme.track,dash:theme.trailDash||base.dash,solid:false};
   if(base===roads.steps)return {...base,casing:theme.bg,fill:theme.steps,dash:theme.stepsDash||base.dash,solid:false};
   return {...base,casing:theme.bg,fill:theme.cycle,solid:false};
  });
 }
 const water={
  river:{width:6,casing:'#86b9c7',fill:'#abd7e4'},
  canal:{width:4,casing:'#85afbb',fill:'#a7cfdc'},
  stream:{width:2.25,casing:'#97bfc8',fill:'#a8d2dc'},
  ditch:{width:1.35,casing:'#a4c4c6',fill:'#b3d3d5'}
 };
 function metric(v){
  const m=String(v??'').trim().replace(',','.').match(/^(\d+(?:\.\d+)?)\s*m?$/i);
  return m&&+m[1]>0?+m[1]:null;
 }
 function waterway(tags,theme){
  const k=tags?.waterway;
  const base=k==='river'?water.river:k==='canal'?water.canal:k==='stream'?water.stream:
    k==='drain'||k==='ditch'?water.ditch:null;
  if(!base)return null;
  const measured=metric(tags.width);
  const width=measured?Math.min(32,Math.max(1,measured)):base.width;
  if(themed(theme))return {...base,width,casing:theme.shore,fill:theme.water};
  return measured?{...base,width}:base;
 }
 function land(o,theme){
  if(themed(theme)){
   if(o.water)return theme.water;
   if(o.woodland||o.type==='wood'||o.type==='forest')return theme.wood;
   if(o.type==='park'||o.type==='garden')return theme.park;
   return theme.grass;
  }
  if(o.water)return '#acd6e2';
  if(o.woodland||o.type==='wood')return '#accaa6';
  switch(o.type){case 'park':return '#c0dcb1';case 'garden':return '#d3dfb5';
   case 'meadow':return '#e0e7c0';case 'grass':return '#dbe7c8';default:return '#d2dfbf';}
 }
 const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 function roofRidge(points,tags){
  if(!Array.isArray(points)||points.length!==5||dist(points[0],points[4])>.15)return null;
  const shape=tags?.['roof:shape'];
  if(shape!=='gabled'&&shape!=='pyramidal')return null;
  let [a,b,c,d]=points, ab=dist(a,b),bc=dist(b,c);
  if(Math.min(ab,bc)<3||dist(mid(a,c),mid(b,d))>.12*Math.min(ab,bc)||
     Math.abs((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))>.18*ab*bc)return null;
  const z=metric(tags['roof:height']);
  if(!z||z>Math.min(ab,bc)*.8)return null;
  if(shape==='pyramidal'){
   const q=mid(a,c);
   return {delta:z,planes:[[a,b,q],[b,c,q],[c,d,q],[d,a,q]],ridge:[q]};
  }
  if((ab>bc)!==(tags['roof:orientation']==='across'))[a,b,c,d]=[b,c,d,a];
  const p=mid(a,b),q=mid(c,d);
  return {delta:z,planes:[[a,p,q,d],[p,b,c,q],[a,b,p],[c,d,q]],ridge:[p,q]};
 }

 // A footprint remains identifiable even when its 3D walls collapse at overview zoom.
 const footprintColors=[
  '#c4a68e', // houses, apartments
  '#b7a691', // unclassified
  '#a8aeb5', // civic, landmarks
  '#a2adb0', // shops and industrial
  '#b6a68a'  // sheds and garages
 ];
 function footprintGroup(o){
  const kind=building(o.t,o.heightSource,o.h).kind;
  if(kind==='cottage'||kind==='residential')return 0;
  if(kind==='civic'||kind==='landmark')return 2;
  if(kind==='commercial'||kind==='industrial')return 3;
  if(kind==='garage')return 4;
  return 1;
 }
 function drawFootprints(ctx,buildings,t,scale,{overview=false,theme}={}){
  if(!buildings.length)return;
  const buckets=footprintColors.map(()=>[]);
  for(const o of buildings)if(o.pts?.length>=3)buckets[footprintGroup(o)].push(o.pts);
  const alternate=themed(theme),outline=scale>=(alternate?(overview?.072:.056):(overview?.09:.062));
  ctx.save();
  ctx.lineJoin='round';
  ctx.lineWidth=alternate?Math.min(1.45,Math.max(.74,scale*2.25)):Math.min(1.3,Math.max(.55,scale*2.5));
  for(let j=0;j<buckets.length;j++){
   if(!buckets[j].length)continue;
   ctx.beginPath();
   for(const pts of buckets[j]){
    let p=t.forward(pts[0]);ctx.moveTo(p[0],p[1]);
    for(let i=1;i<pts.length;i++){p=t.forward(pts[i]);ctx.lineTo(p[0],p[1]);}
    ctx.closePath();
   }
   const roof=themed(theme)?Themes.blend(theme.bld,footprintColors[j],theme.dark?.08:.13):footprintColors[j];
   ctx.fillStyle=roof;ctx.fill('nonzero');
   if(!alternate&&outline){ctx.strokeStyle='#756b5e';ctx.stroke();}
  }
  // Second pass means a later color bucket cannot erase a shared boundary.
  if(alternate&&outline)for(let j=0;j<buckets.length;j++){
   if(!buckets[j].length)continue;
   const roof=themed(theme)?Themes.blend(theme.bld,footprintColors[j],theme.dark?.08:.13):footprintColors[j];
   ctx.beginPath();
   for(const pts of buckets[j]){
    const first=t.forward(pts[0]);ctx.moveTo(...first);
    for(let i=1;i<pts.length;i++)ctx.lineTo(...t.forward(pts[i]));
    ctx.closePath();
   }
   ctx.strokeStyle=buildingOutline(theme,roof);ctx.stroke();
  }
  ctx.restore();
 }
 const api={building,buildingOutline,road,waterway,land,roofRidge,drawFootprints};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MapStyle=api;
})(typeof window==='object'?window:globalThis);
