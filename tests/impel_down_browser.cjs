'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});try{const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];await page.context().addInitScript(()=>{let seed=422;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);});page.on('pageerror',e=>errors.push(e.message));const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');const hook="  window.__impelQA={get game(){return game},set game(v){game=v},boxQuantity(level){return game.inventory.reduce((total,item)=>{const definition=itemDefs[item.def];return total+(definition?.kind==='pearl-box'&&definition.boxLevel===level?MareInventoryBatch.quantity(item):0)},0)},get world(){return world},get session(){return session},get run(){return typeof impelRun==='undefined'?null:impelRun},tick,step:tickSimulation,attackReady(){const target=world.target?.alive?world.target:world.mobs.find(m=>m.alive);return !!target&&combatArtReady({action:classCombatController()?classCombat.basicAction(game,world.hero):'attack',direction:combatDirection(target)});},pause(){autoPlay=false;autoSkills=false},resume(){autoPlay=true},start:startImpelFloor,persist:persistImpelVictory,enter:enterImpelDown,claim:claimImpelMilestone,stats:getDerived,damage:outputDamage,nav:navigator,exit:returnLobby};document.addEventListener('click',event=>{if(event.target.closest('[data-prison-enter]')&&impelRun){const q=window.__impelQA;q.pause();q.entry={floor:q.run.currentFloor,count:q.world.mobs.filter(m=>m.alive).length,hero:{x:q.world.hero.x,y:q.world.hero.y},enemy:{x:q.world.mobs[0].x,y:q.world.mobs[0].y},progress:q.game.impelDown.cleared};}});window.__mareDiagnostics=";await page.route('**/game.js*',r=>r.fulfill({contentType:'application/javascript',body:source.replace('  window.__mareDiagnostics=',hook)}));await page.goto(process.env.MARE_TEST_URL||'http://127.0.0.1:8152/?dev=1');await page.waitForFunction(()=>window.__impelQA);await page.locator('#characterName').fill('Impel QA');await page.locator('#nextToClass').click();await page.locator('#classStep').waitFor({state:'visible'});await page.locator('#nextToAppearance').click();await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();await page.locator('#gameLoading').waitFor({state:'hidden'});await page.waitForFunction(()=>__impelQA.game);await page.evaluate(()=>{const q=__impelQA;q.game.level=99;q.game.attributes.strength=400;q.game.hp=q.stats().maxHP;q.game.impelDown={version:1,cleared:0,claimed:[],options:{autoAdvance:false,pauseBeforeBoss:true}};});await page.keyboard.press('m');await page.locator('[data-quick-mode=prison]').click();assert.equal(await page.locator('[data-prison-enter]').isEnabled(),true,'Impel Down entrance must be playable');for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[393,851]]){await page.setViewportSize({width,height});await page.waitForTimeout(80);assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'prison panel must fit '+width);await page.screenshot({path:path.join(process.env.MARE_QA_DIR||require('node:os').tmpdir(),'impel-panel-'+width+'.png')});}await page.setViewportSize({width:1366,height:768});await page.locator('[data-prison-enter]').click();await page.waitForFunction(()=>__mareDiagnostics().map.id==='impel-down');
 // Snapshot is captured at the end of the real entry click, before RAF can move either actor.
 const entry=await page.evaluate(()=>__impelQA.entry);assert(entry,'entry click must capture its actual spawn');assert.equal(entry.floor,1);assert.equal(entry.count,1);assert.equal(entry.progress,0);assert(Math.abs(entry.hero.x-480)<50);assert(Math.abs(entry.enemy.x-1744)<50);assert(Math.abs(entry.hero.y-736)<15);assert(Math.abs(entry.enemy.y-736)<15);
 // The two spawn tiles are separated by a blocked tile. The game builds its
 // navigation grid across animation frames; a synchronous test loop cannot advance that work.
 await page.waitForFunction(()=>__impelQA.nav().ready);
 const aggression=await page.evaluate(()=>{
  const q=__impelQA,enemy=q.world.mobs[0],hero=q.world.hero;
  q.game.attributes.vitality=10000;q.game.hp=q.stats().maxHP;
  const initialHP=q.game.hp,spawn=q.entry;
  for(let i=0;i<1600&&(!enemy.attackCount||q.game.hp>=initialHP);i++)q.step(.05);
  const result={approached:enemy.x<spawn.enemy.x-100,engaged:enemy.engaged,attacked:enemy.attackCount>0,
   damaged:q.game.hp<initialHP,stationary:hero.x===spawn.hero.x&&hero.y===spawn.hero.y};
  return result;
 });
 assert.deepEqual(aggression,{approached:true,engaged:true,attacked:true,damaged:true,stationary:true});
 for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[393,851]]){await page.setViewportSize({width,height});await page.waitForTimeout(150);await page.screenshot({path:path.join(process.env.MARE_QA_DIR||require('node:os').tmpdir(),'impel-map-'+width+'.png')});}await page.setViewportSize({width:1366,height:768});
 // Keep auto combat paused through the captures, then wait for the real attack art.
 await page.waitForFunction(()=>__impelQA.attackReady());
 const real=await page.evaluate(async()=>{const q=__impelQA;q.game.attributes.strength=10000;q.game.attributes.vitality=10000;q.game.hp=q.stats().maxHP;q.resume();for(let i=0;i<1600&&q.run.currentFloor===1;i++){q.step(.05);await new Promise(resolve=>requestAnimationFrame(resolve));}return {floor:q.run.currentFloor,cleared:q.game.impelDown.cleared};});assert.equal(real.floor,2,'real movement and auto combat should clear first floor');assert.equal(real.cleared,1);
 // Pearl boxes stack by definition. Their first instance ID survives later floors.
 const cycles=await page.evaluate(()=>{
  const q=__impelQA;q.pause();q.session.cooldowns=[10,12];
  const results=[],initialBoxes=q.boxQuantity(1);
  for(let f=2;f<=6;f++){
   const m=q.world.mobs[0],before=q.boxQuantity(1);
   const result={floor:q.run.currentFloor,type:m.type,placeholder:!!m.placeholder,count:q.world.mobs.filter(m=>m.alive).length};
   q.damage(m,m.maxHP*100,false);q.damage(m,m.maxHP*100,false);q.step(1);q.step(.01);
   results.push({...result,boxesAdded:q.boxQuantity(1)-before});
  }
  return {results,initialBoxes,cleared:q.game.impelDown.cleared,claimed:q.game.impelDown.claimed,boxes:q.boxQuantity(1),floor:q.run.currentFloor,cooldowns:q.session.cooldowns};
 });
 assert(cycles.cooldowns[0]>0&&cycles.cooldowns[0]<10,'floor transition must retain cooldowns');
 assert.equal(cycles.cleared,6);assert.equal(cycles.floor,7);
 assert.equal(cycles.initialBoxes,1,'the first floor grants exactly one box');
 assert.equal(cycles.boxes,6,'six cleared floors grant exactly six boxes, including stacked quantities');
 assert.deepEqual(cycles.results.map(result=>result.boxesAdded),[1,1,1,1,1],'each floor grants once despite duplicate lethal hits');
 assert.deepEqual(cycles.claimed,[1,2,3,4,5,6]);assert(cycles.results.every(x=>x.count===1));assert.equal(cycles.results[3].placeholder,false);assert.notEqual(cycles.results[3].type,'boss');
 const failure=await page.evaluate(()=>{const q=__impelQA,original=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error('QA storage unavailable')};const m=q.world.mobs[0];q.damage(m,m.maxHP*100,false);q.step(2);const blocked={floor:q.run.currentFloor,cleared:q.game.impelDown.cleared,pending:!!q.run.pending};Storage.prototype.setItem=original;q.persist();q.persist();q.step(1);q.step(.01);return {blocked,cleared:q.game.impelDown.cleared,floor:q.run.currentFloor};});assert.deepEqual(failure.blocked,{floor:7,cleared:6,pending:true});assert.equal(failure.cleared,7);assert.equal(failure.floor,8);
 const retry=await page.evaluate(()=>{const q=__impelQA;const token=q.run.enemy.token;q.game.hp=0;q.session.respawn=.01;q.step(.02);return {token,same:q.run.enemy.token,cleared:q.game.impelDown.cleared,count:q.world.mobs.length,hp:q.world.mobs[0].hp,max:q.world.mobs[0].maxHP,x:q.world.hero.x,enemyX:q.world.mobs[0].x};});assert.equal(retry.token,retry.same);assert.equal(retry.cleared,7);assert.equal(retry.count,1);assert.equal(retry.hp,retry.max);assert.equal(retry.x,480);assert.equal(retry.enemyX,1744);
 const restore=await page.evaluate(()=>{const q=__impelQA;q.exit();return {map:__mareDiagnostics().map.id,cleared:q.game.impelDown.cleared,run:q.run};});assert.equal(restore.map,'lobby');assert.equal(restore.run,null);assert.equal(restore.cleared,7);await page.reload();await page.waitForFunction(()=>window.__impelQA?.game);assert.equal(await page.evaluate(()=>__impelQA.game.impelDown.cleared),7);
 const full=await page.evaluate(()=>{const q=__impelQA;q.game.impelDown.cleared=9;q.game.inventory=Array.from({length:250},(_,i)=>({id:'qa-'+i,def:0,level:1,plus:0}));q.enter(10);q.pause();const m=q.world.mobs[0];q.damage(m,m.maxHP*100,false);const pending={cleared:q.game.impelDown.cleared,claimed:q.game.impelDown.claimed.includes(10),size:q.game.inventory.length};q.game.inventory.pop();q.claim(10);q.claim(10);return {pending,boxes:q.boxQuantity(1),size:q.game.inventory.length};});assert.deepEqual(full.pending,{cleared:10,claimed:false,size:250});assert.equal(full.boxes,1,'retrying a full-bag claim twice grants exactly one box');assert.equal(full.size,250);

 const preparationFailure=await page.evaluate(()=>{
  const q=__impelQA;q.exit();q.game.impelDown.cleared=11;q.enter(12);q.pause();
  q.damage(q.world.mobs[0],q.world.mobs[0].maxHP*100,false);
  const original=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error('QA next encounter write failed')};
  q.step(1);q.step(.01);
  const blocked={floor:q.run.currentFloor,cleared:q.game.impelDown.cleared,pending:!!q.run.preparationPending,alive:q.world.mobs.filter(m=>m.alive).length};
  Storage.prototype.setItem=original;q.start();
  return {blocked,phase:q.run.phase,pending:!!q.run.preparationPending,token:q.run.enemy.token,saved:q.game.impelDown.encounter.token,alive:q.world.mobs.filter(m=>m.alive).length};
 });
 assert.deepEqual(preparationFailure.blocked,{floor:13,cleared:12,pending:true,alive:0});
 assert.equal(preparationFailure.phase,'active');assert.equal(preparationFailure.pending,false);assert.equal(preparationFailure.alive,1);assert.equal(preparationFailure.token,preparationFailure.saved);
 const terminal=await page.evaluate(()=>{const q=__impelQA;q.exit();q.game.impelDown.cleared=99;q.game.level=1;q.enter(100);const entered=q.run?.currentFloor===100;q.pause();const m=q.world.mobs[0];q.damage(m,m.maxHP*100,false);q.step(1);q.step(.01);return {entered,cleared:q.game.impelDown.cleared,map:__mareDiagnostics().map.id,run:q.run};});assert.deepEqual(terminal,{entered:true,cleared:100,map:'lobby',run:null});
 await page.screenshot({path:require('node:path').join(process.env.MARE_QA_DIR||require('node:os').tmpdir(),'impel-lobby-return.png')});assert.deepEqual(errors,[]);console.log('Impel Down: real combat, six floors, boss, single reward, duplicate hit, storage retry, death retry, reload, full bag and floor 100 passed');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
