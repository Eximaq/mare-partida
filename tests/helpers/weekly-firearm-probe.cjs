'use strict';
const assert=require('node:assert/strict');
const {writeFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const {armPeerComparison,comparePeerFrames}=require('./peer-visual-pixels.cjs');

// This helper runs only inside the disposable PostgreSQL browser fixture. The
// actor's inventory and attacks still come from real authenticated commands.
async function captureWeeklyNorth({pool,owner,observer,eventId,out,timeout=90000}){
 const identity=await owner.evaluate(()=>({id:MareGameSession.data.character.id,name:MareGameSession.data.character.name,weapon:MareGameSession.data.online.originalInventory.equipment.weapon?.def}));
 assert.equal(identity.weapon,4,'the gunner must own the normal starter Mosquete de Convés');
 const northAttacks=new Set();
 const record=async response=>{
  if(!response.ok()||!response.url().endsWith('/frame'))return;
  try{
   const frame=await response.json(),peer=frame.weeklyBoss?.peers?.find(player=>player.id===identity.id);
   for(const pose of peer?.attackPoses??[])if(['back','north'].includes(pose.direction))northAttacks.add(pose.startedAt);
  }catch{ /* A page reload can abandon an in-flight response. */ }
 };
 observer.on('response',record);
 const key='mosquete-north-authenticated';
 try{
  const room=(await pool.query('SELECT simulation FROM mare_game.weekly_boss_events WHERE id=$1',[eventId])).rows[0].simulation;
  const boss=room.mobs[0];
  // Move only the disposable fixture actor below the live boss, before issuing
  // the ordinary target command. No damage, direction or pose comes from SQL.
  await pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[identity.id,boss.x,boss.y+170]);
  await owner.evaluate(async targetId=>{await MareGameSession.read();await MareGameSession.command('battle.target',{targetId});},boss.id);
  await Promise.all([owner,observer].map(page=>page.evaluate(()=>MareGameSession.read())));
  const ready=await Promise.all([[owner,false],[observer,true]].map(([page,peer])=>page.evaluate(async probe=>{
   const actor=MareGameSession.data.online.weeklyBoss.peers.find(player=>player.id===probe.id);
   return actor&&window.preparePeerPixelProbe({player:actor,action:'attack',direction:'north',peer:probe.peer});
  },{id:identity.id,peer})));
  assert(ready.every(Boolean),'the real north pose must load in both authenticated clients');
  await armPeerComparison(owner,observer,{name:identity.name,action:'attack',direction:'north',key,coat:6});
  const [local,remote]=await comparePeerFrames(owner,observer,key,{timeout});
  assert.equal(local.weapon,4);assert.equal(remote.weapon,4);
  const deadline=Date.now()+15000;
  while(northAttacks.size<2&&Date.now()<deadline)await observer.waitForTimeout(200);
  assert(northAttacks.size>=2,'the observer must receive at least two distinct real north attacks');
  await writeFile(resolve(out,'mosquete-north-local.png'),Buffer.from(local.pixels.split(',')[1],'base64'));
  await writeFile(resolve(out,'mosquete-north-observer.png'),Buffer.from(remote.pixels.split(',')[1],'base64'));
  const report={authenticatedClients:2,weapon:4,coat:6,action:'attack',direction:'north',distinctNorthAttacks:northAttacks.size,pixelEquality:true,phase:.42,render:'real world draw and drawPeer after authoritative HTTP frames'};
  await writeFile(resolve(out,'mosquete-north.json'),JSON.stringify(report,null,2)+'\n');
  return report;
 }finally{observer.off('response',record);}
}
module.exports={captureWeeklyNorth};
