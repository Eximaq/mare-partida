'use strict';
/* Zoom is visual only: all physics, navigation, saves and map units stay unchanged.
   XP/h is a running average over the current hunt session, not a guarantee. */
((root)=>{
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  const minZoom=0.9,maxZoom=1.1,stepsPerUnit=20;
  function normalizeZoom(value){
    const number=Number(value);
    return Number.isFinite(number)?Math.round(clamp(number,minZoom,maxZoom)*stepsPerUnit)/stepsPerUnit:1;
  }
  function createZoom(onChange){
    let value=1;
    return {
      get value(){return value;},
      set(next){
        const target=normalizeZoom(next);
        if(target!==value){value=target;onChange?.(value);}
        return value;
      },
      step(direction){return this.set(value+(direction>0?1:-1)/stepsPerUnit);},
      reset(){return this.set(1);}
    };
  }
  const duration=seconds=>{
    const t=Math.max(0,Math.floor(Number(seconds)||0));
    const hrs=Math.floor(t/3600),mins=Math.floor(t/60)%60,secs=t%60;
    return hrs?String(hrs).padStart(2,'0')+':'+String(mins).padStart(2,'0')+':'+String(secs).padStart(2,'0'):
      String(mins).padStart(2,'0')+':'+String(secs).padStart(2,'0');
  };
  // These are committed reward totals, never the wallet balance. A purchase,
  // sale or trade can change the wallet without changing hunt earnings.
  function syncRewards(session,data){
    const id=data?.character?.id,version=data?.online?.state?.version;
    if(!session||!id||!Number.isSafeInteger(version)||version<0)return;
    const totals=data.online.battle?.rewardTotals,previous=session.onlineRewardCursor;
    if(previous?.id===id&&version<=previous.version)return;
    const read=value=>typeof value==='string'&&/^\d+$/.test(value)?BigInt(value):null;
    const gold=totals?read(totals.gold):0n,xp=totals?read(totals.xp):0n;
    if(gold===null||xp===null)return;
    if(!totals&&previous?.id===id)return;
    if(previous&&previous.id!==id){session.gold=0;session.xp=0;}
    if(previous?.id===id){
      const oldGold=BigInt(previous.gold),oldXp=BigInt(previous.xp);
      // Replacing a battle or resetting its projection rebases the cursor.
      // Do not turn replayed historical rewards into new session earnings.
      if(gold>=oldGold&&xp>=oldXp){
        session.gold=Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Number(session.gold)||0)+Number(gold-oldGold));
        session.xp=Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Number(session.xp)||0)+Number(xp-oldXp));
      }
    }
    session.onlineRewardCursor={id,version,gold:gold.toString(),xp:xp.toString()};
  }
  function stats({scene='lobby',elapsed=0,xp=0,gold=0,levelXP=0,neededXP=1}={}){
    const active=scene==='hunt';
    const seconds=Math.max(0,Number(elapsed)||0),earned=Math.max(0,Number(xp)||0),berry=Math.max(0,Number(gold)||0);
    const rate=active&&seconds>=20?earned/seconds*3600:null;
    return {active,seconds,earned,rate,gold:berry,goldRate:active&&seconds>=20?berry/seconds*3600:null,duration:duration(seconds),
      progress:clamp((Number(levelXP)||0)/Math.max(1,Number(neededXP)||1),0,1)};
  }
  const api={createZoom,normalizeZoom,syncRewards,stats,duration,minZoom,maxZoom};
  root.MareHudTelemetry=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);

