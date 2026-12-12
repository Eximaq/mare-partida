'use strict';
// Production menu, notification integration and progression rules; no gameplay writes over HTTP.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||'/tmp/kaizoku-pending-notifications',assets=process.env.MARE_QA_ASSETS||root;
const F=require('../forge-system.js'),A=require('../akuma-system.js'),H=require('../haki-system.js'),P=require('../haki-progression.js'),D=require('../boss-dungeon-system.js'),S=require('../sword-compendium.js');
const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:H,akuma:A,hakiProgression:P,bossDungeons:D}).items;
const fruit=A.catalog.find(f=>f.rank==='E'),sword=S.catalog.find(s=>s.rank==='E');
const game={characterId:'captain',classId:'gunner',level:50,gold:0,materials:0,attributePoints:0,talentVersion:3,talentLegacyBudget:0,talentBuilds:{gunner:{nodes:{},keystone:null,ultimate:null}},onlineAchievements:{entries:[]},
 onlineFruits:true,akumaCompendium:[],swords:{[sword.id]:{active:false,fragments:sword.required}},has_haki_unlocked:true,haki:{mastery:P.empty()},bossDungeons:{seq:0,reveal:null,records:{}},equipment:{akuma_no_mi:null},
 inventory:[{id:'fruit',def:defs.findIndex(d=>d.fruitId===fruit.id),fruitId:fruit.id,type:'akuma_no_mi'},{id:'fragment',def:defs.findIndex(d=>d.id==='akuma_fragment_e'),materialId:'akuma_fragment_e',quantity:9},{id:'haki',def:defs.findIndex(d=>d.id==='haki-fragment-armament'),qty:1}]};
const source=fs.readFileSync(path.join(root,'game.js'),'utf8'),index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const fruitScripts=[...index.slice(index.indexOf('<script defer src="neko-system.js"'),index.indexOf('<script defer src="supa-art.js"')).matchAll(/src="([^"]+)"/g)].map(match=>match[1]);
const integration=source.slice(source.indexOf('  const notificationManager='),source.indexOf('  function updateTargetHealth('));
function extract(name){const start=new RegExp('^  function '+name+'\\(', 'm').exec(source);assert(start,name);const end=source.slice(start.index+start[0].length).search(/\n  (?:async )?function /);return source.slice(start.index,start.index+start[0].length+end);}
const menus=['closeModesMenu','closeCaptainMenu','toggleCharacterMenu'].map(extract).join('\n');
const professionBootstrap=extract('getProfessionPanel').split('\n  const crewAsset=')[0];
const onlineBootstrap=source.slice(source.lastIndexOf('  if(ONLINE_GAME&&ONLINE_GAME.data.character){'));
assert.match(onlineBootstrap.slice(0,onlineBootstrap.indexOf('}else if(ONLINE_GAME)')),/getProfessionPanel\(\);/,'online login initializes profession data before any panel is opened');
const menu=index.match(/<nav id="mainMenu"[\s\S]*?<\/nav>/)?.[0];assert(menu);
const links=(index.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)||[]).filter(tag=>fs.existsSync(path.join(root,tag.match(/href="([^"]+)"/)?.[1]||'')));
const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+links.join('')+'<style>body{margin:0;background:#142027}#app{width:100vw;height:100dvh}</style></head><body><div id="app" class="hud-nautical">'+menu+'<div id="panelOverlay" class="hidden"><div id="dialogBody"></div></div></div></body></html>';
(async()=>{
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.stack));
  await page.route('https://kaizoku.test/**',route=>{
   const url=new URL(route.request().url());if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   for(const base of [root,assets]){const file=path.join(base,decodeURIComponent(url.pathname));if(file.startsWith(base+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});}
   return route.fulfill({status:204,body:''});
  });await page.goto('https://kaizoku.test/');
  await page.addScriptTag({content:'globalThis.MareArchipelago='+JSON.stringify({islands:require('../archipelago.js').islands})+';'});
  for(const file of ['awakening-catalog.js','awakening-system.js',...fruitScripts,'ui-system.js','achievement-system.js','ultimate-system.js','talent-system.js','forge-system.js','haki-progression.js','haki-system.js','inventory-batch.js','cp9-monsters.js','thriller-monsters.js','sabaody-monsters.js','prepared-dungeon-bosses.js','boss-dungeon-system.js','sword-compendium.js','compendium-ui.js','notification-system.js','profession-panel.js'])await page.addScriptTag({path:path.join(root,file)});
  assert.deepEqual(errors,[],'the production rules must initialize before testing counters');
  await page.addScriptTag({content:`(()=>{
   const $=id=>document.getElementById(id),itemDefs=${JSON.stringify(defs)},listeners=new Set();
   let professionReads=0,professionPayload={crew:{group:null},profession:{profession:'doctor',daily:{available:true,completed:false,dayKey:'2026-12-10',serverNow:1796925600000,nextResetAt:1796958000000}}};
   const ONLINE_GAME={available:true,controlled:true,data:{character:{id:'captain'},online:{originalInventory:{},fruits:{},haki:{},dungeons:{},crewAvailable:true}},
    subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn);},api:async()=>{professionReads++;return structuredClone(professionPayload);},command:()=>{throw Error('A notification must not execute a command');}};
   let game=${JSON.stringify(game)},professionPanel=null,crewProfession=null,crewProfessionGroup=null,crewProfessionStatus='idle';
   const currentPanel=null,crewRoute=()=>'/crew',contractsBoardData=()=>({}),hierarchyPromotion=()=>({state:'locked'}),showConfirmation=()=>{throw Error('A notification must not open a confirmation');};
   window.MareContractsBoard={notificationIds:()=>[]};
   ${integration}
   ${menus}
   ${professionBootstrap}
   $('characterMenuTrigger').addEventListener('click',toggleCharacterMenu);
   window.fixture={state:()=>notificationManager.state,professionReads:()=>professionReads,fragments:quantity=>{game.inventory.find(i=>i.id==='fragment').quantity=quantity;updateNotifications();},
    resolve(){game=MareAkuma.register(game,${JSON.stringify(fruit.id)}).state;const haki=MareHakiProgression.invest(game,'coating',0,itemDefs,()=>true);if(!haki.ok)throw Error(haki.message);game=haki.state;
     game.swords=MareSwordCompendium.activate(game.swords,${JSON.stringify(sword.id)}).collection;
     const result=MareBossDungeons.craft(game,{rank:'E',expectedSeq:0,defs:itemDefs,catalog:MareAkuma.catalog,chosenId:${JSON.stringify(fruit.id)},commit:()=>true,now:1});if(!result.ok)throw Error(result.message);game=result.state;
     professionPayload.profession.daily.completed=true;professionPanel.update(structuredClone(professionPayload));updateNotifications();},
    nextDay(){const current=professionPayload.profession.daily;current.nextResetAt=current.serverNow+250;professionPanel.update(structuredClone(professionPayload));
     professionPayload.profession.daily={...current,dayKey:'2026-12-11',serverNow:current.nextResetAt,nextResetAt:current.nextResetAt+86400000,completed:false};},
    reconnect(){ONLINE_GAME.available=false;for(const fn of listeners)fn();ONLINE_GAME.available=true;for(const fn of listeners)fn();},
    dispose:()=>professionPanel.dispose()
   };getProfessionPanel();updateNotifications();
  })();`});
  await page.waitForFunction(()=>fixture.state().profession===1);
  assert.equal(await page.evaluate(()=>fixture.professionReads()),1,'login must load the daily task without opening its panel');
  assert.equal(await page.locator('#dialogBody').innerHTML(),'','the profession panel has never been opened');
  assert.deepEqual(await page.evaluate(()=>Object.fromEntries(['akuma','haki','swords','profession','inventory','character'].map(k=>[k,fixture.state()[k]]))),{akuma:1,haki:1,swords:1,profession:1,inventory:0,character:4});
  assert.equal(await page.locator('[data-notification="inventory"] .hud-notification-badge').evaluate(e=>e.hidden),true);
  await page.evaluate(()=>fixture.fragments(10));assert.equal(await page.locator('[data-notification="inventory"] .hud-notification-badge').textContent(),'1');
  await page.locator('#characterMenuTrigger').click();
  for(const key of ['akuma','haki','swords','profession']){assert.equal(await page.locator('[data-notification="'+key+'"] .hud-notification-badge').isVisible(),true);assert.match(await page.locator('[data-notification="'+key+'"]').getAttribute('aria-label'),/1 pendência/);}
  for(const [name,width,height] of [['desktop',1366,900],['mobile',390,844]]){
   await page.setViewportSize({width,height});await page.evaluate(()=>MareUI.positionQuickMenu(document.getElementById('characterMenuTrigger')));
   await page.screenshot({path:path.join(out,'pending-notifications-'+name+'.png')});
   assert(await page.locator('#characterQuickMenu').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   for(const key of ['akuma','haki','swords','profession']){const rect=await page.locator('[data-notification="'+key+'"] .hud-notification-badge').boundingBox();assert(rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height,key+' badge is visible');}
  }
  await page.evaluate(()=>fixture.resolve());assert.equal(await page.evaluate(()=>fixture.state().character),0);assert.equal(await page.evaluate(()=>fixture.state().inventory),0);
  for(const key of ['akuma','haki','swords','profession','inventory'])assert.equal(await page.locator('[data-notification="'+key+'"] .hud-notification-badge').evaluate(e=>e.hidden),true);
  assert.equal(await page.evaluate(()=>fixture.professionReads()),1,'unchanged refreshes do not repeatedly request profession data');
  await page.evaluate(()=>fixture.nextDay());await page.waitForFunction(()=>fixture.state().profession===1,null,{timeout:4000});
  assert.equal(await page.evaluate(()=>fixture.professionReads()),2,'the existing observer loads the new day without opening a panel');
  assert.equal(await page.locator('#dialogBody').innerHTML(),'');assert.equal(await page.locator('[data-notification="profession"] .hud-notification-badge').isVisible(),true);
  await page.evaluate(()=>fixture.reconnect());await page.waitForFunction(()=>fixture.professionReads()===3);
  assert.equal(await page.evaluate(()=>fixture.state().profession),1);await page.evaluate(()=>fixture.dispose());
  assert.deepEqual(errors,[]);console.log('Pending notifications: login and daily reset before opening any panel, bounded reads/reconnect, actionable counters, accessible labels, desktop/mobile and clearing after real transitions passed. '+out);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
