'use strict';
/* Quotes are shared by previews and authoritative transactions; no wallet mutation here. */
((root)=>{
 const VERSION=2,MAX=Number.MAX_SAFE_INTEGER;
 function integer(value,min=0,max=MAX){if(!Number.isSafeInteger(value)||value<min||value>max)throw new RangeError('Valor de Berry inválido');return value;}
 function safe(value){return integer(value);}
 function exponential(base,numerator,denominator,power,unit){
  integer(base);integer(power,0,1000000);integer(unit,1);
  // Reject unaffordable exponent sizes before constructing large integers.
  if(power*Math.log(numerator/denominator)+Math.log(Math.max(1,base))>Math.log(MAX))throw new RangeError('Custo de Berry fora do limite');
  const divisor=BigInt(denominator)**BigInt(power)*BigInt(unit);
  const top=BigInt(base)*BigInt(numerator)**BigInt(power);
  return safe(Number(((top+divisor-1n)/divisor)*BigInt(unit)));
 }
 const talentBases=[500,2200,9000,32000,100000];
 function talentRank(tier,rank){
  integer(tier,1,5);integer(rank,1,10);
  return exponential(talentBases[tier-1],13,10,rank-1,1);
 }
 function talentSpecial(kind){
  if(kind==='intermediate')return 12000;
  if(kind==='ultimate')return 450000;
  throw new RangeError('Talento especial inválido');
 }

 // One-based marginal prices. Round each point exactly once, before summing.
 const anchors=[[1,35],[10,50],[25,90],[50,200],[100,600],[250,2000],[500,6000],[1000,20000]];
 const totals=[0];
 for(let i=1;i<anchors.length;i++){
  const [a,start]=anchors[i-1],[b,end]=anchors[i];
  for(let n=totals.length;n<=b;n++){
   const price=start+Math.round((n-a)*(end-start)/(b-a));
   totals.push(totals[n-1]+price);
  }
 }
 // The progression service has no level cap. Extend the final slope in O(1)
 // without allocating a table proportional to a save's level.
 const limit=1000000;
 function total(n){
  if(n<totals.length)return totals[n];
  const [end,price]=anchors.at(-1),[prev,lower]=anchors.at(-2);
  const extra=n-end,slope=(price-lower)/(end-prev);
  return safe(totals[end]+extra*price+slope*extra*(extra+1)/2);
 }
 function attributeRange(distributedBefore,count){
  integer(distributedBefore,0,limit);integer(count,0,limit-distributedBefore);
  return total(distributedBefore+count)-total(distributedBefore);
 }
 function affordableAttributes(distributedBefore,availablePoints,budget){
  integer(distributedBefore,0,limit);integer(availablePoints,0,limit-distributedBefore);integer(budget);
  let count=0,upper=availablePoints;
  while(count<upper){
   const mid=Math.ceil((count+upper)/2);
   if(attributeRange(distributedBefore,mid)<=budget)count=mid;
   else upper=mid-1;
  }
  return {count,cost:attributeRange(distributedBefore,count)};
 }
 function reset(kind,spent){
  integer(spent,0,limit);
  if(kind==='talents')return Math.min(100000,200+20*spent**2);
  if(kind==='attributes')return Math.min(50000,50+Math.ceil(total(spent)/20));
  throw new RangeError('Redistribuição inválida');
 }
 const serviceFloors=Object.freeze({refine:100,repair:0,reforge:100,equipmentFusion:250,pearlRemoval:50,transfer:0,crewUpgrade:50000});
 function serviceCost(kind,legacyGold,rarity=1){
  if(!Object.hasOwn(serviceFloors,kind))throw new RangeError('Serviço inválido');
  integer(legacyGold);
  // Wear already includes slot weight, rarity, level and missing durability.
  if(kind==='repair')return Math.ceil(legacyGold/80);
  if(!Number.isFinite(rarity)||rarity<1||rarity>6)throw new RangeError('Raridade inválida');
  // From 20% for the first common upgrade to double the old price at 36,500.
  const rate=kind==='refine'?Math.min(40000,4000+Math.max(0,legacyGold-500)+Math.round(1000*(rarity-1))):40000;
  const fee=rate===40000?legacyGold*2:Math.ceil(legacyGold*rate/20000);
  return safe(Math.max(serviceFloors[kind],fee));
 }
 function pearlFusionCost(level){integer(level,1,4);return [300,3000,30000,150000][level-1];}
 function hakiCost(branch,orderZeroBased,newRank,final=false){
  if(!['armament','observation','conqueror'].includes(branch))throw new RangeError('Ramo de Haki inválido');
  integer(orderZeroBased,0,branch==='conqueror'?2:4);integer(newRank,1,final?1:3);
  if(final)return branch==='conqueror'?250000:100000;
  const top=BigInt(branch==='conqueror'?40000:20000)*8n**BigInt(orderZeroBased)*3n**BigInt(newRank-1);
  const divisor=5n**BigInt(orderZeroBased)*2n**BigInt(newRank-1)*100n;
  return safe(Number(((top+divisor-1n)/divisor)*100n));
 }
 const formation=Object.freeze({E:500,D:5000,C:30000,B:100000,A:250000,S:600000});
 function fruitFormationCost(rank){if(!Object.hasOwn(formation,rank))throw new RangeError('Rank de fruta inválido');return formation[rank];}
 function hierarchyCost(targetTier){integer(targetTier,2,7);return 25000*2**(targetTier-2);}
 function professionPromotionCost(targetLevel){integer(targetLevel,2,10);return [500,1500,4000,9000,20000,35000,60000,90000,130000][targetLevel-2];}
 // Reserved for the awakening module: this quote does not enable or grant awakening.
 function awakeningCost(tier){integer(tier,1,5);return exponential(100000,5,2,tier-1,1);}
 const api=Object.freeze({VERSION,potionPrice:1,transferMedalPrice:150000,talentRank,talentSpecial,attributeRange,affordableAttributes,reset,serviceCost,pearlFusionCost,hakiCost,fruitFormationCost,hierarchyCost,professionPromotionCost,awakeningCost});
 root.MareBerryCosts=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
