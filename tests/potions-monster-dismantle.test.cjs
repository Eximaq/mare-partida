'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const E=require('../world-battle.cjs'),F=require('../forge-system.js'),UI=require('../forge-ui.js');
const C=require('../character-system.js'),I=require('../item-catalog.js');
const defs=I.create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const stats=C.derive({classId:'sword',level:18,attributes:C.empty()},E.catalog.classes.sword,E.catalog.factions.pirate,F.aggregate({},defs));
const nav={map:{spawn:{x:0,y:0}},projectileClear:()=>true};
const hero={x:0,y:0,direction:'front'};

test('auto potions start off and use separate nine-second clocks with manual life and mana use',()=>{
 const now=10000,b=E.create(null,stats,now);
 b.hp=stats.maxHP*.35;b.energy=stats.maxEnergy*.25;
 const settings={autoHealthPotion:true,healthPotionPercent:40,autoManaPotion:true,manaPotionPercent:30};
 const stock={potions:3,manaPotions:2};
 assert.equal(I.automaticPotion(b,stats,stock,undefined,now),null);
 assert.equal(I.automaticPotion({...b,hp:stats.maxHP*.4},stats,stock,settings,now),'health');
 assert.equal(I.automaticPotion(b,stats,{...stock,potions:0},settings,now),'mana');
 assert.equal(I.automaticPotion({...b,hp:0},stats,stock,settings,now),null);
 const step=(preferences,at)=>E.step(b,{hero,nav,stats,classId:'sword',factionId:'pirate',level:18,now:at,dt:.05,rng:()=>.5,preferences,...stock});
 assert.equal(step({},now).potionsUsed,0);
 const health=step(settings,now);
 assert.equal(health.potionsUsed,1);
 assert.equal(health.manaPotionsUsed,0);
 assert.equal(b.potionReadyAt,now+9000);
 const mana=step(settings,now+50);
 assert.equal(mana.manaPotionsUsed,1);
 assert.equal(mana.potionsUsed,0);
 assert.equal(b.manaPotionReadyAt,now+9050);
 assert.equal(E.applyBattlePotion(b,'mana',stats.maxEnergy,now+9000).error,'potion_cooldown');
 assert.equal(E.applyBattlePotion(b,'health',stats.maxHP,now+8999).error,'potion_cooldown');
 assert(E.applyBattlePotion(b,'health',stats.maxHP,now+9000).restored>0);
 b.hp=0;b.respawn=.15;
 for(let tick=1;tick<=3;tick++)step(settings,now+18000+tick*50);
 assert.equal(b.respawn,0);
 assert.equal(b.hp,stats.maxHP);
 b.hp=stats.maxHP*.25;
 assert.equal(step(settings,now+27000).potionsUsed,1);
});

test('bulk dismantling enumerates eligible items beyond the first page and shows twenty-four results in two pages',()=>{
 const def=defs.findIndex(d=>d.slot==='boots');
 const make=(id,level=20,rarity='rare')=>F.generateItem({id,def,level,plus:2,rarity},defs,()=>.45);
 const equipped=make('equipped'),bag=Array.from({length:23},(_,i)=>make('item-'+i));
 const game={characterId:'fixture',gold:0,materials:0,forgeSeq:1,equipment:{boots:equipped},inventory:[...bag,make('other-rarity',20,'common'),make('too-low',1),{...make('locked'),locked:true},{...make('reserved'),reserved:true},equipped]};
 const filters={search:defs[def].name.slice(0,3),rarity:'rare',slot:'boots'};
 const hits=UI.dismantleCandidates(game,defs,filters);
 assert.deepEqual(hits.map(i=>i.id),[...bag.map(i=>i.id),'too-low']);
 const plan=F.dismantlePlan(game,hits.map(i=>i.id),defs);
 assert.equal(plan.items.length,24);
 assert.equal(plan.total,hits.reduce((n,i)=>n+F.dismantleReturn(i,game,defs),0));
 const ui={tab:'dismantle',filters,dismantleIds:hits.map(i=>i.id),dismantlePage:1};
 const html=UI.render({game,defs,item:null,ui,result:null,derive:()=>({}),icon:()=>'<img alt="">',escapeHTML:s=>String(s),fmt:String});
 assert.match(html,/Selecionar todos/);
 assert.match(html,/24 selecionado/);
 assert.match(html,/data-forge-piece="item-12"/);
 assert.doesNotMatch(html,/data-forge-piece="item-0"/);
 assert.equal((html.match(/data-forge-piece=/g)||[]).length,12);
 assert.match(html,new RegExp('\\+'+plan.total+'</strong> Fragmentos de Item'));
});

test('regular monster attacks execute on the new cadence and use one attack multiplier',()=>{
 const sector=E.hunt.get('rare').sectors.find(s=>s.roles.includes('cocox'));
 const p=E.hunt.profile('rare',sector.id,'cocox');
 const nav=require('../world-catalog.cjs').load().navigation('rare');
 const point=nav.nearest({x:sector.x,y:sector.y})||nav.map.spawn,hero={...point,direction:'front'};
 const defender={...stats,maxHP:50000,healthRegen:0,vitalityHealthRegen:0,evasion:0};
 const b=E.create(null,defender,1000);
 const enemy={...p,id:'cocox',type:'cocox',source:'world',alive:true,hp:p.maxHP,...point,anchorX:point.x,anchorY:point.y,engaged:true,attackClock:0,attackCount:0,attackAnim:0,emberElapsed:0,slow:0};
 b.area='rare';b.mobs=[enemy];
 const blows=[];let previous=0;
 for(let t=50;t<=10050;t+=50){
  E.step(b,{hero,nav,stats:defender,classId:'sword',factionId:'pirate',level:18,now:1000+t,dt:.05,rng:()=>.6,shared:{owns:()=>true}});
  for(const event of b.events.filter(v=>v.seq>previous&&v.type==='hurt'))blows.push({t,amount:event.amount});
  previous=b.seq;
 }
 assert.equal(p.attackSec,1/1.1);
 assert.equal(blows[0].amount,C.incoming(defender,p.attack*1.6*.87,false,1,{monster:enemy}));
 assert.equal(C.monsterAttackPower(100,'boss-dungeon',50),560);
 assert.equal(C.monsterAttackPower(100,'weekly-boss'),80);
 assert.equal(C.monsterAttackPower(100,'world',5,{type:'boss'}),160);
 assert(blows.length>=11);
 const interval=(blows.at(-1).t-blows[0].t)/(blows.length-1);
 assert(Math.abs(interval-1000/1.1)<8,interval);
});

test('late world enemies bypass 15% less defense',()=>{
 const stats={defense:100,mitigation:0,protection:0};
 assert.equal(C.incoming(stats,3150,false,1,{monster:{source:'world',level:45}}),1000);
 assert.equal(C.incoming(stats,4000,false,1,{monster:{source:'world',level:44}}),1000);
});

test('an Arlong hit stays below 10% and unchanged when only maximum HP changes',()=>{
 const nav=require('../world-catalog.cjs').load().navigation('arlong');
 const impacts=[1000,100000].map(maxHP=>{
  const defender={...stats,maxHP,defense:100,mitigation:0,impactResistancePercent:0,evasion:0};
  const b=E.create('arlong',defender,1000,()=>.5);
  const enemy=b.mobs.find(m=>m.type==='kuroobi');
  Object.assign(enemy,{attack:100,engaged:true,attackClock:0});
  b.mobs=[enemy];
  E.step(b,{hero:{x:enemy.x,y:enemy.y,direction:'front'},nav,stats:defender,classId:'sword',factionId:'pirate',level:18,now:1050,dt:.05,rng:()=>.6,shared:{owns:()=>true}});
  return b.events.find(e=>e.type==='hurt')?.amount;
 });
 assert.deepEqual(impacts,[49,49]);
});
