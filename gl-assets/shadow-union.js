'use strict';
// The only input is the cast layer assembled from our validated offline map.
(function(root){
 const clip=typeof module==='object'&&module.exports?require('./polygon-clipping.js'):
   (importScripts('/polygon-clipping.js'),root.polygonClipping);
 const scale=1e7;
 function dissolve(data){
  if(!clip?.union)throw Error('Shadow clipping unavailable');
  const by={building:[],tree:[],'tree-bare':[]},terrain=[];
  for(const item of data.features){
   const k=item.properties.k, polygons=item.geometry.type==='MultiPolygon'?
      item.geometry.coordinates:[item.geometry.coordinates];
   if(k==='terrain'){terrain.push(item);continue;}
   if(!Object.prototype.hasOwnProperty.call(by,k))continue;
   for(const poly of polygons)by[k].push(poly.map(ring=>ring.map(([x,y])=>
    [Math.round(x*scale),Math.round(y*scale)])));
  }
  const features=terrain;
  for(const [k,polys] of Object.entries(by)){
   if(!polys.length)continue;
   // Integer input keeps coincident endpoints coincident after projecting.
   const merged=clip.union(...polys);
   for(const poly of merged)features.push({type:'Feature',properties:{k},geometry:{type:'Polygon',
    coordinates:poly.map(ring=>ring.map(([x,y])=>[x/scale,y/scale]))}});
  }
  return {type:'FeatureCollection',features};
 }
 if(typeof module==='object'&&module.exports)module.exports=dissolve;
 else root.onmessage=e=>{
  try{root.postMessage({data:dissolve(e.data)});}catch{root.postMessage({error:true});}
 };
})(globalThis);
