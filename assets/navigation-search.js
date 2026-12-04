"use strict";
/* Local gazetteer; no search query or coordinates are sent over the network. */
(function(root){
 const index=new WeakMap(), text=v=>typeof v==='string'?v.trim().slice(0,120):'';
 const normalize=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/ё/g,'е')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
 const streetWords=new Set(['ул','улица','пр','проспект','проезд','пер','переулок','шоссе','бульвар','набережная','д','дом']);
 const bits=v=>normalize(v).split(' ').filter(x=>x&&!streetWords.has(x));
 function collect(map){
  if(!map||typeof map!=='object')return [];
  if(index.has(map))return index.get(map);
  const rows=[], uniq=new Set();
  const add=(label,p,kind)=>{const name=text(label), sort=normalize(name);
   if(!sort||!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1])||rows.length>=20000)return;
   const key=kind+'/'+sort;if(uniq.has(key))return;
   uniq.add(key);rows.push({label:name,p,kind,sort,bits:bits(name)});
  };
  const midpoint=b=>Array.isArray(b.box)&&b.box.length===4?[(b.box[0]+b.box[2])/2,(b.box[1]+b.box[3])/2]:null;
  for(const p of map.places||[])add(p.n,p.p,'place');
  for(const b of map.buildings||[]){
   const t=b.t||{},street=text(t['addr:street']||t['addr:place']), number=text(t['addr:housenumber']);
   if(street&&number)add(street+' '+number,midpoint(b),'address');
   add(t.name,midpoint(b),'place');
  }
  for(const land of map.land||[])add(land.t?.name,midpoint(land),'place');
  for(const w of map.waterways||[])add(w.t?.name,w.pts?.[Math.floor((w.pts.length-1)/2)],'place');
  for(const r of map.roads||[])add(r.t?.name,r.pts?.[Math.floor((r.pts.length-1)/2)],'street');
  index.set(map,rows);return rows;
 }
 function find(q,map,demos=[]){
  const full=normalize(q).slice(0,160), tokens=bits(full);
  if(full.length<2||!tokens.length)return [];
  const rank=row=>{
   if(row.sort===full)return 0;
   if(row.sort.startsWith(full)&&tokens.every(token=>!/^\d/.test(token)||row.bits.includes(token)))return 1;
   return tokens.every(token=>row.bits.some(word=>/^\d/.test(token)?token===word:word.startsWith(token)))?2:Infinity;
  };
  const places=demos.map(([id,label])=>({id,label,kind:'demo',sort:normalize(label),bits:bits(label)}));
  const addressBias=tokens.some(x=>/^\d/.test(x))?-1:1;
  const result=[...places,...collect(map)].map(row=>({row,score:rank(row)})).filter(x=>Number.isFinite(x.score))
   .sort((a,b)=>a.score-b.score||addressBias*(Number(a.row.kind==='address')-Number(b.row.kind==='address'))||a.row.label.length-b.row.label.length);
  return result.slice(0,12).map(x=>x.row);
 }
 const api={find,normalize};if(typeof module==='object'&&module.exports)module.exports=api;else root.ShadeNavigationSearch=api;
})(typeof window==='object'?window:globalThis);
