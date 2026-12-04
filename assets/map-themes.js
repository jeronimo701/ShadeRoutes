'use strict';
/* Map palettes; the baseline object does not override legacy renderer values. */
(function(root){
const styles=[
['baseline','ShadeRoutes · близко к текущей','Тёплый атлас, ровные парки и естественные цвета','f0eee3,d1d9c5,c0dcb1,accaa6,dbe7c8,acd6e2,7ab3c2,ddcaba,b29c89,fffae8,dccaad,fffef6,d6d0bf,eeeae0,a6a689,a58b79,639e96,96a28d,2e4138,f0eee3,265da9,fff9ed,2a6182'],
['dark','Тёмная карта','Контрастная тёмная палитра карты','131d29,263445,243c3a,1b322e,2b3d36,17334a,6497b0,536579,8398ad,b9c9dc,476680,8299b5,3b536b,6f859f,92a989,cfad8f,79bda7,4d6174,f4f7fb,141b28,86ccff,0d1722,a9dcff'],
['unirs','UniRS · по мотивам','Тёплый фон UniRS, тонкая городская сетка и голубая вода','f1eae4,d8ccbe,d6e6bf,b7ceaa,dce9be,a0cbf0,6caae0,e4c9be,b3968b,fff4c3,d5a76c,fffdf9,d2c4b4,f6ede1,b89378,b58176,4c9caa,b69f89,574336,f8f0e9,6644a1,fff6df,715076'],
['touring','OsmAnd Touring · по мотивам','Контрастные тропы, лестницы и велодорожки выделены по типу','f5ebdc,e0d5bf,d5edab,a4c789,e1f1c0,99d6e7,437c9e,e2cbc0,b69d82,ffce65,a26730,fff6d9,c1a079,fff3ce,85523b,ad3938,3069a1,9f9078,3a3828,fff4dc,7c348f,fffdf0,62402c'],
['botw','Breath of the Wild · по мотивам','Сепия и тонкие горизонтали на тёмном планшете','142538,223644,37424b,303b43,4e4e41,203e58,5d9fbe,575143,8e7451,d7b986,5f5947,a78f68,62523c,82806c,9b8968,b4a383,62a1bf,aa926e,f2d7a4,152638,55c8ff,142439,66cfff'],
['totk','Tears of the Kingdom · по мотивам','Мятные отметки и контуры высот на глубоком зелёном','142c2b,283f38,2f4844,203c35,3b5450,1d4850,53a59d,40574d,637d6a,acba9d,546d59,869988,425a4e,637d6a,8aad95,acd2b5,72e6c1,6ca68e,cbf5d4,182f2d,81f4c8,143733,9cf9d7'],
['vice','GTA Vice City · по мотивам','Ретро-план, бирюзовое озеро и розовый маршрут','f4e9cb,e8cabc,dfdfad,c8d5a9,e8e5b6,40b5bc,1c788c,e1b6a9,b77a83,fff9df,bd7987,fff1d8,d6a2a4,ffdeda,b0758b,c55592,00a8af,bc9eab,5c304f,faead1,d61c80,fff5dc,e13c95'],
['gtav','GTA V · по мотивам','Монохром; по белым дорогам сразу видна иерархия','293038,444b51,40494d,363e41,474e51,151e25,627984,55585a,353b3f,f5f5f3,515c63,c9ced0,5e696f,9ba4a8,858d90,959da0,bcc9ce,687177,f3f4f4,252d33,d7b4ff,252d33,f2f5f6'],
['gtavi','GTA VI · по мотивам','Тропические бирюзовые воды, зелень и коралл','e2f4ec,bfded0,c4e7cd,a8d8ca,ceedd5,38bac4,228992,eabdb6,ca8f90,fff8e4,c78987,fffdf5,9ec3b6,d7eae3,648f87,e78a84,239fa3,7dada2,164e50,ebfaf1,dc514a,fff6e6,dd645c']
];
const names='bg relief park wood grass water shore bld edge main casing street edge2 service track steps cycle contour text halo route routeHalo accent'.split(' ');
const byId=new Map(styles.map(([id,name,description,colors])=>{
 const palette=Object.fromEntries(colors.split(',').map((c,i)=>[names[i],'#'+c]));
 const label=id==='baseline'?'Текущий стиль':name.split(' · ')[0];
 const contours=['touring','botw','totk'].includes(id);
 return [id,Object.freeze({id,label,description,contours,dark:['dark','botw','totk','gtav'].includes(id), deepDark:id==='dark',...palette,
  trailDash:Object.freeze(id==='touring'?[4,3]:[2.5,3]),
  stepsDash:Object.freeze(id==='touring'?[1,2.6]:[1,2.2])
 })];
}));
const list=Object.freeze([...byId.values()].map(({id,label})=>Object.freeze({id,label})));
const clean=id=>byId.has(id)?id:'baseline';
const get=id=>byId.get(clean(id));
let selected='baseline';
function set(id){selected=clean(id);return get(selected);}
const current=()=>get(selected);
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const blend=(a,b,x)=>{
 const B=rgb(b);return '#'+rgb(a).map((v,i)=>Math.round(v+(B[i]-v)*Math.max(0,Math.min(1,x))).toString(16).padStart(2,'0')).join('');
};
const caches=new WeakMap();
function contoursFor(grid,projection){
 if(!grid||!projection||!Array.isArray(grid.bounds)||grid.bounds.length!==4||!grid.bounds.every(Number.isFinite))return null;
 let memo=caches.get(grid);
 if(memo?.has(projection))return memo.get(projection);
 const {rows,cols,values}=grid,[s,w,n,e]=grid.bounds;
 if(!Array.isArray(values)||!Number.isInteger(rows)||!Number.isInteger(cols)||rows<2||cols<2||rows>192||cols>192||values.length!==rows*cols)return null;
 let lo=Infinity,hi=-Infinity;
 for(const a of values){if(!Number.isFinite(a))return null;lo=Math.min(lo,a);hi=Math.max(hi,a);}
 const origin=projection.to(s,w),end=projection.to(n,e);
 const dx=(end[0]-origin[0])/(cols-1),dy=(end[1]-origin[1])/(rows-1);
 if(!(dx>0&&dy>0))return null;
 let step=[15,30,60,120,240,480].find(x=>(hi-lo)/x<=40)||960;
 // Bound work and allocations for very dense or noisy imported elevation grids. Most bundled areas use native samples.
 const stride=Math.max(1,Math.ceil(Math.max(rows-1,cols-1)/60));
 let totalVariation=0,nonFlat=0;
 function visit(fn){
  for(let j=0;j<rows-1;j+=stride)for(let i=0;i<cols-1;i+=stride){
   const k=Math.min(i+stride,cols-1),l=Math.min(j+stride,rows-1);
   fn(i,j,k,l,values[j*cols+i],values[j*cols+k],values[l*cols+k],values[l*cols+i]);
  }
 }
 visit((i,j,k,l,a,b,c,d)=>{const range=Math.max(a,b,c,d)-Math.min(a,b,c,d);if(range){totalVariation+=range;nonFlat++;}});
 while(2*(nonFlat+totalVariation/step)>38000)step*=2;
 const minor=[],major=[];
 function triangle(p,q,r,a,b,c){
  const min=Math.min(a,b,c),max=Math.max(a,b,c);
  for(let level=Math.ceil(min/step)*step;level<max;level+=step){
   const x=[];
   function cross(A,B,u,v){
    if((u>level)===(v>level))return;
    const f=(level-u)/(v-u);
    x.push([A[0]+(B[0]-A[0])*f,A[1]+(B[1]-A[1])*f]);
   }
   cross(p,q,a,b);cross(q,r,b,c);cross(r,p,c,a);
   if(x.length===2&&(x[0][0]!==x[1][0]||x[0][1]!==x[1][1]))(level%(step*2)===0?major:minor).push(x);
  }
 }
 visit((i,j,k,l,a,b,c,d)=>{
  const x=origin[0]+i*dx,y=origin[1]+j*dy,X=origin[0]+k*dx,Y=origin[1]+l*dy;
  const p=[x,y],q=[X,y],r=[X,Y],t=[x,Y];
  triangle(p,q,r,a,b,c);triangle(p,r,t,a,c,d);
 });
 const out={major,minor,step};
 if(!memo){memo=new WeakMap();caches.set(grid,memo);}memo.set(projection,out);
 return out;
}
const api=Object.freeze({list,clean,get,set,current,blend,contoursFor});
if(typeof module==='object'&&module.exports)module.exports=api;else root.ShadeMapThemes=api;
})(typeof window==='object'?window:globalThis);
