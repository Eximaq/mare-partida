/* Weekly attendance rules shared by the HUD and the authoritative server. */
(function(root){
  'use strict';
  const dayMs=86400000,offsetMs=3*3600000,requiredSeconds=10800,maxGapMs=120000;
  const rewards=Object.freeze([
    {day:1,itemId:'laugh-tale-star',bound:true,label:'Estrela de Laugh Tale'},
    {day:2,itemId:'kairoseki-anchor',bound:true,label:'Âncora de Kairoseki'},
    {day:3,itemId:'berry-box-small',bound:false,label:'Caixa de Berry · 1.000–25.000'},
    {day:4,itemId:'berry-box-large',bound:false,label:'Caixa de Berry · 2.000–35.000'},
    {day:5,itemId:'daily-equipment-box',bound:false,label:'Caixa de equipamento · até Raro'},
    {day:6,itemId:'daily-equipment-box',bound:false,label:'Caixa de equipamento · até Raro'},
    {day:7,itemId:'daily-epic-equipment-box',bound:false,label:'Caixa de equipamento Épico'},
  ].map(Object.freeze));
  const dateKey=ms=>new Date(ms-offsetMs).toISOString().slice(0,10);
  function calendar(now){
    if(!Number.isSafeInteger(now)||now<0)throw new RangeError('Relógio inválido');
    const start=Math.floor((now-offsetMs)/dayMs)*dayMs+offsetMs;
    const day=(new Date(start-offsetMs).getUTCDay()+6)%7+1,week=start-(day-1)*dayMs;
    return {day,dayKey:dateKey(start),weekStart:dateKey(week),nextResetAt:start+dayMs,weekEndsAt:week+7*dayMs};
  }
  function snapshot(now,rows=[]){
    const cycle=calendar(now),today=rows.find(row=>row.dayKey===cycle.dayKey);
    const playedSeconds=Math.floor(Math.max(0,Math.min(requiredSeconds*1000,Number(today?.playedMs)||0))/1000);
    const claimedDays=[];
    for(let day=1;day<=7;day++){
      const key=dateKey(cycle.weekEndsAt-(8-day)*dayMs);
      if(rows.some(row=>row.dayKey===key&&row.claimed))claimedDays.push(day);
    }
    return {rulesetId:'weekly-login-v1',serverNow:now,...cycle,playedSeconds,requiredSeconds,claimedDays,
      canClaim:playedSeconds>=requiredSeconds&&!claimedDays.includes(cycle.day)};
  }
  // Only an authenticated, consecutive server heartbeat may call this helper.
  // Long gaps and controller changes intentionally establish a new baseline.
  function creditInterval(previous,next){
    if(!previous||previous.epoch!==next.epoch||!Number.isSafeInteger(previous.at)||!Number.isSafeInteger(next.at))return [];
    const elapsed=next.at-previous.at;
    if(elapsed<=0||elapsed>maxGapMs)return [];
    const credits=[];
    let at=previous.at;
    while(at<next.at){
      const day=calendar(at),end=Math.min(next.at,day.nextResetAt);
      credits.push({dayKey:day.dayKey,ms:end-at});at=end;
    }
    return credits;
  }
  function rewardItem(day,characterId,defs,now,uuid){
    const reward=rewards.find(entry=>entry.day===day),def=reward?defs.findIndex(entry=>entry.id===reward.itemId):-1;
    if(def<0||!characterId||typeof uuid!=='function')throw new RangeError('Recompensa indisponível');
    return {id:uuid(),def,level:1,plus:0,rarity:defs[def].rarity,locked:false,qty:1,obtainedAt:now,
      origin:'Login diário · Dia '+day,...(reward.bound?{binding:'character',boundToCharacter:characterId}:{})};
  }
  const api=Object.freeze({rulesetId:'weekly-login-v1',requiredSeconds,maxGapMs,rewards,calendar,snapshot,creditInterval,rewardItem});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MareDailyLogin=api;
})(typeof globalThis!=='undefined'?globalThis:this);
