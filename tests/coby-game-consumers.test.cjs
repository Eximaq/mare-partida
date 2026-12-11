'use strict';
const installGamePvp=require('./helpers/game-pvp-context.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const gameSource=fs.readFileSync(require.resolve('../game.js'),'utf8');
const renderer=require('../visual-completo-renderer.js'),visuals=require('../visual-completo.js');
const atlas=require('../assets/skins/visual-completo/coby/atlas.json');
function declaration(name){const start=gameSource.indexOf('  function '+name+'('),rest=gameSource.slice(start+3),next=rest.search(/\n  (?:async )?function /);return next<0?gameSource.slice(start):gameSource.slice(start,start+3+next);}
const actor=()=>({id:'coby-peer',characterId:'coby-owner',classId:'healer',area:'beach',hp:42.25,energy:17.5,appearance96:{gender:'masculino'},equipment:{weapon:{def:32,id:'staff'},visual_completo:{def:251,id:'coby'}}});

test('local Coby self skills keep the real class index, direction, clock and inventory label',()=>{
 const player=actor(),box={game:player,world:{time:10,hero:{direction:'north'}},session:{},
  scene:'hunt',ONLINE_GAME:null,MareVisualCompletoRenderer:renderer,MareVisualCompleto:visuals,MareSpriteCombatV2:{hurtProgress:()=>null},fruitPunchPose:()=>null,
  classCombat:{basicAction:()=> 'attack'},combatDirection:()=> 'east',lobby96:{walkPose:()=>({moving:false,time:0}),draw(_ctx,_player,options){return options;}},
  itemBase:item=>item.definition,hasEquipped:()=>false,escapeHTML:String,itemIcon:()=>'',BAG_CAPACITY:120};
 installGamePvp(box);vm.runInContext(['presentClassSkill','drawPaperDoll','visualItemDetail'].map(declaration).join('\n'),box);
 box.presentClassSkill(1,{type:'blessing'},null,.7);box.world.time=10.2;
 const expected=box.session.classSkillPose;
 assert.ok(expected,'self skill has a cosmetic presentation even without a combat controller');
 assert.equal(expected.index,1);assert.equal(expected.classId,'healer');
 const shown=box.drawPaperDoll({canvas:{}},0,0,'idle','south',0,null,null,null,true);
 assert.equal(shown.action,'skill');assert.equal(shown.skillIndex,1);assert.equal(shown.direction,'north');assert.equal(shown.timing.locked,true);
 assert.equal(renderer.pose(atlas,player,shown)?.action,'bless_healer_staff');
 const item={id:'coby',definition:{id:'visual_completo_coby',name:'Coby — Visual Completo',slot:'visual_completo',kind:'visual-completo',description:'Cosmético'}};
 const html=box.visualItemDetail(item);assert.match(html,/Todas as classes/);assert.doesNotMatch(html,/data-equip="coby"[^>]*disabled/);
 box.world.time=11;const finished=box.drawPaperDoll({canvas:{}},0,0,'walk','east',0,null,null,null,true);
 assert.equal(finished.skillIndex,null);assert.equal(finished.action,'walk');
});

test('remote Coby self casts use the replicated skill index instead of falling back to idle',()=>{
 const draws=[],ctx={save(){},restore(){},beginPath(){},ellipse(){},fill(){}};
 const box={ctx,MareVisualCompletoRenderer:renderer,MareAkuma:{byId:()=>null},MareSpriteCombatV2:{fruits:{}},MareSpriteCombatV2Data:{},world:{time:4},scene:'lobby',mapKey:()=> 'lobby',
  lobby96:{stepWalk:()=>({moving:false,time:0}),drawPeer(_ctx,_peer,opts){draws.push(opts);return true;}},
  MareHakiArt:{presentation:()=>null,drawBack(){},draw(){}},MareFruitBodyAura:{draw(){}},MareMapPlayerHud:{draw(){}},mapPlayerIdentity:()=>({}),reducedFX:false};
 installGamePvp(box);vm.runInContext(declaration('drawSharedLobbyPlayer'),box);
 const peer={...actor(),x:10,y:20,direction:'south',gait:{},attackTimeline:{},sampledAttack:{elapsed:.2,duration:.7,self:true,skillIndex:1,direction:'north'},hakiVisualAge:0};
 box.drawSharedLobbyPlayer(peer);
 assert.equal(draws.length,1);assert.equal(draws[0].action,'skill');assert.equal(draws[0].skillIndex,1);assert.equal(draws[0].direction,'north');
 assert.equal(renderer.pose(atlas,peer,draws[0])?.action,'bless_healer_staff');
});

test('missing Coby sources retain the owned skin identity across V6 consumers',async()=>{
 const {fixture}=require('./helpers/full-skin-v6-fixture.cjs');
 const {core,ctx,loads}=fixture({assetState:'failed'}),player=actor(),saved=JSON.stringify(player);
 await core.ready;assert.equal(await core.prepareVisual(player,{action:'idle',direction:'south'}),false);
 for(const consumer of ['world','world-silhouette','preview','shared-lobby'])assert.equal(core.draw(ctx,player,{consumer,action:'idle',direction:'south'}),false);
 assert.equal(core.drawPeer(ctx,player,{action:'idle',direction:'south'}),false);
 assert.equal(ctx.skinDraws.length,0);assert.equal(loads.length,0);
 assert.equal(JSON.stringify(player),saved);core.clearWorldVisual();
});
