(function(root){
 'use strict';
 const rates={doctor:[5,10,15,20],cook:[0,3,5,8],carpenter:[0,2,4,6],navigator:[0,5,7,10],command:[0,2,3,5]};
 const config={rates,commission:50,hour:3600000,prices:[100,150,200],world:[100,120,140],instance:[100,110,120],meals:{3:50,5:75,8:100},seasoning:{3:10,5:20,8:30},dropPercent:{cook:5,doctor:3,carpenter:3},lotSize:100,herbs:[0,20,30],wood:{2:10,4:20,6:30,slot:30},
  stocks:{health:['potions','life2','life3'],mana:['manaPotions','energy2','energy3']}};
 const percent=(job,level)=>level>0?rates[job][level>=10?3:level>=7?2:level>=5?1:0]:0;
 function presence(members){
  const out={command:0,navigator:0};
  for(const {profession,level} of members)if(level>=5&&Object.hasOwn(out,profession))out[profession]=Math.max(out[profession],level);
  return out;
 }
 function reward(base,level,job,cap){
  const rate=percent(job,level);
  if(!rate)return base;
  let n=BigInt(base)+(BigInt(base)*BigInt(rate)+50n)/100n;
  if(cap!=null&&!(job==='navigator'&&level===10)&&n>BigInt(cap))n=BigInt(cap);
  return typeof base==='bigint'?n:Number(n);
 }
 function quote(price,quantity,tier,level){
  const discount=percent('doctor',level);
  if(!discount||!Number.isInteger(tier)||tier<1||tier>(level>=7?3:level>=5?2:1)||!Number.isSafeInteger(quantity)||quantity<=0)return null;
  const normal=BigInt(price)*BigInt(quantity)*BigInt(config.prices[tier-1]);
  return {discount,normal:Number(normal)/100,total:Number((normal*BigInt(100-discount)+5000n)/10000n)};
 }
 const mealPrice=(price,power,quantity)=>price*config.meals[power]*quantity;
 const recovery=(base,tier=1,instance=false)=>tier===1?base:base*config[instance?'instance':'world'][tier-1]/100;
 const stock=(kind,tier)=>config.stocks[kind][tier-1];
 const select=(kind,inventory,prefs)=>((prefs?.[kind+'Tiers']??[1]).find(tier=>inventory?.[stock(kind,tier)]>0)??null);
 function supply(s){
  if(!s?.healthTiers&&!s?.manaTiers)return;
  return {healthTiers:s.healthTiers,manaTiers:s.manaTiers,life2:s.life2||0,life3:s.life3||0,energy2:s.energy2||0,energy3:s.energy3||0,used:{}};
 }
 function debit(bag,kind,tier){
  const key=stock(kind,tier);
  if(tier===1)return;
  if(!(bag?.[key]>0))throw Error('potion_stock_conflict');
  bag[kind]=(bag[kind]||0)+1;
  bag[key]--;bag.used[key]=(bag.used[key]||0)+1;
 }
 const cost=(power,count)=>config.seasoning[power]*count;
 const materialKey=profession=>({doctor:'herb',cook:'seasoning',carpenter:'timber'})[profession];
 const retained=amount=>Math.floor(amount*75/100);
 function materialDrop(profession,eligible,roll){
  const key=materialKey(profession);
  if(!key)return null;
  let quantity=0;
  for(let i=0;i<eligible;i++)if(roll()<config.dropPercent[profession]/100)quantity++;
  return {key,quantity};
 }
 const brewCost=(tier,n)=>config.herbs[tier-1]*n;
 const woodCost=(kind,power)=>config.wood[kind==='slot'?'slot':power];
 // Allocate the fractional Berry across eligible lots in FIFO order. An
 // indivisible remainder stays with the original destination of the payment.
 function commissions(total,quantity,buyer,lots){
  const payouts=new Map();
  let eligible=0,paid=0;
  for(const {producer,sold} of lots){
   if(!producer||producer===buyer)continue;
   eligible+=sold;
   const cumulative=Number(BigInt(total)*BigInt(eligible)*BigInt(config.commission)/(100n*BigInt(quantity)));
   if(cumulative>paid)payouts.set(producer,(payouts.get(producer)||0)+cumulative-paid);
   paid=cumulative;
  }
  return payouts;
 }
 const api={commissions,materialKey,retained,cost,materialDrop,brewCost,woodCost,supply,debit,config,percent,presence,reward,quote,mealPrice,recovery,stock,select};
 if(typeof module!=='undefined')module.exports=api;
 else root.MareProfessionServices=api;
})(globalThis);
