'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../kingdom-war-presentation.js'),UI=require('../apps/account-client/game-ui.js');
const EPOCH=Date.parse('2026-12-06T17:00:00Z');
const actor=(x=400,patch={})=>({id:'marine',name:'Navegante',hp:100,maxHP:100,hero:{x,y:800,direction:'right',moving:0},attackPoses:[],...patch});
const arena=(at,actors,id='round-one')=>({id,mapId:'kingdom-war-bastion',phase:'fighting',serverNow:new Date(EPOCH+at).toISOString(),actors});
function create(){assert.equal(typeof P.createActors,'function','the arena needs persistent actor presentation between polls');return P.createActors({ui:UI});}

test('war actors move continuously between confirmed positions and stop after packet loss',()=>{
 const p=create(),first=arena(0,[actor()]),next=arena(500,[actor(460)]),saved=structuredClone(next);
 p.update(first,0);assert.equal(p.sample(0)[0].hero.x,400);
 p.update(next,500);assert.equal(p.sample(500)[0].hero.x,400,'receiving the snapshot must not teleport the character');
 const one=p.sample(650)[0],two=p.sample(850)[0];
 assert(one.hero.x>400&&one.hero.x<two.hero.x&&two.hero.x<460);
 assert(one.hero.moving&&two.hero.moving);
 assert.equal(p.sample(1200)[0].hero.x,460);
 assert.equal(p.sample(1500)[0].hero.moving,false);
 assert.deepEqual(next,saved,'presentation must not mutate the authoritative snapshot');
 assert.deepEqual(p.sample(5600),[],'lost connections cannot leave combat ghosts indefinitely');
});

test('a short war fruit cast between polls plays once and expires without a new response',()=>{
 const p=create();p.update(arena(0,[actor()]),0);
 const pose={startedAt:EPOCH+100,duration:.3,direction:'back',weaponless:true,fruitId:'akuma_mera_mera'};
 p.update(arena(500,[actor(400,{attackPoses:[pose]})]),500);
 assert.equal(p.sample(900)[0].pose,null);
 const playing=p.sample(1000)[0].pose;
 assert(playing);assert.equal(playing.direction,'back');assert.equal(playing.weaponless,true);
 assert.equal(playing.elapsed,.05);
 assert.equal(p.sample(1300)[0].pose,null,'the last attack frame must not remain stuck until the next poll');
 p.update(arena(1500,[actor(400,{attackPoses:[pose]})]),1500);
 assert.equal(p.sample(1600)[0].pose,null,'a repeated snapshot cannot replay the cast');
});

test('a new arena or reconnection resets old movement and attacks',()=>{
 const p=create();p.update(arena(0,[actor()]),0);
 p.update(arena(500,[actor(460)]),500);assert(p.sample(700)[0].hero.x<460);
 p.update(arena(750,[actor(900)],'round-two'),750);
 assert.equal(p.sample(750)[0].hero.x,900);
 const stale={startedAt:EPOCH+900,duration:.2,direction:'left',weaponless:false};
 p.update(arena(4000,[actor(1200,{attackPoses:[stale]})],'round-two'),4000);
 assert.equal(p.sample(4000)[0].hero.x,1200);
 assert.equal(p.sample(4000)[0].pose,null);
});

test('legacy live-pose snapshots expire and dead fighters never keep an attack',()=>{
 const p=create(),pose={startedAt:EPOCH,duration:.2,direction:'north',weaponless:false};
 const old=actor(400,{pose});delete old.attackPoses;
 p.update(arena(0,[old]),0);assert(p.sample(0)[0].pose);
 assert.equal(p.sample(1100)[0].pose,null);
 p.update(arena(1150,[actor(400,{hp:0,attackPoses:[{...pose,startedAt:EPOCH+1000,duration:.5}]})]),1150);
 assert.equal(p.sample(1200)[0].pose,null);
});

test('death stops interpolation and a respawn starts from its confirmed spawn',()=>{
 const p=create();p.update(arena(0,[actor()]),0);p.update(arena(500,[actor(460)]),500);
 assert(p.sample(650)[0].hero.moving);
 p.update(arena(700,[actor(460,{hp:0})]),700);
 assert.equal(p.sample(700)[0].hero.moving,false);
 assert.equal(p.sample(700)[0].hero.x,460);
 p.update(arena(1000,[actor(430)]),1000);
 assert.equal(p.sample(1000)[0].hero.x,430,'respawn cannot walk from the corpse to its spawn');
 assert.equal(p.sample(1000)[0].hero.moving,false);
});

test('a confirmed Wolf collision shortens the same charge without restarting its animation',()=>{
 const p=create();p.update(arena(0,[actor()]),0);
 const pose={startedAt:EPOCH+100,duration:1.5,direction:'right',fruitId:'akuma_inu_wolf',action:'charge',fruitKey:'1',special:true};
 p.update(arena(500,[actor(400,{attackPoses:[pose]})]),500);
 assert.equal(p.sample(1000)[0].pose.elapsed,.05);
 p.update(arena(1100,[actor(400,{attackPoses:[{...pose,duration:.533}]})]),1100);
 const shortened=p.sample(1200)[0].pose;
 assert.equal(shortened.duration,.533);assert.equal(shortened.elapsed,.25);assert.equal(shortened.action,'charge');
 assert.equal(p.sample(1500)[0].pose,null,'the shortened charge must finish instead of using the original timeout');
});
