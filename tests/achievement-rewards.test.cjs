'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
global.MareAchievements=require('../achievement-system.js');
const A=global.MareAchievements,U=require('../achievement-ui.js');
const fixture=()=>A.observe({level:10,gold:0,stats:{kills:100,goldEarned:0},talentSeq:0,achievements:{version:1,claimed:['kills-0'],records:{}}});

test('ready achievements precede already claimed and unfinished milestones in every category',()=>{
 const game=fixture(),before=JSON.stringify(game);
 const ids=html=>[...html.matchAll(/<article data-achievement-id="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids(U.render({game})).slice(0,2),['level-0','level-1']);
 assert.deepEqual(ids(U.render({game,category:'level'})).slice(0,2),['level-0','level-1']);
 assert.equal(JSON.stringify(game),before);
});

test('red-dot counts reflect only pending rewards in the actual category and clear after claim',()=>{
 const game=fixture(),s=U.summary(game);
 assert.equal(s.readyByCategory.all,2);assert.equal(s.readyByCategory.level,2);assert.equal(s.readyByCategory.kills,0);
 const html=U.render({game});
 assert.match(html,/<h3>[^<]*<span class="reward-pending-dot"[^>]*>[^<]*<\/span>Novato<\/h3>/);
 assert.match(html,/data-achievement-category="level"[^>]*aria-label="Jornada: 2 resgates disponíveis"/);
 const claimed=A.claimAll(game).state,after=U.summary(claimed);
 assert.equal(after.ready,0);assert.equal(after.readyByCategory.level,0);
 assert.match(U.render({game:claimed}),/data-achievement-claim-all[^>]*disabled/);
});

test('claim all awards every eligible achievement once without altering gold, kills or source state',()=>{
 const game=fixture(),before=JSON.stringify(game),result=A.claimAll(game);
 assert.equal(result.ok,true);assert.equal(result.count,2);assert.equal(result.points,2);
 assert.deepEqual(result.state.achievements.claimed,['kills-0','level-0','level-1']);
 assert.equal(result.state.gold,0);assert.equal(result.state.stats.kills,100);
 assert.equal(JSON.stringify(game),before);
 const repeated=A.claimAll(result.state);
 assert.equal(repeated.count,0);assert.equal(repeated.points,0);assert.equal(A.bonus(repeated.state),3);
});

test('online availability remains authoritative even when local progress qualifies',()=>{
 const game=fixture();game.onlineAchievements={entries:[
  {...A.catalog.find(a=>a.id==='level-0'),enabled:false,claimed:false,ready:false,progress:5},
  {...A.catalog.find(a=>a.id==='kills-0'),enabled:true,claimed:true,ready:false,progress:100}
 ]};
 const s=U.summary(game);assert.equal(s.ready,0);assert.equal(s.readyByCategory.all,0);
 assert.doesNotMatch(U.render({game}),/data-achievement-claim="/);
});
