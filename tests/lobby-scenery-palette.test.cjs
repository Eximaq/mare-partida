'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const appearance = require('../tools/paper-doll-96-v3/appearance.js');

test('lobby scenery includes partially visible objects and follows camera and resize', () => {
  const prop = (id,x,y) => ({id,x,y,w:40,h:40,pivotY:y+30});
  const env = vm.createContext({MareLobby:{depthObjects:[
    prop('west',-25,5),prop('east',110,60),prop('below',40,110),prop('far',900,900)
  ]}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../world-depth.js'),'utf8'),env);
  const view=(x,y,w,h)=>env.MareWorldDepth.visibleLobbyRegions(x,y,w,h);
  const ids=items=>Array.from(items,item=>item.id);
  assert.deepEqual(ids(view(0,0,100,100)),['west']);
  assert.strictEqual(view(0,0,100,100),view(0,0,100,100));
  assert.deepEqual(ids(view(20,0,100,100)),['east']);
  assert.deepEqual(ids(view(0,0,120,120)),['west','east','below']);
  assert.deepEqual(ids(view(880,880,120,120)),['far']);
});

test('hair uses fixed light bands in one alpha scan, preserving ink and protected pixels', () => {
  const tones=[0,19,21,31,61,96,146,220,255];
  const rgba=tones.flatMap((v,i)=>[v,v,v,i===7?0:255]);
  let alphaReads=0;
  const pixels=new Proxy(rgba,{get(target,key){
    if(typeof key==='string' && /^\d+$/.test(key) && Number(key)%4===3)alphaReads++;
    return Reflect.get(target,key);
  }});
  const result=appearance.materialMask(pixels,'hair',[5]);
  assert.deepEqual([...result],[0,0,1,2,3,0,5,0,5]);
  assert.equal(alphaReads,tones.length);
});

test('skin zones read only the covered pixels, including clipped and overlapping rectangles', () => {
  const skin = require('../player-rework-skin-hd.js');
  const width=32, height=24, raw=Array.from({length:width*height},(_,p)=>
    p%4===0?[11,70,240,255]:p%5===0?[190,121,71,0]:[190,121,71,255]).flat();
  const zones=[[-4,-1,2,2],[1,1,4,4],[31,23,42,30]];
  let alphaReads=0;
  const data=new Proxy(raw,{get(target,key){
    if(typeof key==='string' && /^\d+$/.test(key) && Number(key)%4===3)alphaReads++;
    return Reflect.get(target,key);
  }});
  const expected=skin.mask(raw,width,'mixed');
  for(let i=0;i<expected.length;i++){
    const x=i%width,y=Math.floor(i/width);
    if(!zones.some(([left,top,right,bottom])=>x>=left&&x<=right&&y>=top&&y<=bottom))expected[i]=0;
  }
  assert.deepEqual(skin.mask(data,width,'mixed',zones),expected);
  assert.ok(alphaReads<=26,'only the specified clipped rectangles need inspection');
});

test('peer appearance is captured once per network snapshot and refreshed after an equipment update', () => {
  const code=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8').match(/  function sharedLobbyPlayers\([^]*?\n  }/)[0];
  const snapshots=[];
  const peer={id:'p',equipment:{weapon:18},world:{x:0,y:0}};
  const online={lobby:{players:[peer]}};
  const env=vm.createContext({ONLINE_GAME:{available:true,data:{online}},scene:'lobby',sharedLobbyFrame:null,
    performance:{now:()=>100},MareOnlineGameUI:{createWorldPresentation:()=>({update(){},sample:()=>({x:1,y:2})})},
    lobby96:{registerPeerSnapshot(p){snapshots.push(p.equipment.weapon);return p;}}});
  vm.runInContext(code,env);
  for(let i=0;i<5;i++) vm.runInContext('sharedLobbyPlayers()',env);
  online.lobby={players:[{...peer,equipment:{weapon:19}}]};
  assert.equal(vm.runInContext('sharedLobbyPlayers()[0].equipment.weapon',env),19);
  assert.deepEqual(snapshots,[18,19]);
});

test('walking neighbours can stop and resume in the return direction without another bake', () => {
  const source=fs.readFileSync(path.join(__dirname,'../paper-doll-96-lobby.js'),'utf8');
  const prepare=source.match(/    function prepareEntryPeers\([^]*?\n    }/)[0];
  const calls=[];
  const peers=[{id:'walker',moving:true,direction:'east'},{id:'still',moving:false,direction:'north'}];
  const c=vm.createContext({peers,root:{},nativeHD:{prepareConfiguration(){}},weaponCatalog:{},directionOf:d=>d,
    drawPeerSurface(ctx,peer,pose){calls.push([peer.id,pose.action,pose.direction]);return true;}});
  vm.runInContext(prepare,c);
  assert.equal(vm.runInContext('prepareEntryPeers(peers)',c),true);
  assert.deepEqual(calls.splice(0),[['walker','idle','east'],['walker','walk','east'],['still','idle','north'],['still','walk','north']]);
  assert.equal(vm.runInContext('prepareEntryPeers(peers,true)',c),true);
  assert.deepEqual(calls,[['walker','walk','west'],['walker','idle','west']]);
});
