'use strict';
/* Quotes are shared by previews and authoritative transactions; no wallet mutation here. */
((root)=>{
 const VERSION=1,MAX=Number.MAX_SAFE_INTEGER;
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
 function talentRank(tier,rank){integer(tier,1,5);integer(rank,1,10);return exponential(10000*2**(tier-1),23,20,rank-1,100);}
 function talentSpecial(kind){if(kind==='intermediate')return 50000;if(kind==='ultimate')return 300000;throw new RangeError('Talento especial inválido');}
 function attributePrice(distributed){integer(distributed,0,1000000);return exponential(1000,23,20,Math.floor(distributed/50),10);}
 function attributeRange(distributedBefore,count){
  integer(distributedBefore,0,1000000);integer(count,0,1000000-distributedBefore);let total=0,position=distributedBefore,left=count;
  while(left){const take=Math.min(left,50-position%50);total=safe(total+attributePrice(position)*take);position+=take;left-=take;}
  return total;
 }
 function affordableAttributes(distributedBefore,availablePoints,budget){
  integer(distributedBefore,0,1000000);integer(availablePoints,0,1000000-distributedBefore);integer(budget);let count=0,cost=0;
  while(count<availablePoints){const position=distributedBefore+count,price=attributePrice(position),take=Math.min(availablePoints-count,50-position%50,Math.floor((budget-cost)/price));if(take===0)break;count+=take;cost=safe(cost+take*price);}
  return {count,cost};
 }
 function reset(kind){if(kind==='talents')return 100000;if(kind==='attributes')return 50000;throw new RangeError('Redistribuição inválida');}
 const serviceFloors=Object.freeze({refine:5000,repair:0,reforge:10000,equipmentFusion:25000,pearlRemoval:5000,transfer:0,crewUpgrade:50000});
 function serviceCost(kind,legacyGold){if(!Object.hasOwn(serviceFloors,kind))throw new RangeError('Serviço inválido');integer(legacyGold);return safe(Math.max(serviceFloors[kind],legacyGold*2));}
 function pearlFusionCost(level){integer(level,1,4);return [5000,15000,50000,150000][level-1];}
 function hakiCost(branch,orderZeroBased,newRank,final=false){
  if(!['armament','observation','conqueror'].includes(branch))throw new RangeError('Ramo de Haki inválido');
  integer(orderZeroBased,0,branch==='conqueror'?2:4);integer(newRank,1,final?1:3);
  if(final)return branch==='conqueror'?250000:100000;
  const top=BigInt(branch==='conqueror'?40000:20000)*8n**BigInt(orderZeroBased)*3n**BigInt(newRank-1);
  const divisor=5n**BigInt(orderZeroBased)*2n**BigInt(newRank-1)*100n;
  return safe(Number(((top+divisor-1n)/divisor)*100n));
 }
 const formation=Object.freeze({E:5000,D:15000,C:40000,B:100000,A:250000,S:600000});
 function fruitFormationCost(rank){if(!Object.hasOwn(formation,rank))throw new RangeError('Rank de fruta inválido');return formation[rank];}
 function hierarchyCost(targetTier){integer(targetTier,2,7);return 25000*2**(targetTier-2);}
 function professionPromotionCost(targetLevel){integer(targetLevel,2,10);return exponential(5000,3,2,targetLevel-2,100);}
 // Reserved for the awakening module: this quote does not enable or grant awakening.
 function awakeningCost(tier){integer(tier,1,5);return exponential(100000,5,2,tier-1,1);}
 const api=Object.freeze({VERSION,potionPrice:100,transferMedalPrice:150000,talentRank,talentSpecial,attributeRange,affordableAttributes,reset,serviceCost,pearlFusionCost,hakiCost,fruitFormationCost,hierarchyCost,professionPromotionCost,awakeningCost});
 root.MareBerryCosts=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
