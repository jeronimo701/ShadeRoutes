'use strict';
/* Native-grid elevations in metres; lat/lon samples ordered from southwest. */
(function(root){
function create(grid,proj){
 if(!grid||!proj||!Array.isArray(grid.bounds)||grid.bounds.length!==4||!grid.bounds.every(Number.isFinite))return null;
 const {rows,cols,values}=grid,[s,w,n,e]=grid.bounds;
 if(s>=n||w>=e||!Number.isInteger(rows)||!Number.isInteger(cols)||rows<2||cols<2||rows>192||cols>192||!Array.isArray(values)||values.length!==rows*cols)return null;
 let min=Infinity,max=-Infinity;
 for(const v of values){if(!Number.isFinite(v)||v< -500||v>9000)return null;min=Math.min(v,min);max=Math.max(v,max);}
 const sw=proj.to(s,w),ne=proj.to(n,e),dx=(ne[0]-sw[0])/(cols-1),dy=(ne[1]-sw[1])/(rows-1);
 if(!(dx>0&&dy>0))return null;
 function elevation(x,y){
  const u=(x-sw[0])/dx,v=(y-sw[1])/dy;
  if(!Number.isFinite(u)||!Number.isFinite(v)||u< -1e-8||v< -1e-8||u>cols-1+1e-8||v>rows-1+1e-8)return null;
  const uu=Math.max(0,Math.min(cols-1,u)),vv=Math.max(0,Math.min(rows-1,v));
  const i=Math.min(cols-2,Math.floor(uu)),j=Math.min(rows-2,Math.floor(vv)),a=uu-i,b=vv-j,k=j*cols+i;
  return (1-b)*(values[k]*(1-a)+values[k+1]*a)+b*(values[k+cols]*(1-a)+values[k+cols+1]*a);
 }
 function height(x,y){const h=elevation(x,y);return h===null?0:h-min;}
 // Rendering and overlays share the same piecewise-planar LOD, not the analysis grid.
 const meshStep=scale=>scale<.12?4:scale<.25?3:2;
 const lastX=cols-1,lastY=rows-1;
 const coord=(u,v)=>[sw[0]+u*dx,sw[1]+v*dy];
 const idx=(x,y)=>[(x-sw[0])/dx,(y-sw[1])/dy];
 const rawHeight=(i,j)=>values[j*cols+i]-min;
 const inside=(u,v)=>Number.isFinite(u)&&Number.isFinite(v)&&u>=-1e-8&&v>=-1e-8&&u<=lastX+1e-8&&v<=lastY+1e-8;
 function cell(u,v,step){
  const i=Math.floor(Math.min(lastX-1,Math.max(0,u))/step)*step;
  const j=Math.floor(Math.min(lastY-1,Math.max(0,v))/step)*step;
  return [i,j,Math.min(i+step,lastX),Math.min(j+step,lastY)];
 }
 function surfaceHeight(x,y,scale){
  let [u,v]=idx(x,y);
  if(!inside(u,v))return 0;
  u=Math.min(lastX,Math.max(0,u));v=Math.min(lastY,Math.max(0,v));
  const [i,j,k,l]=cell(u,v,meshStep(scale));
  const a=rawHeight(i,j),c=rawHeight(k,l),tx=(u-i)/(k-i),ty=(v-j)/(l-j);
  // The drawing splits each cell along its southwest–northeast diagonal.
  if(tx>=ty){
   const b=rawHeight(k,j);
   return a+(b-a)*tx+(c-b)*ty;
  }
  const d=rawHeight(i,l);
  return a+(c-d)*tx+(d-a)*ty;
 }
 const draped=new WeakMap();
 function drapeRing(points,scale){
  if(!Array.isArray(points)||points.length<2)return points||[];
  const step=meshStep(scale);
  let cache=draped.get(points);
  if(cache?.has(step))return cache.get(step);
  const out=[],e=1e-8;
  const first=points[0],last=points[points.length-1];
  const n=first[0]===last[0]&&first[1]===last[1]?points.length-1:points.length;
  for(let i=0;i<n;i++){
   const a=points[i],b=points[(i+1)%n];
   out.push(a);
   if(n<2)break;
   const [u,v]=idx(a[0],a[1]),[fu,fv]=idx(b[0],b[1]),du=fu-u,dv=fv-v;
   if(![u,v,du,dv].every(Number.isFinite)||Math.abs(du)+Math.abs(dv)<e)continue;
   const cuts=[0,1];
   function intercepts(z,dz,last){
    if(Math.abs(dz)<e)return;
    const lo=Math.min(z,z+dz),hi=Math.max(z,z+dz);
    function use(index){
     const t=(index-z)/dz;
     if(t>e&&t<1-e)cuts.push(t);
    }
    for(let k=Math.max(0,Math.ceil(lo/step)*step);k<=Math.min(hi,last);k+=step)use(k);
    if(last%step!==0&&lo<last&&hi>last)use(last);
   }
   intercepts(u,du,lastX);intercepts(v,dv,lastY);
   cuts.sort((a,b)=>a-b);
   const unique=cuts.filter((t,j)=>!j||t-cuts[j-1]>e);
   for(let j=1;j<unique.length;j++){
    const lo=unique[j-1],hi=unique[j],mid=(lo+hi)/2;
    const x=u+mid*du,y=v+mid*dv;
    if(inside(x,y)){
     const [x0,y0,x1,y1]=cell(x,y,step);
     const cross=t=>(v+t*dv-y0)/(y1-y0)-(u+t*du-x0)/(x1-x0);
     const ca=cross(lo),cb=cross(hi);
     if(ca*cb<0){
      const t=lo+(hi-lo)*ca/(ca-cb);
      if(t>lo+e&&t<hi-e)out.push(coord(u+t*du,v+t*dv));
     }
    }
    if(hi<1-e)out.push(coord(u+hi*du,v+hi*dv));
   }
  }
  if(!cache){cache=new Map();draped.set(points,cache);}
  cache.set(step,out);
  return out;
 }

 const meshes=new Map(),base=(i,j)=>[...coord(i,j),rawHeight(i,j)];
 let cachedTheme=null;
 function mesh(step,theme){
  const styled=theme&&theme.id!=='baseline'&&typeof theme.bg==='string'&&typeof theme.relief==='string';
  if(styled&&theme.id!==cachedTheme){
   for(const k of meshes.keys())if(typeof k==='string')meshes.delete(k);
   cachedTheme=theme.id;
  }
  const key=styled?theme.id+':'+step:step;
  if(meshes.has(key))return meshes.get(key);
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const start=styled?rgb(theme.bg):null, relief=styled?rgb(theme.relief):null;
  const m=[],range=Math.max(1,max-min);
  for(let j=0;j<rows-1;j+=step)for(let i=0;i<cols-1;i+=step){
   const k=Math.min(i+step,cols-1),l=Math.min(j+step,rows-1);
   const a=base(i,j),b=base(k,j),c=base(k,l),d=base(i,l);
   const slopeX=(b[2]+c[2]-a[2]-d[2])/(2*(k-i)*dx),slopeY=(c[2]+d[2]-a[2]-b[2])/(2*(l-j)*dy);
   const light=(-.43*slopeY+.48*slopeX+.65)/Math.hypot(slopeX,slopeY,1);
   const high=(a[2]+b[2]+c[2]+d[2])/(4*range);
   const shade=(light-.65)*44;
   const tones=styled?start.map((v,i)=>v*.22+relief[i]*.78+(v-relief[i])*.52*high+shade*(theme.dark?.27:.43)):
    [139+78*high+shade,169+39*high+shade,132+59*high+shade];
   const color='rgb('+tones.map(v=>Math.round(Math.max(0,Math.min(255,v)))).join(',')+')';
   for(const p of [[a,b,c],[a,c,d]])m.push({a,c,p,color,
    center:[(p[0][0]+p[1][0]+p[2][0])/3,(p[0][1]+p[1][1]+p[2][1])/3]});
  }
  meshes.set(key,m);
  return m;
 }
 function draw(ctx,t,v,scale,pitch,theme){
  if(!(pitch>0))return;
  const step=meshStep(scale), pad=(max-min)*Math.tan(pitch*Math.PI/180)+Math.max(dx,dy)*step;
  const faces=[];
  for(const f of mesh(step,theme)){
   if(f.a[0]>v[2]+pad||f.c[0]<v[0]-pad||f.a[1]>v[3]+pad||f.c[1]<v[1]-pad)continue;
   faces.push([f,t.depth(f.center)]);
  }
  faces.sort((a,b)=>b[1]-a[1]);
  ctx.save();ctx.lineJoin='round';ctx.lineWidth=.45;
  for(const [f] of faces){
   ctx.beginPath();
   f.p.forEach((p,i)=>{const q=t.forward([p[0],p[1]],p[2],false);if(i)ctx.lineTo(...q);else ctx.moveTo(...q);});
   ctx.closePath();ctx.fillStyle=f.color;ctx.strokeStyle=f.color;ctx.fill();ctx.stroke();
  }
  ctx.restore();
 }
 return {height,elevation,surfaceHeight,drapeRing,min,max,bounds:[...grid.bounds],source:grid.source,draw};
}
const demos=[
 ['lubertsy','Люберцы','Город'],
 ['abkhazia','Рица','Горы и озеро'],
 ['zheleznovodsk','Железноводск','Каскадная лестница'],
 ['tiergarten','Берлин · Тиргартен','Сезонные деревья'],
 ['zaryadye','Москва · Зарядье','Отдельные деревья'],
 ['galitsky','Краснодар · парк Галицкого','Деревья и аллеи']
];
const api={create,demos};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Terrain=api;
})(typeof window==='object'?window:globalThis);

