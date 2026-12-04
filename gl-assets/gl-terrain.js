'use strict';
/* Offline MapLibre raster-dem adapter. XYZ tiles are encoded as Terrain-RGB. */
(function(root){
const SCHEME='shade-dem',SOURCE='shade-gl-dem',LAYER='shade-gl-relief',SIZE=256,MIN_Z=9,MAX_Z=13,MAX_CACHE=28;
const maps=new WeakMap(),registry=new Map(),installed=new WeakSet();
let counter=0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function sampler(grid){
 if(!grid||!Array.isArray(grid.bounds)||grid.bounds.length!==4||!grid.bounds.every(Number.isFinite))return null;
 const [s,w,n,e]=grid.bounds,{rows,cols,values}=grid;
 if(!(s>=-85&&s<n&&n<=85&&w>=-180&&w<e&&e<=180&&n-s<=1&&e-w<=1))return null;
 if(!Number.isInteger(rows)||!Number.isInteger(cols)||rows<2||cols<2||rows>192||cols>192||!Array.isArray(values)||values.length!==rows*cols)return null;
 let min=Infinity;
 for(const h of values){if(!Number.isFinite(h)||h< -500||h>9000)return null;min=Math.min(min,h);}
 const sx=(cols-1)/(e-w),sy=(rows-1)/(n-s);
 return {
  bounds:[w,s,e,n],
  elevation(lat,lon){
   const u=(lon-w)*sx,v=(lat-s)*sy;
   const x=clamp(u,0,cols-1),y=clamp(v,0,rows-1);
   const edge=clamp(Math.max(Math.abs(u-x),Math.abs(v-y))/2,0,1),fade=1-edge*edge*(3-2*edge);
   const i=Math.min(cols-2,Math.floor(x)),j=Math.min(rows-2,Math.floor(y)),dx=x-i,dy=y-j,k=j*cols+i;
   const h=(1-dy)*(values[k]*(1-dx)+values[k+1]*dx)+dy*(values[k+cols]*(1-dx)+values[k+cols+1]*dx);
   // Outside known coverage, fall off smoothly; no extrapolated peaks.
   return min+(h-min)*fade;
  }
 };
}
function rgba(out,sample,z,x,y,size=SIZE,signal){
 const d=Math.pow(2,z),lons=new Float64Array(size);
 for(let i=0;i<size;i++)lons[i]=(x+(i+.5)/size)/d*360-180;
 for(let j=0;j<size;j++){
  if(signal?.aborted)throw abortError();
  const lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+(j+.5)/size)/d)))*180/Math.PI;
  for(let i=0,k=4*j*size;i<size;i++,k+=4){
   const rgb=Math.round((10000+sample.elevation(lat,lons[i]))*10);
   out[k]=(rgb>>>16)&255;out[k+1]=(rgb>>>8)&255;out[k+2]=rgb&255;out[k+3]=255;
  }
 }
 return out;
}
function abortError(){const e=new Error('DEM tile cancelled');e.name='AbortError';return e;}
function assertActive(entry,signal){if(!entry.active||signal?.aborted)throw abortError();}
async function tile(entry,z,x,y,signal){
 assertActive(entry,signal);
 const key=z+'/'+x+'/'+y;
 if(entry.cache.has(key)){
  const buf=entry.cache.get(key);entry.cache.delete(key);entry.cache.set(key,buf);
  return buf.slice(0);
 }
 const canvas=root.document.createElement('canvas');canvas.width=canvas.height=SIZE;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('DEM canvas unavailable');
 const img=ctx.createImageData(SIZE,SIZE);
 rgba(img.data,entry.sample,z,x,y,SIZE,signal);
 ctx.putImageData(img,0,0);
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error('DEM PNG encoding failed')),'image/png'));
 assertActive(entry,signal);
 const buf=await blob.arrayBuffer();
 assertActive(entry,signal);
 while(entry.cache.size>=MAX_CACHE)entry.cache.delete(entry.cache.keys().next().value);
 entry.cache.set(key,buf);
 return buf.slice(0);
}
async function protocol(request,controller){
 const m=/^shade-dem:\/\/(d[0-9]+)\/([0-9]{1,2})\/([0-9]+)\/([0-9]+)\.png$/.exec(request.url);
 if(!m)throw Error('Invalid DEM tile request');
 const entry=registry.get(m[1]);if(!entry)throw abortError();
 const z=Number(m[2]),x=Number(m[3]),y=Number(m[4]),d=Math.pow(2,z);
 if(z<MIN_Z||z>MAX_Z||x<0||x>=d||y<0||y>=d)throw Error('DEM tile outside supported zoom or range');
 return {data:await tile(entry,z,x,y,controller?.signal)};
}
function addToStyle(map,entry){
 const o={type:'raster-dem',tiles:[SCHEME+'://'+entry.token+'/{z}/{x}/{y}.png'],encoding:'mapbox',tileSize:SIZE,
  minzoom:MIN_Z,maxzoom:MAX_Z,bounds:entry.sample.bounds,attribution:'Mapzen Terrain Tiles / USGS'};
 map.addSource(SOURCE,o);
 const layers=map.getStyle?.()?.layers||[];
 const top=layers.find(l=>l.id==='shade-water'||l.id==='water')||layers.find(l=>l.id==='shade-land')||layers.find(l=>l.type!=='background'&&l.id!=='shade-base');
 if(typeof map.addLayer==='function')map.addLayer({id:LAYER,type:'hillshade',source:SOURCE,
  paint:{'hillshade-exaggeration':.46,'hillshade-shadow-color':'#54604b','hillshade-highlight-color':'#fffae6','hillshade-accent-color':'#71805b'}},top?.id);
 map.setTerrain({source:SOURCE,exaggeration:1});
}
function detach(map){
 const entry=maps.get(map);
 if(!entry)return false;
 entry.active=false;entry.cache.clear();registry.delete(entry.token);maps.delete(map);
 map.off?.('style.load',entry.reload);map.off?.('remove',entry.removed);
 if(map.getTerrain?.()?.source===SOURCE)map.setTerrain(null);
 if(map.getLayer?.(LAYER))map.removeLayer(LAYER);
 if(map.getSource?.(SOURCE))map.removeSource(SOURCE);
 return true;
}
function attach(map,model,metadata){
 if(!map)return false;
 const grid=metadata?.shadeTerrain||model?.shadeTerrain;
 const old=maps.get(map);
 if(old&&old.grid===grid&&map.getSource?.(SOURCE))return true;
 detach(map);
 const sample=sampler(grid),lib=root.maplibregl;
 if(!sample||typeof lib?.addProtocol!=='function'||!root.document?.createElement)return false;
 if(!installed.has(lib)){lib.addProtocol(SCHEME,protocol);installed.add(lib);}
 const entry={token:'d'+(++counter),grid,sample,active:true,cache:new Map()};
 entry.reload=()=>{if(entry.active&&!map.getSource?.(SOURCE))addToStyle(map,entry);};
 entry.removed=()=>{entry.active=false;entry.cache.clear();registry.delete(entry.token);maps.delete(map);};
 registry.set(entry.token,entry);maps.set(map,entry);
 try{
  addToStyle(map,entry);map.on?.('style.load',entry.reload);map.on?.('remove',entry.removed);
  return true;
 }catch(e){detach(map);root.console?.warn('ShadeRoutes: GL terrain could not be attached',e);return false;}
}
const api={attach,detach};
if(typeof module==='object'&&module.exports)module.exports={...api,sampler,rgba};
else root.ShadeGLTerrain=api;
})(typeof window==='object'?window:globalThis);

