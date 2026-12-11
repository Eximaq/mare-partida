import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicAttackPose,publicRecentAttackPoses,publicRecentImpacts} from '../../apps/game-server/src/characters/peer-appearance.js';

const world:any={area:'beach',direction:'right',serverNow:new Date(1100).toISOString()};
const cast={seq:1,type:'skill',index:1,x:50,y:60,startedAt:1000,duration:.5,direction:'right'};
const battle=(event:any=cast)=>({hp:100,events:[event],actionLockUntil:1500});

test('free offensive secondary casts retain public attack poses without broadening the pose whitelist',()=>{
 for(const cls of ['sword','rogue','gunner','strategist']){
  assert.deepEqual(publicAttackPose(battle(),world,cls),{startedAt:1000,duration:.5,direction:'right',weaponless:false,skillIndex:1,self:false});
  assert.equal(publicRecentAttackPoses(battle(),world,cls).length,1);
 }
 for(const patch of [{index:0},{x:NaN},{y:Infinity},{x:undefined}]){
  assert.equal(publicAttackPose(battle({...cast,...patch}),world,'sword'),null);
  assert.deepEqual(publicRecentAttackPoses(battle({...cast,...patch}),world,'sword'),[]);
 }
 assert.equal(publicRecentAttackPoses(battle({...cast,direction:'injected'}),world,'sword').some(p=>p.direction==='injected'),false);
});

test('public shared impacts include only confirmed free area coordinates and safe presentation fields',()=>{
 const effect={seq:2,type:'skillEffect',id:'peer',at:1080,attackSeq:1,skillIndex:1,source:'class',x:50,y:60,wear:{private:true}};
 const b=battle();b.events.push(effect as any,...Array.from({length:12},(_,i)=>({seq:i+3,type:'damage',id:'enemy'+i,at:1080,amount:1,attackSeq:1})) as any[]);
 const shown=publicRecentImpacts(b,world).find(e=>e.type==='skillEffect');assert(shown&&'x' in shown&&'y' in shown);
 assert.equal(shown.x,50);assert.equal(shown.y,60);assert.equal('wear' in shown,false);
 for(const patch of [{x:NaN},{y:Infinity},{skillIndex:0},{source:'fruit'},{at:1101}]){
  assert.equal(publicRecentImpacts(battle({...effect,...patch}),world).some(e=>e.type==='skillEffect'),false);
 }
});
