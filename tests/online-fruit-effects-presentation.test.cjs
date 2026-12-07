'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const UI=require('../apps/account-client/game-ui.js');
const EPOCH=Date.parse('2026-12-06T17:00:00Z'),S=EPOCH/1000,stamp=at=>new Date(EPOCH+at).toISOString();
const payload=jobs=>({fruitId:'akuma_mera_mera',advanced:{room:null,jobs:[],trails:[],expansion:{jobs:[],fields:[],dots:[],dome:null},rankS:{jobs,burns:[]}}});
function create(){assert.equal(typeof UI.createPeerFruitPresentation,'function','remote fruit effects require a bounded presentation clock');return UI.createPeerFruitPresentation();}
const fire=()=>({visualId:'fire:1',kind:'fireFist',started:S+.1,until:S+.9,duration:.8,x:50,y:30,hit:true,direction:[1,0],origin:{x:10,y:30},
 samples:[{at:S+.1,x:10,y:30,hit:false,shots:[]},{at:S+.5,x:50,y:30,hit:true,shots:[]}]});

test('a remote fruit effect between polls follows confirmed samples on the same buffered clock as its pose',()=>{
 const p=create();p.update(null,stamp(0),0);const input=payload([fire()]),before=structuredClone(input);p.update(input,stamp(750),750);
 assert.equal(p.sample(900).advanced.rankS.jobs.length,0,'future effects cannot appear before their accepted cast');
 const shown=p.sample(1000),job=shown.advanced.rankS.jobs[0];assert(job);assert(Math.abs(job.x-15)<.001);assert.equal(job.y,30);
 assert.equal(job.hit,false,'a future impact cannot leak into an earlier visual sample');assert(Math.abs(shown.now-(S+.15))<.00001);
 assert.equal(p.sample(1450).advanced.rankS.jobs[0].hit,true);
 assert.equal(p.sample(1800).advanced.rankS.jobs.length,0,'effects expire locally without waiting for another poll');
 assert.deepEqual(input,before,'sampling must never mutate the authoritative history');
});

test('fruit playback keeps its clock across repeated snapshots and clears on death or reconnect',()=>{
 const p=create();p.update(null,stamp(0),0);p.update(payload([fire()]),stamp(750),750);p.sample(1800);
 p.update(payload([fire()]),stamp(1850),1850);assert.equal(p.sample(1850).advanced.rankS.jobs.length,0);
 p.update(null,stamp(1900),1900);assert.equal(p.sample(1900),null);
 p.update(payload([fire()]),stamp(5000),5000);assert.equal(p.sample(5000).advanced.rankS.jobs.length,0,'returning users cannot replay expired attacks');
});

test('all remote rooms, fields, trails, dots and burns respect the server lifetime',()=>{
 const p=create(),active={started:S,until:S+1},expired={started:S-2,until:S-.1};
 const data={fruitId:'akuma_ope_ope',advanced:{room:active,jobs:[active,expired],trails:[active,expired],
  expansion:{dome:active,jobs:[active,expired],fields:[active,expired],dots:[active,expired]},rankS:{jobs:[active,expired],burns:[active,expired]}}};
 p.update(data,stamp(0),0);const shown=p.sample(0).advanced;
 assert(shown.room);assert(shown.expansion.dome);
 for(const list of [shown.jobs,shown.trails,shown.expansion.jobs,shown.expansion.fields,shown.expansion.dots,shown.rankS.jobs,shown.rankS.burns])assert.equal(list.length,1);
 const after=p.sample(2000).advanced;assert.equal(after.room,null);assert.equal(after.expansion.dome,null);
 for(const list of [after.jobs,after.trails,after.expansion.jobs,after.expansion.fields,after.expansion.dots,after.rankS.jobs,after.rankS.burns])assert.equal(list.length,0);
});

test('the existing local fruit adapter converts confirmed projectile release timestamps',()=>{
 const value={rankS:{jobs:[{started:S,until:S+1,shots:[{released:S+.25}]}]}};
 const shown=UI.fruitTimeline(value,EPOCH,10);assert.equal(shown.rankS.jobs[0].shots[0].released,10.25);
 assert.equal(value.rankS.jobs[0].shots[0].released,S+.25);
});

test('the main shared-world consumer samples fruit history for God Valley peers',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const start=source.indexOf('  function sharedLobbyPlayers('),end=source.indexOf('\n  function drawSharedLobbyPlayer(',start);let at=0;
 const id='valley-effects',online={battle:{godValleyInstanceId:id},godValley:null};
 const publish=fruitVisual=>{online.godValley={arena:{id},peers:[{id:'remote',connected:true,instanceId:id,hp:100,classId:'sword',attackPoses:[],fruitVisual,
  world:{mapId:'good-valley',position:{x:50,y:30},path:[],speed:0,direction:'right',serverNow:stamp(at),motionUntil:stamp(at)}}]};};
 const scope={ONLINE_GAME:{available:true,data:{character:{id:'self'},online}},sharedLobbyFrame:null,noSharedPlayers:new Set(),scene:'battlefield',world:{time:0},performance:{now:()=>at},
  mapKey:()=> 'good-valley',navigator:()=>({path:(_from,to)=>[to]}),lobby96:{retainPeers(){}},MareOnlineGameUI:UI,warmCombatImpactArt(){}};
 vm.runInNewContext(source.slice(start,end)+';globalThis.peers=sharedLobbyPlayers;',scope);
 publish(null);scope.peers();at=750;publish(payload([fire()]));scope.peers();at=1000;
 const peer=scope.peers()[0];assert(peer.sampledFruit?.advanced.rankS.jobs.length===1,'remote fruit artwork must reach the draw consumer');
 assert(Math.abs(peer.sampledFruit.advanced.rankS.jobs[0].x-15)<.001);
});

test('the war actor consumer samples fruit history on its attack clock',()=>{
 const P=require('../kingdom-war-presentation.js'),p=P.createActors({ui:UI}),id='war-effects',actor={id:'remote',hp:100,hero:{x:50,y:30},attackPoses:[]};
 p.update({id,mapId:'kingdom-war-bastion',serverNow:stamp(0),actors:[actor]},0);
 p.update({id,mapId:'kingdom-war-bastion',serverNow:stamp(750),actors:[{...actor,fruitVisual:payload([fire()])}]},750);
 const shown=p.sample(1000)[0];assert(shown.sampledFruit?.advanced.rankS.jobs.length===1);
 assert(Math.abs(shown.sampledFruit.advanced.rankS.jobs[0].x-15)<.001);
 p.update({id,mapId:'kingdom-war-bastion',serverNow:stamp(1100),actors:[{...actor,hp:0,fruitVisual:payload([fire()])}]},1100);
 assert.equal(p.sample(1100)[0].sampledFruit,null,'death immediately cancels the actor effect history');
});

test('an effect with no earlier confirmed sample cannot expose its future impact',()=>{
 const p=create();p.update(null,stamp(0),0);const effect=fire();effect.samples=effect.samples.slice(1);
 p.update(payload([effect]),stamp(750),750);
 assert.equal(p.sample(1000).advanced.rankS.jobs.length,0,'the first available impact sample must wait for its own timestamp');
 assert.equal(p.sample(1400).advanced.rankS.jobs[0].hit,true);
});

function declaration(file,name){const fs=require('node:fs'),source=fs.readFileSync(require.resolve(file),'utf8'),start=source.indexOf('function '+name+'(');assert(start>=0,name+' must be callable from its consumer');const tail=source.slice(start+1),end=tail.search(/\n  (?:  )?(?:async )?function /);return end<0?source.slice(start):source.slice(start,start+1+end);}

test('shared-world fruit art resolves local and allied UUID targets in both render layers',()=>{
 const vm=require('node:vm'),calls=[],self='11111111-1111-4111-8111-111111111111',ally='22222222-2222-4222-8222-222222222222';
 const scope={ctx:{},ONLINE_GAME:{data:{character:{id:self}}},game:{hp:100},world:{time:10,hero:{x:10,y:20},mobs:[{id:ally,x:900,y:900,hp:100}]},combatLine:()=>true,
  MareRankA:{draw(ctx,state,now,targets,layer,hero){calls.push({state,now,targets,layer,hero});}}};
 vm.runInNewContext(declaration('../game.js','drawSharedFruitEffects'),scope);
 const peers=[{id:ally,x:30,y:40,hp:100,sampledFruit:{now:S,advanced:{rankS:{jobs:[{targetId:self}]}}}}],before=structuredClone(peers);
 for(const layer of ['back','front'])scope.drawSharedFruitEffects(peers,layer);
 assert.deepEqual(calls.map(c=>c.layer),['back','front']);
 for(const call of calls){assert.equal(call.targets.find(t=>t.id===self).x,10);assert.equal(call.targets.find(t=>t.id===ally).x,30);assert.equal(call.hero.id,ally);}
 assert.deepEqual(peers,before);
});

test('war fruit art keeps authoritative UUIDs for every team and the local actor',()=>{
 const vm=require('node:vm'),calls=[],scope={root:{MareRankA:{draw(ctx,state,now,targets,layer,hero){calls.push({targets,layer,hero});}}}};
 vm.runInNewContext(declaration('../kingdom-war-ui.js','drawArenaFruitEffects'),scope);
 const actors=[{id:'11111111-1111-4111-8111-111111111111',hp:100,hero:{x:10,y:20},sampledFruit:{now:S,advanced:{}}},
 {id:'22222222-2222-4222-8222-222222222222',hp:100,hero:{x:30,y:40}}];
 for(const layer of ['back','front'])scope.drawArenaFruitEffects({},layer,actors);
 assert.deepEqual(calls.map(c=>c.layer),['back','front']);
 for(const call of calls){assert.equal(call.targets[0].id,actors[0].id);assert.equal(call.targets[1].id,actors[1].id);assert.equal(call.targets[1].x,30);assert.equal(call.hero.id,actors[0].id);}
});

test('the shared-world renderer keeps a sampled Bari barrier at its last confirmed position',async()=>{
 const vm=require('node:vm'),canvas=require('@napi-rs/canvas'),previousImage=global.Image;
 global.Image=canvas.Image;
 try{
  const A=require('../rank-a-system.js');await A.preload('akuma_bari_bari');
  const state={room:null,jobs:[],trails:[],expansion:{jobs:[{kind:'bariPush',x:50,y:100,last:S+.25,started:S,until:S+.75,direction:[1,0],origin:{x:10,y:100},targetId:'target',hit:false}],fields:[],dots:[],dome:null}};
  const actual=canvas.createCanvas(400,180),expected=canvas.createCanvas(400,180),target={id:'target',x:300,y:100,hp:100,alive:true},self={id:'self',x:10,y:100,hp:100,alive:true};
  const peer={id:'source',x:10,y:100,hp:100,sampledFruit:{now:S+.5,advanced:state}};
  const scope={ctx:actual.getContext('2d'),ONLINE_GAME:{data:{character:{id:'self'}}},game:{hp:100},world:{time:10,hero:self,mobs:[target]},combatLine:()=>true,MareRankA:A};
  vm.runInNewContext(declaration('../game.js','drawSharedFruitEffects'),scope);
  scope.drawSharedFruitEffects([peer],'front');
  A.draw(expected.getContext('2d'),state,S+.5,[target,peer,self],'front',peer);
  const expectedPixels=expected.getContext('2d').getImageData(0,0,400,180).data;
  assert(expectedPixels.some(v=>v),'the approved Bari PNG must really be rendered');
  const hash=pixels=>require('node:crypto').createHash('sha256').update(pixels).digest('hex');
  assert.equal(hash(actual.getContext('2d').getImageData(0,0,400,180).data),hash(expectedPixels),'remote art cannot extrapolate past the last server sample');
 }finally{global.Image=previousImage;}
});

test('lower fruit effects use confirmed samples, expire and never anticipate a new phase',()=>{
 const p=create();p.update(null,stamp(0),0);
 const shots=[{visualId:'doru:1',kind:'doru',started:S,until:S+2,x:100,y:30,phase:'root',elapsed:500,samples:[{at:S,x:10,y:30,phase:'flight',elapsed:0},{at:S+.5,x:100,y:30,phase:'root',elapsed:500}]}];
 const effects={shots,jobs:[],flags:[],buffs:[],actions:[{kind:'wolf',started:S,until:S+2,finished:S+.5,samples:[{at:S,direction:'right'},{at:S+.5,direction:'right',finished:S+.5}]}],jikiShots:[],bursts:[],food:[],marks:[],jikiCharge:null,
  genie:{kind:'genie',started:S,until:S+60,x:100,y:80,buffUntil:S+10,samples:[{at:S,x:10,y:80,attackRemaining:.5,attackDuration:1,walking:0,scale:1,direction:'right'},{at:S+.5,x:100,y:80,buffUntil:S+10,walking:.2,scale:1,direction:'right'}]}};
 const input={fruitId:'akuma_doru_doru',effects},before=structuredClone(input);p.update(input,stamp(750),750);
 const result=p.sample(1000);assert(result?.effects,'lower-only payloads must reach the shared presentation clock');
 assert.equal(result.advanced,undefined);assert.equal(result.effects.shots[0].phase,'flight');assert(Math.abs(result.effects.shots[0].x-37)<.001);
 assert.equal(result.effects.actions[0].finished,undefined,'future completion cannot be copied from the latest raw state');
 assert.equal(result.effects.genie.buffUntil,undefined,'future empowerment cannot be copied before its confirmed sample');
 assert.equal(result.effects.genie.at,S);
 assert.equal(p.sample(1450).effects.shots[0].phase,'root');assert.equal(p.sample(3000).effects.shots.length,0);
 p.update(null,stamp(3100),3100);assert.equal(p.sample(3100),null);assert.deepEqual(input,before);
});

test('both online consumers draw lower-only fruit payloads through the shared pure renderer',()=>{
 const vm=require('node:vm'),calls=[],art={draw(...args){calls.push(args);}},visual={now:S,effects:{shots:[{kind:'doru'}]}};
 const scope={ctx:{},ONLINE_GAME:{data:{character:{id:'self'}}},game:{hp:100},world:{time:10,hero:{x:10,y:20},mobs:[]},combatLine:()=>true,
  MareRankA:{draw(){throw Error('lower-only payload must not enter Rank A draw');}},MarePeerFruitArt:art};
 vm.runInNewContext(declaration('../game.js','drawSharedFruitEffects'),scope);
 const peer={id:'ally',x:30,y:40,hp:100,sampledFruit:visual};
 for(const layer of ['back','front'])scope.drawSharedFruitEffects([peer],layer);
 assert.equal(calls.length,2);assert.equal(calls[0][1],visual);assert.equal(calls[0][2].id,'ally');assert.equal(calls[0][4],'back');
 const war={root:{MareRankA:scope.MareRankA,MarePeerFruitArt:art}};
 vm.runInNewContext(declaration('../kingdom-war-ui.js','drawArenaFruitEffects'),war);
 for(const layer of ['back','front'])war.drawArenaFruitEffects({},layer,[{...peer,hero:{x:30,y:40}}]);
 assert.equal(calls.length,4);assert.equal(calls[2][2].x,30);assert.equal(calls[2][3][0].id,'ally');
});

test('confirmed Phoenix visual tails survive a poll after the logical action has ended',async()=>{
 const canvas=require('@napi-rs/canvas'),previousImage=global.Image;global.Image=canvas.Image;
 try{
  const A=require('../rank-a-system.js');await A.preload('akuma_tori_phoenix');
  const cases=[['phoenixDash',.7,.97,.8,{hit:true}],['phoenixEnergy',1.2,1.4,1.3,{next:6}],['phoenixTotem',7,7.5,7.2,{next:8}]];
  for(const [kind,duration,visualDuration,age,extra]of cases){
   const p=UI.createPeerFruitPresentation(0),hero={id:'source',x:370,y:380,hp:100},target={id:'target',x:450,y:380,hp:100,alive:true};
   const job={id:1,visualId:'phoenix:1',kind,started:S,until:S+duration,visualUntil:S+visualDuration,duration,x:370,y:380,direction:[1,0],origin:{x:370,y:380},targetId:'target',...extra,
    samples:[{at:S+duration,x:370,y:380,direction:[1,0],shots:[],...extra}]};
   p.update({...payload([job]),fruitId:'akuma_tori_phoenix'},stamp(age*1000),age*1000);
   const view=p.sample(age*1000),c=canvas.createCanvas(750,750),ctx=c.getContext('2d');
   for(const layer of ['back','front'])A.draw(ctx,view.advanced,view.now,[hero,target],layer,hero);
   assert(ctx.getImageData(0,0,750,750).data.some(v=>v),kind+' must keep its approved final art after the logical action end');
   const stable=view.advanced.rankS;assert.equal(p.sample(age*1000+10).advanced.rankS,stable,'the visual-only tail state remains stable across frames');
   p.update(null,stamp(age*1000+20),age*1000+20);assert.equal(p.sample(age*1000+20),null,'cancellation drops the entire presentation');
  }
 }finally{global.Image=previousImage;}
});

test('a same-fruit cancellation between polls cannot resurrect a previously observed Phoenix tail',()=>{
 require('../rank-s-rework.js');const R=global.MareRankSRework,paints=[];
 const old={id:1,kind:'phoenixDash',started:S,duration:.7,until:S+.7,origin:{x:100,y:100},direction:[1,0],targetId:'target',hit:true};
 const state={time:S+.6,jobs:[old],presentationTails:[]};R.observe(state,S+.6);
 state.jobs=[{...old,id:2,started:S+.8,until:S+1.5,hit:false}];state.time=S+.8;
 R.observe(state,S+.8);R.tail({},state,S+.8,[{id:'target',x:200,y:100,hp:100}],'front',{x:100,y:100},(...args)=>paints.push(args),{},()=>[]);
 assert.equal(paints.length,0,'an ID removed by the server must not keep its old visual tail');
});

for(const includePrevious of [true,false])test('an early Phoenix removal stays cancelled through persisted history, projection and drawing '+includePrevious,()=>{
 const Visual=require('../fruit-visuals.cjs');require('../rank-s-rework.js');
 const R=global.MareRankSRework,paints=[],p=UI.createPeerFruitPresentation(0);
 const job={id:1,kind:'phoenixDash',started:S,duration:.7,until:S+.7,origin:{x:100,y:100},
  direction:[1,0],targetId:'target',hit:true};
 const original=structuredClone(job),f={id:'akuma_tori_phoenix',advanced:{rankS:{jobs:[job],burns:[]}}};
 Visual.observe(f,[],f.advanced,S+.55);
 p.update(Visual.view(f,S+.55),stamp(550),550);
 const visible=p.sample(550).advanced.rankS;R.observe(visible,S+.55);
 const before=includePrevious?Visual.collect(f.advanced):[];
 f.advanced.rankS.jobs=[];Visual.observe(f,before,f.advanced,S+.6);
 // The public reader sanitizes stored JSON again; a cancellation must survive it.
 const persisted=JSON.parse(JSON.stringify(f));
 p.update(Visual.view(persisted,S+.8),stamp(800),800);
 const shown=p.sample(800);R.observe(shown.advanced.rankS,shown.now);
 R.tail({},shown.advanced.rankS,shown.now,[{id:'target',x:200,y:100,hp:100}],'front',
  {x:100,y:100},(...args)=>paints.push(args),{},()=>[]);
 assert.equal(paints.length,0,'the real presentation history must not repaint an early-removed Phoenix impact');
 assert.equal(shown.advanced.rankS.presentationTails.length,0);
 assert.deepEqual(job,original,'visual cancellation cannot mutate the authoritative job');
});
