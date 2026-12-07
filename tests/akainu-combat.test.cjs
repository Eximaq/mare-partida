'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const A=fs.existsSync(require('node:path').join(__dirname,'../akainu-combat.js'))?require('../akainu-combat.js'):{};
const profile={hp:10000,attack:50,defense:20,magicDefense:20,speed:80,reach:65,attackSec:2,aoeCooldown:8,aoeRadius:120,aoeWindup:1,aoeMultiplier:1.6,level:50,leash:480};
const nav={walkable:()=>true,projectileClear:()=>true,path:(a,b)=>[{x:b.x,y:b.y}],follow:(a,path,speed,dt)=>{const p=path[0];if(!p)return;const d=Math.hypot(p.x-a.x,p.y-a.y),r=Math.min(1,speed*dt/Math.max(d,.001));a.x+=(p.x-a.x)*r;a.y+=(p.y-a.y)*r;}};
const actor=(id,x,y)=>({id,connected:true,hero:{x,y},b:{hp:1000},stats:{maxHP:1000}});
function boss(){assert.equal(typeof A.create,'function','Akainu combat has not been implemented');return A.create({id:'boss',x:300,y:300,profile,now:1000});}
function step(b,actors,at,dt=.05){return A.step(b,actors,{nav,now:at,dt});}
test('Akainu starts idle and never creates its own map spawn',()=>{const b=boss();assert.equal(b.source,'weekly-boss');assert.equal(b.hp,10000);assert.equal(b.action,null);assert.equal(step(b,[],1050).length,0);assert.equal(b.action,null);});
test('each legacy magma punch has one impact and recovery at its controller cadence',()=>{
 const b=boss(),a=actor('a',320,300);assert.equal(b.attackSec,2/3);
 for(let t=1050;t<1500;t+=50)assert.deepEqual(step(b,[a],t),[],'the first windup cannot deal damage');
 const first=step(b,[a],1500);assert.equal(first.length,1);assert.equal(first[0].targetId,'a');assert.equal(first[0].kind,'punch');
 for(let t=1550;t<2200;t+=50)assert.deepEqual(step(b,[a],t),[],'recovery and the next windup cannot repeat the first impact');
 const second=step(b,[a],2200);assert.equal(second.length,1);assert.notEqual(second[0].attackId,first[0].attackId);
 assert.equal(b.attackCount,2);assert.equal(b.hp,10000);
});
test('an area cast warns before impact and hits each eligible nearby actor only once',()=>{const b=boss(),actors=[actor('a',320,300),actor('b',340,300),actor('far',700,700)];b.nextAoeAt=1000;assert.deepEqual(step(b,actors,1050),[]);assert.equal(b.action.kind,'aoe');assert.equal(b.telegraph.radius,120);let hits=[];for(let t=1100;t<=2600;t+=50)hits.push(...step(b,actors,t));assert.deepEqual(hits.map(h=>h.targetId).sort(),['a','b']);assert.equal(new Set(hits.map(h=>h.attackId)).size,1);});
test('walking outside the fixed warning area avoids the AoE',()=>{const b=boss(),a=actor('a',320,300);b.nextAoeAt=1000;step(b,[a],1050);a.hero.x=600;let hits=[];for(let t=1100;t<=2400;t+=50)hits.push(...step(b,[a],t));assert.equal(hits.length,0);});
test('dead, disconnected and obstructed actors cannot receive a hit',()=>{const b=boss(),a=actor('a',320,300);b.nextAoeAt=1000;step(b,[a],1050);a.connected=false;assert.equal(step(b,[a],2200).length,0);assert.equal(b.action,null);});
test('pause cancels pending damage but never heals or duplicates the boss',()=>{const b=boss();b.hp=4321;b.nextAoeAt=1000;step(b,[actor('a',320,300)],1050);A.pause(b,5000);assert.equal(b.hp,4321);assert.equal(b.id,'boss');assert.equal(b.action,null);assert.equal(b.telegraph,null);assert.equal(step(b,[actor('a',320,300)],5050).length,0);});
test('death clears warnings and cannot inflict a delayed attack',()=>{const b=boss();b.nextAoeAt=1000;step(b,[actor('a',320,300)],1050);b.hp=0;b.alive=false;assert.equal(step(b,[actor('a',320,300)],2200).length,0);assert.equal(b.telegraph,null);});
test('four orientations select real animation directions',()=>{for(const [x,y,want] of [[400,300,'east'],[200,300,'west'],[300,200,'north'],[300,400,'south']]){const b=boss();step(b,[actor('a',x,y)],1050);assert.equal(b.emberFacing,want);}});
test('a return to spawn does not regenerate a weekly boss or escape its leash',()=>{const b=boss();b.x=790;b.hp=1000;step(b,[actor('a',900,300)],1050);assert.equal(b.hp,1000);assert.equal(b.returning,true);assert(b.x<790);});
test('casting locks position and never follows the target with its warning circle',()=>{const b=boss(),a=actor('a',320,300);b.nextAoeAt=1000;step(b,[a],1050);const p=[b.x,b.y,b.telegraph.x,b.telegraph.y];a.hero.x=360;step(b,[a],1100);assert.deepEqual([b.x,b.y,b.telegraph.x,b.telegraph.y],p);});
test('warning clock decreases continuously until the authoritative impact',()=>{const b=boss(),a=actor('a',320,300);b.nextAoeAt=1000;step(b,[a],1050);step(b,[a],1450);assert.equal(b.telegraph.total,1);assert.equal(b.telegraph.remaining,.6);});
