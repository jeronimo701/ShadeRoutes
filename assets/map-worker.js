'use strict';
/* All JSON decoding, map preparation and route calculations stay off the UI thread. */
importScripts('/engine.js');
const E=self.Engine, SCHEMA=5, MAX_URLS=12, MAX_BYTES=90*1024*1024, DB='shaderoutes-prepared-v04';
const ready=new Map(), inFlight=new Map(), maxReady=4,maxPersist=5;
const modes=new Set(['walk','cycle','wheel']);
const localUrl=/^\/(?:lubertsy\.json|abkhazia\.json|mashuk\.json|zheleznovodsk\.json|tiergarten\.json|zaryadye\.json|galitsky\.json|user\/(?:area|preview|r[0-9a-f]{16})\.json)$/;
const finitePair=p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=5e7);
const validLines=lines=>Array.isArray(lines)&&lines.length<=25000&&!lines.some(l=>!Array.isArray(l)||!l.every(finitePair))&&lines.reduce((n,l)=>n+l.length,0)<=25000;
const reject=(message)=>{throw new Error(message);};
const validKey=key=>typeof key==='string'&&key.length>0&&key.length<=4096;
let database;
function open(){
 if(database)return database;
 database=new Promise(resolve=>{
  if(!self.indexedDB){resolve(null);return;}
  try{
   const r=self.indexedDB.open(DB,1);
   r.onupgradeneeded=()=>r.result.createObjectStore('maps');
   r.onsuccess=()=>resolve(r.result);
   r.onerror=r.onblocked=()=>resolve(null);
  }catch{resolve(null);}
 });
 return database;
}
async function read(key){
 const db=await open();
 if(!db)return null;
 return new Promise(resolve=>{
  try{
   const r=db.transaction('maps').objectStore('maps').get(key);
   r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>resolve(null);
  }catch{resolve(null);}
 });
}
async function write(key,entry){
 const db=await open();
 if(!db)return false;
 return new Promise(resolve=>{
  try{
   const tx=db.transaction('maps','readwrite'),o=tx.objectStore('maps');
   tx.oncomplete=()=>resolve(true);tx.onerror=tx.onabort=()=>resolve(false);
   o.put(entry,key);
   const r=o.getAllKeys();
   r.onsuccess=()=>{
    const other=r.result.filter(k=>k!==key);
    for(let i=0;i<other.length-maxPersist+1;i++)o.delete(other[i]);
   };
  }catch{resolve(false);}
 });
}
function packGraph(g){
 return Array.from(g,([k,node])=>[k,node.p,node.e.map(({b,...rest})=>[b.k,rest])]);
}
function restoreGraph(rows){
 const g=new Map(rows.map(([k,p])=>[k,{k,p,e:[]}]));
 for(const [k,,edges] of rows)g.get(k).e=edges.map(([dest,rest])=>({...rest,b:g.get(dest)})).filter(e=>e.b);
 return g;
}
function unpack(plan,walk){
 const {lat,lon}=plan.model.proj;
 return {map:{...plan.model,proj:E.projection(lat,lon),cache:new Map()},graph:new Map([['walk',walk||restoreGraph(plan.walk)]])};
}
function modelFor(map){
 const {proj,cache,relief,...rest}=map;
 return {...rest,proj:{lat:proj.lat,lon:proj.lon}};
}
function hold(key, plan,g){
 const m=unpack(plan,g);
 ready.delete(key);ready.set(key,{...m,model:plan.model,meta:plan.meta,persisted:plan.persisted});
 while(ready.size>maxReady)ready.delete(ready.keys().next().value);
 return ready.get(key);
}
function active(key){
 const hit=ready.get(key);
 if(hit){ready.delete(key);ready.set(key,hit);}
 return hit;
}
function same(a,b){return Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>x===b[i]);}
async function prepare({id,key,urls,fallback,transient}){
 if(!validKey(key)||!Array.isArray(urls)||!urls.length||urls.length>MAX_URLS||urls.some(u=>typeof u!=='string'||!localUrl.test(u)))reject('Invalid offline map request');
 const paths=[...new Set(urls)];
 const saved=!transient&&!paths.includes('/user/preview.json')&&!paths.includes('/user/area.json');
 const existing=active(key);
 if(existing&&!same(existing.urls,paths))reject('Conflicting map revision');
 if(existing)return {...view(existing),cached:true};
 if(inFlight.has(key)){
  const task=inFlight.get(key);
  if(!same(task.paths,paths))reject('Conflicting map revision');
  return task.job;
 }
 const tell=step=>self.postMessage({id,progress:step});
 const job=(async ()=>{
  if(saved){
   tell('restore');
   const previous=await read(key);
   if(previous&&previous.schema===SCHEMA&&same(previous.urls,paths)){
    try{
     const result=hold(key,{...previous,persisted:true});result.urls=paths;
     return {...view(result),cached:true};
    }catch{ /* Storage can contain an interrupted or obsolete record. */ }
   }
  }
  tell('fetch');
  let bytes=0;
  const raws=[];
  for(const url of paths){
   const r=await fetch(url,{cache:'no-store',redirect:'error',credentials:'same-origin'});
   if(!r.ok)reject('Could not open offline map');
   const input=await r.text();bytes+=input.length;
   if(bytes>MAX_BYTES)reject('Offline map is too large');
   const raw=JSON.parse(input.replace(/^\uFEFF/,''));
   if(!Array.isArray(raw?.elements)||raw.elements.length>130000)reject('Invalid offline map data');
   raws.push(raw);
  }
  tell('prepare');
  const raw=raws.length>1?E.merge(raws):raws[0];
  if(!raw||!Array.isArray(raw.elements)||!raw.elements.length||raw.elements.length>450000)reject('No supported region found');
  const bounds=raw.shadeBounds??fallback;
  if(!Array.isArray(bounds)||bounds.length!==4||!bounds.every(Number.isFinite)||bounds[0]< -85||bounds[2]>85||bounds[1]< -180||bounds[3]>180||bounds[0]>=bounds[2]||bounds[1]>=bounds[3])reject('Invalid offline map bounds');
  const map=E.data(raw,fallback), walk=E.graph(map,'walk');
  const meta={shadeName:raw.shadeName??null,shadeTerrain:raw.shadeTerrain??null,shadeHome:raw.shadeHome??null,shadeStartScale:raw.shadeStartScale??null};
  if(meta.shadeTerrain)map.relief=true; // No mountain shadow calculation yet.
  const model=modelFor(map),plan={schema:SCHEMA,model,meta,urls:paths,persisted:false};
  if(saved&&await open()){tell('save');plan.walk=packGraph(walk);plan.persisted=await write(key,plan);}
  const result=hold(key,plan,walk);result.urls=paths;
  return {...view(result),cached:false};
 })();
 inFlight.set(key,{job,paths});
 try{return await job;}finally{inFlight.delete(key);}
}
function view(v){return {model:v.model,meta:v.meta,persisted:!!v.persisted};}
function lengthOf(r){return r.dist || r.pieces?.length || 0;}
function title(r,value){return {...r,title:value};}
function signature(line){return line.map(p=>p.join(',')).join(';');}
function report(map,lines,ms,speed){return (E.reportTimed||E.report)(map,lines,ms,speed);}
async function routes({key,points,mode,ms,speed,showTrees,lines}){
 if(!validKey(key)||!modes.has(mode)||!Number.isFinite(ms)||!Number.isFinite(speed)||speed<.2||speed>40)reject('Invalid route parameters');
 let record=active(key);
 if(!record){
  const saved=await read(key);
  if(saved?.schema===SCHEMA){record=hold(key,{...saved,persisted:true});record.urls=saved.urls;}
 }
 if(!record)return {routes:[],reason:'none'};
 const {map,graph}=record;
 map.showTrees=showTrees!==false;
 if(record.meta.shadeTerrain)map.relief=true;
 if(lines!==undefined&&lines!==null){
  if(!validLines(lines))reject('Invalid GPX route');
  return {routes:[title({...report(map,lines,ms,speed),lines},'GPX')],reason:null};
 }
 if(!Array.isArray(points)||points.length<2||points.length>30||!points.every(finitePair))reject('Invalid route points');
 if(E.covered&&points.some(p=>!E.covered(map,p)))return {routes:[],reason:'coverage'};
 if(!graph.has(mode))graph.set(mode,E.graph(map,mode));
 const g=graph.get(mode), found=[], seen=new Set();
 for(const [weight,label] of [[0,'Быстрее'],[2.8,'Тенистее'],[.85,'Компромисс']]){
  if(weight&&map.relief)continue;
  const path=E.routeVia(map,g,points,ms,speed,weight);
  if(!path||path.length<2)continue;
  const key=signature(path);
  if(seen.has(key))continue;
  const detail=report(map,[path],ms,speed);
  if(!lengthOf(detail))continue;
  if(weight&&found.length&&((detail.sunTime??detail.sun/speed)>=(found[0].sunTime??found[0].sun/speed)-3||detail.dist>found[0].dist*1.8))continue;
  found.push(title({...detail,lines:[path]},label));seen.add(key);
 }
 return {routes:found,reason:found.length?null:'no_path'};
}
async function departures({key,lines,ms,speed,minute,showTrees}){
 if(!validKey(key)||!validLines(lines)||!Number.isFinite(ms)||!Number.isFinite(speed)||speed<.2||speed>40||!Number.isInteger(minute)||minute<0||minute>1439)reject('Invalid departure parameters');
 let record=active(key);
 if(!record){
  const saved=await read(key);
  if(saved?.schema===SCHEMA){record=hold(key,{...saved,persisted:true});record.urls=saved.urls;}
 }
 if(!record)reject('Route area unavailable');
 record.map.showTrees=showTrees!==false;
 if(record.meta.shadeTerrain)record.map.relief=true;
 return E.departureTimes(record.map,lines,ms,speed,minute);
}

self.onmessage=async ({data:d})=>{
 if(!d||!Number.isSafeInteger(d.id))return;
 try{
  const result=d.op==='prepare'?await prepare(d):d.op==='routes'?await routes(d):d.op==='departures'?await departures(d):reject('Unknown map task');
  self.postMessage({id:d.id,result});
 }catch(e){
  self.postMessage({id:d.id,error:String(e?.message||'Map task failed').slice(0,240)});
 }
};
