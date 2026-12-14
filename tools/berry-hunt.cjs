'use strict';
// Fixed build and time. No DB, rewards, live accounts or simulated purchases.
// Run as an isolated CLI. Target order also depends on generated spawn IDs.
if(require.main!==module)throw Error('Run node tools/berry-hunt.cjs');
let serial=0;
require('node:crypto').randomUUID=()=>'00000000-0000-4000-8000-'+(++serial).toString(16).padStart(12,'0');
const E=require('../world-battle.cjs'),C=require('../character-system.js'),F=require('../forge-system.js');
const W=require('../world-catalog.cjs').load();
const {items}=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const profiles=[
 ['beach',2,1,'common',0,0],['beach',5,1,'common',0],['swamp',8,5,'common',1],['rare',18,15,'uncommon',2],
 ['loguetown',40,35,'rare',4],['alubarna-03',63,60,'epic',6],
 ['skypiea-04',95,90,'epic',8],['enies-lobby-05',110,100,'legendary',10],
 ['sabaody-04',146,140,'legendary',12],['marineford-06',180,170,'supreme',15]
];
const farm=['beach','loguetown','alubarna-03','skypiea-04','enies-lobby-05','sabaody-04']
 .map(area=>[area,...profiles.at(-1).slice(1)]);
function hunt([area,level,ilvl,rarity,plus,points=(level-1)*5],seconds,seed){
 const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 serial=0;Math.random=rng;
 const equipment={};
 for(const slot of (level<5?['weapon']:['weapon','coat','legs','head','boots','gloves','belt','cloak','ring','necklace','charm'])){
  const def=items.findIndex(i=>i.slot===slot&&!i.kind&&i.rarity==='common'&&(slot!=='weapon'||i.type==='sword'));
  if(def>=0)equipment[slot]=F.generateItem({def,id:slot,rarity,level:ilvl,plus},items,rng);
 }
 const attributes={...C.empty(),strength:points*.6,vitality:points*.2,dexterity:points*.2};
 const stats=C.derive({classId:'sword',level,attributes},E.catalog.classes.sword,E.catalog.factions.pirate,F.aggregate(equipment,items,level));
 const nav=W.navigation(W.mapId(area)),hero={...nav.map.spawn,direction:'right'},b=E.create(area,stats,1000,rng);
 const c={classId:'sword',level,factionId:'pirate',hero,stats,baseStats:stats,rng,nav,now:1000,dt:.25,potions:9999,manaPotions:9999,
  preferences:{autoHealthPotion:true,autoManaPotion:true},
  wear:{owner:'lab',begin:()=>F.beginWear(equipment,items),confirm:a=>F.confirmWear(a,{equipment,inventory:[]},items)}};
 b.auto=true;
 let kills=0,life=0,mana=0,base=0,bonus=0,deaths=0;
 const raw=[];
 for(let i=0;i<seconds*4;i++){
  c.now+=250;const alive=b.hp>0,r=E.step(b,c);
  if(alive&&b.hp<=0)deaths++;
  life+=r.potionsUsed;mana+=r.manaPotionsUsed;
  for(const k of r.kills){
   kills++;base+=k.reward.gold;const n=Math.round(k.reward.gold*E.catalog.factions.pirate.gold);bonus+=n;
   raw.push([k.monster.level,k.reward.gold]);
  }
 }
 const oldRepair=Object.values(equipment).reduce((sum,i)=>sum+2*F.repairBase(i,items),0);
 const repair=Object.values(equipment).reduce((sum,i)=>sum+F.repairCost(i,items),0);
 return {area,level,slots:Object.keys(equipment).length,kills,life,mana,repair,oldRepair,wear:100000-equipment.weapon.durability,deaths,base,bonus,raw};
}
{
 const seconds=Number(process.argv[2]||300);
 for(const p of process.argv.includes('--farm-only')?farm:[...profiles,...farm])for(const seed of [1234,77,920]){
  const r=hunt(p,seconds,seed);
  console.log(JSON.stringify({seconds,seed,...r}));
 }
}
