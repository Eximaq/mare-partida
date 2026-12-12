'use strict';
// Native effect-stage timing is isolated here; combat-targeted-browser.cjs covers the real punch and HUD release.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),{chromium}=require('playwright');
const base=process.env.MARE_TEST_URL||'http://127.0.0.1:8163/',api=!!process.env.MARE_EXPECT_API;
const hook=`window.__expHits=[];const expOutput=outputDamage;outputDamage=function(m,n,crit,flags={}){window.__expHits.push({id:m?.id,amount:n,kind:flags.kind,event:flags.eventKey,dot:!!flags.dot});return expOutput(m,n,crit,flags)};
window.__expQA={get game(){return game},get world(){return world},get session(){return session},get hits(){return window.__expHits},get backend(){return akumaBackend},stats:getDerived,cast:performFruitSkill,save:saveGame,draw(){camera.update(world.hero,activeMap(),0,true);presentWorld();renderPortrait()},step(dt){world.time+=dt;world.fx=world.fx.filter(f=>(f.life-=dt)>0);stepRankA();updateUI()},tick(dt){tick(dt);updateUI()},hurt:(n,source,physical=true,direct=true)=>takeDamage(n,source,physical,direct),async setup(id,wall=false,diagonal=false){
 if(scene!=='hunt')enterHunt();autoPlay=autoSkills=false;clearRankA();game.classId='sword';game.energy=1000;game.hp=100000;const def=itemDefs.find(d=>d.fruitId===id);game.akumaCompendium=[...new Set([...(game.akumaCompendium||[]),id])];game.equipment.akuma_no_mi=newItem(def);syncFruitVfx();if(akumaBackend){await akumaInitPending;await rankAClearQueue;await akumaRequest('register',{fruit_id:id});await akumaRequest('equip',{fruit_id:id});}const nav=navigator();let p;
 for(let y=diagonal?640:256;y<1800&&!p;y+=16)for(let x=diagonal?704:256;x<2600&&!p;x+=16)if(nav.walkable(x,y)&&nav.walkable(x+60,y)&&nav.clear({x,y},{x:x+60,y})&&(wall?!nav.clear({x:x+60,y},{x:x+250,y}):nav.clear({x,y},{x:x+270,y}))&&(!diagonal||
 [[120,80],[114,165],[110,210]].every(([dx,dy])=>nav.walkable(x+dx,y+dy)&&nav.clear({x,y},{x:x+dx,y:y+dy}))))p={x,y};if(!p)throw Error('No safe fixture lane');Object.assign(world.hero,p,{direction:'right'});const m={id:12345,type:'cesar',area:game.area,x:p.x+60,y:p.y,anchorX:p.x+60,anchorY:p.y,hp:100000,maxHP:100000,alive:true,level:1,defense:0,magicDefense:0,attack:40,attackClock:99,speed:50,bob:0,aggro:400};world.mobs=[m];world.target=m;window.__expHits=[];await lobby96.ready;await lobby96.prepareVisual(game,{consumer:'world',action:'idle',direction:'south'});const deadline=performance.now()+90000;while(!navigator().ready){navigator().buildCells(1024);if(performance.now()>deadline)throw Error('Visual preparation failed: '+JSON.stringify(lobby96.worldVisual()));await new Promise(resolve=>setTimeout(resolve,25));}updateUI();return {x:p.x,y:p.y};}};`;
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});try{
 const context=await browser.newContext({viewport:{width:1366,height:768}}),page=await context.newPage(),errors=[],apiErrors=[],pending=new Set();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/api/akuma/'))pending.add(r)});for(const e of ['requestfinished','requestfailed'])page.on(e,r=>pending.delete(r));page.on('response',r=>{if(api&&r.url().includes('/api/akuma/')&&r.status()>=400)apiErrors.push({url:r.url(),status:r.status()})});
 if(!api)await page.route('**/api/akuma/catalog',r=>r.fulfill({status:404,body:'{}'}));await page.route('**/__dev_version',r=>r.fulfill({body:'stable'}));await page.route('**/game.js*',async r=>{const response=await r.fetch(),source=await response.text();await r.fulfill({response,body:source.replace('  window.__mareDiagnostics=',hook+'\n  window.__mareDiagnostics=').replaceAll('requestAnimationFrame(frame)','window.__testFrame=frame;if(!window.__pauseFrames)requestAnimationFrame(frame)')})});await page.goto(base);await page.waitForFunction(()=>window.__expQA&&__mareDiagnostics().lobby96.state==='ready');await page.evaluate(()=>window.__pauseFrames=true);await page.locator('#characterName').fill('Rank A QA');await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();if(api)await page.waitForFunction(()=>__expQA.backend);
 const wait=async ms=>{if(api)await page.waitForTimeout(ms)};
 await page.evaluate(()=>__expQA.setup('akuma_bari_bari',true));assert(await page.evaluate(()=>__expQA.cast(true,'1')));for(let i=0;i<5;i++){await wait(100);await page.evaluate(()=>__expQA.step(.1));}const bari=await page.evaluate(()=>({hits:__expQA.hits,stun:MareRankA.stunned(__expQA.world.target,__expQA.world.time)}));assert(bari.stun,'wall stun');assert.equal(bari.hits.filter(h=>h.event==='wall').length,1);assert.equal(bari.hits.filter(h=>h.event==='initial').length,1);
 assert(await page.evaluate(()=>__expQA.cast(true,'2')));const guard=await page.evaluate(()=>{const q=__expQA,hp=q.game.hp,enemy=q.world.target;Object.assign(enemy,{x:q.world.hero.x+40,y:q.world.hero.y});const enemyBefore=enemy.hp;q.hurt(100,enemy);const taken=hp-q.game.hp;const before=q.game.hp;q.hurt(100,{...enemy,projectile:true});const projectile=before-q.game.hp;q.world.hero.talentControl={type:'stun',remaining:3};q.world.hero.talentSlow={remaining:4,percent:.5};q.world.hero.talentPoison={remaining:4};q.tick(.05);return {taken,projectile,reflected:enemyBefore-enemy.hp,cc:q.world.hero.talentControl,slow:q.world.hero.talentSlow,poison:!!q.world.hero.talentPoison}});assert.equal(guard.taken,20);assert.equal(guard.projectile,0);assert.equal(guard.reflected,2);assert.equal(guard.cc,undefined);assert.equal(guard.slow,undefined);assert(guard.poison,'dome must not cleanse poison');
 await page.evaluate(()=>{const q=__expQA;Object.assign(q.world.target,{x:q.world.hero.x+60,y:q.world.hero.y});window.__expHits=[]});assert(await page.evaluate(()=>__expQA.cast(true,'3')));await wait(100);await page.evaluate(()=>__expQA.step(.1));assert(await page.evaluate(()=>MareRankA.attackBlocked(__expQA.world.target,__expQA.world.time)));await wait(400);await page.evaluate(()=>__expQA.step(.4));assert(!(await page.evaluate(()=>MareRankA.attackBlocked(__expQA.world.target,__expQA.world.time))));
 if(!api){
  for(const key of ['1','3']){
   await page.evaluate(async key=>{
    const q=__expQA,id='akuma_bari_bari';
    await q.setup(id,false,true);
    await MareRankA.preload(id);
    delete q.game.fruitCooldowns[MareRankA.cooldownKey(id,key,q.session.rankA,q.world.time)];
    const {hero,target}=q.world;
    Object.assign(target,{x:hero.x+120,y:hero.y+80});
    q.world.mobs.push({...target,id:23456,x:hero.x+40,y:hero.y});
   },key);
   assert(await page.evaluate(key=>__expQA.cast(true,key),key));
   const incoming=await page.evaluate(()=>{
    const q=__expQA;
    q.step(.14);
    const job=q.session.rankA.expansion.jobs[0],direction=[...job.direction];
    const {hero,target}=q.world;
    Object.assign(target,{x:hero.x+110,y:hero.y+210});
    q.world.target=q.world.mobs[1];
    q.step(.17);
    q.draw();
    return {before:direction,after:job.direction,x:job.x-hero.x,y:job.y-hero.y,hits:q.hits.length};
   });
   assert.notDeepEqual(incoming.before,incoming.after,'the live canvas presents a turning barrier');
   assert(incoming.x>0&&incoming.y>0);
   assert.equal(incoming.hits,0);
   if(process.env.MARE_QA_DIR)await page.screenshot({path:process.env.MARE_QA_DIR+'/bari-'+key+'-trajetoria.png'});
   const impact=await page.evaluate(()=>{
    const q=__expQA;
    q.step(.12);
    q.draw();
    return q.hits.map(h=>[h.id,h.event]);
   });
   assert.deepEqual(impact,[[12345,'initial']],'only the original target is hit');
  }
 }
 await page.evaluate(()=>__expQA.setup('akuma_doku_doku'));assert(await page.evaluate(()=>__expQA.cast(true,'1')));await wait(800);await page.evaluate(()=>__expQA.step(.8));assert.equal(await page.evaluate(()=>__expQA.session.rankA.expansion.dots.length),1);assert.equal(await page.evaluate(()=>MareRankA.slowFactor(__expQA.world.target,__expQA.world.time)),.7);
 assert(await page.evaluate(()=>__expQA.cast(true,'2')));await wait(300);await page.evaluate(()=>__expQA.step(.3));assert(await page.evaluate(()=>MareRankA.attackBlocked(__expQA.world.target,__expQA.world.time)));const fixed=await page.evaluate(()=>({...__expQA.session.rankA.expansion.fields[0].point}));await page.evaluate(()=>__expQA.world.hero.x+=40);assert.deepEqual(await page.evaluate(()=>__expQA.session.rankA.expansion.fields[0].point),fixed);
 assert(await page.evaluate(()=>__expQA.cast(true,'3')));await wait(600);await page.evaluate(()=>__expQA.step(.6));assert.equal(await page.evaluate(()=>__expQA.session.rankA.expansion.dots.length),2);for(let i=0;i<5;i++){await wait(1000);await page.evaluate(()=>__expQA.step(1))}const poison=await page.evaluate(()=>__expQA.hits.filter(h=>h.dot));assert(poison.some(h=>h.event==='dot:severe:5'));assert(poison.some(h=>h.event==='dot:corrosion:3'));assert(poison.some(h=>h.event==='gas:4'));
 await page.evaluate(()=>__expQA.setup('akuma_ito_ito'));assert(await page.evaluate(()=>__expQA.cast(true,'1')));await wait(400);await page.evaluate(()=>__expQA.step(.4));assert.equal(await page.evaluate(()=>__expQA.hits.filter(h=>h.event?.startsWith('shot:')).length),3);
 assert(await page.evaluate(()=>__expQA.cast(true,'2')));assert(await page.evaluate(()=>MareRankA.stunned(__expQA.world.target,__expQA.world.time)));await wait(1500);await page.evaluate(()=>__expQA.step(1.5));await wait(2000);await page.evaluate(()=>__expQA.step(2));assert.equal(await page.evaluate(()=>__expQA.hits.filter(h=>h.event?.startsWith('self:')).length),2);await wait(1500);await page.evaluate(()=>__expQA.step(1.5));assert(!(await page.evaluate(()=>MareRankA.stunned(__expQA.world.target,__expQA.world.time))));
 await page.evaluate(()=>{const q=__expQA;Object.assign(q.world.target,{x:q.world.hero.x+10,y:q.world.hero.y+60});window.__expHits=[]});assert(await page.evaluate(()=>__expQA.cast(true,'3')));for(let i=0;i<6;i++){await wait(300);await page.evaluate(()=>__expQA.step(.3))}assert.equal(await page.evaluate(()=>__expQA.hits.filter(h=>h.event?.startsWith('whip:')).length),3);
 for(const [width,height]of [[1920,1080],[1366,768],[1280,720],[393,852],[320,568]]){await page.setViewportSize({width,height});for(const id of ['skill1','skill2','skill3']){const b=await page.locator('#'+id).boundingBox();assert(b&&b.x>=0&&b.y>=0&&b.x+b.width<=width&&b.y+b.height<=height)}assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 for(let i=0;i<100&&pending.size;i++)await page.waitForTimeout(100);assert.deepEqual(apiErrors,[]);assert.deepEqual(errors,[]);if(process.env.MARE_QA_DIR){await fs.mkdir(process.env.MARE_QA_DIR,{recursive:true});await page.setViewportSize({width:1366,height:768});await page.evaluate(()=>__expQA.draw());await page.screenshot({path:process.env.MARE_QA_DIR+'/expansion-hud.png'});}const saved=await page.evaluate(()=>({fruit:__expQA.game.equipment.akuma_no_mi.fruitId,cooldowns:{...__expQA.game.fruitCooldowns}}));await page.reload();await page.waitForFunction(()=>window.__expQA&&__mareDiagnostics().lobby96.state==='ready');await page.evaluate(()=>window.__pauseFrames=true);assert.equal(await page.evaluate(()=>__expQA.game.equipment.akuma_no_mi.fruitId),saved.fruit);assert.deepEqual(await page.evaluate(()=>__expQA.game.fruitCooldowns),saved.cooldowns);console.log(JSON.stringify({skills:9,wallCollision:true,dome:true,poisonStacks:true,threeShots:true,parasite:true,overheat:true,targetedBariBrowser:!api,viewports:5,api,errors,apiErrors}));await context.close();
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
