'use strict';
// Browser contract test: renders the shipped UI and intercepts only API requests.
// Database ownership, transactions and replay are covered by server-point-resets.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const forge=require('../forge-system.js');
const catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const chars=require('../character-system.js');
const birth=require('../character-catalog.js').create({characters:chars});
const T=require('../talent-system.js');
const costs=require('../berry-costs.js');
const maps=require('../world-catalog.cjs').load();
const engine=require('../world-battle.cjs');
const kingdomWar=require('../kingdom-war.js');
const character={id:'11111111-1111-4111-8111-111111111111',name:'Navegante',classId:'sword',factionId:'pirate'};
const make=(def,id)=>forge.normalizeItem({def,id,level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
const original={catalogId:'original-game-v1',inventory:[make(8,'server-boots')],equipment:Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(k=>[k,null])),potions:4,materials:3,forgeVersion:4,forgeSeq:0,forgeHistory:[]};
original.equipment.weapon=make(0,'server-weapon');
original.equipment.coat=make(6,'server-coat');
const wire={
  state:{characterId:character.id,version:1,level:20,experience:'80',gold:'500000'},
  originalInventory:original,inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],
  attributes:{allocated:{strength:12,dexterity:8,vitality:15,intelligence:3,spirit:2},available:55,build:{profile:'sword',automatic:true,goldBudget:0,credits:{strength:12,dexterity:-8,vitality:-4,intelligence:0,spirit:0}}},
  progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},
  combat:{status:'locked',playerHp:65,playerMaxHp:65},
  talents:{rulesetId:'original-talents-v1',revision:0,earned:10,spent:4,available:6,build:{nodes:{'sword-0-0':4},keystone:null,ultimate:null}},
  kairoseki:'100',kairosekiShop:{vipUntil:0,dropBoostUntil:0,serverNow:Date.now(),crewCreationCost:10,prices:{'xp-1h':5,'drop-1h':5,'change-class':8,'change-faction':5,'reset-talents':7,'reset-attributes':7,'vip-7d':10,'vip-30d':20}},
};
function refreshFighter(){
  const stats=chars.derive({classId:'sword',level:20,attributes:wire.attributes.allocated},birth.classes.sword,birth.factions.pirate,forge.aggregate(original.equipment,catalog.items));
  const derived=T.applyStats(stats,{classId:'sword',talentBuilds:{sword:wire.talents.build}});
  wire.combatPreview={rulesetId:'original-character-v1',baseStats:stats,stats:derived,maxHp:derived.maxHP};
}
function arrive(mapId,area){
  wire.world={rulesetId:'original-world-v1',rulesHash:maps.rulesHash,mapId,area,position:{...maps.maps[mapId].spawn},path:[],speed:162.2,direction:'front',serverNow:new Date().toISOString(),motionUntil:new Date().toISOString()};
}
refreshFighter();arrive('lobby',null);
wire.battle=engine.create(null,wire.combatPreview.stats,Date.now(),()=>.5);
const token=id=>original.inventory.find(item=>item.id===id+':token');
const products=['reset-talents','reset-attributes'];

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const out=process.env.MARE_QA_DIR||'tmp/point-reset-browser';fs.mkdirSync(out,{recursive:true});
  const context=await browser.newContext({viewport:{width:1366,height:900}});
  await require('./helpers/post-onboarding-browser.cjs').preparePostOnboarding(context);
  const p=await context.newPage(),errors=[],sent=[],receipts=new Set();
  const count=action=>sent.filter(command=>command.action===action).length;
  const idle=()=>p.waitForFunction(()=>MareGameSession.controlled&&!MareGameSession.busy&&!MareGameSession.pending);
  const close=async()=>{if(await p.locator('#panelOverlay').isVisible())await p.locator('#closePanel:visible,[data-close-panel]:visible').first().click();};
  const inventory=async()=>{await close();await p.locator('.bottom-nav [data-panel=inventory]').click();if(p.viewportSize().width<=760)await p.locator('[data-inv-section=bag]').click();await p.locator('.ui-select').filter({has:p.locator('#invCategory')}).getByRole('combobox').click();await p.getByRole('option',{name:'CONSUMÍVEIS',exact:true}).click();};
  const status=async()=>{await close();await p.locator('.bottom-nav [data-panel=character]').click();await p.locator('[data-character-section=status]').click();};
  const select=async product=>{await p.locator('[data-item="'+product+':token"]').click();await p.waitForSelector('[data-use-point-reset="'+product+':token"]');};
  const use=product=>p.locator('[data-use-point-reset="'+product+':token"]');
  const confirm=()=>p.locator('.confirmation-overlay [data-confirm-accept]');
  const snapshot=async()=>{wire.state.version++;refreshFighter();await p.evaluate(()=>MareGameSession.read());await p.waitForFunction(version=>MareGameSession.data.online.state.version===version,wire.state.version);await idle();};
  try{
    p.on('pageerror',error=>errors.push(error.message));
    await context.addInitScript(()=>localStorage.setItem('mare-partida-save-v1','preserve-demo-point-resets'));
    await p.route('https://**/*',route=>route.abort());
    await p.route('**/v1/**',async route=>{
      const url=new URL(route.request().url());let body={};
      if(url.pathname==='/v1/me')body={character};
      else if(url.pathname==='/v1/auth/csrf')body={csrfToken:'local-fixture'};
      else if(url.pathname==='/v1/referrals')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'fixture_unavailable'})});
      else if(route.request().method()==='GET'&&url.pathname==='/v1/characters/'+character.id+'/kingdom-war')body=kingdomWar.project(null,Date.now());
      else if(url.pathname.endsWith('/online-state'))body=wire;
      else if(url.pathname.endsWith('/control')||url.pathname.endsWith('/renew'))body={epoch:1,token:'x'.repeat(43)};
      else if(url.pathname.endsWith('/commands')){
        const command=route.request().postDataJSON();sent.push(command);
        if(!receipts.has(command.requestId)){
          assert.equal(command.expectedVersion,wire.state.version);
          const {action,payload}=command;
          if(action==='kairoseki.buy'){
            assert.deepEqual(Object.keys(payload),['product']);assert.ok(products.includes(payload.product));
            wire.kairoseki=String(BigInt(wire.kairoseki)-7n);
            const item=token(payload.product);
            if(item)item.qty++;
            else original.inventory.push({...make(catalog.items.findIndex(def=>def.id===payload.product),payload.product+':token'),rarity:'epic',qty:1});
          }else if(action==='items.lock'){
            assert.deepEqual(Object.keys(payload).sort(),['itemId','locked']);
            const item=original.inventory.find(entry=>entry.id===payload.itemId);assert.ok(item);item.locked=payload.locked;
          }else if(action==='talents.reset'||action==='attributes.reset'){
            assert.deepEqual(Object.keys(payload),['itemId']);
            const product=action==='talents.reset'?'reset-talents':'reset-attributes';
            assert.equal(payload.itemId,product+':token');
            const item=token(product);assert.ok(item&&!item.locked&&item.qty>0);assert.equal(wire.world.mapId,'lobby');
            const fee=costs.reset(action==='talents.reset'?'talents':'attributes',action==='talents.reset'?wire.talents.spent:chars.spent(wire.attributes.allocated));assert.ok(BigInt(wire.state.gold)>=BigInt(fee));wire.state.gold=String(BigInt(wire.state.gold)-BigInt(fee));
            if(action==='talents.reset'){
              assert.ok(wire.talents.spent>0);
              Object.assign(wire.talents,{build:T.empty(),spent:0,available:10,revision:wire.talents.revision+1});
            }else{
              assert.ok(Object.values(wire.attributes.allocated).some(value=>value>0));
              wire.attributes={allocated:chars.empty(),available:95,build:{profile:'sword',automatic:false,goldBudget:wire.attributes.build.goldBudget,credits:chars.empty()}};
            }
            item.qty--;if(!item.qty)original.inventory.splice(original.inventory.indexOf(item),1);
          }else if(action==='attributes.allocate'){
            assert.deepEqual(payload,{allocation:{strength:1,dexterity:0,vitality:0,intelligence:0,spirit:0}});
            wire.state.gold=String(BigInt(wire.state.gold)-BigInt(costs.attributeRange(chars.spent(wire.attributes.allocated),1)));
            wire.attributes.allocated.strength++;wire.attributes.available--;
          }else if(action==='attributes.build'){
            assert.deepEqual(Object.keys(payload).sort(),['automatic','goldBudget','profile']);
            assert.ok(Number.isSafeInteger(payload.goldBudget)&&payload.goldBudget>=0);
            Object.assign(wire.attributes.build,payload);
          }else throw Error('Unexpected command '+action);
          refreshFighter();wire.state.version++;receipts.add(command.requestId);
        }
      }else throw Error('Unexpected route '+url.pathname);
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
    });
    await p.route(process.env.MARE_TEST_URL,async route=>{
      const response=await route.fetch(),html=await response.text();
      const boot='<script defer src="/apps/account-client/game-session.js"></script><script defer src="/apps/account-client/game-ui.js"></script>';
      await route.fulfill({response,body:html.replace(/<script defer src="game\.js/,boot+'<script defer src="game.js')});
    });
    await p.goto(process.env.MARE_TEST_URL);
    await p.waitForFunction(()=>window.MareGameSession?.controlled&&window.__mareDiagnostics?.().map.navigation.ready);
    await p.locator('#hudVip').click();
    for(const product of products){
      const offer=p.locator('.kairoseki-offer').filter({has:p.locator('[data-kairoseki-buy="'+product+'"]')});
      assert.equal((await offer.locator('.kairoseki-currency strong').textContent()).trim(),'7');
      await offer.locator('.kairoseki-offer-art img').evaluate(image=>image.decode());
      assert.ok(await offer.locator('.kairoseki-offer-art img').evaluate(image=>image.naturalWidth>0));
      for(let n=0;n<2;n++){
        const before=sent.length;await p.locator('[data-kairoseki-buy="'+product+'"]').click();
        assert.equal(sent.length,before,'opening the purchase confirmation must not buy or reset');
        await confirm().click();await p.waitForSelector('.confirmation-overlay',{state:'detached'});await idle();
      }
    }
    assert.equal(count('kairoseki.buy'),4);
    assert.equal(await p.locator('.kairoseki-store-wallet strong').textContent(),'72');
    assert.match(await p.locator('.kairoseki-vip-status').textContent(),/VIP inativo/);
    assert.equal(wire.talents.spent,4);assert.equal(wire.attributes.allocated.strength,12);
    await p.screenshot({path:path.join(out,'store-desktop.png')});
    await p.setViewportSize({width:393,height:852});
    assert.ok(await p.locator('#dialogBody').evaluate(element=>element.scrollWidth<=element.clientWidth+1));
    await p.screenshot({path:path.join(out,'store-mobile.png')});
    await p.setViewportSize({width:1366,height:900});

    await inventory();
    for(const product of products)assert.equal(await p.locator('[data-item="'+product+':token"] .op-item-qty').textContent(),'x2');
    await select('reset-talents');
    assert.match(await p.locator('#inventory-detail').textContent(),/Redefinição de Talentos/);
    assert.match(await p.locator('#inventory-detail').textContent(),/Quantidade: 2/);
    await p.screenshot({path:path.join(out,'talent-item-desktop.png')});
    await use('reset-talents').click();assert.equal(count('talents.reset'),0);
    assert.equal(await confirm().textContent(),'USAR 1 ITEM');
    await p.locator('.confirmation-overlay [data-confirm-cancel]').click();
    assert.equal(count('talents.reset'),0);
    await use('reset-talents').click();await confirm().click();
    await p.waitForSelector('.confirmation-overlay',{state:'detached'});await idle();
    assert.equal(count('talents.reset'),1);assert.equal(token('reset-talents').qty,1);
    assert.match(await p.locator('#inventory-detail').textContent(),/Quantidade: 1/);
    assert.ok(await use('reset-talents').isDisabled());
    await use('reset-talents').dispatchEvent('click');assert.equal(count('talents.reset'),1);
    assert.equal(wire.talents.available,10);assert.equal(wire.attributes.allocated.strength,12);

    await select('reset-attributes');
    await p.locator('[data-inv-lock="reset-attributes:token"]').click();await idle();
    assert.ok(await use('reset-attributes').isDisabled());
    await use('reset-attributes').dispatchEvent('click');assert.equal(count('attributes.reset'),0);
    await p.locator('[data-inv-lock="reset-attributes:token"]').click();await idle();
    arrive('dawn','beach');await snapshot();
    assert.ok(await use('reset-attributes').isDisabled());
    assert.match(await p.locator('#inventory-detail').textContent(),/Lobby/);
    await use('reset-attributes').dispatchEvent('click');assert.equal(count('attributes.reset'),0);
    arrive('lobby',null);await snapshot();

    // An old recommended-build preview must not survive an attribute reset.
    await status();await p.locator('.attribute-build summary').click();
    assert.ok(await p.locator('#attributeAuto').isChecked());
    await p.locator('#attributeGoldBudget').fill('2000');await p.locator('#attributeGoldBudget').press('Tab');await idle();
    assert.equal(wire.attributes.build.goldBudget,2000);assert.equal(count('attributes.build'),1);
    await p.locator('[data-build-preview]').click();assert.equal(await p.locator('#confirmAttributes').isDisabled(),false);
    assert.equal(await p.locator('[data-attribute-berry-cost]').textContent(),'19.082 Berry');
    for(const width of [393,320]){
      await p.setViewportSize({width,height:852});await p.locator('label[for="studio-view-allocation"]').click();
      await p.locator('#attributeGoldBudget').scrollIntoViewIfNeeded();assert.ok(await p.locator('#attributeGoldBudget').isVisible());
      assert.ok(await p.locator('#dialogBody').evaluate(element=>element.scrollWidth<=element.clientWidth+1));
      await p.locator('[data-attribute-berry-cost]').scrollIntoViewIfNeeded();assert.ok(await p.locator('[data-attribute-berry-cost]').isVisible());
      await p.screenshot({path:path.join(out,'attribute-budget-'+width+'.png')});
    }
    const beforeResetGold=BigInt(wire.state.gold);
    await inventory();await select('reset-attributes');await p.setViewportSize({width:393,height:852});
    await p.locator('[data-inv-section=detail]').click();
    await use('reset-attributes').click();assert.equal(count('attributes.reset'),0);
    assert.match(await p.locator('.confirmation-overlay').textContent(),/distribuição automática/);
    assert.match(await p.locator('.confirmation-overlay').textContent(),/219/);
    for(const width of [393,320]){
      await p.setViewportSize({width,height:852});
      const cost=p.locator('.confirmation-cost').filter({hasText:'Berry'});await cost.scrollIntoViewIfNeeded();
      const card=await p.locator('.confirmation-card').boundingBox(),button=await confirm().boundingBox();
      assert(card&&card.x>=0&&card.x+card.width<=width);
      assert(button&&button.x>=0&&button.x+button.width<=width&&button.y+button.height<=852);
      assert.ok(await p.locator('.confirmation-content').evaluate(element=>element.scrollWidth<=element.clientWidth+1));
      const amounts=await cost.locator(':scope > b, :scope > span:not(.ui-art)').evaluateAll(cells=>cells.map(cell=>{const range=document.createRange();range.selectNodeContents(cell);return {text:cell.textContent,lines:new Set([...range.getClientRects()].filter(rect=>rect.width&&rect.height).map(rect=>Math.round(rect.y))).size};}));
      assert.ok(amounts.every(amount=>amount.lines===1),'Berry amounts stay on one readable line at '+width+': '+JSON.stringify(amounts));
      await p.screenshot({path:path.join(out,'attribute-confirmation-'+width+'.png')});
    }
    await p.setViewportSize({width:393,height:852});
    wire.attributes.allocated.strength=13;wire.attributes.available=54;wire.state.gold='226';await snapshot();
    await confirm().click();
    assert.equal(count('attributes.reset'),0,'a newly unaffordable quote cannot consume an item or points');
    assert.match(await p.locator('.confirmation-overlay').textContent(),/Berry insuficientes/);
    assert.equal(token('reset-attributes').qty,2);assert.equal(wire.attributes.allocated.strength,13);
    await p.locator('.confirmation-overlay [data-confirm-cancel]').click();
    wire.state.gold=beforeResetGold.toString();await snapshot();await use('reset-attributes').click();
    await confirm().click();await p.waitForSelector('.confirmation-overlay',{state:'detached'});await idle();
    assert.equal(count('attributes.reset'),1);assert.equal(token('reset-attributes').qty,1);
    assert.ok(await use('reset-attributes').isDisabled());
    await use('reset-attributes').dispatchEvent('click');assert.equal(count('attributes.reset'),1);
    assert.equal(wire.attributes.available,95);assert.deepEqual(wire.attributes.allocated,chars.empty());
    assert.equal(wire.attributes.build.automatic,false);
    assert.equal(BigInt(wire.state.gold),beforeResetGold-227n);
    assert.ok(await p.locator('#dialogBody').evaluate(element=>element.scrollWidth<=element.clientWidth+1));
    await p.screenshot({path:path.join(out,'attribute-item-mobile.png')});

    await p.setViewportSize({width:1366,height:900});await status();
    assert.ok(await p.locator('#confirmAttributes').isDisabled());
    await p.locator('.attribute-build summary').click();assert.equal(await p.locator('#attributeAuto').isChecked(),false);
    const balance=wire.state.gold;
    wire.state.gold='115';await snapshot();await status();
    await p.locator('[data-attribute-add=dexterity]').click();
    await p.locator('[data-attribute-quantity=max]').click();
    await p.locator('[data-attribute-add=strength]').click();
    assert.equal(await p.locator('[data-attribute-berry-cost]').textContent(),'110 Berry');
    assert.match(await p.locator('[data-attribute-affordable]').textContent(),/3 ponto.*5 Berry/);
    await p.locator('#resetAttributeDraft').click();
    await p.locator('[data-attribute-quantity="1"]').click();
    wire.state.gold=balance;await snapshot();await status();
    await p.locator('[data-attribute-add=strength]').click();await p.locator('#confirmAttributes').click();await idle();
    assert.equal(count('attributes.allocate'),1,'manual allocation must not submit the old recommended-build preview');
    assert.equal(count('attributes.distribute'),0);
    assert.equal(await p.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'preserve-demo-point-resets');
    assert.deepEqual(errors,[]);
    console.log('Point reset browser passed: 7 Kairoseki offers, purchases deliver distinct stacks without reset/VIP, explicit Berry/item confirmation, changed-balance revalidation, zero/locked/out-of-port guards, attributes returned with automatic allocation off, previews cleared, desktop/393/320 layout, and offline save untouched.');
  }catch(error){
    await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});
    console.error({pageErrors:errors,actions:sent.map(command=>command.action)});throw error;
  }finally{await context.close();await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
