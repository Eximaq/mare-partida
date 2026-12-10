'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../prison-system.js'),defs=[...P.boxes];
function saved(p={}){return {characterId:'pending-fixture',inventory:[],equipment:{},impelDown:{version:1,cleared:40,day:'2026-12-10',dailyCleared:40,dailyStart:1,claimed:Array.from({length:39},(_,i)=>i+1),options:{autoAdvance:false,pauseBeforeBoss:true},...p}};}

test('authoritative receipts do not recreate a legacy reward after its historic claim',()=>{
 const game=saved({pendingClaimsAuthoritative:true,pendingClaims:[{floor:40,day:'2026-12-09'}]});
 const claim=P.claimMilestone(game,40,defs);assert(claim.ok);assert.equal(claim.claimDay,'2026-12-09');
 assert.deepEqual(P.pendingFloors(claim.state),[]);
 assert(!P.claimMilestone(claim.state,40,defs).ok,'a legacy floor has no second receipt for today');
 assert(!claim.state.impelDown.claimed.includes(40),'an old receipt cannot consume a future daily reward');
});

test('pending reward totals include several days of the same floor, without duplicating today',()=>{
 const game=saved({pendingClaims:[{floor:40,day:'2026-12-08'},{floor:40,day:'2026-12-09'},{floor:40,day:'2026-12-10'}]});
 assert.deepEqual(P.pendingRewards(game),[{floor:40,quantity:3}]);
 assert.deepEqual(P.pendingFloors(game),[40]);
 const authoritative=saved({pendingClaimsAuthoritative:true,pendingClaims:[{floor:40,day:'2026-12-01',quantity:110}]});
 assert.deepEqual(P.pendingRewards(authoritative),[{floor:40,quantity:110}]);
});

test('a new server victory can grant today before its completion receipt is inserted',()=>{
 const game=saved({dailyCleared:29,dailyStart:30,claimed:[],pendingClaimsAuthoritative:true,pendingClaims:[{floor:30,day:'2026-12-08',quantity:2}]});
 const victory=P.completeFloor(game,30,true,defs);assert(victory.ok);assert(victory.item);
 assert.equal(victory.claimDay,'2026-12-10');assert.equal(victory.item.id,'impel-milestone-30-2026-12-10');
 assert.deepEqual(P.pendingRewards(victory.state),[{floor:30,quantity:2}]);
 assert.equal(victory.state.impelDown.cleared,40);
});
