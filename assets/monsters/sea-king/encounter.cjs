/* Pure draft encounter geometry. No registration; no changes to any map or live reward. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.KaizokuSeaKing=factory();
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const tile=64;
  const frameMs=Object.freeze([90,90,95,75,55,45,85,75,70,65,65,85]);
  const impactFrame=6;
  const impactMs=frameMs.slice(0,impactFrame).reduce((a,b)=>a+b,0);
  const durationMs=frameMs.reduce((a,b)=>a+b,0);
  function tileAt(anchor,point){
    return {x:Math.round((point.x-anchor.x)/tile),y:Math.round((point.y-anchor.y)/tile)};
  }
  function plan(anchor,target,isClear=()=>true){
    if(![anchor?.x,anchor?.y,target?.x,target?.y].every(Number.isFinite))return null;
    const cell=Object.freeze(tileAt(anchor,target)), ax=Math.abs(cell.x);
    if(ax<2||ax>6||Math.abs(cell.y)>2||ax*ax+cell.y*cell.y>39)return null;
    const origin=Object.freeze({x:anchor.x,y:anchor.y});
    const point=Object.freeze({x:origin.x+cell.x*tile,y:origin.y+cell.y*tile});
    if(!isClear(origin,point))return null;
    const lane=cell.y<0?'high':cell.y>0?'low':'level';
    const band=ax<=3?'near':ax<=4?'mid':'far';
    return Object.freeze({origin,cell,point,facing:cell.x<0?'west':'east',clip:lane+'-'+band,impactMs,durationMs});
  }
  function frameAt(elapsed){
    let t=Math.max(0,elapsed);
    for(let i=0;i<frameMs.length;i++){
      if(t<frameMs[i])return i;
      t-=frameMs[i];
    }
    return null;
  }
  function crossesImpact(prev,now){
    return Number.isFinite(prev)&&Number.isFinite(now)&&prev<impactMs&&now>=impactMs;
  }
  function hits(attack,point){
    if(!attack||![point?.x,point?.y].every(Number.isFinite))return false;
    const p=tileAt(attack.origin,point);
    return p.x===attack.cell.x&&p.y===attack.cell.y;
  }
  return Object.freeze({plan,frameAt,crossesImpact,hits,tile,impactFrame,impactMs,durationMs});
});
