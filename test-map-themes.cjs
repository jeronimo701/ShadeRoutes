'use strict';
const assert=require('node:assert/strict'), Themes=require('./assets/map-themes'), Style=require('./assets/map-style'), Terrain=require('./assets/terrain'), E=require('./assets/engine');
assert.equal(Themes.current().id,'baseline');
assert.deepEqual(Themes.list.map(t=>t.id),['baseline','dark','unirs','touring','botw','totk','vice','gtav','gtavi']);
assert.equal(Themes.get('unirs').bg,'#f1eae4');
assert.deepEqual(Themes.list.filter(({id})=>Themes.get(id).contours).map(x=>x.id),['touring','botw','totk']);
assert.ok(Object.isFrozen(Themes.get('gtav')));
assert.equal(Themes.set('random').id,'baseline');
const demo=require('./assets/zheleznovodsk.json');
const map=E.data(demo,demo.shadeBounds), c=Themes.contoursFor(demo.shadeTerrain,map.proj);
assert.ok(c.major.length>50&&c.minor.length>50);
assert.equal(c,Themes.contoursFor(demo.shadeTerrain,map.proj));
const mock={bounds:[0,0,2,2],rows:3,cols:3,values:[0,0,0,30,30,30,60,60,60]};
const mockContours=Themes.contoursFor(mock,{to:(lat,lon)=>[lon,lat]});
for(const [[x,y],[a,b]] of [...mockContours.major,...mockContours.minor]){
 assert.equal(y,b);assert.ok(Math.abs(y*2-Math.round(y*2))<1e-6);assert.ok(x>=0&&a>=0);
}
assert.ok(mockContours.major.some(([[x,y]])=>y===1));
assert.equal(Themes.contoursFor({...mock,rows:32768},map.proj),null);
for(const {id} of Themes.list){
 const theme=Themes.get(id);
 const road=Style.road({highway:'secondary'},theme), trail=Style.road({highway:'path'},theme);
 const building=Style.building({building:'house'},'tag',30,theme);
 if(id==='baseline'){
  assert.equal(road,Style.road({highway:'secondary'}));
  assert.equal(trail,Style.road({highway:'path'}));
  assert.equal(building,Style.building({building:'house'},'tag',30));
  assert.equal(Style.land({water:true},theme),'#acd6e2');
 }else{
  assert.equal(road.fill,theme.main);assert.equal(road.casing,theme.casing);
  assert.equal(trail.fill,theme.track);assert.equal(trail.solid,false);
  assert.equal(Style.land({water:true},theme),theme.water);
  assert.equal(Style.land({woodland:true},theme),theme.wood);
  assert.equal(Style.waterway({waterway:'river'},theme).fill,theme.water);
  assert.equal(building.outline,theme.edge);
 }
}
const r=Terrain.create(demo.shadeTerrain,map.proj), calls=[];
const ctx=new Proxy({}, {get:(o,k)=>o[k]??((...args)=>{if(k==='fill')calls.push(o.fillStyle);})});
function colors(t){
 calls.length=0;r.draw(ctx,{forward:p=>p,depth:()=>0},map.bounds,.25,50,t);return calls.slice();
}
const saved=colors();
assert.deepEqual(colors(Themes.get('baseline')),saved);
assert.notDeepEqual(colors(Themes.get('botw')),saved);
assert.deepEqual(colors(),saved);
const dm=Themes.get('dark');
assert.ok(dm.deepDark&&dm.dark);
assert.ok(!Themes.get('gtav').deepDark);
const luma=c=>c.match(/[\da-f]{2}/gi).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((l,v,i)=>l+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=luma(a),y=luma(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const atNight=hex=>Themes.blend(hex,'#080f1f',.24);
for(const foreground of [dm.text,dm.accent])assert.ok(contrast(foreground,dm.halo)>=7);
for(const foreground of [dm.route,'#55d4a2','#ffb261'])assert.ok(contrast(foreground,dm.routeHalo)>=7);
for(const r of [dm.main,dm.street,dm.service,dm.track,dm.steps,dm.cycle]){
 assert.ok(contrast(r,dm.bg)>=3);
 assert.ok(contrast(atNight(r),atNight(dm.bg))>=2.75);
}
console.log('9 map styles, legacy baseline, world-projected DEM contours and themed terrain paints passed');

