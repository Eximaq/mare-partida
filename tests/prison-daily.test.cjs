'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../prison-system.js'),defs=[{kind:'pearl-box',boxLevel:1},{kind:'pearl-box',boxLevel:2},{kind:'pearl-box',boxLevel:3}];
const at=day=>new Date(day+'T12:00:00-03:00').getTime();
function saved(cleared=40){return {inventory:[],equipment:{},impelDown:{cleared,day:'2026-12-10',dailyCleared:cleared,dailyStart:1,claimed:Array.from({length:cleared},(_,i)=>i+1)}};}
test('daily reference remains ten floors below the record even after days without progress',()=>{
 let g=P.refreshDaily(saved(),at('2026-12-11'));
 assert.equal(g.impelDown.cleared,40);assert.equal(P.nextAction(g).floor,30);
 g=P.refreshDaily(g,at('2026-12-12'));
 assert.equal(P.nextAction(g).floor,30);assert.equal(g.impelDown.cleared,40);
 assert.deepEqual(P.refreshDaily(g,at('2026-12-12')),g);
});
test('only a new record raises the following daily start; retry and reload do not lower it',()=>{
 let g=P.refreshDaily(saved(),at('2026-12-11'));
 for(let floor=30;floor<=45;floor++){const result=P.completeFloor(g,floor,true,defs);assert(result.ok);g=result.state;}
 assert.equal(g.impelDown.cleared,45);assert.equal(P.nextAction(g).floor,46);
 assert.equal(P.nextAction(P.refreshDaily(JSON.parse(JSON.stringify(g)),at('2026-12-12'))).floor,35);
});
test('first floor is the lower bound and Brasília midnight is the daily boundary',()=>{
 for(const highest of [0,1,9,10,11])assert.equal(P.nextAction(P.refreshDaily(saved(highest),at('2026-12-11'))).floor,1);
 const g=saved();assert.equal(P.nextAction(P.refreshDaily(g,Date.parse('2026-12-11T02:59:59Z'))).floor,41);
 assert.equal(P.nextAction(P.refreshDaily(g,Date.parse('2026-12-11T03:00:00Z'))).floor,30);
});
test('active encounter survives midnight and the next inactive visit uses the saved record',()=>{
 const g=saved();g.impelDown.encounter={floor:41,type:'cesar',token:'impel-41-cesar-1'};
 const active=P.refreshDaily(g,at('2026-12-11'),{active:true});assert.equal(active.impelDown.day,'2026-12-10');assert.equal(active.impelDown.encounter.floor,41);
 const reset=P.refreshDaily(active,at('2026-12-11'));assert.equal(P.nextAction(reset).floor,30);assert.equal(reset.impelDown.encounter,undefined);
});
test('daily rewards are unique per day, pending older rewards survive and replays never lower achievements',()=>{
 const g=saved();g.impelDown.claimed=g.impelDown.claimed.filter(f=>f!==40);
 const next=P.refreshDaily(g,at('2026-12-11'));assert(P.pendingFloors(next).includes(40));
 let claim=P.claimMilestone(next,40,defs);assert(claim.ok);assert.equal(claim.item.id,'impel-milestone-40-2026-12-10');assert(!P.claimMilestone(claim.state,40,defs).ok);
 let current=claim.state;
 for(let floor=30;floor<=40;floor++){const result=P.completeFloor(current,floor,true,defs);assert(result.ok);current=result.state;}
 assert.equal(current.impelDown.cleared,40);assert(current.impelDown.claimed.includes(40));assert(!P.claimMilestone(current,40,defs).ok);
 const tomorrow=P.refreshDaily(current,at('2026-12-12'));const won=P.completeFloor(tomorrow,30,true,defs);
 assert(won.ok);assert.equal(won.item.id,'impel-milestone-30-2026-12-12');
});
test('legacy progress, pending rewards and milestone identities survive first normalization',()=>{
 const old={inventory:[],equipment:{},impelDown:{cleared:40,claimed:[1,2,3]}};
 const normalized=P.refreshDaily(old,at('2026-12-10'));assert.equal(P.nextAction(normalized).floor,41);assert.equal(normalized.impelDown.cleared,40);assert(P.pendingFloors(normalized).includes(4));
 assert.deepEqual(P.refreshDaily(normalized,at('2026-12-10')),normalized);
});
