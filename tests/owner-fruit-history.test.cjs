'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../rank-a-system.js');
const UI=require('../apps/account-client/game-ui.js'),RankS=require('../rank-s-system.js'),Visual=require('../fruit-visuals.cjs');
const EPOCH=Date.parse('2026-12-10T17:00:00Z'),S=EPOCH/1000,stamp=ms=>new Date(EPOCH+ms).toISOString();
function history(battle){assert.equal(typeof UI.advancedFruitHistory,'function','the owner needs the same confirmed history as peers');return UI.advancedFruitHistory(battle);}
test('a real Mera effect that finishes between polls remains visible to its owner without changing battle state',()=>{
 const target={id:'target',x:320,y:180,hp:10000,alive:true,defense:0},hero={x:100,y:180,direction:'right'};
 const ctx={fruit:'akuma_mera_mera',key:'1',now:S,hero,target,enemies:[target],stats:{physical:100,elemental:100,attack:100},
  clear:()=>true,hit:()=>{},move:()=>{},walkable:()=>true};
 const state=RankS.create(),f={id:ctx.fruit,time:EPOCH,advanced:{room:null,jobs:[],trails:[],rankS:state}},battle={hp:100,respawn:0,fruit:f};
 assert.equal(RankS.cast(state,ctx),true);
 for(let ms=0;ms<=1100;ms+=50){const before=Visual.collect(f.advanced);RankS.step(state,{...ctx,now:S+ms/1000});Visual.observe(f,before,f.advanced,S+ms/1000,[target]);f.time=EPOCH+ms;}
 assert.equal(state.jobs.length,0,'the authoritative projectile has already finished');
 const before=structuredClone(battle),payload=history(battle),p=UI.createPeerFruitPresentation(350);
 p.update(null,stamp(0),0);p.update(payload,stamp(1100),1100);
 const shown=p.sample(1100);assert.equal(shown.advanced.rankS.jobs.length,1,'history recovers the finished cast at the presentation time');
 assert.equal(shown.advanced.rankS.jobs[0].kind,'fireFist');
 assert.equal(p.sample(1800).advanced.rankS.jobs.length,0,'the recovered effect expires without another snapshot');
 assert.deepEqual(battle,before,'rendering is not allowed to extend cooldowns or replay damage');
});
test('old-server absence differs from an explicitly empty or cancelled history',()=>{
 assert.equal(history({hp:100,fruit:{id:'akuma_ope_ope'}}),null,'old snapshots use the existing live-state fallback');
 const empty=history({hp:100,fruit:{id:'akuma_ope_ope',visualHistory:[]}});
 assert.ok(empty);assert.equal(empty.advanced.jobs.length,0);assert.equal(empty.advanced.rankS.jobs.length,0);
 assert.equal(history({hp:0,fruit:{id:'akuma_ope_ope',visualHistory:[]}}),null,'death cancels playback');
 assert.equal(history({hp:100,respawn:3,fruit:{id:'akuma_ope_ope',visualHistory:[]}}),null,'respawning cancels playback');
});
test('owner history preserves every supported layer while ignoring malformed records',()=>{
 const v=kind=>({kind,visualId:kind,started:S,until:S+1,samples:[{at:S,x:100,y:200}]}),entries=[
  ['room','room'],['jobs','gamma'],['trails','shambles'],['dome','dome'],['expansionJobs','hydra'],['fields','gas'],['dots','corrosion'],['rankSJobs','phoenixTotem'],['burns','burn']
 ];
 const payload=history({hp:100,fruit:{id:'akuma_ope_ope',visualHistory:[...entries.map(([lane,kind])=>({lane,effect:v(kind)})),null,{lane:'unknown',effect:v('unknown')},{lane:'jobs',effect:null}]}}),a=payload.advanced;
 assert.equal(a.room.kind,'room');assert.equal(a.expansion.dome.kind,'dome');
 assert.deepEqual([a.jobs,a.trails,a.expansion.jobs,a.expansion.fields,a.expansion.dots,a.rankS.jobs,a.rankS.burns].map(list=>list.map(e=>e.kind)),
  [['gamma'],['shambles'],['hydra'],['gas'],['corrosion'],['phoenixTotem'],['burn']]);
});
test('confirmed Hie history renders across target clocks and ends when the server breaks the freeze',()=>{
 const target={id:'target',x:180,y:180,hp:10000,alive:true,defense:0},hero={x:100,y:180,direction:'right'};
 const context={fruit:'akuma_hie_hie',key:'3',now:S,hero,target,enemies:[target],stats:{physical:100,elemental:100,attack:100},
  clear:()=>true,hit:()=>{},move:()=>{},walkable:()=>true};
 const state=RankS.create(),fruit={id:context.fruit,time:EPOCH,advanced:{room:null,jobs:[],trails:[],rankS:state}},battle={hp:100,respawn:0,fruit};
 assert.equal(RankS.cast(state,context),true);
 const before=Visual.collect(fruit.advanced);RankS.step(state,{...context,now:S+.1});Visual.observe(fruit,before,fruit.advanced,S+.1,[target]);fruit.time=EPOCH+100;
 const presentation=UI.createPeerFruitPresentation(350);presentation.update(null,stamp(0),0);presentation.update(history(battle),stamp(100),100);
 const shown=presentation.sample(500),job=shown.advanced.rankS.jobs[0],painted=[];
 assert.equal(job.kind,'hieFreeze');
 const localTarget=UI.fruitTimeline(target,EPOCH+100,100),unchanged=structuredClone(localTarget);
 global.MareRankSRework.draw({},job,shown.now-job.started,[localTarget],'front',hero,(...args)=>painted.push(args));
 assert.equal(painted.length,1,'the epoch-based history must not be suppressed by a target status on world.time');
 assert.deepEqual(localTarget,unchanged,'drawing must not rewrite combat statuses to another clock');
 target.rankSFreezeUntil=0;Visual.observe(fruit,Visual.collect(fruit.advanced),fruit.advanced,S+.4,[target]);fruit.time=EPOCH+400;
 presentation.update(history(battle),stamp(400),400);
 assert.equal(presentation.sample(600).advanced.rankS.jobs.length,1,'the confirmed freeze remains visible before its historical break');
 assert.equal(presentation.sample(800).advanced.rankS.jobs.length,0,'an early thaw stops history playback at its confirmed time');
 const localJob={...job,started:100,until:105};delete localJob.visualId;painted.length=0;
 global.MareRankSRework.draw({},localJob,.2,[{...localTarget,rankSFreezeUntil:0}],'front',hero,(...args)=>painted.push(args));
 assert.equal(painted.length,0,'local combat still observes immediate freeze breaks');
});
