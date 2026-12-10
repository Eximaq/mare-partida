'use strict';
// Full shipped page/session/HUD/renderer. HTTP fixture only; real transactional
// and authenticated multiplayer evidence is covered by server-pets.test.mts.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(root,'../qa/pet-game');
const forge=require('../forge-system.js'),catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const chars=require('../character-system.js'),birth=require('../character-catalog.js').create({characters:chars}),rules=require('../pet-rules.js');
const maps=require('../world-catalog.cjs').load(),engine=require('../world-battle.cjs');
const character={id:'11111111-1111-4111-8111-111111111111',name:'Navegante',classId:'sword',factionId:'pirate'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const make=(def,id)=>forge.normalizeItem({def,id,level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
const original={catalogId:'original-game-v1',inventory:[],equipment:Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(k=>[k,null])),potions:4,materials:3,forgeVersion:4,forgeSeq:0,forgeHistory:[]};
original.equipment.weapon=make(0,'server-weapon');original.equipment.coat=make(6,'server-coat');
// Official approved full-body skin avoids depending on optional native-source
// transport indexes in this browser fixture; no production inventory is edited.
original.equipment.visual_completo=make(251,'fixture-coby');
const stats=chars.derive({classId:'sword',level:2,attributes:allocated},birth.classes.sword,birth.factions.pirate,forge.aggregate(original.equipment,catalog.items));
const world={rulesetId:'original-world-v1',rulesHash:maps.rulesHash,mapId:'lobby',area:null,position:{...maps.maps.lobby.spawn},path:[],speed:162.2,direction:'front',serverNow:new Date().toISOString(),motionUntil:new Date().toISOString()};
const wire={state:{characterId:character.id,version:1,level:2,experience:'80',gold:'120'},originalInventory:original,inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],attributes:{allocated,available:5},progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:stats.maxHP,playerMaxHp:stats.maxHP},combatPreview:{rulesetId:'original-character-v1',stats,maxHp:stats.maxHP},crewAvailable:true,world,battle:engine.create(null,stats,Date.now(),()=>.5),lobby:{players:[]},
 pets:{equippedId:null,passiveActive:false,mode:'pve',inCombat:false,entries:rules.catalog.map(p=>({id:p.id,unlocked:false,eligible:false,source:null,...(p.requirements?{requirements:rules.evaluateObjectives(p.id,{level:2,power:500,attribute:20,bounty:10000,crewLevel:0}).requirements}:{}),...(p.fragmentId?{fragments:{total:0,usable:0,required:20}}:{})}))}};
const sent=[],missing=new Set(),war=require('../kingdom-war.js');
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 // Use the connected entrypoint's real mount and boot, including game.css.
 const relative=pathname==='/'||pathname==='/game'?'/index.html':pathname.startsWith('/online/')?'/apps/account-client/'+pathname.slice('/online/'.length):pathname;
 const file=path.resolve(root,'.'+relative);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){missing.add(pathname.slice(1));res.writeHead(404).end();return;}
 const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream';
 res.writeHead(200,{'content-type':type});
 if(file.endsWith('index.html')){
  const html=fs.readFileSync(file,'utf8'),boot='<script defer src="/online/game-session.js"></script><script defer src="/online/game-ui.js"></script><link rel="stylesheet" href="/online/game.css">';
  res.end(html.includes('<head>')?html.replace('<head>','<head>'+boot):boot+html);
 }
 else fs.createReadStream(file).pipe(res);
});
async function section(page){if(await page.locator('#panelOverlay:not(.hidden)').isVisible())await page.locator('#closePanel').click();await page.locator('#characterMenuTrigger').click();await page.locator('[data-character-section="mascot"]').click();await page.locator('.pet-collection').waitFor();}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage(),errors=[];
 try{
  page.on('pageerror',e=>errors.push(e.message));await context.addInitScript(()=>localStorage.setItem('mare-partida-save-v1','preserve-pet-demo'));
  await page.route('https://**/*',r=>r.abort());
  await page.route('**/v1/**',async route=>{
   const url=new URL(route.request().url());let body={};
   if(url.pathname==='/v1/me')body={character};
   else if(url.pathname==='/v1/auth/csrf')body={csrfToken:'local-fixture'};
   else if(url.pathname.endsWith('/online-state'))body=wire;
   else if(url.pathname.endsWith('/kingdom-war'))body=war.project(null,Date.now());
   else if(url.pathname.endsWith('/crew'))body=url.searchParams.get('view')==='identity'?{identity:null}:{crew:{group:null},profession:null};
   else if(url.pathname.endsWith('/control')||url.pathname.endsWith('/renew'))body={epoch:1,token:'x'.repeat(43)};
   else if(url.pathname.endsWith('/commands')){
    const request=route.request().postDataJSON();sent.push(request);assert.equal(request.expectedVersion,wire.state.version);
    const pet=wire.pets.entries.find(e=>e.id===request.payload.petId);
    if(request.action==='pet.unlock'){assert.equal(pet.eligible,true);assert.deepEqual(Object.keys(request.payload),['petId']);pet.unlocked=true;pet.eligible=false;pet.source='objectives';}
    else if(request.action==='pet.equip'){assert.equal(pet.unlocked,true);wire.pets.equippedId=pet.id;wire.pets.passiveActive=true;}
    else if(request.action==='pet.unequip'){assert.deepEqual(request.payload,{});wire.pets.equippedId=null;wire.pets.passiveActive=false;}
    else throw Error('Pet UI must not mutate '+request.action);
    wire.state.version++;
   }else return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'fixture_unavailable'})});
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/game');
  await page.waitForFunction(()=>window.MareGameSession?.controlled&&window.__mareDiagnostics?.().map.navigation.ready,null,{timeout:45000});
  await page.locator('#gameLoading').waitFor({state:'hidden',timeout:45000});
  assert.equal(await page.locator('link[href="/online/game.css"]').evaluate(link=>Boolean(link.sheet)),true,'Use the connected shell stylesheet from the production gateway');
  if(await page.locator('#kaizokuGuide').isVisible())await page.locator('[data-kaizoku-guide=skip]').click();
  await section(page);assert.equal(await page.locator('#dialogTitle').textContent(),'Mascote');assert.equal(await page.locator('[data-pet-select]').count(),10);assert.equal(sent.length,0);
  assert(await page.locator('[data-pet-action]').isDisabled());
  await page.evaluate(()=>window.petInitialCanvas=document.querySelector('[data-pet-preview]'));
  await page.evaluate(()=>MareGameSession.read(true));assert.equal(await page.evaluate(()=>petInitialCanvas===document.querySelector('[data-pet-preview]')),true);
  await page.screenshot({path:path.join(out,'mascote-jogo-bloqueado.png')});
  wire.pets.entries[0].eligible=true;wire.state.version++;
  await page.evaluate(()=>MareGameSession.read(true));await page.locator('[data-pet-action]').click();
  await page.waitForFunction(()=>document.querySelector('[data-pet-action]')?.textContent==='Equipar');
  await page.locator('[data-pet-action]').click();await page.waitForFunction(()=>document.querySelector('[data-pet-action]')?.textContent==='Desequipar');
  assert.deepEqual(sent.map(c=>c.action),['pet.unlock','pet.equip']);
  await page.screenshot({path:path.join(out,'mascote-jogo-equipado.png')});
  await page.setViewportSize({width:390,height:844});await page.locator('[data-pet-select="den_den_mushi"]').click();
  assert.equal(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);await page.screenshot({path:path.join(out,'mascote-jogo-mobile.png')});
  await page.locator('#closePanel').click();await page.reload();await page.waitForFunction(()=>window.MareGameSession?.controlled&&window.__mareDiagnostics?.().pets.owners===1,null,{timeout:45000});
  await page.locator('#gameLoading').waitFor({state:'hidden',timeout:45000});if(await page.locator('#kaizokuGuide').isVisible())await page.locator('[data-kaizoku-guide=skip]').click();
  await page.setViewportSize({width:1440,height:900});await section(page);assert.equal(await page.locator('[data-pet-action]').textContent(),'Desequipar');
  await page.locator('[data-pet-action]').click();await page.waitForFunction(()=>window.__mareDiagnostics?.().pets.owners===0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'preserve-pet-demo');assert.deepEqual(errors,[]);
  console.log('PASS: shipped menu, full session transport, catalog before unlock, stable canvas on refresh, unlock/equip/unequip, owner follower, reload, mobile and preserved demo save.');
 }catch(error){await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});console.error({errors,sent:sent.map(r=>r.action),diagnostic:await page.evaluate(()=>({pets:window.__mareDiagnostics?.().pets,map:window.__mareDiagnostics?.().map,hero:window.__mareDiagnostics?.().hero,scene:window.__mareDiagnostics?.().scene,lobby:window.MareLobbyHarbor?.state?.(),equipped:window.MareGameSession?.data?.online?.pets?.equippedId,controlled:window.MareGameSession?.controlled})).catch(()=>null),missing:[...missing].slice(0,30)});throw error;}
 finally{fs.writeFileSync(path.join(out,'missing-assets.json'),JSON.stringify([...missing],null,2));await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
