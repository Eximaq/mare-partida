(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.MareColiseuRules=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const policy=Object.freeze({dailyChallenges:10,pointsPerDivision:100,winPoints:10,lowerEloWinPoints:5,lossPoints:10,
  lowerEloGapPoints:400,preferredEloGap:400,maxEloGap:800,preferredPowerRatio:1.35,maxPowerRatio:1.75,
  durationMs:90000,frameMs:100,seasonDays:56,dayOffsetHours:-3,
  seasonAnchor:'2026-12-06T03:00:00.000Z'});
 const tiers=Object.freeze([
  {id:'bronze',name:'Bronze',color:'#cd9365',divisions:5,start:0},
  {id:'prata',name:'Prata',color:'#d9e3ec',divisions:4,start:500},
  {id:'ouro',name:'Ouro',color:'#ffd56b',divisions:4,start:900},
  {id:'platina',name:'Platina',color:'#9ee4cb',divisions:4,start:1300},
  {id:'diamante',name:'Diamante',color:'#81d9ff',divisions:4,start:1700},
  {id:'mestre',name:'Mestre dos Mares',color:'#c79bff',divisions:4,start:2100},
  {id:'lenda',name:'Lenda dos Mares',color:'#fff0b2',divisions:4,start:2500},
 ].map(Object.freeze));
 const roman=['I','II','III','IV','V'];
 function points(value){return Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(Number(value)||0)));}
 function elo(value){
  const total=points(value),index=Math.max(0,tiers.findLastIndex(t=>total>=t.start)),tier=tiers[index];
  const divisionIndex=Math.min(tier.divisions-1,Math.floor((total-tier.start)/policy.pointsPerDivision));
  const division=roman[tier.divisions-divisionIndex-1],start=tier.start+divisionIndex*policy.pointsPerDivision;
  const max=index===tiers.length-1&&divisionIndex===tier.divisions-1;
  const within=max?policy.pointsPerDivision:total-start;
  const next=max?null:divisionIndex===tier.divisions-1?tiers[index+1].name+' '+roman[tiers[index+1].divisions-1]:tier.name+' '+roman[tier.divisions-divisionIndex-2];
  return {id:tier.id,name:tier.name,color:tier.color,division,divisionIndex,tierIndex:index,label:tier.name+' '+division,
   points:total,pointsWithinDivision:within,pointsToNext:max?0:policy.pointsPerDivision-within,
   progress:within/policy.pointsPerDivision,nextLabel:next,max};
 }
 function score(result,own,other){
  if(result==='loss')return -policy.lossPoints;
  if(result==='draw')return 0;
  if(result!=='win')throw new TypeError('coliseu_invalid_result');
  return points(own)-points(other)>=policy.lowerEloGapPoints?policy.lowerEloWinPoints:policy.winPoints;
 }
 function applyScore(before,result,opponent){
  before=points(before);const nominal=score(result,before,opponent),after=points(before+nominal);
  return {before,after,delta:after-before,nominal};
 }
 function day(now){
  const ms=Number(now),offset=policy.dayOffsetHours*3600000;
  if(!Number.isFinite(ms))throw new TypeError('coliseu_invalid_clock');
  const key=new Date(ms+offset).toISOString().slice(0,10);
  return {key,resetsAt:new Date(Date.parse(key+'T00:00:00Z')-offset+86400000).toISOString()};
 }
 function season(now,anchor=Date.parse(policy.seasonAnchor),days=policy.seasonDays){
  if(!Number.isFinite(now)||!Number.isFinite(anchor)||!Number.isInteger(days)||days<1||days>365)throw new TypeError('coliseu_invalid_calendar');
  const number=Math.max(1,Math.floor((now-anchor)/(days*86400000))+1),start=anchor+(number-1)*days*86400000;
  return {id:'coliseu-'+number,number,name:number===1?'Temporada 1 - NOVA ERA - BETA TESTERS.':'Temporada '+number,startsAt:new Date(start).toISOString(),endsAt:new Date(start+days*86400000).toISOString(),open:now>=start};
 }
 function eligibleOpponents(self,candidates){
  if(!Number.isFinite(self.power)||self.power<=0)return [];
  return candidates.filter(p=>p.id!==self.id&&p.accountId!==self.accountId&&Number.isFinite(p.power)&&p.power>0&&
   Math.abs(points(p.points)-points(self.points))<=policy.maxEloGap&&Math.max(p.power/self.power,self.power/p.power)<=policy.maxPowerRatio);
 }
 function preferredOpponent(self,p){
  return Math.abs(points(p.points)-points(self.points))<=policy.preferredEloGap&&Math.max(p.power/self.power,self.power/p.power)<=policy.preferredPowerRatio;
 }
 function opponentQuality(self,p){return Math.abs(points(p.points)-points(self.points))+Math.abs(Math.log(p.power/self.power))*100;}
 function opponentPool(self,candidates,options={}){
  const recent=new Set(options.recentIds??[]);
  let eligible=eligibleOpponents(self,candidates);
  const preferred=eligible.filter(p=>preferredOpponent(self,p));
  if(preferred.length)eligible=preferred;
  const fresh=eligible.filter(p=>!recent.has(p.id));if(fresh.length)eligible=fresh;
  eligible.sort((a,b)=>opponentQuality(self,a)-opponentQuality(self,b)||String(a.id).localeCompare(String(b.id)));
  return eligible;
 }
 function opponentHall(self,candidates,options={}){
  const recent=new Set(options.recentIds??[]);
  return eligibleOpponents(self,candidates).sort((a,b)=>Number(preferredOpponent(self,b))-Number(preferredOpponent(self,a))||
   Number(recent.has(a.id))-Number(recent.has(b.id))||opponentQuality(self,a)-opponentQuality(self,b)||String(a.id).localeCompare(String(b.id))).slice(0,5);
 }
 function chooseOpponent(self,candidates,options={}){
  const eligible=opponentPool(self,candidates,options);
  if(!eligible.length)return null;
  const quality=p=>opponentQuality(self,p);
  // A small equivalent-quality pool avoids deterministic farming of one name;
  // elo remains the primary signal, and power is a bounded compatibility check.
  const nearest=quality(eligible[0]),pool=eligible.filter(p=>quality(p)<=nearest+20).slice(0,4);
  const random=options.random??Math.random;
  return pool[Math.min(pool.length-1,Math.max(0,Math.floor(random()*pool.length)))];
 }
 const rewards=Object.freeze(tiers.map((tier,i)=>Object.freeze({eloId:tier.id,name:tier.name,color:tier.color,
  berry:[25000,50000,100000,200000,350000,500000,750000][i],
  skinStatus:i<4?'none':'pending',skinId:null,skinName:null,
  titleId:i<4?null:'coliseu-'+tier.id,
  titleName:i<4?null:['Gladiador de Diamante','Mestre do Coliseu','Lenda do Coliseu'][i-4],
  skinPreview:null})));
 function reward(total){return rewards[elo(total).tierIndex];}
 return Object.freeze({policy,tiers,rewards,elo,score,applyScore,day,season,chooseOpponent,opponentHall,reward});
});
