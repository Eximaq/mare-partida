'use strict';
/* Presentation adapter only. The shared atlas renderer owns image decoding and
   memory; the existing combat controller owns position, release and damage. */
((root)=>{
 const finite=Number.isFinite;
 function createAdapter({renderer=root.MareSkillRemake,data=root.MareWeaponProjectileData}={}){
  if(data?.version===1)renderer?.registerManifest(data);
  const styles=data?.styles||{};
  function definition(projectile){
   const value=styles[projectile?.weaponStyle];
   return value&&value.kind===projectile.kind&&!root.MareCombatVfx?.data?.effects[projectile.kind]?.fixedPalette?value:null;
  }
  function status(style){
   const binding='weapon:'+style;
   if(!styles[style]||!renderer?.has(binding))return 'missing';
   return renderer.ready(binding)?'ready':renderer.shouldFallback(binding)?'fallback':'pending';
  }
  function preload(values=[]){
   const bindings=[...new Set(values)].filter(style=>styles[style]).map(style=>'weapon:'+style).filter(binding=>renderer?.has(binding));
   return renderer?renderer.preload(bindings):Promise.resolve([]);
  }
  function draw(ctx,p,options={}){
   const value=definition(p),binding='weapon:'+p?.weaponStyle;
   if(!value||!ctx||!renderer?.has(binding)||!['flight','waiting'].includes(p.phase)||![p.x,p.y].every(finite))return false;
   const elapsedMs=finite(p.age)?Math.max(0,p.age*1000):finite(p.elapsed)?Math.max(0,p.elapsed):0;
   const pose={x:p.x,y:p.y,width:value.width,height:value.height,elapsedMs,mode:'loop',angle:finite(p.angle)?p.angle:0};
   if(value.mode==='beam'){
    const origin=options.origin||p.origin;if(!origin||![origin.x,origin.y].every(finite))return false;
    const dx=p.x-origin.x,dy=p.y-origin.y,distance=Math.hypot(dx,dy);
    if(distance===0)return true;
    // The authored beam is anchored at its left edge. Stretch only along the
    // confirmed origin-to-target segment; never create another projectile.
    Object.assign(pose,{x:origin.x,y:origin.y,width:distance,height:value.height,angle:Math.atan2(dy,dx),fit:'stretch'});
   }
   return renderer.draw(ctx,binding,pose);
  }
  return Object.freeze({draw,preload,status});
 }
 const api=Object.freeze({createAdapter,...createAdapter()});
 root.MareWeaponProjectileArt=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
