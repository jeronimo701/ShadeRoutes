(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.ShadeEvaEgg=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function create(lines,random=Math.random){
  const choices=Array.from(new Set(lines));
  let taps=0,bag=[],last=null;
  function refill(){
   bag=choices.slice();
   for(let i=bag.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [bag[i],bag[j]]=[bag[j],bag[i]];
   }
   const end=bag.length-1;
   if(end>0&&bag[end]===last){
    const j=Math.floor(random()*end);
    [bag[end],bag[j]]=[bag[j],bag[end]];
   }
  }
  function resetTaps(){taps=0;}
  function tap(){
   if(++taps<3)return null;
   resetTaps();
   if(!bag.length)refill();
   if(!bag.length)return null;
   last=bag.pop();
   return last;
  }
  return Object.freeze({tap,resetTaps});
 }
 return Object.freeze({create});
});

