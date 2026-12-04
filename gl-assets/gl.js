'use strict';
/* Offline MapLibre GL JS adapter. Does not fetch map tiles or fonts. */
(function(root) {
 const R=6378137, FULL=2*Math.PI*R, S='shade-gl-data';
 const close=(p)=>p[0]?.[0]===p.at(-1)?.[0]&&p[0]?.[1]===p.at(-1)?.[1];
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 const compact=(n)=>Math.round(n*1e7)/1e7;
 // Inset native roof seams: elevation and occlusion stay in MapLibre's depth buffer.
 // A screen-space line would incorrectly cross taller buildings and sloped terrain.
 function roofRim(pts,coords){
  if(!Array.isArray(pts)||pts.length<3||pts.length>180)return [];
  const n=close(pts)?pts.length-1:pts.length;
  if(n<3)return [];
  let twiceArea=0;
  const [ox,oy]=pts[0];
  for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n];twiceArea+=(a[0]-ox)*(b[1]-oy)-(b[0]-ox)*(a[1]-oy);}
  if(Math.abs(twiceArea)<18)return [];
  const left=Math.sign(twiceArea), out=[];
  for(let i=0;i<n;i++){
   const a=pts[i],b=pts[(i+1)%n],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
   if(len<.55)continue;
   const inside=Math.min(1.10,len*.18)*left/len, u=[-dy*inside,dx*inside];
   // Tiny endpoint insets avoid protruding round concave corners and beyond walls.
   const inset=Math.min(.20,len*.07)/len;
   const near=[a[0]+dx*inset,a[1]+dy*inset],far=[b[0]-dx*inset,b[1]-dy*inset];
   const ring=[near,far,[far[0]+u[0],far[1]+u[1]],[near[0]+u[0],near[1]+u[1]],near].map(coords);
   out.push([left>0?ring:ring.reverse()]);
  }
  return out;
 }
 function geo(model,style){
  const fs=[],p=model.proj;
  const coords=q=>{
   const a=p.from(q[0],q[1]);return [compact(a[1]),compact(a[0])];
  };
  const push=(type,coordinates,properties)=>fs.push({type:'Feature',properties,geometry:{type,coordinates}});
  function polygon(pts,props){
   if(!pts||pts.length<3)return;
   const ring=pts.map(coords);
   if(!close(ring))ring.push(ring[0]);
   push('Polygon',[ring],props);
  }
  function line(o,props){
   if(o.pts.length>1)push('LineString',o.pts.map(coords),props);
  }
  for(const [a,b,c,d] of model.coverage?.length?model.coverage:[model.bounds])
   polygon([[a,b],[c,b],[c,d],[a,d]],{k:'base',c:'#f0eee3'});
  for(const o of model.land||[])polygon(o.pts,{k:o.water?'water':'land',c:style?.land(o)||(o.water?'#acd6e2':o.woodland?'#accaa6':'#d2dfbf'),
   role:o.woodland||o.type==='wood'?'wood':o.type==='park'||o.type==='garden'?'park':'grass'});
  for(const o of model.waterways||[]){
   const w=style?.waterway(o.t);
   line(o,{k:'stream',c:w?.fill||'#a5cfdc',w:w?.width||(o.t.waterway==='river'?7:2.7)});
  }
  for(const o of model.roads||[]){
   const r=style?.road(o.t)||{group:1,casing:'#d6d0bf',fill:'#fffaf0',width:8,inner:true,dash:[]};
   const h=o.t?.highway,role=h==='cycleway'||o.t?.bicycle==='designated'?'cycle':h==='steps'?'steps':'track';
   line(o,{k:'road'+r.group,c:r.fill,e:r.casing,w:r.width,dash:!!r.dash?.length,inner:r.inner,role});
  }
  for(const o of model.buildings||[]){
   const r=style?.building(o.t,o.heightSource,o.h)||{roof:'#c4a991',outline:'#827769',wallLight:'#bfaa98'};
   const h=clamp(+o.h||0,0,400), p=o.pts?.[0]||[0,0];
   const tone=Math.abs((Math.round(p[0]*13)^Math.round(p[1]*29)))%3;
   polygon(o.pts,{k:'house',c:r.roof,e:r.outline,wall:r.wallLight,h,tone});
   if(h>=2.5){
    const rims=roofRim(o.pts,coords);
    if(rims.length)push('MultiPolygon',rims,{k:'roof-rim',h,top:h+.30});
   }
  }
  if(model.showTrees!==false)for(const tr of model.trees||[])push('Point',coords(tr.p),{k:'tree',c:tr.estimated?'#83a37a':'#618e65',r:clamp(+tr.r||3,1,15)});
  return {type:'FeatureCollection',features:fs};
 }
 const get=n=>['get',n], eq=(n,value)=>['==',get(n),value];
 const zoomWidth=(w,lo,hi)=>['interpolate',['exponential',2],['zoom'],10,lo,13,Math.max(lo,.095*w),16,.48*w,19,hi*w];
 const meters=(w,lo)=>['interpolate',['exponential',2],['zoom'],10,lo,13,['max',lo,['*',.095,get(w)]],16,['max',lo,['*',.48,get(w)]],19,['max',lo,['*',2.6,get(w)]]];
 const roofHeight=key=>['interpolate',['linear'],['zoom'],13.5,0,16,get(key)];
 const layer=(id,type,k,paint,extras={})=>({id,type,source:S,filter:eq('k',k),paint,...extras});
 function layers(){
  const lineLayout={'line-join':'round','line-cap':'round'};
  const arr=[
   layer('shade-base','fill','base',{'fill-color':get('c'),'fill-antialias':false}),
   layer('shade-land','fill','land',{'fill-color':get('c')}),
   layer('shade-water','fill','water',{'fill-color':get('c'),'fill-outline-color':'#8bb9c7'}),
   layer('shade-stream','line','stream',{'line-color':get('c'),'line-width':meters('w',.75)},{layout:lineLayout})
  ];
  for(const g of [2,1,0]){
   const kind='road'+g;
   if(g===2){
    arr.push(layer('shade-trail','line',kind,{'line-color':get('c'),'line-width':meters('w',.65),'line-dasharray':[2,1.6]},{minzoom:13.8,filter:['all',eq('k',kind),eq('dash',true)],layout:lineLayout}));
   }
   const filter=['all',eq('k',kind),eq('dash',false)];
   arr.push(layer('shade-road-edge-'+g,'line',kind,{'line-color':get('e'),'line-width':meters('w',g===0?1.6:.82)},{filter,layout:lineLayout,minzoom:g===2?13:0}));
   arr.push(layer('shade-road-'+g,'line',kind,{'line-color':get('c'),'line-width':zoomWidth([3.4,7,11][2-g],g===0?1.0:.55,2.1)},{filter,layout:lineLayout,minzoom:g===2?13:0}));
  }
  arr.push(
   layer('shade-house','fill','house',{'fill-color':'#c3ad98','fill-opacity':1,'fill-outline-color':get('e')}),
   layer('shade-house-edges','line','house',{
    'line-color':'#78665c','line-width':['interpolate',['linear'],['zoom'],12,.66,16,1.05,19,1.4],
    'line-opacity':0
   },{minzoom:12,layout:lineLayout}),
   layer('shade-trees','circle','tree' ,{'circle-color':get('c'),'circle-radius':meters('r',1.25),'circle-opacity':.79},{minzoom:14})
  );
  // Opaque extrusion layer avoids erroneous per-feature alpha blending at overlaps.
  arr.push(layer('shade-buildings-3d','fill-extrusion','house',{
   'fill-extrusion-color':get('c'),'fill-extrusion-height':roofHeight('h'),
   'fill-extrusion-vertical-gradient':true,'fill-extrusion-opacity':1
  },{minzoom:13.5}));
  arr.push(layer('shade-roof-rims','fill-extrusion','roof-rim',{
   'fill-extrusion-color':'#78665c','fill-extrusion-base':roofHeight('h'),'fill-extrusion-height':roofHeight('top'),
   'fill-extrusion-vertical-gradient':false,'fill-extrusion-opacity':0
  },{minzoom:14.7,layout:{visibility:'none'}}));
  return arr;
 }

 const isHex=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
 const colorOr=(value,fallback)=>isHex(value)?value:fallback;
 const tint=(a,b,k)=>{
  let out='#';
  for(const offset of [1,3,5]){
   const x=parseInt(a.slice(offset,offset+2),16),y=parseInt(b.slice(offset,offset+2),16);
   out+=Math.round(x+(y-x)*k).toString(16).padStart(2,'0');
  }
  return out;
 };
 // Flat style has no role-specific paints until a palette is selected. Keep exact
 // legacy paints as fallbacks so changing the theme never rebuilds tile sources.
 function themePaint(t){
  const C=(role,fallback)=>colorOr(t?.[role],fallback), feature=get('c'), border=get('e');
  const land=t?['match',get('role'),'wood',C('wood',feature),'park',C('park',feature),C('grass',feature)]:feature;
  const trail=t?['match',get('role'),'cycle',C('cycle',feature),'steps',C('steps',feature),C('track',feature)]:feature;
  const relief=C('relief','#54604b'),bg=C('bg','#f0eee3');
  const dash=t?.trailDash;
  const outline=t?root.MapStyle?.buildingOutline?.(t,t.bld)||C('edge','#78665c'):'#78665c';
  const volume=t?['match',get('tone'),0,tint(t.bld,t.bg,.16),1,tint(t.bld,t.text,.12),t.bld]:feature;
  const out=[
   ['shade-bg','background-color',C('bg','#e9eeea')],
   ['shade-base','fill-color',C('bg',feature)],
   ['shade-land','fill-color',land],
   ['shade-water','fill-color',C('water',feature)],
   ['shade-water','fill-outline-color',C('shore','#8bb9c7')],
   ['shade-stream','line-color',C('water',feature)],
   ['shade-trail','line-color',trail],
   ['shade-trail','line-dasharray',Array.isArray(dash)&&dash.length===2&&dash.every(n=>Number.isFinite(n)&&n>0)?dash:[2,1.6]],
   ['shade-house','fill-color',C('bld','#c3ad98')],
   ['shade-house','fill-outline-color',t?outline:border],
   ['shade-house-edges','line-color',outline],
   ['shade-house-edges','line-opacity',t?1:0],
   ['shade-buildings-3d','fill-extrusion-color',volume],
   ['shade-roof-rims','fill-extrusion-color',outline],
   ['shade-roof-rims','fill-extrusion-opacity',t?1:0],
   ['shade-trees','circle-color',C('wood',feature)],
   ['shade-gl-relief','hillshade-shadow-color',relief],
   ['shade-gl-relief','hillshade-highlight-color',t?tint(bg,'#ffffff',t.deepDark?.125:.23):'#fffae6'],
   ['shade-gl-relief','hillshade-accent-color',t?tint(relief,bg,.35):'#71805b']
  ];
  for(const [group,fill,edge] of [[0,'main','casing'],[1,'street','edge2'],[2,'service','edge2']]){
   out.push(['shade-road-'+group,'line-color',C(fill,feature)],['shade-road-edge-'+group,'line-color',C(edge,border)]);
  }
  return out;
 }

 const shadowSource='shade-gl-cast', emptyShadow=()=>({type:'FeatureCollection',features:[]});
 function* shadowFeatures(model,sol,trees,engine,season='summer'){
  const coord=q=>{const [lat,lon]=model.proj.from(q[0],q[1]);return [compact(lon),compact(lat)];};
  function feature(coords,k,type='Polygon'){return {type:'Feature',properties:{k},geometry:{type,coordinates:coords}};}
  const terrain=typeof model.relief?.elevation==='function'?model.relief:null;
  if(terrain)for(const [x0,y0,x1,y1] of engine.terrainShadeRuns(model,sol)){
   const ring=[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]].map(coord);
   yield {feature:feature([ring],'terrain'),vertices:ring.length};
  }
  if(sol.alt<3*Math.PI/180)return;
  for(const b of model.buildings||[]){
   if(terrain){
    const parts=engine.buildingShadowRings(sol,b,terrain).map(ring=>[[...ring,ring[0]].map(coord)]);
    yield parts.length?{feature:parts.length===1?feature(parts[0],'building'):feature(parts,'building','MultiPolygon'),vertices:5*parts.length}:null;
    continue;
   }
   const p=b.pts,n=p.length,v=engine.shadowVector(sol,b.h);
   let area=0;
   for(let i=0;i<n;i++){const a=p[i],z=p[(i+1)%n];area+=a[0]*z[1]-a[1]*z[0];}
   const direction=Math.sign(area),parts=[];
   for(let i=0;i<n;i++){
    const a=p[i],z=p[(i+1)%n],cross=(z[0]-a[0])*v[1]-(z[1]-a[1])*v[0];
    if(direction*cross>=-.001)continue;
    const aa=[a[0]+v[0],a[1]+v[1]],zz=[z[0]+v[0],z[1]+v[1]];
    parts.push([(cross>0?[a,z,zz,aa,a]:[aa,zz,z,a,aa]).map(coord)]);
   }
   yield parts.length?{feature:parts.length===1?feature(parts[0],'building'):feature(parts,'building','MultiPolygon'),vertices:5*parts.length}:null;
  }
  if(trees)for(const tree of model.trees||[]){
   const bare=season==='winter'&&!tree.ever;
   const world=engine.treeVisualShadowRings?.(sol,tree,terrain,season)||[engine.treeShadow(sol,tree,terrain)];
   const parts=world.filter(p=>p.length>=3).map(p=>{
    const ring=p.map(coord);if(!close(ring))ring.push(ring[0]);return [ring];
   });
   if(parts.length)yield {feature:feature(parts.length===1?parts[0]:parts,bare?'tree-bare':'tree',parts.length===1?'Polygon':'MultiPolygon'),
    vertices:parts.reduce((n,p)=>n+p[0].length,0)};
  }
 }
 function castLayers(){
  return [['terrain','#26404f',.35,0,11.5],['building','#244d52',.34,12.9,14.2],['tree','#295c40',.32,12.9,14.2],['tree-bare','#4a4e42',.20,12.9,14.2]].map(([k,color,alpha,min,full])=>({
   id:'shade-cast-'+k,type:'fill',source:shadowSource,minzoom:min,filter:eq('k',k),
   paint:{'fill-color':color,'fill-opacity':['interpolate',['linear'],['zoom'],min,k==='terrain'?alpha*.65:0,full,alpha],'fill-antialias':k==='tree-bare'}
  }));
 }
 function zoomForScale(k,lat){
  return clamp(Math.log2(k*FULL*Math.cos(clamp(lat,-82,82)*Math.PI/180)/512),0,20);
 }
 function create(element){
  let map=null,model=null,metadata=null,styleLoaded=false,uploaded=false,failed=false,reason='',destroyed=false,readySignalled=false;
  let pendingCamera=null,lastCamera='', lastSize='',lastDay='',castMemo=null,castWorker=null,castRunning=null,castQueued=null;
  let theme=null;
  function paintTheme(){
   if(map.getLayer('shade-roof-rims'))map.setLayoutProperty('shade-roof-rims','visibility',theme?'visible':'none');
   for(const [id,property,value] of themePaint(theme)){
    if(map.getLayer(id))map.setPaintProperty(id,property,value);
   }
  }
  const cancelCastWorker=()=>{if(castWorker){castWorker.terminate();castWorker=null;}};
  const clearCast=()=>{cancelCastWorker();castMemo=null;castQueued=null;castRunning=null;};
  function drainCast(){
   if(destroyed||failed||castRunning||!castQueued)return;
   const token=castQueued;castQueued=null;castRunning=token;
   const {model:next,tick,trees,season,source,sol,engine}=token;
   const data=emptyShadow(),stream=shadowFeatures(next,sol,trees,engine,season);
   const finish=result=>{
    if(destroyed||failed||castRunning!==token||model!==next)return;
    // Do not discard a completed intermediate frame while the finger keeps moving.
    // Only the latest pending request is kept, so old positions do not build up.
    source.setData(result);
    castRunning=null;root.setTimeout(drainCast,0);
   };
   const merge=()=>{
    if(typeof root.Worker!=='function'){finish(data);return;}
    try{
     const worker=new root.Worker('/shadow-union.js');castWorker=worker;
     const done=result=>{if(castWorker!==worker)return;cancelCastWorker();finish(result);};
     worker.onmessage=e=>done(e.data?.data||data);
     worker.onerror=()=>done(data);
     worker.postMessage(data);
    }catch{cancelCastWorker();finish(data);}
   };
   let count=0;
   const chunk=()=>{
    if(destroyed||failed||castRunning!==token||model!==next)return;
    const now=()=>root.performance?.now?.()??Date.now(),limit=now()+3;
    for(let i=0;i<240;i++){
     const item=stream.next();
     if(item.done){merge();return;}
     if(item.value){
      count+=item.value.vertices;
      if(count>130000){finish(emptyShadow());return;}
      data.features.push(item.value.feature);
     }
     if(i%16===0&&now()>limit)break;
    }
    root.setTimeout(chunk,0);
   };
   root.setTimeout(chunk,0);
  }
  const signal=what=>{
   if(typeof root.CustomEvent==='function')element?.dispatchEvent?.(new root.CustomEvent(what));
  };
  const fail=why=>{
   if(destroyed)return;
   reason=String(why?.message||why||'MapLibre GL unavailable');
   if(!failed){failed=true;signal('shadeglerror');}
  };
  const adapter={
   get instance(){return map;},get ready(){return uploaded&&styleLoaded&&!failed&&!destroyed;},
   get failed(){return failed;},get failureReason(){return reason;},
   setTheme(next){
    const palette=next?.id&&next.id!=='baseline'&&isHex(next.bg)?next:null;
    if((palette?.id||'baseline')===(theme?.id||'baseline'))return;
    theme=palette;
    if(styleLoaded&&!failed&&!destroyed)paintTheme();
   },
   setMap(next,meta){
    if(next===model&&meta===metadata)return;
    model=next;metadata=meta;uploaded=false;readySignalled=false;
    if(!styleLoaded&&map?.isStyleLoaded?.())styleLoaded=true;
    if(styleLoaded&&!failed)apply();
   },
   sync(camera){
    pendingCamera=camera;
    if(!map||failed||destroyed||!camera||!Number.isFinite(camera.lat)||!Number.isFinite(camera.lon)||!(camera.k>0))return;
    try{
     const dims=camera.width+':'+camera.height;
     if(dims!==lastSize){lastSize=dims;map.resize();}
     const pitch=clamp(+camera.p||0,0,60), bearing=-(+camera.b||0), zoom=zoomForScale(camera.k,camera.lat);
     const key=[camera.lat,camera.lon,pitch,bearing,zoom].join(':');
     if(key!==lastCamera){lastCamera=key;map.jumpTo({center:[camera.lon,camera.lat],pitch,bearing,zoom});}
    }catch(e){fail(e);}
   },
   project(q,z=0,marker=false){
    if(!adapter.ready||!model||!Array.isArray(q))return null;
    const [lat,lon]=model.proj.from(q[0],q[1]);
    let p=null;
    if(z>0){
     try{
      const t=map.transform, merc=root.maplibregl?.MercatorCoordinate, ll={lng:lon,lat};
      if(merc&&t?._pixelMatrix3D&&typeof t.coordinatePoint==='function'){
       const fraction=marker?1:clamp(((map.getZoom?.()||0)-13.5)/2.5,0,1);
       const ground=map.terrain?.getElevationForLngLat?.(ll,t)||0;
       p=t.coordinatePoint(merc.fromLngLat(ll),ground+z*fraction,t._pixelMatrix3D);
      }
     }catch{}
    }
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))p=map.project([lon,lat]);
    return Number.isFinite(p.x)&&Number.isFinite(p.y)?[p.x,p.y]:null;
   },
   unproject(q){
    if(!adapter.ready||!model||!Array.isArray(q))return null;
    const p=map.unproject(q); return Number.isFinite(p.lat)&&Number.isFinite(p.lng)?model.proj.to(p.lat,p.lng):null;
   },

   setSunShadows(next,moment,showTrees=next?.showTrees!==false,season='summer'){
    const engine=root.Engine;
    if(!adapter.ready||!next||next!==model||!Number.isFinite(moment)||!engine)return;
    const tick=Math.floor(moment/60000)*60000,trees=showTrees===true;
    if(castMemo?.model===next&&castMemo.tick===tick&&castMemo.trees===trees&&castMemo.season===season)return;
    const source=map.getSource(shadowSource);if(!source)return;
    const sol=engine.sun(tick,next.proj.lat,next.proj.lon);
    const token={model:next,tick,trees,season,source,sol,engine};
    if(typeof next.relief?.elevation!=='function'&&(next.relief||metadata?.shadeTerrain||sol.alt<3*Math.PI/180)){clearCast();castMemo=token;source.setData(emptyShadow());return;}
    castMemo=token;castQueued=token;drainCast();
   },
   update(day){
    if(!adapter.ready||!day||!Number.isFinite(day.alt)||!Number.isFinite(day.az))return;
    const az=((day.az*180/Math.PI)%360+360)%360, elevation=clamp(day.alt*180/Math.PI,0,90);
    const key=Math.round(az)+'/'+Math.round(elevation);
    if(key===lastDay)return;
    lastDay=key;
    try{map.setLight({anchor:'map',color:'#fff1d5',intensity:elevation>0?.49:.19,position:[1.3,az,90-elevation]});}catch{}
   },
   destroy(){
    if(destroyed)return;destroyed=true;uploaded=false;clearCast();
    if(map){try{root.ShadeGLTerrain?.detach(map);}catch{}try{map.remove();}catch{}}
    map=null;
   },
   setTrees(on){
    if(!styleLoaded||failed||destroyed||!map?.getLayer('shade-trees'))return;
    map.setLayoutProperty('shade-trees','visibility',on?'visible':'none');
   }
  };
  function apply(){
   if(!model||!map)return;
   try{
    const g=geo(model,root.MapStyle);
    const prev=map.getSource(S);
    clearCast();
    if(prev){prev.setData(g);map.getSource(shadowSource)?.setData(emptyShadow());}
    else {
     map.addSource(S,{type:'geojson',data:g,attribution:'© OpenStreetMap contributors'});
     map.addSource(shadowSource,{type:'geojson',data:emptyShadow(),buffer:44,tolerance:.7,maxzoom:17});
     for(const l of layers()){
      if(l.id==='shade-house')for(const shade of castLayers())map.addLayer(shade);
      map.addLayer(l);
     }
    }
    adapter.setTrees(model.showTrees!==false);
    try{root.ShadeGLTerrain?.attach(map,model,metadata);}catch(e){console.warn('ShadeGL terrain not attached',e);}
    if(theme)paintTheme();
    if(pendingCamera)adapter.sync(pendingCamera);
    if(failed)return;
    uploaded=true;
    if(!readySignalled){readySignalled=true;signal('shadeglready');}
   }catch(e){fail(e);}
  }
  try{
   const gl=root.maplibregl;
   if(!element||typeof gl?.Map!=='function')throw Error('Local MapLibre GL JS bundle unavailable');
   map=new gl.Map({container:element,style:{version:8,sources:{},layers:[{id:'shade-bg',type:'background',paint:{'background-color':'#e9eeea'}}]},center:[0,0],zoom:0,maxZoom:20,maxPitch:60,interactive:false,attributionControl:false,renderWorldCopies:false,fadeDuration:0,cooperativeGestures:false,transformRequest:(url)=>({url:/^(blob:|data:|shade-dem:)/i.test(url)||url.startsWith(root.location?.origin+'/')?url:'data:,'})});
   const acceptStyle=()=>{
    if(destroyed||failed)return;
    if(styleLoaded&&(!model||map.getSource(S)))return;
    styleLoaded=true;if(theme)paintTheme();apply();
   };
   map.on('style.load',acceptStyle);
   map.on('load',acceptStyle);
   if(map.isStyleLoaded?.())acceptStyle();
   map.on('error',e=>{if(!styleLoaded||!uploaded)fail(e.error);});
   map.on('webglcontextlost',()=>fail('WebGL context lost'));
  }catch(e){fail(e);}
  return adapter;
 }
 const api={create,geo,roofRim,zoomForScale,layers,shadowFeatures};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.ShadeGL=api;
})(typeof window==='object'?window:globalThis);
