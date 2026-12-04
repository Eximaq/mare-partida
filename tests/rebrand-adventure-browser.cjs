'use strict';
// Local browser capture of live panels. No player save or network mutation is used.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
 const out=process.env.MARE_QA_DIR||'tmp/rebrand-adventure';fs.mkdirSync(out,{recursive:true});
 try{
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.warn(e.message)});p.setDefaultTimeout(45000);
  const base=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
  await p.route('**/game.js*',r=>r.fulfill({contentType:'text/javascript',body:base.replace('...(daily?.missions||[]),...(weekly?.missions||[])',"...(daily?.missions||MareContracts.periodMissions('daily')),...(weekly?.missions||MareContracts.periodMissions('weekly'))").replace('  window.__mareDiagnostics=','  window.__adventure={get game(){return game},open:openPanel,render:renderPanel,defs:itemDefs,newItem,forge:forgeUI,select:selectInventoryItem};window.__mareDiagnostics=')}));
  await p.goto(process.env.MARE_TEST_URL);await p.waitForFunction(()=>window.__adventure&&window.__mareDiagnostics().lobby96.state==='ready',null,{timeout:90000});await p.locator('#characterName').fill('Marinheiro');
  await p.locator('#nextToClass').click();await p.locator('#nextToAppearance').click();await p.locator('#createCharacter').click();await p.locator('[data-confirm-accept]').click();
  await p.waitForFunction(()=>window.__adventure?.game);
  const open=(name,tab)=>p.evaluate(([n,t])=>__adventure.open(n,t),[name,tab]);
  const click=sel=>p.locator(sel).first().click();
  const id=n=>'HUD-'+String(n).padStart(3,'0');
  const size=n=>n===1||n===3||n===4||n===5||n===6||n===8?[1513,1039]:n===2?[1446,1087]:n===19?[1530,1028]:[1524,1032];
  const capture=async(n,selector='#panelOverlay > .dialog')=>{
   const [width,height]=size(n);await p.setViewportSize({width,height});
   const el=p.locator(selector);await el.waitFor({state:'visible'});await p.evaluate(()=>document.fonts.ready);
   await el.evaluate(async e=>{await Promise.all([...e.querySelectorAll('img')].filter(i=>i.clientWidth&&i.src).map(i=>i.decode().catch(()=>{})))});
   const r=await el.boundingBox();assert.ok(r&&r.width>300&&r.x>=0&&r.x+r.width<=width+1,id(n)+' outside viewport');
   await p.mouse.move(0,0);await el.screenshot({path:path.join(out,id(n)+'.png'),animations:'disabled'});
   await p.screenshot({path:path.join(out,id(n)+'-viewport.png'),animations:'disabled'});
   console.log(id(n),width,height,selector);
  };
  await p.evaluate(()=>{
   const q=__adventure,g=q.game;g.level=5;g.gold=200;g.materials=0;g.classId='gunner';g.talentLegacyBudget=1;g.talentBuilds.gunner={...MareTalents.empty(),nodes:{'gunner-2-0':1}};
   const weapon=q.newItem(q.defs.find(d=>d.slot==='weapon'&&d.type==='gunner')||q.defs.find(d=>d.slot==='weapon'),1,false,'common');
   weapon.sockets=[];weapon.durability=Math.floor(MareForge.maxDurability*.99368);g.equipment.weapon=weapon;q.forge.itemId=weapon.id;
   const coat=q.defs.find(d=>d.slot==='coat');g.equipment.coat=q.newItem(coat,1,false,'common');
   g.inventory=[q.newItem(q.defs.find(d=>d.type==='healer'&&d.slot==='weapon'),5,false,'epic'),...q.defs.filter(d=>d.slot&&!d.kind).slice(0,7).map(d=>q.newItem(d,2,false,'common'))];
   g.impelDown={version:1,cleared:0,claimed:[],options:{autoAdvance:false,pauseBeforeBoss:true}};
  });
  await p.setViewportSize({width:1513,height:1039});await open('character','talents');await click('[data-tree-zoom=fit]');const node=p.locator('[data-talent-select=gunner-2-0]');await node.focus();await node.press('Shift+Enter');await p.locator('.talent-hd-window.has-selection .talent-inspector').waitFor({state:'visible'});await capture(1);
  await open('inventory');await p.evaluate(()=>__adventure.select(__adventure.game.inventory[0].id));assert(await p.locator('#invPowerComparison').isVisible());await capture(2,'.op-inventory-shell');
  await open('forge');
  for(const [n,tab,mode] of [[3,'fusion','equipment'],[4,'fusion','pearls'],[5,'upgrade'],[6,'imbue'],[7,'reforge'],[8,'dismantle'],[9,'repair']]){
   await click('[data-forge-tab='+tab+']');if(mode)await click('[data-forge-fusion-mode='+mode+']');
   assert.equal(await p.locator('[data-forge-tab='+tab+']').getAttribute('aria-selected'),'true');await capture(n);
  }
  await open('contracts');
  for(const [i,period] of ['daily','weekly','journey','monthly'].entries()){
   await click('[data-contract-period='+period+']');assert.equal(await p.locator('[data-contract-period='+period+']').getAttribute('aria-pressed'),'true');await capture(10+i);
  }
  // Render the real professional ledger with a controlled local profession response.
  await p.evaluate(()=>{
   const board=document.querySelector('[data-contract-board]');
   board.classList.add('contracts-professional');board.querySelector('.contracts-footer').hidden=true;
   const tab=document.createElement('button');tab.className='contract-tab ui-button';tab.dataset.contractPeriod='professional';tab.textContent='PROFISSIONAIS';
   board.querySelector('.contracts-tabs').append(tab);board.querySelectorAll('[data-contract-period]').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));
   board.querySelector('.contracts-list').innerHTML=MareCrewUI.contracts({profession:'navigator',week:{earnedXp:250,limit:1000,endAt:'2026-12-01',objectives:[{id:'donation',title:'Fundo de Operações',description:'Doe Berry à tesouraria da sua tripulação.',progress:3500,target:3500,xp:150,status:'complete'},{id:'hunt',title:'Ordem de Interceptação',description:'Derrote os monstros da missão.',progress:54,target:8321,xp:250}]},history:[]});
  });await capture(14);
  for(const [n,panel] of [[15,'map'],[16,'prison'],[17,'dungeons']]){await open(panel);if(n===15)await click('[data-island=dawn]');await capture(n)}
  await click('#closePanel');
  await p.evaluate(()=>{
   const now='2026-11-28T23:10:00.000Z',openedAt='2026-11-28T23:00:00.000Z',endsAt='2026-11-29T00:00:00.000Z';
   const events=[];
   const weeklyBoss={events,daily:{boss:'daily-oden',status:'waiting',minLevel:100,maxPlayers:16,members:0,serverNow:now,opensAt:'2026-11-29T23:00:00.000Z',endsAt:'2026-11-30T00:00:00.000Z'},serverNow:now,marinefordReady:true,lootRules:{rankBChance:.01,hakiChance:.01,armamentShare:.5}};
   window.MareGameSession={available:true,controlled:true,busy:false,pending:null,data:{online:{weeklyBoss,state:{level:100},world:{mapId:'lobby'},battle:{hp:100}}},subscribe:()=>()=>{},read:async()=>{}};
  });
  for(const [n,menu,dialog,close] of [[18,'#weeklyBossMenu','#weeklyBossDialog','[data-weekly-close]'],[19,'#swordEventMenu','#swordEventDialog','[data-sword-close]']]){
   await click('#modesMenuTrigger');await click(menu);if(n===19)await click('[data-sword-preview=daily-oden]');await capture(n,dialog);if(n===18)await click(close);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
