'use strict';
(function(root){
  const RAD=Math.PI/180, strengthKey='shade-light-strength081', modeKey='shade-light-mode081';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const smooth=(a,b,x)=>{const q=clamp((x-a)/(b-a),0,1);return q*q*(3-2*q);};
  const strength=n=>typeof n==='number'&&Number.isFinite(n)?clamp(Math.round(n),0,100):100;
  const mode=x=>x==='off'?'off':'auto';
  function restore(storage){
    try{
      const v=storage?.getItem(strengthKey);
      return {mode:mode(storage?.getItem(modeKey)),strength:strength(v===null||v===undefined?100:Number(v))};
    }catch{return {mode:'auto',strength:100};}
  }
  function save(storage,pref){
    try{storage?.setItem(modeKey,mode(pref.mode));storage?.setItem(strengthKey,String(strength(pref.strength)));}catch{}
  }
  function sample(solar,bearing,pref,darkMap=false){
    if(!solar||!Number.isFinite(solar.alt)||!Number.isFinite(solar.az))return null;
    const f=mode(pref?.mode)==='off'?0:strength(pref?.strength)/100;
    if(f<=0)return null;
    const alt=solar.alt/RAD,az=((solar.az/RAD%360)+360)%360;
    const morning=az<180;
    const night=smooth(2,-14,alt);
    const warm=smooth(-7,2,alt)*(1-smooth(9,19,alt));
    const mist=(1-smooth(1,17,alt))*(1-night);
    const a=(az+(Number.isFinite(bearing)?bearing:0))*RAD;
    const phase=alt<=-12?'night':alt<0?(morning?'predawn':'twilight'):alt<16?(morning?'dawn':'dusk'):'day';
    // The chosen dark palette already has low luminance. Keep the solar cycle, not a second full darkness filter.
    return {phase,darkMap,night:f*night*(darkMap?.24:.80),
      warm:f*warm*(darkMap?(morning?.11:.17):(morning?.23:.34)),
      mist:f*mist*(darkMap?(morning?.09:.05):(morning?.17:.08)),dx:Math.sin(a),dy:-Math.cos(a),morning};
  }
  function rgba(c,a){return 'rgba('+c+','+clamp(a,0,1).toFixed(4)+')';}
  function paint(ctx,w,h,light){
    if(!light||w<=0||h<=0||!(light.night||light.warm||light.mist))return false;
    ctx.save();
    if(light.night>.0001){
      ctx.fillStyle=rgba(light.darkMap?'8,15,31':'17,31,53',light.night);
      ctx.fillRect(0,0,w,h);
    }
    if(light.warm>.0001||light.mist>.0001){
      const span=(Math.abs(light.dx)*w+Math.abs(light.dy)*h)/2;
      const g=ctx.createLinearGradient(w/2-light.dx*span,h/2-light.dy*span,w/2+light.dx*span,h/2+light.dy*span);
      const warm=light.morning?'255,196,159':'255,174,93';
      g.addColorStop(0,rgba('115,156,196',light.mist));
      g.addColorStop(.55,rgba(warm,light.warm*.37));
      g.addColorStop(1,rgba(warm,light.warm));
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    }
    ctx.restore();return true;
  }
  const api=Object.freeze({sample,paint,restore,save,mode,strength});
  if(typeof module==='object'&&module.exports)module.exports=api;else root.ShadeMapLight=api;
})(typeof globalThis==='object'?globalThis:this);

