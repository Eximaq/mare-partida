/* Small neutral-world idle poses. Render transforms only; combat owns all actors. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  const animals=new Set(['cocox','bananawani','crab']);
  const heavy=new Set(['buchi','pearl','kuroobi','satori','urouge','jozu','oars','little-oars-jr','pacifista']);
  const soldiers=new Set(['marinheiro','helmeppo','onigumo']);
  const controlTimes=['rankAStunUntil','petrifiedUntil','rankSFreezeUntil','rankSPullUntil',
    'ryuStunUntil','bisonStunUntil','doruRootUntil','betaRootUntil','rootUntil'];
  function hash(value){let h=2166136261;for(const ch of String(value))h=Math.imul(h^ch.charCodeAt(0),16777619);return(h>>>0)/4294967296;}

  function neutral(m,seconds,options){
    const e=options.environment;
    if(!m||m.source!=='world'||m.alive!==true||!(m.hp>0)||m.boss||m.type==='boss'||
      !Number.isFinite(m.x)||!Number.isFinite(m.y)||!Number.isFinite(seconds))return false;
    if(options.reduced||options.blocked||root.document?.hidden||e?.paused||e?.hidden||e?.reduced||e?.combat||e?.density===0)return false;
    if(m.engaged||m.returning||m.moving>0||m.walking>0||m.telegraph||m.attackAnim>0||m.hit>0||m.dungeonAttack)return false;
    if(m.isUntargetable||m.isInvulnerable||m.isFrozen||m.isStunned||m.isRooted||m.isImmobilized||
      m.talentControl?.remaining>0||m.empRemaining>0)return false;
    for(const key of controlTimes)if(m[key]>seconds)return false;
    if(m.hanaStunFrom<=seconds&&m.hanaStunUntil>seconds)return false;
    if(m.stunUntil>Date.now()||m.frozenUntil>Date.now())return false;
    // Hurt is stored by actor identity, not as a copied property on the model.
    const hurt=root.MareSpriteCombatV2?.hurtProgress;
    return typeof hurt!=='function'||hurt(m,seconds)===null;
  }

  function create(){
    const phases=new WeakMap();
    function draw(ctx,monster,seconds,drawOriginal,options={}){
      ctx.save();
      try{
        if(neutral(monster,seconds,options)){
          let phase=phases.get(monster);
          if(phase===undefined){phase=hash(monster.spawnId??monster.id??monster.type)*TAU;phases.set(monster,phase);}
          const e=options.environment,t=Number.isFinite(e?.time)?e.time:seconds;
          let height=1,shear=0;
          if(animals.has(monster.type)){
            const dip=Math.max(0,Math.sin(t*.58+phase*1.3));
            height+=Math.sin(t*1.8+phase)*.004-dip*dip*dip*dip*.006;
            shear=Math.sin(t*.72+phase)*.002;
          }else if(heavy.has(monster.type)){
            height+=Math.sin(t*.95+phase)*.0025;
            shear=Math.sin(t*.67+phase)*.006;
          }else if(soldiers.has(monster.type)){
            let attention=0;const hero=options.hero;
            if(Number.isFinite(hero?.x)&&Number.isFinite(hero?.y)&&Math.hypot(hero.x-monster.x,hero.y-monster.y)<180)
              attention=Math.max(-1,Math.min(1,(hero.x-monster.x)/180))*.0015;
            height+=Math.sin(t*1.55+phase)*.0018;
            shear=Math.sin(t*.44+phase)*.0035+attention;
          }else{
            height+=Math.sin(t*1.35+phase)*.0035;
            shear=Math.sin(t*.61+phase)*.0015;
          }
          // A fixed world-space foot anchor keeps targeting, sorting and collision
          // untouched. Do not add a second shadow or change native sprite clocks.
          ctx.translate(monster.x,monster.y);
          ctx.transform(1,0,shear,height,0,0);
          ctx.translate(-monster.x,-monster.y);
        }
        return drawOriginal(monster);
      }finally{ctx.restore();}
    }
    return {draw};
  }
  const api={create};root.MareWorldActorExpression=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
