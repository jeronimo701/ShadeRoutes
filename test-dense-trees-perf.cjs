'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const real=require('./assets/engine');
const app=fs.readFileSync('assets/app.js','utf8');
const part=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)+from.length));
const demos=['tiergarten','zaryadye'].map(name=>{
 const raw=JSON.parse(fs.readFileSync('assets/'+name+'.json'));
 return [name,raw,real.data(raw,raw.shadeBounds)];
});
let treeCasts=0;
const E={...real,treeVisualShadowRings(...args){treeCasts++;return real.treeVisualShadowRings(...args);}};
const sums={};
const ctx=new Proxy({}, {get:(o,k)=>o[k]??((...a)=>{sums[k]=(sums[k]||0)+1;})});
const nodes={day:{value:'2027-06-21'}};
const $=id=>nodes[id];
let timer=null,draws=0,resizes=[];
const deg=Math.PI/180,state={x:0,y:0,w:430,h:740,p:48,b:13,k:2,screen:2,map:null};
const env={E,ctx,$,state,deg,show:(b,v)=>b[2]>=v[0]&&b[0]<=v[2]&&b[3]>=v[1]&&b[1]<=v[3],
 clearTimeout(){timer=null;},setTimeout(f){timer=f;return 9;},drawSoon(){draws++;},resizeBacking(f=false){resizes.push(f);draws++;},
 mapLightActive(){return false;},time(){return Date.UTC(2027,5,21,9);}};
vm.createContext(env);
vm.runInContext("let glAdapter=null,fastUntil=null;\n"+part('function transform(','let glAdapter=')+
 part('let shadowMemo=','function routeStroke(')+part('function detail()','\n')+'\n'+part('function canvasInteraction()','const mapResizeObserver='),env);
const run=code=>vm.runInContext(code,env);
const counter=()=>{for(const c in sums)delete sums[c];};
const expectSame=(shapes,a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),shapes);
const output=[];
for(const [name,raw,map] of demos){
 state.map=map;
 if(raw.shadeHome)[state.x,state.y]=map.proj.to(...raw.shadeHome);
 else [state.x,state.y]=map.trees[Math.floor(map.trees.length/2)].p;
 const rows=[];
 for(const layer of ['canvas','gl-projection-interface']){
  for(const season of ['summer','winter']){
   nodes.day.value=season==='summer'?'2027-06-21':'2027-01-15';
   let projections=0;
   const native=run('transform(false)');
   let t=native;
   if(layer!=='canvas'){
    // Simulates GL's camera/terrain projection handoff, not mobile or GPU timings.
    env.adapter={ready:true,project(p,z){const [x,y]=native.forward(p,z);
      const scale=Math.max(.84,Math.min(1.25,1+(y-state.h/2)/2500));return [state.w/2+(x-state.w/2)*scale,y];}};
    run('glAdapter=adapter');
    t=run('transform(true)');
   }else run('glAdapter=null');
   const rawForward=t.forward;
   t.forward=(...args)=>{projections++;return rawForward(...args);};
   env.map=map;env.t=t;env.v=[state.x-280,state.y-280,state.x+280,state.y+280];
   function sample(fast){counter();projections=0;run(fast?'fastUntil=1':'fastUntil=null');run('drawTrees(map,t,v)');
    return {projection:projections,paint:(sums.fill||0)+(sums.stroke||0),facets:sums.closePath||0};}
   const baseline=sample(false), moving=sample(true), settled=sample(false);
   assert.deepEqual(settled,baseline);
   assert.ok(moving.paint<baseline.paint*.72,name+' '+layer+' '+season+': '+JSON.stringify({baseline,moving}));
   rows.push({layer,season,baseline,moving});
  }
 }
 // Compare the same exact contour sequences against an all-region baseline at low and high sun.
 // Zoomed-in viewport, terrain shadow could begin well outside it.
 const count=[];
 for(const season of ['summer','winter']){
  for(const sol of [{alt:Math.PI/180*3.1,az:Math.PI*1.63},{alt:Math.PI/180*34,az:Math.PI*.86}]){
   const memo={map,trees:true,season,sol,treeRings:new WeakMap(),castX:-260*Math.sin(sol.az),castY:-260*Math.cos(sol.az)};
   env.memo=memo;env.v=[state.x-110,state.y-135,state.x+110,state.y+135];treeCasts=0;
   const found=run('visibleTreeShadows(memo,v)');const culled=treeCasts;
   assert.ok(culled<map.trees.length,name+' treeCasts '+culled+' of '+map.trees.length);
   run('visibleTreeShadows(memo,v)');assert.equal(treeCasts,culled,'same contours are reused across camera frames');
   const bounds=env.v;
   const expected={crowns:[],bare:[]};
   for(const tr of map.trees)for(const pts of real.treeVisualShadowRings(sol,tr,map.relief,season)){
    const box=real.ringBox(pts);
    if(env.show(box,bounds))expected[season==='winter'&&!tr.ever?'bare':'crowns'].push({pts,box});
   }
   expectSame('rendered silhouette must be exactly unchanged',found,expected);
   const full=run('visibleTreeShadows(memo,v,true)');assert.equal(treeCasts,map.trees.length);
   assert.equal(run('visibleTreeShadows(memo,v,true)'),full);
   count.push({season,elevation:Math.round(sol.alt/deg),previous:map.trees.length,culled,visible:found.crowns.length+found.bare.length});
  }
 }
 output.push({name,trees:map.trees.length,rows,shadowCasts:count});
}
const synthetic={trees:[{p:[-245,0],r:5,h:35,ever:false},{p:[270,400],r:6,h:18,ever:false}],relief:{
 elevation(x){return x*.001;}
}};
const horizon={alt:3.1*deg,az:Math.PI*1.5};
env.memo={map:synthetic,trees:true,season:'summer',sol:horizon,treeRings:new WeakMap(),castX:-260*Math.sin(horizon.az),castY:-260*Math.cos(horizon.az)};
env.v=[-40,-38,55,42];
const long=run('visibleTreeShadows(memo,v)');
assert.equal(long.crowns.length,1,'an uphill long shadow from well outside the viewport remains visible');
resizes=[];draws=0;run('fastUntil=null;glAdapter=null;canvasInteraction()');
assert.deepEqual(resizes,[true]);assert.ok(timer);timer();
assert.deepEqual(resizes,[true,false]);assert.equal(run('fastUntil'),null);
env.adapter={ready:true};resizes=[];draws=0;run('glAdapter=adapter;canvasInteraction()');
assert.equal(draws,0);assert.ok(timer);timer();
assert.equal(draws,1);assert.deepEqual(resizes,[]);assert.equal(run('fastUntil'),null);
console.log(JSON.stringify(output,null,2));
console.log('PASS: exact contour equivalence; offscreen low-sun terrain shadow; layer painting and idle restore');

