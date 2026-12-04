'use strict';
(function(root){
const node=typeof module==='object'&&module.exports;
const data=node?require('./gps-marker-meshes'):root.ShadeGpsMeshData;
const eva=node?require('./gps-marker-eva'):root.ShadeGpsEvaData;
if(!data||!eva)return;
const finite=Number.isFinite, cap=(x,a,b)=>Math.max(a,Math.min(b,x));
const deg=Math.PI/180;
const palette=Object.freeze(data.palette.map(p=>Object.freeze({...p})));
const byColor=new Map();
for(const p of palette){byColor.set(p.id,p);byColor.set(p.hex.toLowerCase(),p);}
const legacy=new Map(Object.entries({arrow:'paper',car:'rally',bike:'cyclist',wheel:'monowheel',walk:'hiker',eva:'eva-head',rocket:'ufo'}));
const items=new Map();
const bounds=v=>[0,1,2].map(i=>Math.max(...v.map(p=>p[i]))-Math.min(...v.map(p=>p[i])));
function compile(model,facets){
 const span=Math.max(...bounds(model.vertices));
 const faces=model.faces.map(([mat,ids])=>{
  const a=model.vertices[ids[0]],b=model.vertices[ids[1]],c=model.vertices[ids[2]];
  const x=b.map((v,i)=>v-a[i]),y=c.map((v,i)=>v-a[i]);
  const normal=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
  const len=Math.hypot(...normal)||1;
  return {mat,ids,normal:normal.map(v=>v/len)};
 });
 return {...model,span,faces,facets};
}
for(const a of data.arrows){
 items.set(a.id,compile({id:a.id,label:a.name,color:a.baseColor,wear:null,vertices:a.vertices,faces:a.triangles.map(f=>[f.facet,f.indexes])},a.facetTones));
}
for(const model of data.models)items.set(model.id,compile({...model,label:model.title.replace(/^\d+\s+/,'' )},null));
items.set('eva-head',{id:'eva-head',label:'Ева: NanoSpora Portrait',sheet:'head'});
items.set('eva-full',{id:'eva-full',label:'Ева: в полный рост',sheet:'full'});
const models=Object.freeze([...items.values()].map(m=>Object.freeze({
 id:m.id,label:m.label,kind:m.sheet?'billboard':'mesh',vehicle:!!m.color,garment:!!m.wear,
 defaultVehicle:m.color||null,defaultGarment:m.wear||null
})));
function cleanId(value){
 const id=legacy.get(value)||value;
 return items.has(id)?id:'paper';
}
function preset(value){return typeof value==='string'?byColor.get(value.trim().toLowerCase())||null:null;}
function normalizeStyle(input){
 const s=typeof input==='string'?{id:input}:input||{};
 const m=items.get(cleanId(s.id));
 return {id:m.id,vehicleColor:m.color?preset(s.vehicleColor)?.id||null:null,garmentColor:m.wear?preset(s.garmentColor)?.id||null:null};
}
function rotate(x,y,heading){
 const a=(finite(heading)?heading%360:0)*deg,c=Math.cos(a),s=Math.sin(a);
 return [x*c+y*s,-x*s+y*c];
}
function usable(p){return p&&finite(p.x)&&finite(p.y);}
const isAnimated=id=>!!items.get(cleanId(id)).sheet;
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function color(hex,tone){
 return 'rgb('+rgb(hex).map(c=>Math.round(cap(tone>=0?c+(255-c)*tone:c*(1+tone),0,255))).join(',')+')';
}
function polygon(ctx,points,fill,outline,width){
 ctx.beginPath();
 for(let i=0;i<points.length;i++){const p=points[i];if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);}
 ctx.closePath();ctx.fillStyle=fill;ctx.fill();
 if(outline){ctx.strokeStyle=outline;ctx.lineWidth=width;ctx.stroke();}
}
function worldHeight(project,origin){
 // Strongest horizontal axis normalizes apparent span without losing pitch foreshortening.
 const e=project(1,0,0),n=project(0,1,0);
 const a=usable(e)?Math.hypot(e.x-origin.x,e.y-origin.y):0;
 const b=usable(n)?Math.hypot(n.x-origin.x,n.y-origin.y):0;
 return Math.max(a,b);
}
function mesh(ctx,m,s,o,origin,pixels){
 const per=worldHeight(o.project,origin);
 if(per<1e-7)return false;
 const size=cap(pixels/(m.span*per),.02,80000);
 const heading=finite(o.heading)?o.heading%360:0;
 const a=heading*deg,c=Math.cos(a),sin=Math.sin(a);
 const p=m.vertices.map(([x,y,z])=>o.project((x*c+y*sin)*size,(-x*sin+y*c)*size,z*size));
 const vehicle=preset(s.vehicleColor);
 const clothing=preset(s.garmentColor);
 const faces=[];
 for(const f of m.faces){
  const outline=f.ids.map(i=>p[i]);
  if(!outline.every(usable))continue;
  const [nx,ny,nz]=f.normal;
  const diffuse=Math.abs((nx*c+ny*sin)*-.36+(-nx*sin+ny*c)*.46+nz*.79);
  const hex=m.facets?vehicle?.hex||m.color:f.mat==='paint'?vehicle?.hex||m.color:f.mat==='garment'?clothing?.hex||m.wear:data.materials[f.mat];
  const tone=m.facets?m.facets[f.mat]+.065*(diffuse-.45):-.23+.28*diffuse;
  if(!hex)continue;
  // A higher depth is farther away. At the fallback screen-only boundary, screen ground Y and local height
  // supply a stable coarse order; normal integrations should return actual camera-space depth.
  const depth=outline.reduce((sum,v,i)=>sum+(finite(v.depth)?v.depth:-v.y-m.vertices[f.ids[i]][2]*pixels*.65),0)/outline.length;
  faces.push({outline,depth,fill:color(hex,tone),facet:f.mat});
 }
 if(!faces.length)return false;
 faces.sort((a,b)=>b.depth-a.depth);
 ctx.save();
 if(o.stale)ctx.globalAlpha*=.74;
 const shadow=[];
 for(let i=0;i<14;i++){
  const a=2*Math.PI*i/14;
  const r=m.span*size*(m.facets?.32:.34);
  const [x,y]=rotate(Math.cos(a)*r,Math.sin(a)*r*.72,heading);
  shadow.push(o.project(x,y,0));
 }
 if(shadow.every(usable))polygon(ctx,shadow,'rgba(35,52,52,.19)');
 ctx.lineJoin='round';
 for(const f of faces){
  const rim=m.facets&&/rim|bevel/.test(f.facet)?vehicle?.outline||null:null;
  polygon(ctx,f.outline,f.fill,rim||f.fill,rim?1:.36);
 }
 ctx.restore();
 return true;
}
const state={};
const listeners=new Set();
function onReady(fn){if(typeof fn!=='function')return ()=>{};listeners.add(fn);return ()=>listeners.delete(fn);}
function signal(){for(const f of listeners){try{f();}catch(_){}}}
function sheet(kind){
 if(state[kind])return state[kind];
 if(typeof root.Image!=='function')return null;
 const info=eva[kind],image=new root.Image(),rec=state[kind]={image,kind,ready:false,masked:[]};
 image.onload=()=>{
  if(image.naturalWidth!==eva.width*eva.columns||image.naturalHeight!==eva.height*eva.rows)return;
  rec.ready=true;signal();
 };
 image.src=info.path;
 return rec;
}
function frameFor(id,{moving=false,heading=null,now=0,stale=false,paused=false}={}){
 const kind=items.get(cleanId(id)).sheet;
 if(!kind)return null;
 const row=moving&&!stale?(finite(heading)&&Math.sin(heading*deg)<-1e-9?1:0):2;
 const times=eva[kind].timings[row];
 if(paused)return {kind,row,index:row===2?2:3,count:times.length};
 const total=times.reduce((a,b)=>a+b,0)+(row===2&&kind==='full'?480:0);
 let t=finite(now)?((now%total)+total)%total:0,index=times.length-1;
 for(let i=0;i<times.length;i++){if(t<times[i]){index=i;break;}t-=times[i];}
 return {kind,row,index,count:times.length};
}
function getCanvas(w,h){
 if(root.document?.createElement){const c=root.document.createElement('canvas');c.width=w;c.height=h;return c;}
 return typeof root.OffscreenCanvas==='function'?new root.OffscreenCanvas(w,h):null;
}
function mask(rec,row,col){
 const id=row*eva.columns+col;
 if(rec.masked[id]!==undefined)return rec.masked[id];
 const w=eva.width,h=eva.height,c=getCanvas(w,h);
 if(!c)return null;
 const g=c.getContext('2d',{willReadFrequently:true});if(!g)return null;
 g.drawImage(rec.image,col*w,row*h,w,h,0,0,w,h);
 const im=g.getImageData(0,0,w,h),d=im.data,seen=new Uint8Array(w*h),q=new Int32Array(w*h);
 let i=0,n=0;
 function add(p){
  if(seen[p])return;seen[p]=1;
  const k=4*p,r=d[k],gg=d[k+1],b=d[k+2];
  if(r>=224&&gg>=222&&b>=230&&Math.abs(r-gg-2)<=8&&Math.abs(b-r-4)<=10){d[k+3]=0;q[n++]=p;}
 }
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}
 for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}
 while(i<n){const p=q[i++],x=p%w;if(x>0)add(p-1);if(x<w-1)add(p+1);if(p>=w)add(p-w);if(p<w*(h-1))add(p+w);}
 g.putImageData(im,0,0);
 rec.masked[id]=c;
 return c;
}
function billboard(ctx,id,o,p,pixels){
 const f=frameFor(id,o),rec=sheet(f.kind);
 if(!rec?.ready)return false;
 const w=eva.width,h=eva.height;
 const masked=eva[f.kind].mask?mask(rec,f.row,f.index):null;
 if(eva[f.kind].mask&&!masked)return false;
 const height=pixels*(f.kind==='full'?1.34:1.01),width=height*w/h;
 ctx.save();
 if(o.stale)ctx.globalAlpha*=.76;
 ctx.beginPath();ctx.ellipse(p.x,p.y+1,height*.15,height*.048,0,0,Math.PI*2);
 ctx.fillStyle='rgba(35,52,52,.23)';ctx.fill();
 const dst=[p.x-width*.5,p.y-height+1,width,height];
 if(masked)ctx.drawImage(masked,...dst);
 else ctx.drawImage(rec.image,f.index*w,f.row*h,w,h,...dst);
 ctx.restore();
 return true;
}
function draw(ctx,options){
 if(!ctx||!options||typeof options.project!=='function')return false;
 const s=normalizeStyle(options),m=items.get(s.id),p=options.project(0,0,0);
 if(!usable(p))return false;
 const pixels=cap(finite(options.pixels)?options.pixels:48,20,108);
 return m.sheet?billboard(ctx,m.id,options,p,pixels):mesh(ctx,m,s,options,p,pixels);
}
const api=Object.freeze({draw,models,palette,normalizeStyle,cleanId,rotate,frameFor,isAnimated,onReady,defaultId:'paper'});
if(node)module.exports=api;else root.ShadeGpsMarkers=api;
})(typeof globalThis==='object'?globalThis:this);
