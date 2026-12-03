'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const bridge=`  window.__zoanMapQA={enterHunt,returnLobby,performFruitSkill,drawWorld,drawPlayerSpriteBase,drawMobArt,drawSharedLobbyPlayer,
    syncFruitVfx,toggleZoanTransform,stepRankA,newItem,navigator,
    get game(){return game},get session(){return session},get world(){return world},get defs(){return itemDefs},get active(){return autoPlay}};
  window.__mareDiagnostics=`;
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}}),requests=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  await page.route('**/game.js*',async route=>{
   const response=await route.fetch(),source=await response.text();
   await route.fulfill({response,body:source.replace('  window.__mareDiagnostics=',bridge)
     .replace('function tick(dt){','function tick(dt){if(window.__pauseZoanMapQA)return;')});
  });
  await page.goto(process.env.MARE_TEST_URL||'http://127.0.0.1:8158/',{waitUntil:'domcontentloaded'});
  await page.locator('#characterName').fill('Zoan HD QA');
  await page.locator('#nextToClass').click();
  await page.locator('#nextToAppearance').click();
  await page.locator('#createCharacter').click();
  await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(()=>window.__zoanMapQA?.game?.name==='Zoan HD QA');
  await page.evaluate(()=>{window.__pauseZoanMapQA=true;__zoanMapQA.enterHunt();});
  const active=()=>page.evaluate(()=>__zoanMapQA.active);
  assert.equal(await active(),true);
  await page.locator('#autoToggle').click();
  assert.equal(await active(),false);
  await page.evaluate(()=>{const q=__zoanMapQA;q.returnLobby();q.enterHunt();});
  assert.equal(await active(),false);

  const health=page.locator('[data-potion-option=health]'),mana=page.locator('[data-potion-option=mana]');
  await page.locator('#potionSettingsToggle').click();
  assert.equal(await health.locator('input').inputValue(),'70');
  assert.equal(await mana.locator('input').inputValue(),'30');
  assert.equal(await health.locator('button').getAttribute('aria-pressed'),'true');
  assert.equal(await mana.locator('button').getAttribute('aria-pressed'),'true');
  await health.locator('input').fill('65');
  await mana.locator('button').click();
  await page.locator('#potionSettingsForm [type=submit]').click();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__zoanMapQA?.game?.name==='Zoan HD QA');
  await page.evaluate(()=>{window.__pauseZoanMapQA=true;__zoanMapQA.enterHunt();});
  assert.equal(await active(),false);
  await page.locator('#potionSettingsToggle').click();
  assert.equal(await health.locator('input').inputValue(),'65');
  assert.equal(await mana.locator('button').getAttribute('aria-pressed'),'false');
  await page.keyboard.press('Escape');

  const actual=await page.evaluate(async()=>{
   const q=__zoanMapQA,S=MareSpriteCombatV2,fruit='akuma_tori_phoenix';
   const prepared=await Promise.all([...Object.values(S.fruits),'helmeppo'].map(key=>S.prepare(key)));
   if(prepared.some(ok=>!ok))throw Error('Falha ao decodificar algum dos dez atores');
   q.game.equipment.akuma_no_mi=q.newItem(q.defs.find(d=>d.fruitId===fruit));
   q.syncFruitVfx();
   if(!q.game.zoanTransformed&&!await q.toggleZoanTransform())throw Error('Transformação indisponível');
   q.session.zoanTransition=null;
   q.game.energy=1000;q.game.fruitCooldowns={};
   const nav=q.navigator(),p=nav.nearest(nav.map.spawn);
   const point=[{x:p.x+32,y:p.y},{x:p.x-32,y:p.y},{x:p.x,y:p.y+32},{x:p.x,y:p.y-32}].find(to=>nav.walkable(to.x,to.y)&&nav.clear(p,to));
   if(!point)throw Error('O mapa não tem linha de visão para o cenário');
   Object.assign(q.world.hero,p,{direction:'right',walking:0});
   const target={...point,type:'cesar',id:'phoenix-qa-target',area:q.game.area,alive:true,hp:100000,maxHP:100000,defense:0,magicDefense:0};
   q.world.mobs=[target];q.world.target=target;
   q.drawWorld();
   const c=document.createElement('canvas').getContext('2d'),paths=[],draw=c.drawImage.bind(c);
   c.drawImage=(im,...args)=>{paths.push(new URL(im.src).pathname);draw(im,...args);};
   if(!q.drawPlayerSpriteBase(c,140,140))throw Error('Fênix não desenhou em repouso');
   const cast=await q.performFruitSkill(true,'1');
   q.world.time+=.28;
   if(!q.drawPlayerSpriteBase(c,140,140))throw Error('Fênix não desenhou ao usar Phoenix Flame');
   q.world.time+=.24;q.stepRankA();
   const damage=100000-target.hp,still=JSON.stringify([q.world.hero.x,q.world.hero.y])===JSON.stringify([p.x,p.y]);
   const peerPoses=[],drawForm=S.draw;
   S.draw=(c,key,x,y,o)=>{if(key==='phoenix')peerPoses.push([o.action,o.direction]);return drawForm(c,key,x,y,o);};
   try{
    q.drawSharedLobbyPlayer({...p,id:'phoenix-peer',name:'Aliado',classId:'sword',factionId:'pirate',level:21,gait:{},
     fruitId:fruit,zoanTransformed:true,direction:'front',visualServerNow:10200,hakiVisualAge:0,
     zoanPose:{action:'dash',direction:'left',startedAt:10000,duration:.7,hitRatio:.7}});
   }finally{S.draw=drawForm;}
   const mobs=[],drawMob=S.monster;S.monster=(c,m,t)=>{mobs.push(S.resolve(m.type,m.attackAnim>0?'attack':m.moving?'walk':S.hurtProgress(m,t)!==null?'hurt':'idle',m.emberFacing).clip.image);return drawMob(c,m,t)};
   const m={type:'helmeppo',source:'world',alive:true,x:p.x+40,y:p.y,emberFacing:'east',walking:0,moving:0,attackAnim:0,bob:0};
   try {
    if(!q.drawMobArt(m))throw Error('Helmeppo parado');
    m.moving=1;if(!q.drawMobArt(m))throw Error('Helmeppo andando');
    m.moving=0;m.attackAnim=.2;if(!q.drawMobArt(m))throw Error('Helmeppo atacando');
    m.attackAnim=0;S.hurt(m,5,q.world.time);if(!q.drawMobArt(m))throw Error('Helmeppo recebendo dano');
   } finally {S.monster=drawMob;}
   return {cast,damage,still,paths,mobs,peerPoses,diagnostics:S.diagnostics().filter(d=>/current-sprite:helmeppo|current-sprite:phoenix/.test(d.component))};
  });
  assert.equal(actual.cast,true);
  assert.ok(actual.damage>0,'Phoenix Flame caused damage through the existing combat path');
  assert.equal(actual.still,true);
  assert.deepEqual(actual.peerPoses[0],['dash','left']);
  assert.match(actual.paths[0],/phoenix-idle\.webp$/);
  assert.match(actual.paths[1],/phoenix-dash\.webp$/);
  assert.deepEqual(actual.mobs.map(s=>s.split('/').at(-1)),['idle-east.png','walk-east.png','attack-east.png','idle-east.png']);
  assert.deepEqual(actual.diagnostics,[]);
  assert.deepEqual(requests.filter(u=>/\/sprites-combat-v2\/(?:tori|phoenix|uma|inu|neko|ushi|wolf|ryu|bison)\//.test(u)
    ||/\/new-islands\/[^/]+\/(?:idle|walk|attack)\.png$/.test(u)
    ||/\/akuma\/(?:zoan\/(?:tori|uma|inu)-|(?:neko|ushi|wolf|ryu|bison)\/)(?:idle|walk|attack|dash|headbutt|charge|bite|tail)-/.test(u)),[]);
  assert.deepEqual(errors,[]);
  console.log('Map smoke: 9 Zoans decoded, Phoenix Flame and Helmeppo played through the game, default and saved preferences verified, no retired actor requests.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
