'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const Visual=require('../player-visual.js'),UI=require('../apps/account-client/game-ui.js');
const classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
function gameFunctions(names,scope){
  const parts=names.map(name=>{const start=source.indexOf('  function '+name+'('),end=source.indexOf('\n  function ',start+1);
    assert(start>=0&&end>start,name+' exists');return source.slice(start,end);});
  vm.runInNewContext(parts.join('\n'),scope);return scope;
}
function worldFixture(){
  const draws=[],prepared=[],ctx=createCanvas(300,230).getContext('2d');
  const scope={console,Math,ctx,world:{time:10,hero:{direction:'front'}},scene:'hunt',reducedFX:true,
    game:{id:'local',classId:'sword',area:'shore',hp:100,equipment:{weapon:{def:0}}},
    session:{haki:{}},fruitPunchPose:()=>scope.fruitPose||null,isOnlinePvpCombat:()=>true,isDuelCombat:()=>true,mapKey:()=> 'arena',
    MareVisualCompletoRenderer:{equipped:p=>!!p.skin,skinId:p=>p.skin},
    MareSpriteCombatV2:{hurtProgress:()=>null,fruits:{}},MareSpriteCombatV2Data:{},
    MareAkuma:{byId:()=>null},MareFruitBodyAura:{draw(){}},MareMapPlayerHud:{draw(){}},mapPlayerIdentity:()=>({}),
    classes:{sword:{skills:[{name:'Corte de Maré'},{name:'Arco do Horizonte'}]}},
    MarePlayerVisual:Visual,ONLINE_GAME:{data:{online:{battle:{duelInstanceId:'duel'}}}},
    lobby96:{ready:Promise.resolve(),stepWalk:Visual.stepWalk,walkPose:Visual.walkPose,
      draw(_ctx,p,o){draws.push({player:p,...o});return true;},drawPeer(_ctx,p,o){draws.push({player:p,...o});return true;},
      requestWorldVisual(_p,o){prepared.push(o);}}};
  const haki={MareSkillRemake:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../haki-art.js'),'utf8'),haki);
  scope.MareHakiArt=haki.MareHakiArt;
  gameFunctions(['presentClassSkill','drawPaperDoll','drawSharedLobbyPlayer','warmDuelPeerClips'],scope);
  return {scope,draws,prepared,draw:()=>scope.drawPaperDoll(ctx,100,180,'attack','front',.25,null,.5,{locked:true},true)};
}

test('accepted local skills keep both indices for every modular class, including self buffs',()=>{
  const f=worldFixture();
  for(const classId of classes)for(const index of [0,1])for(const self of [false,true]){
    f.scope.game.classId=classId;
    const clock=self?null:{locked:()=>true};f.scope.world.hero.combat=clock;
    f.scope.presentClassSkill(index,{name:'class skill'},clock,.5);
    const saved=JSON.stringify(f.scope.game);f.draw();const pose=f.draws.at(-1);
    assert.equal(pose.skillIndex,index,classId+' skill '+index+' self '+self);
    assert.equal(pose.action,'skill');assert.equal(pose.classId,classId);
    assert.equal(JSON.stringify(f.scope.game),saved,'presentation cannot change equipment or gameplay state');
  }
});

test('local confirmed automatic evasion selects the class dodge without replacing fruit casts or complete skins',()=>{
  const f=worldFixture();f.scope.session.haki.dodgeFX=.175;
  for(const classId of classes){
    f.scope.game.classId=classId;f.draw();const pose=f.draws.at(-1);
    assert.equal(pose.action,'dodge',classId);assert.equal(pose.progress,.5);assert.equal(pose.skillIndex,null);
  }
  f.scope.fruitPose={locked:true};f.draw();assert.equal(f.draws.at(-1).action,'attack-unarmed');
  f.scope.fruitPose=null;f.scope.game.skin='visual_completo_zoro';f.draw();assert.equal(f.draws.at(-1).action,'attack');
  delete f.scope.game.skin;f.scope.game.hp=0;f.draw();assert.notEqual(f.draws.at(-1).action,'dodge');
});

test('local defeat starts on continuous world time even while an accepted attack clock is still locked',()=>{
  const f=worldFixture(),s=f.scope;
  Object.assign(s,{DEV_ACTIVE:true,betaEquipped:()=>false,classCombatController:()=>({snapshot:()=>({
    locked:true,action:'attack',elapsed:.2,progress:.4,direction:'west'})}),basicAttackPose:()=>null});
  gameFunctions(['drawPlayerSpriteBase'],s);s.game.hp=0;s.world.hero.attackAnim=.2;
  s.drawPlayerSpriteBase(s.ctx,100,180);const pose=f.draws.at(-1);
  assert.equal(pose.action,'death');assert.equal(pose.time,10);assert.equal(pose.progress,null);
  s.world.time=10.72;s.drawPlayerSpriteBase(s.ctx,100,180);
  assert.equal(f.draws.at(-1).time,10.72,'the death clock cannot switch from attack-relative time mid-fall');
});

test('buffered peers present self skills and use confirmed evasion age without editing their snapshots',()=>{
  const f=worldFixture(),epoch=Date.parse('2026-12-13T12:00:00Z');
  for(const classId of classes)for(const skillIndex of [0,1]){
    const attack=UI.createPeerAttackPresentation(0);attack.update([],new Date(epoch).toISOString(),0);
    attack.update([{startedAt:epoch+100,duration:.5,direction:'west',self:true,skillIndex}],new Date(epoch+200).toISOString(),200);
    const peer={id:'peer',classId,hp:100,x:80,y:160,direction:'south',moving:false,gait:{},attackTimeline:attack,
      sampledAttack:attack.sample(250),hakiVisualAge:0,equipment:{weapon:{def:0}}};
    f.scope.drawSharedLobbyPlayer(peer);const pose=f.draws.at(-1);
    assert.equal(pose.action,'skill',classId);assert.equal(pose.skillIndex,skillIndex);assert.equal(pose.direction,'west');
    peer.haki={dodgeFX:.35};peer.hakiVisualAge=.175;const saved=JSON.stringify(peer.haki);
    f.scope.drawSharedLobbyPlayer(peer);assert.equal(f.draws.at(-1).action,'dodge');assert.equal(f.draws.at(-1).progress,.5);
    assert.equal(JSON.stringify(peer.haki),saved);
    peer.hakiVisualAge=.4;f.scope.drawSharedLobbyPlayer(peer);assert.equal(f.draws.at(-1).action,'skill','expired evasion releases the skill pose');
  }
});

test('duel warmup includes both modular skills, dodge and reload in all facings',async()=>{
  const f=worldFixture();f.scope.warmDuelPeerClips({id:'peer',instanceId:'duel',classId:'rogue',direction:'north'});
  await Promise.resolve();
  for(const direction of ['south','north','west','east'])for(const [action,skillIndex] of [['skill',0],['skill',1],['dodge'],['reload']])
    assert(f.prepared.some(p=>p.direction===direction&&p.action===action&&p.skillIndex===skillIndex),direction+' '+action+' '+skillIndex);
});

function facadeFixture(){
  const painted=[],prepared=[],skinPrepared=[];
  const runtime={ready:Promise.resolve(true),snapshot:()=>({state:'ready'}),canDraw:()=>true,
    getActionMeta:(_p,o)=>o.action==='death'?{durationMs:1440}:null,prepare:async(_p,o)=>{prepared.push(o);return true;},
    draw(_c,p,o){painted.push({player:p,...o});return true;}};
  const scope={MarePlayerV6Runtime:{create:()=>runtime},MareVisualCompletoRenderer:{equipped:p=>!!p.skin,
    prepare:async(_p,o)=>{skinPrepared.push(o);return true;},draw:()=>true},URL,Promise,Map,Set,WeakMap,Date};
  vm.runInNewContext(fs.readFileSync(require.resolve('../player-visual.js'),'utf8'),scope);
  return {view:scope.MarePlayerVisual.create(),painted,prepared,skinPrepared};
}

test('modular death consumes renderer duration while complete skins retain their own fall duration',async()=>{
  const f=facadeFixture(),p={id:'fallen',hp:0,classId:'rogue',equipment:{}},ctx=createCanvas(300,230).getContext('2d');
  await f.view.ready;f.view.draw(ctx,p,{action:'idle',time:10});f.view.draw(ctx,p,{action:'idle',time:10.72});
  assert(Math.abs(f.painted.at(-1).progress-.5)<1e-10,'the articulated fall must not finish at the old .9s duration');
  assert.equal(f.view.actionDuration({...p,skin:'visual_completo_zoro'},{action:'death'}),.9);
  f.view.draw(ctx,p,{action:'idle',time:20});assert.equal(f.painted.at(-1).progress,1);
  f.view.draw(ctx,{...p,hp:100},{action:'idle',time:21});f.view.draw(ctx,p,{action:'idle',time:22});
  assert.equal(f.painted.at(-1).progress,0,'a confirmed revival resets only the presentation clock');
});

test('world warmup prepares the new modular skill and defensive clips without requesting them from full skins',async()=>{
  const f=facadeFixture();await f.view.ready;
  await f.view.primeWorldVisual({id:'one',classId:'healer',equipment:{}}).promise;
  for(const direction of ['south','north','west','east'])for(const [action,skillIndex] of [['skill',0],['skill',1],['dodge'],['reload']])
    assert(f.prepared.some(p=>p.direction===direction&&p.action===action&&p.skillIndex===skillIndex),direction+' '+action+' '+skillIndex);
  await f.view.primeWorldVisual({id:'two',classId:'sword',skin:'visual_completo_zoro',equipment:{}}).promise;
  assert(f.skinPrepared.length>0);assert.equal(f.skinPrepared.some(p=>['dodge','reload'].includes(p.action)),false);
});

function replayFixture(){
  const state=(id,hp=100)=>({id,hp,maxHP:100,hero:{x:id==='a'?1450:1550,y:1180,direction:id==='a'?'right':'left',moving:false}});
  return {id:'duel',mapId:'dressrosa-colosseum',durationMs:2000,result:'win',actors:[{id:'a',classId:'sword',equipment:{}},{id:'b',classId:'rogue',equipment:{}}],
    frames:[{atMs:0,actors:[state('a'),state('b')],events:[]},
      {atMs:500,actors:[state('a'),state('b')],events:[{type:'miss',id:'b',actorId:'a',atMs:500}]},
      {atMs:1000,actors:[state('a'),state('b',0)],events:[]},
      {atMs:2000,actors:[state('a'),state('b',0)],events:[]}]};
}
test('replay evasion follows the confirmed missed target, and seeking uses the modular death duration',async()=>{
  const drawn=[],prepared=[],scope={structuredClone,MarePlayerVisual:{create:()=>({ready:Promise.resolve(),
    actionDuration:()=>1.44,prepareVisual:async(p,o)=>{prepared.push({id:p.id,...o});return true;},
    drawPeer(_c,p,o){drawn.push({id:p.id,...o});return true;}})}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../coliseu-arena.js'),'utf8'),scope);
  const canvas=createCanvas(780,420),stage={prepare:async()=>{},ground(){},props:()=>[],foreground(){},dispose(){}};
  const viewer=scope.MareColiseuArena.create({canvas,document:{hidden:false},requestFrame:()=>1,cancelFrame(){},
    loadMap:async()=>({layout:{width:3072,height:2304},createRenderer:()=>stage})});
  const battle=replayFixture(),saved=JSON.stringify(battle);
  try{
    await viewer.load(battle);viewer.seek(675);
    assert.equal(drawn.findLast(p=>p.id==='duel:b').action,'dodge');assert.equal(drawn.findLast(p=>p.id==='duel:b').progress,.5);
    assert.equal(drawn.findLast(p=>p.id==='duel:a').action,'idle','the attacker must not receive the missed target pose');
    assert(prepared.some(p=>p.id==='duel:b'&&p.action==='dodge'),'replay prepares confirmed dodge art before playing');
    viewer.seek(900);assert.equal(drawn.findLast(p=>p.id==='duel:b').action,'idle');
    viewer.seek(1200);assert.equal(drawn.findLast(p=>p.id==='duel:b').progress,200/1440);
    viewer.seek(2000);assert.equal(drawn.findLast(p=>p.id==='duel:b').progress,1);
    viewer.seek(1200);assert.equal(drawn.findLast(p=>p.id==='duel:b').progress,200/1440);
    assert.equal(JSON.stringify(battle),saved,'seeking cannot rewrite server health or recorded timestamps');
  }finally{viewer.dispose();}
});
