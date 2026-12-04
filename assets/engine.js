(function(root){
'use strict';
const R=Math.PI/180, P=Math.PI, TAU=2*P;
const wrap=(x,a)=>((x%a)+a)%a;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k];
function sun(ms,lat,lon){
 const days=ms/86400000-10957.5;
 const m=wrap(357.528+0.9856003*days,360)*R, l=(wrap(280.460+0.9856474*days,360)+1.915*Math.sin(m)+.020*Math.sin(2*m))*R;
 const ob=(23.439-.0000004*days)*R, ra=Math.atan2(Math.cos(ob)*Math.sin(l),Math.cos(l)), dec=Math.asin(Math.sin(ob)*Math.sin(l));
 const ha=(wrap(280.46061837+360.98564736629*days+lon,360))*R-ra, phi=lat*R;
 const alt=Math.asin(Math.sin(phi)*Math.sin(dec)+Math.cos(phi)*Math.cos(dec)*Math.cos(ha));
 const az=wrap(Math.atan2(-Math.sin(ha),Math.tan(dec)*Math.cos(phi)-Math.sin(phi)*Math.cos(ha)),TAU);
 return {alt,az};
}
function daylight(dateISO,zoneHours,lat,lon){
 const empty={rise:null,set:null,state:'partial'};
 if(typeof dateISO!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateISO)||!Number.isFinite(zoneHours)||Math.abs(zoneHours)>14||
    !Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180)return empty;
 const utc=Date.parse(dateISO+'T00:00:00.000Z');
 if(!Number.isFinite(utc)||new Date(utc).toISOString().slice(0,10)!==dateISO)return empty;
 const start=utc-zoneHours*3600000;
 // Apparent sunrise/sunset: standard upper limb and mean refraction.
 const alt=m=>sun(start+m*60000,lat,lon).alt+.833*R;
 const probes=[], step=5;
 for(let m=-step;m<=1440+step;m+=step)probes.push({m,h:alt(m)});
 const grid=probes.filter(p=>p.m>=0&&p.m<=1440);
 // Refine extrema so a short window at polar transitions is not missed.
 for(let i=1;i<probes.length-1;i++){
  const before=probes[i-1],p=probes[i],after=probes[i+1];
  const max=p.h>=before.h&&p.h>=after.h,min=p.h<=before.h&&p.h<=after.h;
  if(max===min)continue;
  let a=before.m,b=after.m;
  for(let j=0;j<24;j++){
   const x=(2*a+b)/3,y=(a+2*b)/3;
   if(max?alt(x)<alt(y):alt(x)>alt(y))a=x;else b=y;
  }
  const m=(a+b)/2;
  if(m>0&&m<1440)grid.push({m,h:alt(m)});
 }
 grid.sort((a,b)=>a.m-b.m);
 let rise=null,set=null;
 for(let i=1;i<grid.length;i++){
  const a=grid[i-1], b=grid[i];
  if((a.h>=0)===(b.h>=0))continue;
  const rising=b.h>a.h;
  let x=a.m,y=b.m;
  for(let j=0;j<28;j++){
   const z=(x+y)/2;
   if((alt(z)>=0)===rising)y=z;else x=z;
  }
  const m=(x+y)/2;
  if(m>=1440-1e-8)continue;
  const minute=Math.min(1439,Math.round(m));
  if(rising&&rise===null)rise=minute;
  if(!rising&&set===null)set=minute;
 }
 const state=rise!==null&&set!==null?'normal':rise!==null||set!==null?'partial':grid.some(p=>p.h>=0)?'alwaysDay':'alwaysNight';
 return {rise,set,state};
}
function projection(lat,lon){
 const kx=111319.49*Math.cos(lat*R),ky=111132.92;
 return {lat,lon,to:(y,x)=>[(x-lon)*kx,(y-lat)*ky],from:(x,y)=>[lat+y/ky,lon+x/kx]};
}
function polygon(p,ring){
 let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;
 }return yes;
}
function metric(v){const s=String(v||'').trim().replace(',','.');return /^\d+(?:\.\d+)?\s*m?$/i.test(s)?parseFloat(s):NaN;}
function treeTraits(t){
 const g=String(t.genus||t.species||t.taxon||'').trim().toLowerCase().split(/[ :;]/)[0];
 const loseNeedles=/^(larix|metasequoia|taxodium|pseudolarix|glyptostrobus)$/.test(g);
 const knownConifers=/^(abies|picea|pinus|thuja|juniperus|tsuga|cedrus|cupressus|chamaecyparis|pseudotsuga|sequoia|sequoiadendron|taxus|araucaria)$/.test(g);
 const leafType=t.leaf_type;
 const needles=leafType==='needleleaved'||leafType==='needled'||leafType==='coniferous'||knownConifers||loseNeedles;
 const ever=t.leaf_cycle==='evergreen'||(t.leaf_cycle!=='deciduous'&&!loseNeedles&&(leafType==='evergreen'||knownConifers));
 return {needles,ever,kindKnown:typeof leafType==='string'||typeof t.leaf_cycle==='string'||knownConifers||loseNeedles};
}
function treeSeason(date,lat){
 const m=Number(String(date||'').slice(5,7));
 if(!(m>=1&&m<=12))return 'summer';
 if(Number.isFinite(lat)&&Math.abs(lat)<23)return 'summer';
 const month=wrap(m-1+(lat<0?6:0),12)+1;
 return month===12||month<=2?'winter':month<=5?'spring':month<=8?'summer':'autumn';
}
function treeVisual(tr,season){
 const seed=((Math.floor(tr.p[0]*13)*73856093)^(Math.floor(tr.p[1]*13)*19349663))>>>0;
 const bare=season==='winter'&&!tr.ever, fall=season==='autumn'&&!tr.ever;
 const palette=bare?['#725746','#98765b']:
   tr.needles&&tr.ever?['#214c39','#306344','#477b4f']:
   fall?['#c27f1b','#e2ad36','#d38524','#b54f35','#c25a40','#a84338']:
   season==='spring'?['#4f8838','#729d42','#628d35','#388344']:
   ['#276740','#387c40','#498946','#346f49','#4b8146'];
 return {kind:bare?'bare':tr.needles?'needle':'round',color:palette[seed%palette.length],seed,
   bands:tr.needles?[[.26,.22],[.33,1],[.48,.53],[.50,.74],[.67,.35],[.68,.55],[1,.035]]:
      [[.40,.25],[.49,.78],[.67,1],[.85,.77],[.96,.31],[1,.035]]};
}
function leaf(t){
 const high=metric(t.height),wide=metric(t.diameter_crown);
 const h=Number.isFinite(high)&&high>0?clamp(high,2,45):9;
 const r=Number.isFinite(wide)&&wide>0?clamp(wide/2,1,16):clamp(h*.26,2,6);
 return {h,r,estimated:!(high>0&&wide>0),...treeTraits(t)};
}
function treeShadow(sol,tree,terrain){
 const p=tree.p,v=terrainShadowVector(sol,tree.h*.72,p,terrain);
 const len=d([0,0],v), angle=Math.atan2(v[1],v[0]), cos=Math.cos(angle),sin=Math.sin(angle);
 const long=tree.r+Math.min(17,len*.28);
 const ring=[];
 for(let i=0;i<12;i++){
  const j=2*Math.PI*i/12,x=Math.cos(j)*long,y=Math.sin(j)*tree.r;
  ring.push([p[0]+v[0]+x*cos-y*sin,p[1]+v[1]+x*sin+y*cos]);
 }
 return ring;
}
// Rendering only. The route scorer continues to use treeShadow's conservative canopy.
function treeVisualShadowRings(sol,tree,terrain,season){
 if(season!=='winter'||tree.ever)return [treeShadow(sol,tree,terrain)];
 if(sol.alt<3*R)return [];
 const seed=treeVisual(tree,season).seed, p=tree.p,
  cast=terrainShadowVector(sol,tree.h,p,terrain), rings=[];
 function ground(q,z){return [q[0]+cast[0]*z,q[1]+cast[1]*z];}
 function ribbon(a,b,w0,w1){
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  if(length<.035)return;
  const x=-dy/length,y=dx/length;
  rings.push([[a[0]-x*w0,a[1]-y*w0],[b[0]-x*w1,b[1]-y*w1],
   [b[0]+x*w1,b[1]+y*w1],[a[0]+x*w0,a[1]+y*w0]]);
 }
 const w=clamp(tree.r*.078,.10,.34);
 ribbon(p,ground(p,.97),w,w*.50);
 for(const k of [0,2]){
  const a=(seed%64)/16+k*2.4,z=.39+k*.082, width=tree.r*(.74-.064*k);
  const q=[p[0]+Math.cos(a)*width,p[1]+Math.sin(a)*width];
  ribbon(ground(p,z),ground(q,z+.25),w*.55,w*.22);
 }
 return rings;
}
function ringBox(ring){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const [x,y] of ring){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 return [x0,y0,x1,y1];
}
function rowCanopies(path,push){
 let left=4.5;
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],len=d(a,b);
  while(left<=len){push(mix(a,b,left/len));left+=9;}
  left-=len;
 }
}

function validBounds(b){
 return Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]>=-82&&b[2]<=82&&b[1]>=-180&&b[3]<=180&&b[0]<b[2]&&b[1]<b[3];
}
function merge(raws){
 const usable=(Array.isArray(raws)?raws:[]).filter(x=>x&&validBounds(x.shadeBounds)&&Array.isArray(x.elements)&&x.elements.length);
 if(!usable.length)return null;
 if(usable.length===1)return usable[0];
 const elements=[],seen=new Map(),coverage=new Map(),places=new Map();
 const shape=(e)=>Array.isArray(e.geometry)?e.geometry.length:0;
 const refs=(e)=>Array.isArray(e.nodes)&&e.nodes.length===shape(e)&&shape(e)>0;
 for(const raw of usable){
  for(const b of (Array.isArray(raw.shadeCoverage)?raw.shadeCoverage:[raw.shadeBounds]))if(validBounds(b))coverage.set(b.join(','),b);
  for(const e of raw.elements){
   if(!e||typeof e!=='object')continue;
   const key=(e.id===undefined||e.id===null||!e.type)?null:e.type+':'+String(e.id);
   if(key===null){elements.push(e);continue;}
   const pos=seen.get(key);
   if(pos===undefined){seen.set(key,elements.length);elements.push(e);continue;}
   const old=elements[pos], newer=Number(e.version||0)-Number(old.version||0);
   if(newer>0||(newer===0&&(shape(e)>shape(old)||(shape(e)===shape(old)&&refs(e)&&!refs(old)))))elements[pos]=e;
  }
  for(const x of raw.shadePlaces||[])if(x&&typeof x.name==='string')places.set([x.name,x.lat,x.lon].join(':'),x);
 }
 const shadeCoverage=[...coverage.values()];
 if(!shadeCoverage.length)return null;
 const shadeBounds=shadeCoverage.reduce((u,b)=>[Math.min(u[0],b[0]),Math.min(u[1],b[1]),Math.max(u[2],b[2]),Math.max(u[3],b[3])],shadeCoverage[0]);
 return {shadeBounds,shadeCoverage,elements,shadePlaces:[...places.values()],attribution:usable[0].attribution};
}
const inRect=(p,b,m=0)=>p[0]>=b[0]+m&&p[0]<=b[2]-m&&p[1]>=b[1]+m&&p[1]<=b[3]-m;
function spanCovered(boxes,a,b){
 if(boxes.some(q=>inRect(a,q)&&inRect(b,q)))return true;
 const spans=[],dx=b[0]-a[0],dy=b[1]-a[1];
 for(const q of boxes){
  let lo=0,hi=1;
  for(const [i,z] of [[0,dx],[1,dy]]){
   if(!z){if(a[i]<q[i]||a[i]>q[i+2]){lo=1;hi=0;break;}continue;}
   const s=(q[i]-a[i])/z,t=(q[i+2]-a[i])/z;
   lo=Math.max(lo,Math.min(s,t));hi=Math.min(hi,Math.max(s,t));
  }
  if(lo<=hi)spans.push([lo,hi]);
 }
 spans.sort((x,y)=>x[0]-y[0]);let right=0;
 for(const [lo,hi] of spans){if(lo>right+1e-9)return false;right=Math.max(right,hi);if(right>=1-1e-9)return true;}
 return false;
}
function covered(map,p,margin=0){
 if(!p||!Number.isFinite(p[0])||!Number.isFinite(p[1]))return false;
 const boxes=map.coverage||[map.bounds];if(boxes.some(b=>inRect(p,b,margin)))return true;
 if(margin<=0||!boxes.some(b=>inRect(p,b)))return false;
 // A small square around the sample should remain covered, including across tile seams.
 const [x,y]=p, a=x-margin,z=x+margin, cuts=[y-margin,y+margin];
 for(const b of boxes){if(b[1]>y-margin&&b[1]<y+margin)cuts.push(b[1]);if(b[3]>y-margin&&b[3]<y+margin)cuts.push(b[3]);}
 cuts.sort((a,b)=>a-b);
 for(let i=1;i<cuts.length;i++)if(!spanCovered(boxes,[a,(cuts[i-1]+cuts[i])/2],[z,(cuts[i-1]+cuts[i])/2]))return false;
 return true;
}
function houseNumber(value){
 const n=String(value??'').trim().replace(/\s+/g,' ');
 return n.length<=15&&/\p{N}/u.test(n)&&/^[\p{L}\p{N}][\p{L}\p{N}/ -]*$/u.test(n)?n:'';
}
function roofContains(p,ring){
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
}
function houseLabels(buildings,addressCells){
 const labels=[], step=35;
 for(const b of buildings){
  const [x,y,X,Y]=b.box;
  let n=houseNumber(b.t?.['addr:housenumber']),p=[(x+X)/2,(y+Y)/2];
  if(n&&!roofContains(p,b.pts)){
   // A concave roof can put the box midpoint outside; search an interior anchor.
   let best=Infinity, hit=null;
   for(const dx of [.2,.35,.5,.65,.8])for(const dy of [.2,.35,.5,.65,.8]){
    const q=[x+(X-x)*dx,y+(Y-y)*dy], weight=(dx-.5)**2+(dy-.5)**2;
    if(weight<best&&roofContains(q,b.pts)){best=weight;hit=q;}
   }
   if(!hit)continue;
   p=hit;
  }
  if(!n&&addressCells.size){
   const a=Math.floor(x/step),m=Math.floor(y/step),A=Math.floor(X/step),M=Math.floor(Y/step);
   if((A-a+1)*(M-m+1)>80)continue;
   let best=Infinity,hit=null;
   for(let i=a;i<=A;i++)for(let j=m;j<=M;j++)for(const q of addressCells.get(i+':'+j)||[]){
    if(!inRect(q.p,b.box)||!roofContains(q.p,b.pts))continue;
    const dist=d(p,q.p);
    if(dist<best){best=dist;hit=q;}
   }
   if(hit){p=hit.p;n=hit.n;}
  }
  if(n) labels.push({p,n,h:b.h,box:b.box});
 }
 return labels;
}
function data(raw, fallback){
 const b=raw.shadeBounds||fallback;
 const projection0=projection((b[0]+b[2])/2,(b[1]+b[3])/2), b0=projection0.to(b[0],b[1]), b1=projection0.to(b[2],b[3]);
 const buildings=[], roads=[], land=[], waterways=[], trees=[], rows=[], places=[], addressCells=new Map();let addressCount=0;
 const green=t=>t.natural==='wood'||t.landuse==='forest'?'wood':({park:'park',garden:'garden',nature_reserve:'park'})[t.leisure]||({grass:'grass',meadow:'meadow',recreation_ground:'park',village_green:'grass'})[t.landuse];
 const place=(p,t,kind)=>{ if(t.name)places.push({p,n:t.name,kind}); };
 for(const e of raw.elements||[]){
  const t=e.tags||{},g=e.geometry;
  if(e.type==='node'&&addressCount<24000&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)){
   const n=houseNumber(t['addr:housenumber']);
   if(n){
    const p=projection0.to(e.lat,e.lon),key=Math.floor(p[0]/35)+':'+Math.floor(p[1]/35);
    if(!addressCells.has(key))addressCells.set(key,[]);
    const found=addressCells.get(key);
    if(found.length<60){found.push({p,n});addressCount++;}
   }
  }
  if(e.type==='node'&&t.natural==='tree'&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)&&trees.length<4500){
   const p=projection0.to(e.lat,e.lon);trees.push({p,...leaf(t),row:false}); continue;
  }
  if(e.type==='node'&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)&&(t.station==='subway'||t.railway==='station'||t.place==='neighbourhood'))place(projection0.to(e.lat,e.lon),t,t.railway==='station'?'station':'district');
  if(!Array.isArray(g)||g.length<2||g.some(p=>!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)))continue;
  const pts=g.map(p=>projection0.to(p.lat,p.lon));
  const box=[Infinity,Infinity,-Infinity,-Infinity];for(const p of pts){box[0]=Math.min(box[0],p[0]);box[1]=Math.min(box[1],p[1]);box[2]=Math.max(box[2],p[0]);box[3]=Math.max(box[3],p[1]);}
  if(t.building&&t.building!=='no'&&pts.length>=4&&d(pts[0],pts.at(-1))<.5){
   const value=String(t.height??'').trim().replace(',','.');
   const m=metric(value), ft=value.match(/^([0-9]+(?:\.[0-9]+)?)\s*(ft|')\s*(?:([0-9]+(?:\.[0-9]+)?)\s*")?$/i);
   const actual=m>0?m:ft?+ft[1]*.3048+ +(ft[3]||0)*.0254:0;
   const lvl=Number(String(t['building:levels']??'').trim().replace(',','.'));
   const heightSource=actual>0?'tag':lvl>0&&Number.isFinite(lvl)?'levels':'unknown';
   const height=heightSource==='tag'?actual:heightSource==='levels'?lvl*3.1+1:['garage','garages','shed','roof'].includes(t.building)?3.2:9;
   buildings.push({pts,box,h:clamp(height,1,400),heightSource,estimated:heightSource!=='tag',t});
  }
  if(t.highway&&!['construction','proposed','abandoned'].includes(t.highway))roads.push({pts,box,nodes:e.nodes,t});
  if(t.natural==='tree_row')rows.push({pts,t});
  if(['river','stream','canal','drain','ditch'].includes(t.waterway))waterways.push({pts,box,t});
  const type=green(t), water=t.natural==='water'||t.landuse==='reservoir'||t.waterway==='riverbank';
  const center=[(box[0]+box[2])/2,(box[1]+box[3])/2];
  if((type||water)&&pts.length>3&&d(pts[0],pts.at(-1))<.5){land.push({pts,box,water,woodland:type==='wood',type,t});if(type==='park'||type==='garden')place(center,t,'park');}
  if(t.landuse==='residential'||t.place==='neighbourhood'||t.station==='subway')place(center,t,t.station==='subway'?'station':'district');
 }
 for(const x of raw.shadePlaces||[])if(Number.isFinite(x.lat)&&Number.isFinite(x.lon)&&typeof x.name==='string') place(projection0.to(x.lat,x.lon),{name:x.name.slice(0,100)},x.kind||'district');
 const cells=new Map(), cell=(p)=>[Math.floor(p[0]/7),Math.floor(p[1]/7)];
 const addTree=(tr)=>{const key=cell(tr.p).join(':');if(!cells.has(key))cells.set(key,[]);cells.get(key).push(tr.p);};
 for(const tr of trees)addTree(tr);
 for(const {pts,t} of rows){
  if(trees.length>=4500)break;
  const dimensions=leaf(t);
  rowCanopies(pts,p=>{
   if(trees.length>=4500)return;
   const [x,y]=cell(p);
   for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)if((cells.get(i+':'+j)||[]).some(q=>d(q,p)<5))return;
   const tr={p,...dimensions,estimated:true,row:true};
   addTree(tr);trees.push(tr);
  });
 }
 const bounds=[b0[0],b0[1],b1[0],b1[1]];
 const coverage=Array.isArray(raw.shadeCoverage)?raw.shadeCoverage.filter(validBounds).map(b=>[...projection0.to(b[0],b[1]),...projection0.to(b[2],b[3])]):null;
 return {buildings,roads,land,waterways,trees,places,houseLabels:houseLabels(buildings,addressCells),showTrees:true,proj:projection0,bounds,coverage:coverage?.length?coverage:null,cache:new Map()};
}

function shadowVector(obj,h){
 if(obj.alt<3*R||obj.alt>=P/2)return [0,0];
 const len=Math.min(260,h/Math.tan(obj.alt));
 return [-Math.sin(obj.az)*len,-Math.cos(obj.az)*len];
}
// Ray from a roof/crown away from the sun; stop at the first DEM intersection.
function terrainShadowVector(sol,h,p,terrain){
 const flat=shadowVector(sol,h);
 if(typeof terrain?.elevation!=='function'||!Number.isFinite(h)||h<=0||
    sol.alt<3*R||sol.alt>=P/2)return flat;
 const base=terrain.elevation(p[0],p[1]);
 if(base===null||!Number.isFinite(base))return flat;
 const ux=-Math.sin(sol.az),uy=-Math.cos(sol.az),slope=Math.tan(sol.alt);
 const step=12,max=260,roof=base+h;
 let last=0;
 for(let len=step;last<max;len+=step){
  len=Math.min(len,max);
  const z=terrain.elevation(p[0]+ux*len,p[1]+uy*len);
  if(z===null)return [ux*last,uy*last];
  if(z>=roof-len*slope){
   let lo=last,hi=len;
   for(let i=0;i<7;i++){
    const mid=(lo+hi)*.5;
    const level=terrain.elevation(p[0]+ux*mid,p[1]+uy*mid);
    if(level===null||level>=roof-mid*slope)hi=mid;else lo=mid;
   }
   const dist=(lo+hi)*.5;
   return [ux*dist,uy*dist];
  }
  last=len;
 }
 return [ux*max,uy*max];
}
function buildingShadowRings(sol,b,terrain){
 if(!b?.pts?.length||sol.alt<3*R)return [];
 const p=b.pts,n=p.length;
 const unit=[-Math.sin(sol.az),-Math.cos(sol.az)];
 const spans=p.map(q=>terrainShadowVector(sol,b.h,q,terrain));
 let area=0;
 for(let i=0;i<n;i++){const a=p[i],z=p[(i+1)%n];area+=a[0]*z[1]-a[1]*z[0];}
 const winding=Math.sign(area),out=[];
 if(!winding)return out;
 for(let i=0;i<n;i++){
  const j=(i+1)%n,a=p[i],z=p[j],va=spans[i],vz=spans[j];
  const cross=(z[0]-a[0])*unit[1]-(z[1]-a[1])*unit[0];
  if(winding*cross>=-.0001||Math.hypot(...va)+Math.hypot(...vz)<.01)continue;
  const aa=[a[0]+va[0],a[1]+va[1]],zz=[z[0]+vz[0],z[1]+vz[1]];
  out.push(cross>0?[a,z,zz,aa]:[aa,zz,z,a]);
 }
 return out;
}
// Horizon test against only the available DEM. Unmapped terrain does not invent hills.
const terrainShadeCache=new WeakMap();
function terrainShadeRuns(map,sol){
 const t=map?.relief,box=t?.bounds;
 if(typeof t?.elevation!=='function'||!Array.isArray(box)||box.length!==4||
    !Number.isFinite(sol?.alt)||!Number.isFinite(sol?.az)||!Number.isFinite(t.max))return [];
 const a=map.proj.to(box[0],box[1]),b=map.proj.to(box[2],box[3]);
 const [x0,y0]=a,[x1,y1]=b;
 if(!(x1>x0&&y1>y0))return [];
 if(sol.alt<=0)return [[x0,y0,x1,y1]];
 if(sol.alt>=P/2)return [];
 const key=Math.round(sol.alt*1e5)+':'+Math.round(sol.az*1e5);
 let cached=terrainShadeCache.get(t);
 if(cached?.has(key))return cached.get(key);
 const nx=clamp(Math.ceil((x1-x0)/104),1,128),ny=clamp(Math.ceil((y1-y0)/104),1,128);
 const dx=(x1-x0)/nx,dy=(y1-y0)/ny,ux=Math.sin(sol.az),uy=Math.cos(sol.az),slope=Math.tan(sol.alt);
 const maxRadius=Math.hypot(x1-x0,y1-y0);
 const step=clamp(Math.min(dx,dy)*.46,12,50),bias=.7;
 function shade(x,y){
  const z=t.elevation(x,y);
  if(z===null||!Number.isFinite(z))return false;
  const max=Math.min(maxRadius,(t.max-z-bias)/slope);
  for(let len=step;len<=max;len+=step){
   const h=t.elevation(x+ux*len,y+uy*len);
   if(h===null)break;
   if(h>z+len*slope+bias)return true;
  }
  return false;
 }
 const runs=[];
 for(let y=0;y<ny;y++){
  const top=y0+y*dy,mid=top+dy/2;
  let start=-1;
  for(let x=0;x<=nx;x++){
   const dark=x<nx&&shade(x0+(x+.5)*dx,mid);
   if(dark&&start<0)start=x;
   if(start>=0&&(!dark||x-start===3)){
    runs.push([x0+start*dx,top,x0+x*dx,top+dy]);
    start=dark?x:-1;
   }
  }
 }
 if(!cached){cached=new Map();terrainShadeCache.set(t,cached);}
 if(cached.size>=4)cached.delete(cached.keys().next().value);
 cached.set(key,runs);
 return runs;
}

function intersects(a,b,c,f){
 const x=b[0]-a[0],y=b[1]-a[1],u=f[0]-c[0],v=f[1]-c[1],z=x*v-y*u;
 if(Math.abs(z)<1e-8)return false;
 const q=c[0]-a[0],w=c[1]-a[1],i=(q*v-w*u)/z,j=(q*y-w*x)/z;
 return i>=0&&i<=1&&j>=0&&j<=1;
}
function shadeField(map,ms){
 const time=Math.floor(ms/300000)*300000, key=time+":"+String(map.showTrees!==false);
 if(map.cache.has(key))return map.cache.get(key);
 if(map.cache.size>=8)map.cache.delete(map.cache.keys().next().value);
 const obj=sun(time,map.proj.lat,map.proj.lon),grid=new Map(),step=65;
 if(obj.alt>=3*R)for(const b of map.buildings){
  const v=shadowVector(obj,b.h), x0=Math.min(b.box[0],b.box[0]+v[0]),y0=Math.min(b.box[1],b.box[1]+v[1]),x1=Math.max(b.box[2],b.box[2]+v[0]),y1=Math.max(b.box[3],b.box[3]+v[1]);
  const item={b,v,x0,y0,x1,y1};
  for(let x=Math.floor(x0/step);x<=Math.floor(x1/step);x++)for(let y=Math.floor(y0/step);y<=Math.floor(y1/step);y++){
    const k=x+':'+y; if(!grid.has(k))grid.set(k,[]); grid.get(k).push(item);
  }
 }
 if(obj.alt>=3*R&&map.showTrees!==false)for(const tree of map.trees||[]){
  const ring=treeShadow(obj,tree),[x0,y0,x1,y1]=ringBox(ring),item={ring,x0,y0,x1,y1};
  for(let x=Math.floor(x0/step);x<=Math.floor(x1/step);x++)for(let y=Math.floor(y0/step);y<=Math.floor(y1/step);y++){
   const k=x+':'+y;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(item);
  }
 }
 const field={obj,at(p){
  if(map.relief)return null;
  if(!covered(map,p,18))return null;
  if(obj.alt<=0)return true;
  if(obj.alt<3*R)return null;
  const cells=grid.get(Math.floor(p[0]/step)+':'+Math.floor(p[1]/step))||[];
  for(const c of cells){
   const {b,v}=c;if(p[0]<c.x0||p[1]<c.y0||p[0]>c.x1||p[1]>c.y1)continue;
   if(c.ring){if(polygon(p,c.ring))return true;continue;}
   const o=[p[0]-v[0],p[1]-v[1]];
   if(polygon(p,b.pts)||polygon(o,b.pts))return true;
   for(let i=1;i<b.pts.length;i++)if(intersects(p,o,b.pts[i-1],b.pts[i]))return true;
  }
  return false;
 }};
 map.cache.set(key,field);return field;
}
function permitted(t,mode){
 if(t.highway==='steps')return mode==='walk'&&t.foot!=='no'&&!['private','no'].includes(t.access);
 if(['motorway','motorway_link','trunk','trunk_link','raceway','bus_guideway'].includes(t.highway))return false;
 if(t.area==='yes')return false;
 const access=mode==='walk'?t.foot:t.bicycle;
 if(['no','private'].includes(access))return false;
 if(['no','private'].includes(t.access)&&!['yes','designated','permissive'].includes(access))return false;
 if(mode!=='walk'&&['footway','pedestrian'].includes(t.highway)&&!['yes','designated','permissive'].includes(t.bicycle))return false;
 return ['primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','unclassified','residential','living_street','service','pedestrian','track','footway','cycleway','path','steps','road'].includes(t.highway);
}
function graph(map,mode){
 const nodes=new Map(), byCoord=new Map(), eligible=map.roads.filter(road=>permitted(road.t,mode));
 const layer=t=>t.layer&&t.layer!=='0'?'layer:'+t.layer:t.bridge&&t.bridge!=='no'?'bridge':t.tunnel&&t.tunnel!=='no'?'tunnel':'ground';
 const coord=(p,t)=>p[0].toFixed(2)+','+p[1].toFixed(2)+'/'+layer(t);
 const ref=(way,i)=>Array.isArray(way.nodes)&&way.nodes.length===way.pts.length&&way.nodes[i]!=null?'osm:'+String(way.nodes[i]):null;
 for(const way of eligible)for(let i=0;i<way.pts.length;i++){
  const id=ref(way,i);if(!id)continue;
  const k=coord(way.pts[i],way.t);
  if(!byCoord.has(k))byCoord.set(k,id);
  else if(byCoord.get(k)!==id)byCoord.set(k,null);
 }
 for(const way of eligible){
  const {t,pts}=way;
  const get=i=>{const p=pts[i],c=coord(p,t),k=ref(way,i)||byCoord.get(c)||c;if(!nodes.has(k))nodes.set(k,{k,p,e:[]});return nodes.get(k);};
  const one=mode==='walk'||t['oneway:bicycle']==='no'?0:t.oneway==='-1'?-1:['yes','1','true'].includes(t.oneway)||t.junction==='roundabout'?1:0;
  const penalty=mode==='wheel'&&['primary','secondary','primary_link'].includes(t.highway)?1.45:1;
  for(let i=1;i<pts.length;i++){
   if(map.coverage&&!spanCovered(map.coverage,pts[i-1],pts[i]))continue;
   const m=d(pts[i-1],pts[i]);if(m<.2)continue;
   const a=get(i-1), b=get(i);if(a===b)continue;
   if(one>=0)a.e.push({b,m,penalty});if(one<=0)b.e.push({b:a,m,penalty});
  }
 }
 return nodes;
}
class Heap{
 constructor(){this.a=[];}
 push(v){let i=this.a.length;this.a.push(v);while(i){let j=(i-1)>>1;if(this.a[j].f<=v.f)break;this.a[i]=this.a[j];i=j;}this.a[i]=v;}
 pop(){const a=this.a, v=a[0], last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1].f<a[j].f)j++;if(last.f<=a[j].f)break;a[i]=a[j];i=j;}a[i]=last;}return v;}
}
function nearest(nodes,p,max=230){
 let best=null,dist=max;for(const x of nodes.values()){const n=d(x.p,p);if(n<dist){best=x;dist=n;}}return best;
}
function route(map,nodes,a,b,ms,speed,weight){
 const start=nearest(nodes,a),end=nearest(nodes,b);if(!start||!end)return null;
 const pq=new Heap();const first={node:start,c:0,dist:0,prev:null,f:d(start.p,end.p)};
 pq.push(first);const best=new Map([[start.k,first]]);
 while(pq.a.length){
  const x=pq.pop();if(x!==best.get(x.node.k))continue;
  if(x.node===end){const points=[];for(let k=x;k;k=k.prev)points.push(k.node.p);return points.reverse();}
  for(const e of x.node.e){
   let c=x.c+e.m*e.penalty;
   if(weight){
    const samples=Math.min(10,Math.max(1,Math.ceil(e.m/24)));let s=0;
    for(let i=0;i<samples;i++){const f=(i+.5)/samples;const seen=shadeField(map,ms+(x.dist+f*e.m)/speed*1000).at(mix(x.node.p,e.b.p,f));s+=seen===true?0:seen===null?.7:1;}
    c+=weight*e.m*s/samples;
   }
   if(c>=(best.get(e.b.k)?.c??Infinity))continue;
   const n={node:e.b,c,dist:x.dist+e.m,prev:x,f:c+d(e.b.p,end.p)};best.set(e.b.k,n);pq.push(n);
  }
 }
 return null;
}
function routeVia(map,nodes,points,ms,speed,weight=0){
 if(!Array.isArray(points)||points.length<2||points.some(p=>!covered(map,p))||!(speed>0))return null;
 const path=[];let elapsed=0;
 for(let i=1;i<points.length;i++){
  const leg=route(map,nodes,points[i-1],points[i],ms+elapsed*1000,speed,weight);
  if(!leg)return null;
  for(let j=1;j<leg.length;j++)elapsed+=d(leg[j-1],leg[j])/speed;
  if(!path.length)path.push(leg[0]);
  for(let j=1;j<leg.length;j++)path.push(leg[j]);
 }
 return path;
}
function reportTimed(map,lines,ms,speed,withPieces=true){
 let dist=0, shade=0, unknown=0, longest=0, consecutive=0, pieces=[];
 const velocity=Number.isFinite(speed)&&speed>0?speed:1;
 for(const line of Array.isArray(lines)?lines:[]){
  if(!Array.isArray(line))continue;
  consecutive=0;
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i];if(!a?.every?.(Number.isFinite)||!b?.every?.(Number.isFinite))continue;
   const len=d(a,b);if(!Number.isFinite(len)||len<.01)continue;
   const n=Math.min(300,Math.max(1,Math.ceil(len/12))), m=len/n;
   for(let j=0;j<n;j++){
    const when=ms+(dist+m*(j+.5))/velocity*1000;
    const mark=Number.isFinite(when)?shadeField(map,when).at(mix(a,b,(j+.5)/n)):null;
    if(mark===true)shade+=m;
    if(mark===null)unknown+=m;
    consecutive=mark===false?consecutive+m:0;longest=Math.max(longest,consecutive);
    if(withPieces)pieces.push([mix(a,b,j/n),mix(a,b,(j+1)/n),mark]);
   }
   dist+=len;
  }
 }
 const sun=Math.max(0,dist-shade-unknown);
 return {dist,shade,unknown,sun,speed:velocity,pieces,sunTime:sun/velocity,shadeTime:shade/velocity,unknownTime:unknown/velocity,longestSun:longest/velocity,totalTime:dist/velocity};
}
const departureOffsets=[-60,-30,0,30,60];
function departureTimes(map,lines,ms,speed,minute){
 if(!Number.isFinite(ms)||!Number.isFinite(speed)||speed<.2||speed>40||!Number.isInteger(minute)||minute<0||minute>1439)return [];
 return departureOffsets.filter(offset=>minute+offset>=0&&minute+offset<=1439).map(offset=>{
  const {sunTime,shadeTime,unknownTime,longestSun,totalTime}=reportTimed(map,lines,ms+offset*60000,speed,false);
  return {minute:minute+offset,offset,sunTime,shadeTime,unknownTime,longestSun,totalTime};
 });
}

function report(map,lines,ms,speed){
 let dist=0, shade=0, unknown=0, pieces=[];
 for(const line of lines)for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i], len=d(a,b);if(len<.01)continue;
  const n=Math.min(300,Math.max(1,Math.ceil(len/12)));
  for(let j=0;j<n;j++){
    const mark=shadeField(map,ms+(dist+len*(j+.5)/n)/speed*1000).at(mix(a,b,(j+.5)/n));
    if(mark===true)shade+=len/n;if(mark===null)unknown+=len/n;
    pieces.push([mix(a,b,j/n),mix(a,b,(j+1)/n),mark]);
  }
  dist+=len;
 }
 return {dist,shade,unknown,sun:Math.max(0,dist-shade-unknown),speed,pieces};
}
function gpx(doc,pr){
 const result=[];
 const collect=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
 for(const [container,point] of [['trkseg','trkpt'],['rte','rtept']])for(const s of collect(doc,container)){
  const all=collect(s,point);
  if(all.length>25000)throw Error('Много точек в GPX');
  const pts=all.flatMap(n=>{const y=n.getAttribute('lat'),x=n.getAttribute('lon');return y!==null&&x!==null&&Number.isFinite(+y)&&Number.isFinite(+x)&&Math.abs(+y)<=90&&Math.abs(+x)<=180?[pr.to(+y,+x)]:[]});
  if(pts.length>1)result.push(pts);
 }
 if(result.reduce((n,pts)=>n+pts.length,0)>25000)throw Error('Много точек в GPX');
 return result;
}
const engine={d,clamp,sun,daylight,projection,data,merge,covered,shadowVector,terrainShadowVector,buildingShadowRings,terrainShadeRuns,treeShadow,treeVisualShadowRings,treeSeason,treeVisual,treeTraits,ringBox,shadeField,graph,nearest,route,routeVia,report,reportTimed,departureTimes,gpx};
if(typeof module!=='undefined')module.exports=engine;else root.Engine=engine;
})(typeof window==='undefined'?globalThis:window);

