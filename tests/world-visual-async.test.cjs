'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const src=read('paper-doll-96-lobby.js');
(function checkVisualRuntime(lobbySource,gameSource,indexSource){
  const assert=(condition,message)=>{if(!condition)throw Error(message);};
  const frame=gameSource.split('\n').find(line=>line.includes('function frame(t)'));
  assert(frame&&!frame.includes('visualState'), 'The simulation frame waits for the whole character.');
  assert(!gameSource.includes('!lobby96.worldReady(game)'), 'Input and combat depend on art.');
  assert(!indexSource.includes('playerVisualStatus')&&!indexSource.includes('retryPlayerVisual'), 'The character still owns map/HUD loading indicators.');
  assert(!lobbySource.includes('for(const action of actions)if(!useSkin'), 'An appearance requests every action at once.');
})(src,read('game.js'),read('index.html'));
(async()=>{
const schedule=[],paint=[],errors=[];
const native={ready:Promise.resolve(),selectVisual:()=>({}),snapshot:()=>({}),height:()=>96,
 prepareConfiguration([pose],{signal}){return new Promise((resolve,reject)=>{
   schedule.push({pose,signal,resolve:()=>resolve({coverage:[pose.options],release(){},draw(){paint.push([pose.player.equipment.weapon.def,pose.options.action,pose.options.direction]);return true;}}),reject});
 });}};
const clock={now:()=>time};let time=0;
const root={MareHeadgear:{hidden:()=>false},MareReworkNativeHD:{create:()=>native}};
const load=new Function('globalThis','URL','fetch','performance','AbortController','console',src+';return globalThis.MarePaperDoll96Lobby;');
const api=load(root,class URL{},async()=>({ok:false}),clock,AbortController,{error(...x){errors.push(x);}}).create({baseURL:'https://fixture.test/'});
const check=(condition,msg)=>{if(!condition)throw Error(msg);};
const drain=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
const actor=id=>({classId:'sword',equipment:{weapon:{def:id}}});
const draw=(id,action='idle',direction='south')=>api.draw({},actor(id),{action,direction,worldView:true});
await api.ready;
check(!draw(0),'cold pose transparent');await drain();
check(schedule.length===1&&schedule[0].pose.options.action==='idle','only current pose gets requested');
const superseded=api.requestWorldVisual(actor(0),{action:'idle',direction:'south',consumer:'world'});
check(!draw(1)&&!draw(2),'new item stays transparent');
check(superseded.state==='cancelled'&&superseded.reason==='appearance-changed','a pending pose must settle visibly as soon as its wearer changes');await drain();
check(schedule.length===2&&schedule[0].signal.aborted&&schedule[1].pose.player.equipment.weapon.def===2,'intermediate equipment superseded');
schedule[1].resolve();await drain();check(draw(2),'third item draws immediately when ready');
schedule[0].resolve();await superseded.promise;await drain();check(superseded.state==='cancelled','late decode cannot revive a cancelled pose');check(draw(2)&&paint.every(([id])=>id===2),'late decode cannot publish prior item');
check(draw(2,'attack','east'),'pending attack holds an HD pose of the same actor');await drain();
check(api.worldVisual().displayed.action==='idle'&&!api.worldVisual().displayed.exact,'transition reports what actually drew');
schedule[2].reject(Error('fixture decode error'));await drain();
check(api.worldVisual().state==='failed'&&draw(2,'attack','east'),'decode failure retains the visible identity');
check(draw(2),'failed attack does not block cached idle');
time=1500;check(draw(2,'attack','east'),'retry remains visible');await drain();
schedule[3].resolve();await drain();check(draw(2,'attack','east'),'current attack recovered');
check(paint.at(-1).join(',')==='2,attack,east'&&api.worldVisual().displayed.exact,'ready exact pose immediately wins');
const equippedFruit={...actor(2),equipment:{...actor(2).equipment,akuma_no_mi:{def:96,fruitId:'akuma_mera_mera'}}};
const schedulesBeforeFruit=schedule.length;
check(api.draw({},equippedFruit,{action:'attack',direction:'east',worldView:true}),'equipping a fruit preserves the ready body clip');
await drain();check(schedule.length===schedulesBeforeFruit,'a fruit alone cannot invalidate the human body cache');
api.clearWorldVisual();
const peer={...actor(3),id:'remote-a'};
const other={...actor(4),id:'remote-b'};
const pose=(player,action,direction='west',clipStartedAt=1000)=>
 api.drawPeer({},player,{action,direction,scene:'hunt',party:true,time:.2,progress:.3,clipStartedAt});
const firstPeerPose=schedule.length;
check(!pose(peer,'attack'),'cold peer has no composed assets');
check(!pose(other,'idle'),'a second peer can queue its visible pose');
await drain();
check(schedule[firstPeerPose].pose.options.action==='idle','a joining peer prepares a drawable idle before its first attack');
for(let i=firstPeerPose;i<schedule.length;i++){schedule[i].resolve();await drain();}
check(pose(peer,'attack')&&paint.at(-1).join(',')==='3,attack,west','peer plays its own active attack');
check(pose(other,'idle')&&paint.at(-1).join(',')==='4,idle,west','the second peer paints its own equipment');
const newPose=pose(peer,'attack','east',2000);
check(!newPose||paint.at(-1)[1]!=='attack','a new swing cannot hold the pixels of an expired attack');
return {poseRequests:schedule.length,staleAssetsPrevented:true,recovery:true};

})().then(console.log).catch(error=>{console.error(error);process.exitCode=1;});
