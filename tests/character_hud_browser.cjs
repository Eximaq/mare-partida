'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{chromium}=require('playwright');
const base=process.env.MARE_TEST_URL||'http://127.0.0.1:8165/',out=process.env.MARE_QA_DIR||require('node:os').tmpdir();
const portraitOnly=process.env.MARE_QA_PORTRAIT_ONLY==='1';
const hook="  window.__hudQA={get game(){return game},get world(){return world},updateUI,stats:getDerived,refresh(){updateUI();renderPortrait();drawWorld();presentWorld()},mapPortraitMatches(){const target=$('wantedPortrait'),worldBefore=lobby96.worldVisual()?.key;renderPortrait();const worldAfter=lobby96.worldVisual()?.key;const canvas=Object.assign(document.createElement('canvas'),{width:target.width,height:target.height});const drawn=lobby96.drawWorldPortrait(canvas.getContext('2d'),game,{consumer:'wantedPortrait',fit:true});return {drawn,identical:canvas.toDataURL()===target.toDataURL(),worldUnchanged:worldBefore===worldAfter}},portraitState(){renderPortrait();const s=lobby96.snapshot();const c=$('wantedPortrait'),data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let minX=c.width,minY=c.height,maxX=-1,maxY=-1;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(data[(y*c.width+x)*4+3]){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}return {renderer:s.lastPose?.renderer,last:s.runtime?.last,fit:{width:c.width,height:c.height,bounds:[minX,minY,maxX,maxY],inside:maxX>=minX&&minX>=7&&minY>=7&&maxX<=c.width-8&&maxY<=c.height-8}}},save:saveGame,enterHunt,returnLobby,openPanel,promote:promoteHierarchy,equipHead(){game.equipment.head=newItem(itemDefs[129]);updateUI();renderPortrait()}};\n  window.__mareDiagnostics=";
(async()=>{await fs.mkdir(out,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});try{
 const ctx=await browser.newContext({viewport:{width:1366,height:768}}),p=await ctx.newPage(),errors=[],missing=[];
 await require('./helpers/post-onboarding-browser.cjs').preparePostOnboarding(ctx);
 p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&/character-hud|Alabasta/.test(r.url()))missing.push(r.url())});
 await p.route('**/api/akuma/catalog',r=>r.fulfill({status:404,body:'{}'}));await p.route('**/__dev_version',r=>r.fulfill({body:'stable'}));
 await p.route('**/game.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('  window.__mareDiagnostics=',hook).replaceAll('requestAnimationFrame(frame)','window.__testFrame=frame;if(!window.__pauseFrames)requestAnimationFrame(frame)')})});
 await p.goto(base);await p.waitForFunction(()=>window.__hudQA&&__mareDiagnostics().lobby96.state==='ready');
 await p.locator('#characterName').fill("Bento D’Água");await p.locator('#nextToClass').click();await p.locator('#nextToAppearance').click();await p.locator('#createCharacter').click();await p.locator('[data-confirm-accept]').click();
 await p.waitForFunction(()=>document.getElementById('worldLoading').dataset.state==='ready',{},{timeout:90000});
 await p.evaluate(()=>window.__pauseFrames=true);
 assert.equal(await p.locator('#characterPosterToggle').count(),1,'one functional character-poster disclosure must exist');
 assert.equal(await p.locator('#characterPosterToggle').getAttribute('aria-expanded'),'false');assert(await p.locator('#characterPoster').isHidden());
 await p.evaluate(()=>document.fonts.load('24px "Alabasta Pirate"'));assert(await p.evaluate(()=>document.fonts.check('24px "Alabasta Pirate"')));assert.match(await p.locator('#wantedName').evaluate(e=>getComputedStyle(e).fontFamily),/Alabasta Pirate/);
 for(const ratio of [0,.25,1]){await p.evaluate(r=>{__hudQA.game.hp=__hudQA.stats().maxHP*r;__hudQA.game.energy=__hudQA.stats().maxEnergy*r;__hudQA.refresh()},ratio);for(const id of ['miniHP','miniEnergy']){const actual=await p.locator('#'+id).evaluate(e=>e.getBoundingClientRect().width/e.parentElement.getBoundingClientRect().width);assert(Math.abs(actual-ratio)<.012,id+' true fill at '+ratio)}}
 await p.evaluate(()=>{__hudQA.game.gold=987654321;__hudQA.game.xp=20;__hudQA.refresh()});
 await p.waitForTimeout(1100);await p.evaluate(()=>__hudQA.refresh());
 const xpPercent=Number((2000/require('../character-catalog.js').xpNeeded(1)).toFixed(1));
 assert.equal(await p.locator('#miniXP').evaluate(e=>e.style.width),xpPercent+'%');
 await p.locator('#characterPosterToggle').click();assert.equal(await p.locator('#characterPosterToggle').getAttribute('aria-expanded'),'true');const displayedBounty=await p.locator('#wantedBounty').innerText();assert.match(displayedBounty,/^[0-9.]+$/);await p.waitForFunction(()=>{const v=__hudQA.portraitState();return v.last?.state==='rendered'&&v.last.consumer==='wantedPortrait'&&v.last.direction==='south';},null,{timeout:120000});await p.screenshot({path:path.join(out,'cartaz-bounty.png')});
 assert.equal(await p.locator('#wantedBountyDetails').count(),0);assert.equal(await p.locator('#wantedName').innerText(),'Bento D’Água');
 assert(await p.locator('#wantedPortrait').evaluate(c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return a.some((v,i)=>i%4===3&&v>0)&&a[3]===0}),'shared portrait rendered');
 await p.locator('#characterPosterToggle').focus();await p.keyboard.press('Escape');assert(await p.locator('#characterPoster').isHidden());assert.equal(await p.evaluate(()=>document.activeElement.id),'characterPosterToggle');await p.keyboard.press('Enter');assert(await p.locator('#characterPoster').isVisible());await p.mouse.click(650,400);assert(await p.locator('#characterPoster').isHidden());

 await p.evaluate(()=>__hudQA.openPanel('myprofile'));
 assert.equal(await p.locator('[data-profile-value="bounty"]').innerText(),displayedBounty+' Berry');
 await p.locator('#closePanel').click();

 // Reserve visibility follows level; the book still gates the actual abilities.
 for(const level of [49,50,100]){
  await p.evaluate(level=>{__hudQA.game.level=level;__hudQA.game.has_haki_unlocked=false;__hudQA.game.haki.current=37;__hudQA.refresh()},level);
  assert.equal(await p.locator('#miniWillpower').isVisible(),level>=50);
  assert(await p.locator('#hakiQuickCast').isHidden());
  assert.equal(await p.locator('#miniLevel').innerText(),String(level));
  assert.equal(Number((await p.locator('#miniPower').innerText()).replace(/\D/g,'')),await p.evaluate(()=>Math.round(__hudQA.stats().power)));
  assert(await p.locator('#miniPower').evaluate(e=>e.scrollWidth<=e.clientWidth));
  if(level>=50){assert.equal(await p.locator('#willpowerText').innerText(),'37 / 100');assert.equal(await p.locator('#willpowerFill').evaluate(e=>e.style.width),'37%');}
  await p.screenshot({path:path.join(out,'hud-level-'+level+'.png')});
 }
 for(const value of [0,1250,987654321]){
  await p.evaluate(value=>{__hudQA.game.gold=value;__hudQA.refresh()},value);
  assert.equal((await p.locator('#miniGold').innerText()).replace(/\D/g,''),String(value));
 }
 assert.equal(await p.locator('.berry-coin').evaluate(e=>getComputedStyle(e).animationName),'none');
 assert(!await p.locator('.topbar').innerText().then(t=>/dobrões/i.test(t)));
 if(!portraitOnly){
 const canonical=require('../hierarchy-system.js');
 for(const [faction,titles]of Object.entries(canonical.titles))for(let i=0;i<titles.length;i++){
  await p.evaluate(({faction,tier})=>{__hudQA.game.factionId=faction;__hudQA.game.hierarchyTier=tier;__hudQA.game.hierarchyFaction=faction;__hudQA.refresh()},{faction,tier:i+1});
  assert.equal(await p.locator('#hudHierarchyTitle').innerText(),titles[i]);
  assert(await p.locator('#hudHierarchyTitle').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=14),'secondary rank remains readable');
  if(i===0||i===4)await p.screenshot({path:path.join(out,'hud-'+faction+'-tier-'+(i+1)+'.png')});
  assert(await p.locator('#hudHierarchyTitle').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'title fits '+titles[i]);
  await p.waitForFunction(()=>document.getElementById('hudRankArt').complete&&document.getElementById('hudRankArt').naturalWidth>0);
  assert.match(await p.locator('#hudFactionEmblem').getAttribute('src'),new RegExp('/'+faction+'.png$'));
 }
 await p.evaluate(async()=>{__hudQA.game.factionId='pirate';__hudQA.game.hierarchyFaction='pirate';__hudQA.game.hierarchyTier=3;__hudQA.game.level=75;await __hudQA.promote();__hudQA.refresh()});
 assert.equal(await p.locator('#hudHierarchyTitle').textContent(),'Supernova','existing promotion immediately updates HUD');
 assert.equal(await p.locator('#miniPortrait').count(),0);assert.equal(await p.locator('#miniName').count(),0);
 }


 await p.locator('#characterPosterToggle').click();
 await p.evaluate(()=>__hudQA.equipHead());
 const portraits=[];const headBefore=await p.evaluate(()=>JSON.stringify(__hudQA.game.equipment.head));const appearanceStats=await p.evaluate(()=>__hudQA.stats());
 for(const gender of ['masculino','feminino'])for(const hide of [false,true]){
  await p.evaluate(({gender,hide})=>{__hudQA.game.appearance96=MareCharacterAppearance.normalize({...__hudQA.game.appearance96,gender,hairStyle:'hair-swept',hairColor:'violet',skinColor:'brown'});__hudQA.game.preferences={...__hudQA.game.preferences,hideHeadgear:hide};__hudQA.refresh()},{gender,hide});
  await p.waitForFunction(()=>{const v=__hudQA.portraitState();return v.last?.state==='rendered'&&v.last.consumer==='wantedPortrait'&&v.last.direction==='south'&&v.last.renderer==='v6'&&v.fit.inside;},null,{timeout:120000});
  await p.waitForFunction(()=>{const comparison=__hudQA.mapPortraitMatches();return comparison.drawn&&comparison.identical;},null,{timeout:120000});
  const rendered=await p.evaluate(()=>__hudQA.portraitState());
  const portrait=await p.locator('#wantedPortrait').evaluate(c=>c.toDataURL());portraits.push({gender,hide,portrait,...rendered});
  assert.equal(await p.evaluate(()=>JSON.stringify(__hudQA.game.equipment.head)),headBefore,'visual fallback must not remove the equipped helmet');assert.deepEqual(await p.evaluate(()=>__hudQA.stats()),appearanceStats,'cosmetic visibility must not affect gameplay stats');assert.equal(await p.evaluate(()=>MareHeadgear.hidden(__hudQA.game)),hide);

  const comparison=await p.evaluate(()=>__hudQA.mapPortraitMatches());
  assert.deepEqual(comparison,{drawn:true,identical:true,worldUnchanged:true},'the HUD uses the canonical South portrait renderer');
  await p.screenshot({path:path.join(out,'hud-appearance-'+gender+'-'+hide+'.png')});
 }
 for(const gender of ['masculino','feminino']){
  const [visible,hidden]=portraits.filter(p=>p.gender===gender);
  assert.equal(visible.renderer,'player-v6');assert.equal(hidden.renderer,'player-v6');
  assert(visible.fit.inside&&hidden.fit.inside,'the current portrait fits its canvas without cutting the character');
  assert.notEqual(visible.portrait,hidden.portrait,'supported headgear visibility alters the actual portrait');
 }
 for(const hide of [false,true]){const pair=portraits.filter(p=>p.hide===hide);assert.notEqual(pair[0].portrait,pair[1].portrait,'male and female rework bodies stay distinct');}
 await fs.writeFile(path.join(out,'hud-portrait-renderers.json'),JSON.stringify(portraits.map(({portrait,...p})=>p),null,2));
 await p.keyboard.press('Escape');
 if(portraitOnly){
  assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);
  const result={scope:'V6 character portrait: both bodies, shown/hidden equipped helmet, canonical pixels and real canvas fitting; hierarchy/map assets and full HUD layout remain separate',portraitVariants:portraits.length,equipmentPreserved:true,statsPreserved:true,errors,missing};
  await fs.writeFile(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));return;
 }

 const layouts=[];
 for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[1024,768],[393,852],[412,915],[768,1024],[844,390]]){
  await p.setViewportSize({width,height});await p.waitForTimeout(100);if(height<500&&await p.locator('#floatingChat').evaluate(e=>e.classList.contains('hud-open')))await p.locator('#floatingChat [data-close-window]').click();await p.evaluate(()=>__hudQA.refresh());
  const compact=await p.locator('.topbar').boundingBox();assert(compact.width<=width-16&&compact.x>=0&&compact.y>=0&&compact.height<=310,'compact profile fits '+width);

  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow '+width);
  await p.screenshot({path:path.join(out,'hud-compact-'+width+'.png')});
  await p.locator('#characterPosterToggle').click();const poster=await p.locator('#characterPoster').boundingBox();assert(poster.x>=0&&poster.x+poster.width<=width&&poster.y+poster.height<=height+1,'expanded panel within viewport '+width);
  await p.locator('#characterPoster').evaluate(e=>e.scrollTop=e.scrollHeight);assert(await p.locator('#wantedBounty').isVisible());const posterCoverage=await p.locator('#characterPoster').evaluate(e=>{const r=e.getBoundingClientRect(),blockers=[];for(let y=r.top+8;y<r.bottom-8;y+=24){const hit=document.elementFromPoint(r.left+r.width/2,y);if(!e.contains(hit))blockers.push({y,tag:hit?.tagName,id:hit?.id,classes:hit?.className})}return {covered:!blockers.length,rect:{x:r.x,y:r.y,width:r.width,height:r.height},blockers}});assert(posterCoverage.covered,'expanded poster remains above other HUD controls '+width+' '+JSON.stringify(posterCoverage));await p.screenshot({path:path.join(out,'hud-poster-'+width+'.png')});
  const unchanged=await p.locator('.topbar').boundingBox();assert(Math.abs(unchanged.height-compact.height)<1,'poster does not displace other HUD widgets');layouts.push({width,height,compact,poster});await p.keyboard.press('Escape');
 }
 await p.setViewportSize({width:1366,height:768});await p.evaluate(()=>{__hudQA.game.name='<img src=x onerror=alert(1)>';__hudQA.refresh()});await p.locator('#characterPosterToggle').click();assert.equal(await p.locator('#wantedName img').count(),0,'names remain text');assert.equal(await p.locator('#wantedName').innerText(),'<img src=x onerror=alert(1)>');await p.keyboard.press('Escape');
 await p.evaluate(()=>{__hudQA.game.name='Bento D’Água';__hudQA.game.haki.unlocked=true;__hudQA.game.has_haki_unlocked=true;__hudQA.game.hp=__hudQA.stats().maxHP;__hudQA.refresh()});await p.locator('#miniWillpower').waitFor({state:'visible'});assert(await p.locator('#hakiQuickCast').isVisible());
 await p.locator('#attributePointsHud').click();await p.locator('#panelOverlay').waitFor({state:'visible'});await p.keyboard.press('Escape');
 await p.locator('#characterPosterToggle').click();await p.evaluate(()=>__hudQA.enterHunt());assert(await p.locator('#characterPoster').isHidden(),'scene transition closes poster');assert(await p.locator('#classSkill1').isVisible());await p.setViewportSize({width:390,height:844});await p.waitForTimeout(100);await p.evaluate(()=>{document.body.classList.remove('chat-open');document.getElementById('floatingChat').classList.remove('hud-open')});if(await p.locator('#journeyToggle').getAttribute('aria-expanded')==='false')await p.locator('#journeyToggle').click();await p.locator('#huntRoute').click({timeout:3000});assert(await p.locator('#panelOverlay').isVisible(),'hunt routes remain reachable above mobile navigation');await p.keyboard.press('Escape');
 // Normal archipelago hunts use the compact route HUD. Exercise the target card in Impel Down.
 const targetPanel=p.locator('#targetHud');
 await p.evaluate(()=>{__hudQA.world.target={alive:true,type:'common',name:'Guarda',level:24,hp:375,maxHP:500};__hudQA.updateUI()});
 assert(await targetPanel.isHidden(),'archipelago hunts do not display a second target HUD');
 await p.evaluate(()=>{__hudQA.returnLobby();__hudQA.openPanel('prison')});
 await p.locator('[data-prison-enter]').click();
 for(const [width,height,type] of [[1366,768,'common'],[768,1024,'common'],[390,844,'boss'],[844,390,'boss']]){
  await p.setViewportSize({width,height});
  await p.evaluate(type=>{
   __hudQA.world.target={alive:true,type,name:'Capitão da Guarda',level:24,hp:375,maxHP:500};
   __hudQA.updateUI();
  },type);
  await targetPanel.waitFor();
  assert.match(await targetPanel.evaluate(e=>getComputedStyle(e).backdropFilter),/blur/);
  assert.equal(await p.locator('#targetHudBoss').isVisible(),type==='boss');
  assert.equal(await p.locator('#targetHudLevel').innerText(),'Nv. 24');
  assert(await p.locator('#targetHudState').isVisible(),'combat state is visible at '+width);
  assert.equal(await p.locator('#targetHudHPText').innerText(),'375 / 500');
  assert.equal(await p.locator('#targetHudFill').evaluate(e=>e.style.width),'75%');
  const box=await targetPanel.boundingBox();
  assert(box.x>=0 && box.y>=0 && box.x+box.width<=width && box.y+box.height<=height);
  assert(!(box.x<width/2 && box.x+box.width>width/2 && box.y<height/2 && box.y+box.height>height/2),'combat center clear');
  await p.screenshot({path:path.join(out,'target-'+width+'.png')});
 }
 await p.evaluate(()=>{__hudQA.world.target=null;__hudQA.updateUI()});
 assert(await targetPanel.isHidden(),'no card without a target');
 await p.evaluate(()=>{__hudQA.returnLobby();__hudQA.save()});const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('mare-partida-save-v1')));await p.reload();await p.waitForFunction(()=>window.__hudQA&&__hudQA.game);assert.equal(await p.locator('#wantedName').textContent(),'Bento D’Água');assert.equal(await p.locator('#hudHierarchyTitle').textContent(),'Supernova');assert.match(await p.locator('#wantedBounty').textContent(),/^[0-9.]+$/);assert.equal(await p.locator('#characterPosterToggle').getAttribute('aria-expanded'),'false');assert.equal((await p.evaluate(()=>__hudQA.game.gold)),saved.gold);
 const touch=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,storageState:await ctx.storageState(),reducedMotion:'reduce'}),tp=await touch.newPage();tp.on('pageerror',e=>errors.push(e.message));await tp.route('**/api/akuma/catalog',r=>r.fulfill({status:404,body:'{}'}));await tp.route('**/__dev_version',r=>r.fulfill({body:'stable'}));await tp.goto(base);await tp.waitForFunction(()=>window.__mareDiagnostics&&__mareDiagnostics().lobby96.state==='ready');await tp.evaluate(()=>window.__pauseFrames=true);await tp.locator('#characterPosterToggle').tap();assert(await tp.locator('#characterPoster').isVisible(),'touch opens poster');await tp.locator('#characterPosterClose').tap();assert(await tp.locator('#characterPoster').isHidden(),'touch closes poster');await tp.screenshot({path:path.join(out,'hud-touch-reduced-motion.png')});await touch.close();
 assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);await fs.writeFile(path.join(out,'results.json'),JSON.stringify({layouts,font:true,liveBars:true,bounty:true,reload:true,errors,missing},null,2));console.log(JSON.stringify({viewports:layouts.length,font:true,liveBars:true,bounty:true,keyboard:true,touch:true,reload:true,errors,missing}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
