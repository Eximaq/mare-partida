'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const UI=require('../apps/account-client/game-ui.js');
const AT=Date.parse('2026-12-10T12:00:00.000Z');
const world=(x=0,y=0,path=[],time=0,speed=0)=>({mapId:'dressrosa-colosseum',position:{x,y},path,speed,direction:'right',serverNow:new Date(AT+time).toISOString(),motionUntil:new Date(AT+time+(path.length?500:0)).toISOString()});
const straight=(_from,to)=>[{x:to.x,y:to.y}];
function fixture(route=straight){const state=world(),p=UI.createWorldPresentation({walk:true,predict:true,route});p.update(state,0);return {p,state};}
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,`${actual} != ${expected}`);

test('manual PvP walking responds before the first receipt without changing confirmed state',()=>{
 const {p,state}=fixture(),before=JSON.stringify(state);
 assert.equal(typeof p.predict,'function','the self arena presentation accepts bounded cosmetic movement');
 assert.equal(p.predict({x:200,y:0},0,{token:1,speed:100}),true);
 near(p.sample(16).x,1.6);assert.equal(p.sample(32).moving,true);
 assert.equal(JSON.stringify(state),before,'prediction cannot write a world position, route or combat state');
 assert.equal(UI.createWorldPresentation({walk:true,route:straight}).predict,undefined,'ordinary world/peer movement stays confirmed-only');
});

test('the newest destination responds immediately and an older receipt cannot cancel it',()=>{
 const {p}=fixture();p.predict({x:200,y:0},0,{token:1,speed:100});near(p.sample(50).x,5);
 p.predict({x:5,y:200},50,{token:2,speed:100});p.settlePrediction(1,60,{accepted:true});
 const pose=p.sample(100);near(pose.x,5);near(pose.y,5);
 p.update(world(0,0,[{x:200,y:0}],70,100),110);
 const after=p.sample(150);near(after.x,5);near(after.y,10);
});

test('releasing movement holds the displayed position before the stop receipt',()=>{
 const {p}=fixture();p.predict({x:200,y:0},0,{token:1,speed:100});near(p.sample(100).x,10);
 p.predict(null,100,{token:2,speed:100});p.settlePrediction(1,120,{accepted:true});
 near(p.sample(200).x,10);assert.equal(p.sample(250).moving,false);
});

test('an accepted input waits for its following frame instead of reverting to the old idle snapshot',()=>{
 const {p}=fixture();p.predict({x:200,y:0},0,{token:1,speed:100});p.settlePrediction(1,40,{accepted:true});
 near(p.sample(60).x,6);
 p.update(world(5,0,[{x:200,y:0}],50,100),80);
 const at=p.sample(80),next=p.sample(96);near(at.x,8);
 assert(next.x>=at.x&&next.x-at.x<=3.2,'confirmation corrects gently while walking continues');
 assert(p.sample(200).x>=next.x);
});

test('a rejected move returns smoothly to the confirmed position',()=>{
 const {p}=fixture();p.predict({x:200,y:0},0,{token:1,speed:100});near(p.sample(100).x,10);
 p.settlePrediction(1,100,{accepted:false});near(p.sample(100).x,10);
 const first=p.sample(116);assert(first.x<10&&first.x>6,'rejection is corrected without a teleport');
 for(let at=132;at<=340;at+=16)p.sample(at);
 near(p.sample(350).x,0);
});

test('unconfirmed motion expires after 300ms and cannot keep walking through a lost connection',()=>{
 const {p}=fixture();p.predict({x:200,y:0},0,{token:1,speed:100});near(p.sample(299).x,29.9);
 const expiry=p.sample(300);assert(expiry.x<=30);
 for(let at=316;at<=700;at+=16)assert(p.sample(at).x<=30,'no unconfirmed movement extends the prediction horizon');
 near(p.sample(750).x,0);assert.equal(p.sample(2000).moving,false);
});

test('prediction follows local navigation corners and rejects unreachable destinations',()=>{
 const {p}=fixture((from,to)=>to.x<0?[]:from.x<100&&to.y>0?[{x:100,y:from.y},{...to}]:[{...to}]);
 assert.equal(p.predict({x:-100,y:0},0,{token:1,speed:100}),false);near(p.sample(50).x,0);
 p.predict({x:100,y:100},50,{token:2,speed:1000});const a=p.sample(100),b=p.sample(200);
 near(a.x,50);near(a.y,0);near(b.x,100);near(b.y,50);
});

test('known control, respawn or relocation cancels cosmetic motion immediately',()=>{
 const {p}=fixture();assert.equal(p.predict({x:200,y:0},0,{token:1,speed:100,blocked:true}),false);
 p.predict({x:200,y:0},0,{token:2,speed:100});near(p.sample(100).x,10);
 p.update(world(),100,{blocked:true});near(p.sample(116).x,0);assert.equal(p.sample(200).moving,false);
 p.predict({x:200,y:0},200,{token:3,speed:100});p.sample(250);
 p.update({...world(900,700),mapId:'good-valley'},250,{reset:true});
 near(p.sample(266).x,900);near(p.sample(266).y,700);
 p.settlePrediction(3,270,{accepted:true});near(p.sample(300).x,900);
});

test('a selected opponent is approached only to the confirmed attack range',()=>{
 const {p}=fixture();p.predict({x:200,y:0},0,{token:1,speed:1000,stopRange:60});
 near(p.sample(100).x,100);near(p.sample(200).x,140);assert.equal(p.sample(250).moving,false);
 const close=fixture();close.p.predict({x:50,y:0},0,{token:2,speed:100,stopRange:60});
 near(close.p.sample(200).x,0);assert.equal(close.p.sample(250).moving,false);
});

test('an authoritative teleport within the same arena interrupts unconfirmed walking',()=>{
 const {p}=fixture();p.predict({x:200,y:0},0,{token:1,speed:100});near(p.sample(100).x,10);
 p.update(world(900,700,[],100,0),100);
 const pose=p.sample(116);near(pose.x,900);near(pose.y,700);assert.equal(pose.moving,false);
 p.settlePrediction(1,120,{accepted:true});near(p.sample(200).x,900);
});

test('a same-arena relocation wins even when the new snapshot still has a walking path',()=>{
 const {p}=fixture();p.predict({x:200,y:0},0,{token:1,speed:100});near(p.sample(100).x,10);
 assert.equal(p.update(world(900,700,[{x:1000,y:700}],100,100),100),true);
 const pose=p.sample(116);near(pose.x,901.6);near(pose.y,700);
});

test('a small stop snapshot from the previous input does not erase the newest destination',()=>{
 const {p}=fixture();p.predict({x:200,y:0},0,{token:1,speed:100});near(p.sample(50).x,5);
 p.predict({x:5,y:200},50,{token:2,speed:100});
 assert.equal(p.update(world(5,0,[],60,0),70),false,'the world/camera must not snap while a newer visual intent remains active');
 const pose=p.sample(100);near(pose.x,5);near(pose.y,5);
});
