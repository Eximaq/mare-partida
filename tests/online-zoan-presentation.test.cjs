'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const UI=require('../apps/account-client/game-ui.js');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
function declaration(name){const start=source.indexOf('  function '+name+'('),rest=source.slice(start+3),next=rest.search(/\n  (?:async )?function /);assert(start>=0);return next<0?source.slice(start):source.slice(start,start+3+next);}
const cases=[['akuma_tori_phoenix','phoenix','dash'],['akuma_ryu_ryu','ryu','bite'],['akuma_ryu_ryu','ryu','tail'],
 ['akuma_ushi_giraffe','ushi','headbutt'],['akuma_neko_leopard','neko','dash'],['akuma_ushi_bison','bison','dash'],
 ['akuma_inu_wolf','wolf','charge'],['akuma_uma_uma','uma','special']];

test('the local online fruit adapter retains the server confirmed special animation',()=>{
 for(const [fruitId,,action] of cases){
  const b={hp:100,area:'good-valley',fruit:{id:fruitId,transformed:true},events:[{type:'fruit',seq:1,fruitId,key:'1',action,startedAt:1000,duration:.7,direction:'back'}]};
  const pose=UI.fruitCastPose(b,1100);
  assert.equal(pose?.action,action,fruitId+' '+action);
 }
});

test('remote Zoan attacks use the authored special instead of the generic basic attack',()=>{
 for(const [fruitId,key,action] of cases){
  const drawn=[],ctx={save(){},restore(){},beginPath(){},ellipse(){},fill(){}};
  const scope={ctx,ONLINE_GAME:{data:{online:{battle:{godValleyInstanceId:'valley-room'}}}},MareVisualCompletoRenderer:{skinId:()=>null,equipped:()=>false},
   MareAkuma:{byId:()=>({id:fruitId})},MareSpriteCombatV2:{fruits:{[fruitId]:key},draw(_ctx,_key,_x,_y,pose){drawn.push(pose);return true;}},
   MareSpriteCombatV2Data:{[key]:{world_scale:1,worldHeight:96}},zoanVisualScale:()=>1,
   world:{time:5},scene:'battlefield',mapKey:()=> 'good-valley',lobby96:{stepWalk:()=>({moving:false,time:0})},
   MareHakiArt:{presentation:()=>null,drawBack(){},draw(){}},MareFruitBodyAura:{draw(){}},
   MareMapPlayerHud:{draw(){}},mapPlayerIdentity:()=>({}),reducedFX:false};
  require('./helpers/game-pvp-context.cjs')(scope);vm.runInContext(declaration('drawSharedLobbyPlayer'),scope);
  scope.drawSharedLobbyPlayer({id:'remote',classId:'sword',fruitId,zoanTransformed:true,x:300,y:400,gait:{},hp:100,maxHp:100,
   attackTimeline:{},sampledAttack:{startedAt:1000,elapsed:.1,duration:.7,direction:'back',action,special:true},hakiVisualAge:0});
  assert.equal(drawn[0]?.action,action,fruitId+' '+action);
  assert.equal(drawn[0].direction,'back');
  assert(Math.abs(drawn[0].progress-1/7)<1e-9);
 }
});

test('the local replay waits for the confirmed special clip and keeps its direction',()=>{
 const requested=[],scope={session:{onlineFruitPose:{fruitId:'akuma_tori_phoenix',action:'dash',startedAt:1000,duration:.7,direction:'back',deadline:8}},
  world:{time:5},game:{hp:100,zoanTransformed:true,equipment:{akuma_no_mi:{}}},itemDefs:[],
  MareAkuma:{itemData:()=>({id:'akuma_tori_phoenix'})},MareSpriteCombatV2:{fruits:{akuma_tori_phoenix:'phoenix'},status(key,action,direction){requested.push([key,action,direction]);return 'ready';}}};
 vm.runInNewContext(declaration('presentOnlineFruitPose'),scope);scope.presentOnlineFruitPose();
 assert.deepEqual(requested,[['phoenix','dash','back']]);
 assert.equal(scope.session.onlineZoanSkill.action,'dash');
 assert.equal(scope.session.onlineFruitPose.played,true);
});

function drawWarActor({action='dash',direction='back',ready=()=>true,fruitId='akuma_tori_phoenix',transformed=true,copies=1,clock=()=>1100,fruitArt}={}){
 const warSource=fs.readFileSync(require.resolve('../kingdom-war-ui.js'),'utf8'),start=warSource.indexOf('    function drawArena(){'),end=warSource.indexOf('    async function read(){',start);
 assert(start>=0&&end>start);
 const forms=[],native=[],auras=[],ctx={fillRect(){},strokeText(){},fillText(){}},actor={id:'self',name:'Phoenix',side:'attack',hp:100,maxHP:100,fruitId,transformed,
  hero:{x:300,y:400,direction:'right',moving:false},pose:{startedAt:1000,duration:.7,elapsed:.1,direction,action,special:true}};
 const doll={drawPeer(_ctx,peer,pose){native.push({peer,pose});return true;},retainPeers(){}};
 const scope={raf:0,dialog:{open:true},view:'map',doc:{hidden:false},data:{now:1100,me:{id:'self'},arena:{id:'war-one',actors:Array.from({length:copies},(_,i)=>({...actor,id:'actor-'+i}))}},received:1100,
  doll,actorPresentation:null,presentation:{draw(_ctx,shown,_seconds,{drawActor}){shown.actors.forEach(a=>drawActor(ctx,a));}},ctx,elapsed:clock,
  canvas:{width:800,height:600,clientWidth:800},cameraMode:'overview',environmentPaused:false,reducedMotion:{matches:false},performance:{now:()=>1100},requestArenaFrame(){},drawArenaFruitEffects(){},
  root:{MarePeerFruitArt:fruitArt,MareSpriteCombatV2:{fruits:{akuma_tori_phoenix:'phoenix'}},MareSpriteCombatV2Data:{phoenix:{world_scale:1.2}},
   MareFruitBodyAura:{draw(_ctx,id,x,y,time,scale,body,options){auras.push({id,x,y,time,scale,body,options});}},
   MareZoanArt:{draw(_ctx,id,x,y,pose){forms.push({id,x,y,...pose});return ready(pose.action);}}}};
 vm.runInNewContext(warSource.slice(start,end),scope);scope.drawArena();return {forms,native,auras};
}

test('the war renderer preserves a confirmed Zoan special and keeps its form while the clip loads',()=>{
 const ready=drawWarActor();assert.equal(ready.forms[0]?.action,'dash');assert.equal(ready.forms[0].direction,'back');
 assert.equal(ready.forms[0].scale,1.2);assert.equal(ready.native.length,0);
 const loading=drawWarActor({ready:action=>action==='idle'});
 assert.deepEqual(loading.forms.map(p=>p.action),['dash','idle'],'use the approved form idle while its special is loading');
 assert.equal(loading.native.length,0,'a cold transformed clip must not replace the actor with their human body');
});

test('war fighters retain the approved body aura for elemental and Paramecia fruit users',()=>{
 for(const fruitId of ['akuma_yami_yami','akuma_mera_mera','akuma_hie_hie','akuma_beta_beta','akuma_gura_gura']){
  const drawn=drawWarActor({fruitId,transformed:false});
  assert.equal(drawn.auras.length,1,fruitId+' must reach the shared approved aura renderer');
  assert.equal(drawn.auras[0].id,fruitId);assert.equal(drawn.auras[0].scale,1);
  assert.equal(drawn.auras[0].body({},12,34),true);
  assert.equal(drawn.native.at(-1).pose.x,12);assert.equal(drawn.native.at(-1).pose.y,34);
 }
});

test('one war frame shares one visual clock across every body and aura',()=>{
 let now=1100;const drawn=drawWarActor({copies:24,clock:()=>{now+=25;return now;}});
 assert.equal(new Set(drawn.auras.map(p=>p.time)).size,1,'same-frame aura surfaces must reuse their quantized clock');
});

test('the local Wolf replay accepts a shortened confirmed charge without restarting it',()=>{
 const epoch=Date.parse('2026-12-06T17:00:00Z'),fruitId='akuma_inu_wolf',started=5;
 const b={seq:5,hp:100,area:'good-valley',fruit:{id:fruitId,time:epoch+500,transformed:true,effects:{}},
  events:[{type:'fruit',seq:4,fruitId,key:'1',action:'charge',direction:'right',startedAt:epoch,duration:.533}]};
 const scope={ONLINE_GAME:{data:{online:{world:{serverNow:new Date(epoch+500).toISOString()}}}},onlineBattleSeq:3,
  session:{onlineFruitPose:{fruitId,startedAt:epoch,area:b.area,duration:1.5,played:true,deadline:9},onlineZoanSkill:{action:'charge',started,duration:1.5}},
  world:{time:5.25,hero:{},mobs:[]},game:{},MareOnlineGameUI:UI,syncZoanTransition(){}};
 vm.runInNewContext(declaration('syncOnlineFruit'),scope);scope.syncOnlineFruit(b);
 assert.equal(scope.session.onlineFruitPose.duration,.533);
 assert.equal(scope.session.onlineZoanSkill.duration,.533);
 assert.equal(scope.session.onlineZoanSkill.started,started,'a revised end cannot reset the first animation frame');
 assert.equal(scope.session.onlineFruitPose.played,true);
});


test('the war body consumer allows an approved Beri replacement without painting the native body over it',()=>{
 let replacements=0;
 const output=drawWarActor({fruitId:'akuma_beri_beri',transformed:false,fruitArt:{drawBody(){replacements++;return true;}}});
 assert.equal(replacements,1);assert.equal(output.native.length,0);
});

test('the God Valley body consumer uses the same approved replacement adapter',()=>{
 let replacements=0,native=0;const ctx={save(){},restore(){},beginPath(){},ellipse(){},fill(){}};
 const scope={ctx,ONLINE_GAME:{data:{online:{battle:{godValleyInstanceId:'valley-room'}}}},MareVisualCompletoRenderer:{skinId:()=>null,equipped:()=>false},MareAkuma:{byId:()=>({id:'akuma_beri_beri'})},
  MareSpriteCombatV2:{fruits:{}},MareSpriteCombatV2Data:{},world:{time:5},scene:'battlefield',mapKey:()=> 'good-valley',
  lobby96:{stepWalk:()=>({moving:false,time:0}),drawPeer(){native++;return true;}},MareHakiArt:{presentation:()=>null,drawBack(){},draw(){}},
  MareFruitBodyAura:{draw(){}},MareMapPlayerHud:{draw(){}},mapPlayerIdentity:()=>({}),reducedFX:false,
  MarePeerFruitArt:{drawBody(){replacements++;return true;}}};
 require('./helpers/game-pvp-context.cjs')(scope);vm.runInContext(declaration('drawSharedLobbyPlayer'),scope);
 scope.drawSharedLobbyPlayer({id:'remote',classId:'sword',fruitId:'akuma_beri_beri',x:300,y:400,gait:{},hp:100,maxHp:100,hakiVisualAge:0});
 assert.equal(replacements,1);assert.equal(native,0);
});
