'use strict';
// Isolated save and intercepted QA hooks. Exercise the real human fruit cast,
// RAF is deliberately frozen: prepare the current HD clip before advancing simulated time.
// This verifies loaded combat, not absence of startup loading in the normal game.
// Then the same pose supplied by online snapshots; never contact an account.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const base=process.env.MARE_TEST_URL||'http://127.0.0.1:8183/',out=process.env.MARE_EVIDENCE_DIR;
const hook=`window.__visibilityQA={get game(){return game},get session(){return session},get world(){return world},runtime:lobby96,prepare(){presentWorld();return lobby96.worldVisual()?.state},pose(){return window.__visibilityDraw?.pose},cast:useFruitSkill,draw:presentWorld,start(){game=createGame('Akuma QA','sword');startGame();enterHunt();autoPlay=false;autoSkills=false;},setup(body,cls){game.classId=cls;game.appearance96={...MareCharacterAppearance.read(game),gender:body};game.equipment.weapon=newItem(itemDefs[starterWeapon(cls)]);game.equipment.akuma_no_mi=newItem(itemDefs.find(d=>d.fruitId==='akuma_mera_mera'));game.fruitCooldowns={};syncFruitVfx();initializeSession();autoPlay=false;autoSkills=false;game.energy=10000;game.hp=100000;const nav=navigator();let point;for(let y=256;y<1400&&!point;y+=32)for(let x=256;x<1700&&!point;x+=32)if([[0,0],[80,0],[-80,0],[0,80],[0,-80]].every(([dx,dy])=>nav.walkable(x+dx,y+dy)&&nav.clear({x,y},{x:x+dx,y:y+dy})))point={x,y};if(!point)throw Error('No clear test arena');Object.assign(world.hero,point,{direction:'front'});world.spawnClock=999;world.mobs=[{...monsterTypes.cesar,id:98765,type:'cesar',area:game.area,x:point.x,y:point.y+80,anchorX:point.x,anchorY:point.y+80,hp:1e8,maxHP:1e8,alive:true,level:1,defense:0,attack:0,speed:0,bob:0,attackClock:99,patrolClock:100}];world.target=world.mobs[0];camera.update(world.hero,activeMap(),0,true);updateUI();primePlayerWorldVisual();},aim(direction){const [dx,dy]={south:[0,80],north:[0,-80],east:[80,0],west:[-80,0]}[direction];Object.assign(world.target,{x:world.hero.x+dx,y:world.hero.y+dy,anchorX:world.hero.x+dx,anchorY:world.hero.y+dy});world.hero.direction=direction;},step(dt){tick(dt);updateUI();presentWorld()},probe(){return window.__visibilityDraw?.probe||{ok:false,pixels:0}}};
const realVisibilityDraw=lobby96.draw;lobby96.draw=function(c,player,options){const ok=realVisibilityDraw(c,player,options);if(c===ctx&&options.consumer==='world'){const s=lobby96.snapshot(),d=s.renderer==='native96'?s.lastPose:s.renderer==='rework-default-hd'?s.defaultHD?.last:s.nativeHD?.last;const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;const isolated=realVisibilityDraw(canvas.getContext('2d'),player,{...options,x:512,y:900});const rgba=canvas.getContext('2d').getImageData(0,0,1024,1024).data;let pixels=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i])pixels++;window.__visibilityDraw={pose:d?{...d,renderer:s.renderer,action:d.displayedAction||options.action,weaponless:options.weaponless}:null,probe:{ok:ok&&isolated,pixels}};}return ok;};`;
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});try{
 const p=await browser.newPage({viewport:{width:1366,height:768}}),errors=[],requests=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/\/tools\/(?:paper-doll-96-v3|rework-[^/]+)\/(?:assets|archives)\//.test(r.url()))requests.push(r.url())});
 await p.route('**/api/akuma/**',r=>r.fulfill({status:404,body:'{}'}));await p.route('**/__dev_version',r=>r.fulfill({body:'stable'}));await p.route('**/game.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('  window.__mareDiagnostics=',hook+'\n  window.__mareDiagnostics=').replaceAll('requestAnimationFrame(frame)','window.__testFrame=frame')});});
 await p.goto(base);await p.waitForFunction(()=>window.__visibilityQA&&__mareDiagnostics().lobby96.state==='ready');await p.evaluate(()=>__visibilityQA.start());
 await p.evaluate(async()=>{for(let i=0;i<180;i++){__testFrame(performance.now());await new Promise(r=>setTimeout(r,1));}});
 let casts=0,frames=0;
 for(const body of ['masculino','feminino'])for(const cls of ['sword','brawler','gunner','rogue','cyborg','strategist','healer']){
  await p.evaluate(({body,cls})=>__visibilityQA.setup(body,cls),{body,cls});const savedEquipment=await p.evaluate(()=>__visibilityQA.game.equipment);
  // RAF is frozen, so setup must prime the new identity as the real frame does.
  // Settle background loads before counting requests; exact idle/cast poses are checked below.
  await p.waitForFunction(()=>{const q=__visibilityQA,plan=q.runtime.preparationFor(q.game);return q.prepare()==='ready'&&plan&&plan.state!=='loading';},null,{timeout:90000});
  await p.evaluate(async()=>{const {runtime,game}=__visibilityQA;for(const direction of ['south','north','east','west']){for(const [action,weaponless] of [['idle',false],['attack-unarmed',true]]){const pose=runtime.requestWorldVisual(game,{action,direction,weaponless,consumer:'world'});while(pose.state==='loading')await new Promise(resolve=>setTimeout(resolve,15));if(pose.state!=='ready')throw Error(pose.error);}}});
  for(const [index,direction]of ['south','north','east','west'].entries()){
   await p.evaluate(({direction,key})=>{const q=__visibilityQA;q.aim(direction);q.game.energy=10000;q.game.fruitCooldowns={};q.session.rankA=null;void q.cast(true,key);q.draw();},{direction,key:String(index%3+1)});
   const requestCount=requests.length;
   for(let i=0;i<8;i++){
    const sample=await p.evaluate(()=>{const q=__visibilityQA;q.draw();return {pose:__visibilityQA.pose(),probe:q.probe(),loading:q.runtime.snapshot().loading,equipment:q.game.equipment.weapon.def,casting:!!q.session.fruitAction,diag:{hp:q.game.hp,energy:q.game.energy,respawn:q.session.respawn,pending:q.session.fruitCastPending,actionUntil:q.session.onlineActionUntil,control:q.world.hero.talentControl,target:q.world.target?.id,mobs:q.world.mobs.map(m=>({id:m.id,hp:m.hp,alive:m.alive,x:m.x,y:m.y})),cooldowns:q.game.fruitCooldowns}}});
    assert(sample.casting,JSON.stringify({body,cls,direction,i,sample}));assert(sample.pose,JSON.stringify({body,cls,direction,i,sample}));assert.equal(sample.pose.state,'rendered',JSON.stringify({body,cls,direction,i,sample}));assert(['native-hd','rework-default-hd','native96'].includes(sample.pose.renderer));assert.equal(sample.pose.action,'attack-unarmed');if(sample.pose.renderer==='native96')assert.deepEqual(sample.pose.weaponIds,[]);assert.equal(sample.pose.weaponless,true,'real world draw requests the weaponless fruit pose');assert(sample.probe.ok&&sample.probe.pixels>100,'the current body must draw on every cast frame');assert.equal(sample.loading,false,'a cast cannot rebuild the equipped wardrobe');
    frames++;if(out&&body==='feminino'&&cls==='gunner'&&direction==='south'&&i===3){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,'akuma-cast-visible.png')});}
    await p.evaluate(()=>__visibilityQA.step(.05));
   }
   assert.equal(requests.length,requestCount,'cast frames must reuse explicitly prepared sprite sources');
   for(let i=0;i<120&&await p.evaluate(()=>!!__visibilityQA.session.fruitAction);i++){await p.evaluate(()=>__visibilityQA.step(.05));await p.waitForTimeout(10);}
   assert.equal(await p.evaluate(()=>!!__visibilityQA.session.fruitAction),false);await p.evaluate(()=>__visibilityQA.draw());
   const after=await p.evaluate(()=>({pose:__visibilityQA.pose(),probe:__visibilityQA.probe()}));assert(after.pose&&after.probe.ok&&after.probe.pixels>100);assert.equal(after.pose.state,'rendered');assert.equal(after.pose.weaponless,false,'real world draw restores equipped action after cast');const equipped=await p.evaluate(()=>__visibilityQA.game.equipment);
    for(const [slot,item] of Object.entries(savedEquipment)){
     if(item?.durability===undefined)continue;
     assert(Number.isInteger(equipped[slot]?.durability)&&equipped[slot].durability>=0&&equipped[slot].durability<=item.durability,'only wear can lower condition during the cast');
     equipped[slot]={...equipped[slot],durability:item.durability};
    }
    assert.deepEqual(equipped,savedEquipment,'casting preserves every equipped instance and all attributes except wear');casts++;console.log('cast '+body+'/'+cls+'/'+direction);
  }
  // The online adapter populates this same action from castVisual snapshots.

  await p.evaluate(()=>{const q=__visibilityQA;q.session.fruitAction={online:true,fruit:'akuma_mera_mera',area:q.game.area,direction:'north',started:q.world.time,until:q.world.time+.5};q.draw()});
  assert(await p.evaluate(()=>__visibilityQA.probe().ok));assert.equal(await p.evaluate(()=>__visibilityQA.pose().weaponless),true);await p.evaluate(()=>{__visibilityQA.session.fruitAction=null;__visibilityQA.draw()});
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({casts,frames,classes:7,bodies:2,directions:4,onlinePose:true,wardrobeReloadsDuringCast:0,errors}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
