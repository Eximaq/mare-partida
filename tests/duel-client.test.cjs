'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {validIntent}=require('../apps/account-client/game-session.js');
const UI=fs.existsSync(require('node:path').join(__dirname,'../duel-ui.js'))?require('../duel-ui.js'):{};
const SELF='11111111-1111-4111-8111-111111111111';
const OTHER='22222222-2222-4222-8222-222222222222';
const MATCH='33333333-3333-4333-8333-333333333333';
function online(){return {world:{mapId:'dressrosa-colosseum'},battle:{duelInstanceId:MATCH},duel:{available:true,
 serverNow:'2026-12-08T12:00:00Z',incoming:[],outgoing:[],arena:{id:MATCH,selfId:SELF,opponentId:OTHER,mapId:'dressrosa-colosseum',phase:'active',rules:{allowPotions:true,allowAkuma:false}},
 peers:[{id:OTHER,name:'Oponente',factionId:'pirate',classId:'gunner',level:50,connected:true,instanceId:MATCH,hp:100,maxHp:200,world:{mapId:'dressrosa-colosseum',position:{x:1500,y:1180}}}],result:null}};}

test('duel commands persist only explicit terms and never client damage or an altered acceptance',()=>{
 for(const allowPotions of [false,true])for(const allowAkuma of [false,true])
  assert.equal(validIntent('duel.execute',{op:'invite',targetId:OTHER,rules:{allowPotions,allowAkuma}}),true);
 for(const accept of [false,true])assert.equal(validIntent('duel.execute',{op:'respond',inviteId:MATCH,accept}),true);
 assert.equal(validIntent('duel.execute',{op:'attack',targetId:OTHER}),true);
 assert.equal(validIntent('duel.execute',{op:'cancel',inviteId:MATCH}),true);
 assert.equal(validIntent('duel.execute',{op:'leave'}),true);
 for(const payload of [{op:'invite',targetId:OTHER,allowPotions:'false',allowAkuma:true},{op:'invite',targetId:OTHER,allowAkuma:true},
  {op:'respond',inviteId:MATCH,accept:true,allowAkuma:true},{op:'attack',targetId:OTHER,damage:99999},{op:'leave',winnerId:SELF}])
  assert.equal(validIntent('duel.execute',payload),false);
});

test('duel targets include the same faction opponent but exclude other rooms and observers',()=>{
 assert.equal(typeof UI.presentation,'function');
 const state=online();state.duel.peers.push({...state.duel.peers[0],id:'outsider'},{...state.duel.peers[0],instanceId:'wrong-room'});
 const view=UI.presentation(state,SELF);
 assert.equal(view.targets.length,1);assert.equal(view.targets[0].id,OTHER);assert.equal(view.targets[0].source,'duel');
 assert.equal(view.targets[0].maxHP,200);
 assert.equal(UI.presentation(state,OTHER),null);
 state.battle.duelInstanceId='wrong-room';assert.equal(UI.presentation(state,SELF),null);
});

test('duel controls fail closed when arena terms have not arrived and enable only accepted options',()=>{
 assert.equal(typeof UI.controls,'function');
 const state=online();
 assert.deepEqual(UI.controls(state),{active:true,canAttack:true,allowPotions:true,allowAkuma:false,automatic:false});
 state.duel.arena.rules={allowPotions:false,allowAkuma:true};
 assert.equal(UI.controls(state).allowPotions,false);assert.equal(UI.controls(state).allowAkuma,true);
 state.duel.arena.phase='countdown';assert.equal(UI.controls(state).canAttack,false);
 state.duel.arena=null;assert.deepEqual(UI.controls(state),{active:true,canAttack:false,allowPotions:false,allowAkuma:false,automatic:false});
 state.battle.duelInstanceId=null;assert.equal(UI.controls(state).active,false);
});

test('invitation submit freezes selected terms, rejects duplicates and resets a stale account',async()=>{
 assert.equal(typeof UI.createController,'function');
 let resolve;const sent=[];
 let active={available:true,controlled:true,busy:false,pending:null,data:{character:{id:SELF},online:{duel:{available:true,arena:null}}},
  command:async(action,payload)=>{sent.push({action,payload});return new Promise(r=>resolve=r);}};
 const controller=UI.createController({session:()=>active});
 const rules={allowPotions:false,allowAkuma:true};
 const pending=controller.send({op:'invite',targetId:OTHER,rules});rules.allowPotions=true;
 assert.equal(controller.sending,true);assert.equal(await controller.send({op:'leave'}),null);
 assert.deepEqual(sent,[{action:'duel.execute',payload:{op:'invite',targetId:OTHER,rules:{allowPotions:false,allowAkuma:true}}}]);
 active={...active,data:{character:{id:OTHER},online:{duel:{available:true,arena:null}}}};
 controller.reset();resolve({duel:{inviteId:MATCH}});
 assert.equal(await pending,null);assert.equal(controller.sending,false);
});

test('duel results display once after an observed match and do not replay old history at login',()=>{
 assert.equal(typeof UI.createResultTracker,'function');
 const tracker=UI.createResultTracker(),state=online().duel;
 const result={matchId:MATCH,winnerId:SELF,result:'win',reason:'knockout',finishedAt:'2026-12-08T12:02:00Z'};
 assert.equal(tracker.update({...state,arena:null,result},SELF),null);
 assert.equal(tracker.update(state,SELF),null);
 const finished={...state,arena:null,result};
 assert.equal(tracker.update(finished,SELF).outcome,'win');
 assert.equal(tracker.update(finished,SELF),null);
 assert.equal(tracker.update(finished,OTHER),null);
 const cancelledTracker=UI.createResultTracker();cancelledTracker.update(state,SELF);
 const cancelled={...state,arena:null,result:{...result,result:'cancelled',winnerId:null,reason:'unavailable'}};
 assert.equal(cancelledTracker.update(cancelled,SELF).outcome,'cancelled');
 assert.equal(cancelledTracker.update(cancelled,SELF),null);
});

test('duel HUD uses the authoritative fighter without forbidden fruit bonuses and restores normal stats after exit',()=>{
 const {derived}=require('../apps/account-client/game-ui.js');
 const data={character:{id:SELF},online:{...online(),combatPreview:{rulesetId:'original-character-v1',stats:{maxHP:500,maxEnergy:200,defense:80}},
  duel:{...online().duel,self:{id:SELF,stats:{maxHP:300,maxEnergy:100,defense:40}}}}};
 const during=derived({},data);assert.equal(during.maxHP,300);assert.equal(during.maxEnergy,100);assert.equal(during.defense,40);
 data.online.battle.duelInstanceId=null;data.online.duel.arena=null;
 assert.equal(derived({},data).maxHP,500);
});

test('remote duel shots retain the player emission fallback when the native clip has no socket',()=>{
 let muzzle=null,origin;
 const peer={id:OTHER,facing:-1,equipment:{},duelShots:{draw(_ctx,actor,_now,_targets,options){origin=options.origin(actor,{id:SELF,x:100,y:200});}}};
 const scope=require('./helpers/game-pvp-context.cjs')({
  ONLINE_GAME:{data:{character:{id:SELF},online:{battle:{duelInstanceId:MATCH}}}},
  mapKey:()=>'dressrosa-colosseum',world:{mobs:[],hero:{x:100,y:100}},ctx:{},
  lobby96:{projectileOrigin:()=>muzzle},combatChest:actor=>actor,
  MareClassWeaponVfx:{style:()=>null},itemDefs:[]
 });
 scope.drawDuelPeerProjectiles([peer]);assert.deepEqual({...origin},{x:87,y:173});
 scope.world.hero.x=200;scope.drawDuelPeerProjectiles([peer]);assert.deepEqual({...origin},{x:113,y:173});
 muzzle={x:124,y:147};scope.drawDuelPeerProjectiles([peer]);assert.deepEqual({...origin},muzzle);
});

test('a confirmed self skill retains its complete-skin animation inside a manual duel',()=>{
 const vm=require('node:vm'),source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const start=source.indexOf('  function drawPaperDoll('),end=source.indexOf('  function drawPlayerSprite(',start);
 assert(start>=0&&end>start);
 const scope=require('./helpers/game-pvp-context.cjs')({
  ONLINE_GAME:{data:{character:{id:SELF},online:{battle:{duelInstanceId:MATCH}}}},mapKey:()=>'dressrosa-colosseum',
  scene:'battlefield',game:{hp:100,classId:'healer',area:'beach'},world:{time:.2,hero:{}},
  session:{classSkillPose:{index:0,classId:'healer',area:'beach',direction:'left',started:0,duration:.7}},
  fruitPunchPose:()=>null,MareVisualCompletoRenderer:{equipped:()=>true,skinId:()=> 'visual_completo_luffy'},
  MareSpriteCombatV2:{hurtProgress:()=>null},lobby96:{draw(_ctx,_player,options){return options;}}
 });
 vm.runInContext(source.slice(start,end),scope);
 const visual=scope.drawPaperDoll({canvas:{id:'world'}},100,100,'idle','front',.2,1,null,null,true);
 assert.equal(visual.action,'skill');assert.equal(visual.skillIndex,0);assert.equal(visual.direction,'left');
 assert(visual.progress>0&&visual.progress<1);assert.equal(scope.game.hp,100);
});

function lifecyclePresentation(){
 const vm=require('node:vm'),source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const start=source.indexOf('  function updateRecoveryNotice('),end=source.indexOf('  function drawWorld(',start);
 assert(start>=0&&end>start);
 const loading={dataset:{state:'ready'},classList:{toggle(){}},querySelector:()=>({textContent:''})};
 let frames=0;
 const scope=require('./helpers/game-pvp-context.cjs')({
  ONLINE_GAME:{data:null},scene:'lobby',game:null,session:null,
  mapKey:()=>scope.ONLINE_GAME.data.online.world.mapId,mapArtState:()=>'ready',
  $:()=>loading,ctx:{fillRect(){}},W:100,H:100,
  drawWorld:()=>frames++,drawPaperDollDiagnostics(){},livingWorld:{presented(){}},classCombatController:()=>null,
  recoveryNotice:{hidden:true,dataset:{}},recoveryTitle:{},recoveryTimer:{textContent:''}
 });
 vm.runInContext(source.slice(start,end),scope);
 return {scope,frames:()=>frames};
}

test('online presentation survives login and reset frames before a server snapshot exists',()=>{
 const {scope,frames}=lifecyclePresentation();
 const states=[
  ['online login before the first snapshot',{data:{character:{id:SELF},online:null}}],
  ['account reset',{data:null}],
  ['character selection',{data:{character:null,online:null}}],
  ['snapshot not yet assigned',{data:{character:{id:SELF}}}],
  ['battle not yet assigned',{data:{character:{id:SELF},online:{}}}],
  ['battle cleared',{data:{character:{id:SELF},online:{battle:null}}}],
  ['offline presentation',null]
 ];
 for(const scene of ['lobby','battlefield'])for(const [label,client] of states){
  scope.scene=scene;scope.ONLINE_GAME=client;
  assert.equal(scope.isGodValleyCombat(),false,label);
  assert.equal(scope.isDuelCombat(),false,label);
  assert.equal(scope.isOnlinePvpCombat(),false,label);
  scope.presentWorld();assert.equal(scope.recoveryNotice.hidden,true,label);
 }
 assert.equal(frames(),states.length*2,'the frame continues through each incomplete login/reset state');
});

test('PvP recovery clears on character reset and resumes only from the next authoritative arena',()=>{
 const {scope,frames}=lifecyclePresentation();
 scope.scene='battlefield';scope.game={id:SELF,area:'beach'};scope.session={respawn:2.8};
 scope.ONLINE_GAME.data={character:{id:SELF},online:online()};
 assert.equal(scope.isDuelCombat(),true);assert.equal(scope.isGodValleyCombat(),false);
 scope.presentWorld();assert.equal(scope.recoveryNotice.hidden,false);assert.equal(scope.recoveryTimer.textContent,'3 s');
 scope.game=null;scope.session=null;scope.ONLINE_GAME.data={character:{id:OTHER},online:null};
 for(let frame=0;frame<3;frame++)scope.presentWorld();
 assert.equal(scope.isOnlinePvpCombat(),false);assert.equal(scope.recoveryNotice.hidden,true);
 scope.game={id:OTHER,area:'beach'};scope.session={respawn:0};scope.scene='lobby';
 scope.ONLINE_GAME.data.online={world:{mapId:'lobby'},battle:{}};
 scope.presentWorld();assert.equal(scope.isOnlinePvpCombat(),false);
 scope.scene='battlefield';scope.session.respawn=1.6;
 scope.ONLINE_GAME.data.online={world:{mapId:'good-valley'},battle:{godValleyInstanceId:'next-arena'}};
 assert.equal(scope.isDuelCombat(),false);assert.equal(scope.isGodValleyCombat(),true);
 scope.presentWorld();assert.equal(scope.recoveryNotice.hidden,false);assert.equal(scope.recoveryTimer.textContent,'2 s');
 assert.equal(frames(),6);
});
