'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),C=require('../character-system.js'),F=require('../forge-system.js'),Lower=require('../fruit-lower-visuals.cjs');
const UI=require('../apps/account-client/game-ui.js'),navigation=require('../kingdom-war-navigation.cjs').navigation;
const start=Date.parse('2026-12-10T17:00:00Z'),fruitId='akuma_neko_leopard';
function fixture(key){
 const stats=C.derive({classId:'sword',level:60},E.catalog.classes.sword,E.catalog.factions.pirate,F.aggregate({},[]));stats.maxEnergy=1000;
 const battle=E.create(null,stats,start),hero={x:1100,y:850,direction:'right'};
 Object.assign(battle,{area:'good-valley',auto:false,autoSkills:false,mobs:[{id:'enemy',alive:true,hp:1e7,maxHP:1e7,x:key==='2'?1180:1200,y:850,defense:0,magicDefense:0,attack:10}],targetId:'enemy'});
 const context={hero,nav:navigation(),stats,baseStats:stats,fruitId,classId:'sword',factionId:'pirate',level:60,now:start,dt:.05,rng:()=>.5,shared:{actorId:'self',owns:()=>false},pvp:{hit:()=>{}}};
 E.fruitTransform(battle,true,context);assert.equal(E.fruitCast(battle,key,context),true);
 for(let ms=50;ms<=1200;ms+=50)E.step(battle,{...context,now:start+ms});
 return {battle,context};
}
for(const [key,count]of [['1',1],['2',4]])test(`Neko skill ${key} retains one approved claw clip per confirmed hit after its action ends`,()=>{
 const {battle}=fixture(key),before=structuredClone(battle),events=battle.events.filter(e=>e.type==='damage'&&e.source==='fruit'&&e.fruitId===fruitId),effects=Lower.view(battle.fruit,(start+1200)/1000);
 assert.equal(events.length,count,'real combat fixture confirms the intended hits');
 assert.equal(battle.fruit.effects.action,undefined,'the body action has finished before the poll');
 const claws=effects.bursts.filter(e=>e.kind==='neko-slash');assert.equal(claws.length,count,'the approved claw art must survive that poll too');
 for(const [i,clip]of claws.entries()){
  assert.equal(clip.started,events[i].at/1000);assert.ok(Math.abs(clip.until-clip.started-.15)<1e-6);assert.equal(clip.targetId,'enemy');
  const p=UI.createPeerFruitPresentation(350);p.update(null,new Date(start).toISOString(),0);p.update({fruitId,effects},new Date(start+1200).toISOString(),1200);
  const at=events[i].at-start+350;
  assert.ok(p.sample(at+75).effects.bursts.some(e=>e.visualId===clip.visualId));
  assert.ok(!p.sample(at+160).effects.bursts.some(e=>e.visualId===clip.visualId),'claws expire without another snapshot');
 }
 assert.deepEqual(Lower.view(JSON.parse(JSON.stringify(battle.fruit)),(start+1200)/1000),effects,'reload preserves stable identities');
 assert.deepEqual(battle,before,'visual projection cannot replay damage or alter cooldowns');
 E.cancel(battle);assert.equal(Lower.view(battle.fruit,(start+1250)/1000),null);
});
test('Neko artwork ignores missed, basic and foreign-fruit damage events',()=>{
 const fruit={id:fruitId,time:start+100,effects:{}},enemy={id:'enemy',x:100,y:200,hp:100};
 const events=[{type:'miss',source:'fruit',fruitId},{type:'damage',source:'basic',fruitId},{type:'damage',source:'fruit',fruitId:'akuma_inu_wolf'},{type:'damage',source:'fruit',fruitId,amount:0}]
  .map((e,index)=>({id:'enemy',at:start+50,amount:10,seq:index+1,...e}));
 Lower.observe(fruit,[],{enemies:[enemy]},(start+100)/1000,{seq:events.length,events});
 assert.equal(Lower.view(fruit,(start+100)/1000),null);
});
