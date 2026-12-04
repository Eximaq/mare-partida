'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const gameSource=fs.readFileSync(require.resolve('../game.js'),'utf8');
const renderer=require('../visual-completo-renderer.js'),visuals=require('../visual-completo.js');
const atlas=require('./fixtures/coby-atlas.cjs');
function declaration(name){const start=gameSource.indexOf('  function '+name+'('),rest=gameSource.slice(start+3),next=rest.search(/\n  (?:async )?function /);return next<0?gameSource.slice(start):gameSource.slice(start,start+3+next);}
const actor=()=>({id:'coby-peer',characterId:'coby-owner',classId:'healer',area:'beach',hp:42.25,energy:17.5,appearance96:{gender:'masculino'},equipment:{weapon:{def:32,id:'staff'},visual_completo:{def:251,id:'coby'}}});

test('local Coby self skills keep the real class index, direction, clock and inventory label',()=>{
 const player=actor(),box={game:player,world:{time:10.2,hero:{direction:'south'}},session:{classSkillPose:{area:'beach',classId:'healer',index:1,direction:'north',started:10,duration:.7}},
  scene:'hunt',ONLINE_GAME:null,MareVisualCompletoRenderer:renderer,MareVisualCompleto:visuals,MareSpriteCombatV2:{hurtProgress:()=>null},fruitPunchPose:()=>null,
  classCombat:{basicAction:()=> 'attack'},combatDirection:()=> 'east',lobby96:{draw(_ctx,_player,options){return options;}},
  itemBase:item=>item.definition,hasEquipped:()=>false,escapeHTML:String,itemIcon:()=>'',BAG_CAPACITY:120};
 vm.createContext(box);vm.runInContext(['classSkillArt','drawPaperDoll','visualItemDetail'].map(declaration).join('\n'),box);
 const expected=box.classSkillArt(1,{type:'blessing'},null,null);
 assert.ok(expected,'self skill has a cosmetic presentation even without a combat controller');
 assert.equal(expected.skillIndex,1);assert.equal(expected.classId,'healer');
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
 const box={ctx,isGodValleyCombat:()=>false,MareVisualCompletoRenderer:renderer,MareAkuma:{byId:()=>null},MareSpriteCombatV2:{fruits:{}},MareSpriteCombatV2Data:{},world:{time:4},scene:'lobby',mapKey:()=> 'lobby',
  lobby96:{stepWalk:()=>({moving:false,time:0}),drawPeer(_ctx,_peer,opts){draws.push(opts);return true;}},
  MareHakiArt:{presentation:()=>null,drawBack(){},draw(){}},MareFruitBodyAura:{draw(){}},MareMapPlayerHud:{draw(){}},mapPlayerIdentity:()=>({}),reducedFX:false};
 vm.createContext(box);vm.runInContext(declaration('drawSharedLobbyPlayer'),box);
 const peer={...actor(),x:10,y:20,direction:'south',gait:{},attackTimeline:{},sampledAttack:{elapsed:.2,duration:.7,self:true,skillIndex:1,direction:'north'},hakiVisualAge:0};
 box.drawSharedLobbyPlayer(peer);
 assert.equal(draws.length,1);assert.equal(draws[0].action,'skill');assert.equal(draws[0].skillIndex,1);assert.equal(draws[0].direction,'north');
 assert.equal(renderer.pose(atlas,peer,draws[0])?.action,'bless_healer_staff');
});

function nativeFallbackFixture(){
 const nativeDraws=[],asset='assets/test-body.png',clip={modular:true,frames:1,fps:1,layers:{body:asset}};
 const directions=Object.fromEntries(['south','north','east','west'].map(d=>[d,clip]));
 const body={clips:Object.fromEntries(['idle','walk','attack-sword','attack-unarmed','attack-firearm','attack-daggers','attack-focus','attack-tech'].map(action=>[action,directions]))};
 const files={
  'player-pack.json':{id:'native-player96-v1',productionEnabled:true,renderer:'native96',assetRevision:'native96-1111111111111111',manifestRevision:'fixture',weaponRevision:'fixture',resources:{[asset]:[128,128]}},
  'manifest.json':{referenceHeight:96,frame:{width:128,height:128},visualRevision:'fixture',bodies:{masculino:body,feminino:body}},
  'appearance-catalog.json':{styles:[],productionEnabled:false,canonicalMirror:{allLayers:true}},'appearance-rig.json':{},'weapons.json':{revision:'fixture',classes:{healer:'focus'},items:[]}
 };
 const native={ready:Promise.resolve(),snapshot:()=>({last:{source:'native-fixture'}}),
  selectVisual(player,opts){return player.equipment?.visual_completo?null:{id:'native/'+opts.action+'/'+opts.direction,action:opts.action};},sourceKeyFor:source=>source.id,
  async prepareConfiguration([requested],options){const resolved=options.resolve(requested);return {coverage:[{source:resolved.source.id,omitted:[],unsupported:[]}],release(){},
   draw(ctx,player,opts){if(!native.selectVisual(player,opts))return false;nativeDraws.push({player,opts});return true;}};},
  drawStable(ctx,player,opts){if(!native.selectVisual(player,opts))return false;nativeDraws.push({player,opts});return true;},height:()=>96
 };
 const box={URL,AbortController,setTimeout,Date,performance:{now:()=>1000},console:{error(){}},
  fetch:async input=>{const url=new URL(input,'https://fixture.test/');return {ok:!url.pathname.includes('/coby/'),status:404,json:async()=>files[url.pathname.split('/').pop()]};},
  document:{createElement:()=>({}),head:{append(node){node.onload();}}},MareHeadgear:{hidden:()=>false},MareReworkNativeHD:{create:()=>native},MareLayers96:{validate(){}},MareWardrobe96:{create(){}},MareAppearance96:{skins:{},hairs:{}}
 };
 for(const name of ['luffy-animation.js','visual-completo-luffy.js','coby-animation.js','visual-completo-coby.js','visual-completo-renderer.js','paper-doll-96-lobby.js']){
  const file=path.join(__dirname,'..',name);if(fs.existsSync(file))vm.runInNewContext(fs.readFileSync(file,'utf8'),box,{filename:name});
 }
 return {box,core:box.MarePaperDoll96Lobby.create({baseURL:'https://fixture.test/',sharedLobby:true}),nativeDraws};
}

test('missing Coby assets preserve the native body in world, silhouette, portrait and peer consumers',async()=>{
 const {box,core,nativeDraws}=nativeFallbackFixture(),player=actor(),before=structuredClone(player),ctx={canvas:{width:300,height:320},save(){},restore(){},drawImage(){}};
 await core.ready;await box.MareVisualCompletoRenderer.prepare(player);
 core.primeWorldVisual(player);await new Promise(resolve=>setImmediate(resolve));
 for(const consumer of ['world','world-silhouette','preview','shared-lobby']){
  assert.equal(core.draw(ctx,player,{consumer,action:'idle',direction:'south'}),true,consumer);
  assert.equal(nativeDraws.at(-1).player.equipment.visual_completo,undefined);
  assert.equal(nativeDraws.at(-1).player.equipment.weapon.def,32);
 }
 assert.equal(core.drawPeer(ctx,player,{action:'idle',direction:'south'}),true);
 assert.deepEqual(player,before);core.clearWorldVisual();
});
