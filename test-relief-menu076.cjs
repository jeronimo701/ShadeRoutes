'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const Engine=require('./assets/engine');
const Terrain=require('./assets/terrain');
const GLTerrain=require('./gl-assets/gl-terrain');
const demo=id=>JSON.parse(fs.readFileSync('assets/'+id+'.json','utf8'));
const expected=['lubertsy','abkhazia','zheleznovodsk','tiergarten','zaryadye','galitsky'];
assert.deepEqual(Terrain.demos.map(d=>d[0]),expected);
for(const id of expected)assert.ok(demo(id).elements.length);
const z=demo('zheleznovodsk');
const stairs=z.elements.filter(e=>e.tags?.highway==='steps'&&/каскадная лестница/i.test(e.tags.name||''));
assert.ok(stairs.length>=3&&stairs.every(w=>w.geometry.length>=2));
assert.equal(z.shadeTerrain.sourceTile,'N44E043');
const map=Engine.data(z,z.shadeBounds);
const canvas=Terrain.create(z.shadeTerrain,map.proj),gl=GLTerrain.sampler(z.shadeTerrain);
assert.ok(canvas.max-canvas.min>=250);
const h=canvas.elevation(...map.proj.to(...z.shadeHome));
assert.ok(h>=550&&h<=650);
assert.ok(Math.abs(h-gl.elevation(...z.shadeHome))<.01);
assert.ok(map.roads.some(r=>r.t?.highway==='steps'&&/каскадная лестница/i.test(r.t.name||'')));
const html=fs.readFileSync('assets/index.html','utf8');
assert.equal((html.match(/id="relief-demos"/g)||[]).length,1);
assert.match(html,/aria-controls="relief-demos" aria-expanded="false" hidden/);
assert.match(html,/<section class="about-neighbors"><div id="offline-demos">[^]*?id="relief-quick"[^]*?\u0414\u0435\u043c\u043e-\u043c\u0435\u0441\u0442\u0430[^]*?<details id="about">/u);
assert.ok(html.indexOf('id="relief-quick"')>html.indexOf('</header>'));
const activity=fs.readFileSync('src/app/shaderoutes/MainActivity.java','utf8');
assert.ok(activity.includes('case "/zheleznovodsk.json"'));
const worker=fs.readFileSync('assets/map-worker.js','utf8');
assert.ok(worker.includes('shadeHome:raw.shadeHome'));
assert.ok(worker.includes('shadeStartScale:raw.shadeStartScale'));
const js=fs.readFileSync('assets/app.js','utf8');
const start=js.indexOf('const reliefList='),end=js.indexOf("$('area-close').onclick",start);
assert.ok(start>=0&&end>start);
class Element{
 constructor(){this.children=[];this.hidden=true;this.attributes={};this.focusCount=0;}
 setAttribute(k,v){this.attributes[k]=v;}
 append(e){this.children.push(e);}
 contains(e){return this===e||this.children.some(x=>x.contains(e));}
 querySelector(){return this.children[0];}
 focus(){this.focusCount++;}
}
const elements=Object.fromEntries(['relief-quick','relief-demos'].map(k=>[k,new Element()]));
const quick=elements['relief-quick'],popup=elements['relief-demos'],calls=[],signals={},closed=[];
const host={window:{Terrain},$:(id)=>elements[id],document:{createElement:()=>new Element(),addEventListener:(k,v)=>signals[k]=v},
 selectingArea:false,chooseArea:x=>closed.push(x),loadMap:(...a)=>calls.push(a)};
vm.runInNewContext(js.slice(start,end),host);
assert.equal(quick.hidden,false);assert.equal(popup.hidden,true);assert.equal(popup.children.length,expected.length);
for(let i=0;i<expected.length;i++){
 quick.onclick();assert.equal(popup.hidden,false);assert.equal(quick.attributes['aria-expanded'],'true');
 assert.equal(popup.children[0].focusCount,i+1);
 popup.children[i].onclick();assert.equal(popup.hidden,true);
 assert.deepEqual(calls.at(-1),[false,false,expected[i]]);
}
quick.onclick();signals.pointerdown({target:popup.children[0]});assert.equal(popup.hidden,false);
signals.pointerdown({target:new Element()});assert.equal(popup.hidden,true);
quick.onclick();let prevented=false;signals.keydown({key:'Escape',preventDefault(){prevented=true;}});
assert.equal(prevented,true);assert.equal(popup.hidden,true);assert.equal(quick.attributes['aria-expanded'],'false');
host.selectingArea=true;quick.onclick();popup.children[2].onclick();assert.deepEqual(closed,[false]);
console.log('Offline demos: compact demo picker, real OSM stairs and USGS DEM shared by Canvas and GL, focus and dismissal verified.');

