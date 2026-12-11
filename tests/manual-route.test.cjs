'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
require(path.join(root,'world-system.js'));
const UI=require(path.join(root,'apps/account-client/game-ui.js'));
const source=fs.readFileSync(path.join(root,'game.js'),'utf8');
const section=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i,a);return source.slice(i,j);};
const stamp=t=>new Date(100000+t).toISOString();
function fixture(mapId,obstacle=false){
  const nav=new MareWorld.Navigation({width:540,height:540,colliders:obstacle?[{x:230,y:200,w:80,h:90}]:[]});
  const route=(a,b)=>nav.path(a,b);
  const w={mapId,position:{x:205,y:205},path:[],direction:'front',speed:200,serverNow:stamp(0),motionUntil:stamp(120000)};
  const p=UI.createWorldPresentation({walk:true,route,predictRoute:route});
  p.update(w,0);
  return {p,w,nav,route};
}
for(const map of ['lobby','dawn']){
  test(map+' · updates must not replay an already cleared corner',()=>{
    const {p,w,nav,route}=fixture(map,true),goal={x:380,y:160},path=route(w.position,goal);
    assert.equal(path.length,2);
    const id=p.predict(goal,0),original=structuredClone(path);
    let prev=p.sample(0);
    for(let t=10;t<=1200;t+=10){
      if(t%100===0){
        const remaining=structuredClone(path),position={...w.position};
        nav.follow(position,remaining,w.speed,(t-100)/1000);
        const next={...w,position,path:remaining,serverNow:stamp(t-100)};
        p.update(next,t);if(t===100)p.settle(id,t);
      }
      const s=p.sample(t);
      assert(s.x>=prev.x-1e-6,'went back at '+t+' ms, x='+prev.x+' -> '+s.x);
      assert(nav.clear(prev,s),'crossed wall at '+t);
      assert(Math.hypot(s.x-prev.x,s.y-prev.y)<=2.00001);
      prev=s;
    }
    assert.deepEqual([prev.x,prev.y],[goal.x,goal.y]);assert.deepEqual(path,original);
  });
  test(map+' · older version conflict must not discard the newer pending click',async()=>{
    const {w,p}=fixture(map),sent=[],answers=[];
    let now=0;
    const client={controlled:true,available:true,data:{online:{world:w},character:{id:'a'}},
      command(action,payload){sent.push([action,payload.x]);return new Promise((resolve,reject)=>answers.push({resolve,reject}));}};
    const scope={ONLINE_GAME:client,game:{hp:100},autoPlay:false,session:{},actionLocked:()=>false,
      getDerived:()=>({moveSpeed:200}),currentPanel:null,onlineUI:{error(){}},performance:{now:()=>now},
      isOnlinePvpCombat:()=>false,onlinePvpMovementContext:()=>null,flushOnlinePvpMovement:()=>{},
      frame:{presentation:p},lobbyAction:null,lobbyDestination:null};
    vm.runInNewContext([section('  let onlineWorldFrame=','  let onlineUI='),section('  function previewOnlineWalk(','  function navigateEntity('),
      section('  async function onlineWorldCommand(','  async function sendOnlineWorldCommand('),'onlineWorldFrame=frame;'].join('\n'),scope);
    scope.walkTo({x:400,y:205});
    now=30;scope.walkTo({x:350,y:205});now=45;scope.walkTo({x:100,y:205});
    now=80;p.update({...w,serverNow:stamp(80)},now);
    answers[0].reject(Object.assign(new Error('conflict'),{code:'state_version_conflict'}));
    await new Promise(resolve=>setImmediate(resolve));
    const x=p.sample(80).x;now=130;scope.flushOnlineWalk();
    assert.deepEqual(sent,[['world.move',400],['world.move',100]]);
    assert(p.sample(130).x<x,'moved toward older click');
    p.update({...w,path:[{x:100,y:205}],serverNow:stamp(140)},140);
    now=140;answers[1].resolve();await new Promise(resolve=>setImmediate(resolve));
    assert(p.sample(150).x<x);
  });
}
test('a busy session must replace the waiting destination but never send during a write',()=>{
  const {p,w}=fixture('lobby'),sent=[];
  let now=10;
  const client={controlled:true,available:true,data:{online:{world:w},character:{id:'a'}},busy:false,pending:null};
  const scope={ONLINE_GAME:client,game:{hp:100},autoPlay:false,session:{},actionLocked:()=>false,
    getDerived:()=>({moveSpeed:200}),currentPanel:null,performance:{now:()=>now},
    onlinePvpMovementContext:()=>null,onlineWorldCommand:(_,payload)=>sent.push(payload.x),
    frame:{presentation:p},lobbyAction:null,lobbyDestination:null};
  vm.runInNewContext([section('  let onlineWorldFrame=','  let onlineUI='),section('  function previewOnlineWalk(','  function navigateEntity('),
    'onlineWorldFrame=frame;onlineMoveSendAt=125;'].join('\n'),scope);
  scope.walkTo({x:380,y:205});
  client.busy=true;now=140;scope.walkTo({x:120,y:205});scope.flushOnlineWalk();
  assert.deepEqual(sent,[]);
  client.busy=false;now=160;scope.flushOnlineWalk();
  assert.deepEqual(sent,[120]);
});
test('a stalled ACK cannot restart the previous destination or settle a newer click',()=>{
  const {p,w}=fixture('lobby'),right={x:480,y:205},left={x:15,y:205};
  const first=p.predict(right,0);
  p.update({...w,path:[right],serverNow:stamp(40)},40);p.settle(first,40);
  const second=p.predict(left,130);
  for(let t=140;t<880;t+=10)p.sample(t);
  const held=p.sample(880);
  for(let t=890;t<=940;t+=10)assert.equal(p.sample(t).x,held.x,'replayed the previous route');
  const last=p.predict({x:held.x,y:410},940);
  assert.notEqual(last,second);
  assert.equal(p.sample(960).y,held.y,'a click must not renew prediction');
  p.update({...w,path:[left],serverNow:stamp(990)},990);p.settle(second,990);
  const after=p.sample(1010);
  assert.equal(after.x,held.x);assert(after.y>held.y&&after.y<=held.y+4.001);
  p.settle(last,1020,{accepted:false});
  assert(p.sample(1100).x<held.x,'a real rejection resumes authoritative movement');
});
test('repeated clicks do not extend a stalled prediction or ignore a changed map',()=>{
  const {p,w}=fixture('lobby');
  for(let t=0;t<=700;t+=50)p.predict({x:480,y:205},t);
  const before=p.sample(749);assert(p.sample(800).x<=before.x+0.21);
  p.update({...w,mapId:'dawn',position:{x:50,y:60}},801);
  assert.deepEqual(p.sample(802),{x:50,y:60,direction:'front',moving:false});
});
test('a missing response cannot hold the player indefinitely',()=>{
  const {p,w}=fixture('lobby');
  p.predict({x:480,y:205},0);
  for(let t=10;t<=2490;t+=10)p.sample(t);
  assert.equal(p.sample(2495).moving,false);
  for(let t=2500;t<=3400;t+=10)p.sample(t);
  assert.equal(p.sample(3400).x,w.position.x);
});
test('a corrected destination, explicit reset and unpredicted peer remain authoritative',()=>{
  const {p,w,route}=fixture('lobby');
  const id=p.predict({x:500,y:205},0);
  p.update({...w,path:[{x:300,y:205}]},50);p.settle(id,50);
  p.update({...w,path:[{x:85,y:205}]},80);
  for(let t=90;t<=1100;t+=10)p.sample(t);
  assert.equal(p.sample(1100).x,85);
  p.update(w,1110,{reset:true});assert.equal(p.sample(1110).x,205);
  assert.equal(UI.createWorldPresentation({walk:true,route}).predict,undefined);
});
