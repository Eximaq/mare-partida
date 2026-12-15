'use strict';
// Full game client; only HTTP transport is isolated. Forge mutations use the real
// domain implementation, while the PostgreSQL suite owns transaction validation.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const forge=require('../forge-system.js');
const catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const characters=require('../character-system.js'),birth=require('../character-catalog.js').create({characters});
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(root,'tmp/forge-transfer-client');
const actor={id:'11111111-1111-4111-8111-111111111111',name:'Navegante',classId:'sword',factionId:'pirate'};
const make=(def,id,plus=0)=>forge.normalizeItem({def,id,level:1,plus,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
const medalDef=catalog.items.findIndex(item=>item.id==='transfer-medal');
const equipment=Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(slot=>[slot,null]));
equipment.weapon=make(0,'transfer-source',10);
const wire={marketAvailable:true,socialAvailable:true,
 state:{characterId:actor.id,version:1,level:2,experience:'80',gold:'200000'},
 originalInventory:{catalogId:'original-game-v1',equipment,inventory:[make(1,'transfer-target',6),make(4,'other-family'),{...make(medalDef,'transfer-medals'),qty:2},...Array.from({length:38},(_,i)=>make(8,'boots-'+i))],potions:4,manaPotions:2,materials:100,forgeVersion:forge.VERSION,forgeSeq:0,forgeHistory:[]},
 inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],attributes:{allocated:{strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0},available:5},
 progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:65,playerMaxHp:65},kairoseki:'120',
 kairosekiShop:{vipUntil:0,dropBoostUntil:0,serverNow:Date.now(),crewCreationCost:10,prices:{'xp-1h':5,'drop-1h':5,'vip-7d':10,'vip-30d':20}}};
function refreshFighter(){
 const stats=characters.derive({classId:'sword',level:wire.state.level,attributes:wire.attributes.allocated},birth.classes.sword,birth.factions.pirate,forge.aggregate(wire.originalInventory.equipment,catalog.items));
 wire.combatPreview={rulesetId:'original-character-v1',stats,maxHp:stats.maxHP};
}
refreshFighter();
const medalCount=()=>wire.originalInventory.inventory.filter(item=>item.def===medalDef).reduce((n,item)=>n+forge.boosterQuantity(item),0);
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const boot='<link rel="stylesheet" href="/apps/account-client/game.css"><script defer src="/apps/account-client/game-session.js"></script><script defer src="/apps/account-client/game-ui.js"></script>';
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.resolve(root,pathname==='/'?'index.html':'.'+decodeURIComponent(pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
 if(pathname==='/'){
  const html=fs.readFileSync(file,'utf8');
  return res.end(html.includes('account-client/game-session.js')?html:html.replace(/<script defer src="game\.js/,boot+'<script defer src="game.js'));
 }
 fs.createReadStream(file).pipe(res);
});
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const page=await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
 const capture=await page.context().newCDPSession(page);
 const errors=[],commands=[],layouts=[];
 const screenshot=async name=>{
  const shot=await capture.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(shot.data,'base64'));
 };
 page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.route('https://**/*',route=>route.abort());
  await page.route('**/v1/**',async route=>{
   const request=route.request(),url=new URL(request.url()),p=url.pathname,q=url.searchParams;
   let body={};
   if(p==='/v1/me')body={character:actor};
   else if(p==='/v1/auth/csrf')body={csrfToken:'transfer-fixture'};
   else if(p==='/v1/referrals')body={registered:0,qualified:0,claimed:[],link:'https://example.invalid/referral'};
   else if(p.endsWith('/online-state'))body=wire;
   else if(p.endsWith('/control')||p.endsWith('/renew'))body={epoch:1,token:'x'.repeat(43)};
   else if(p.endsWith('/kingdom-war')&&request.method()==='GET')body=require('../kingdom-war.js').project(null,Date.now());
   else if(p.endsWith('/social'))body={friendRequests:0,unreadMessages:0,pending:0,tradeInvites:0,marketPending:0};
   else if(p.endsWith('/market'))body=q.get('view')==='badge'?{pending:0}:{wallet:{available:Number(wire.state.gold),reserved:0,receivable:0},feeBps:1000,durations:[24,48,72],page:1,hasMore:false,pending:0,entries:[]};
   else if(p.endsWith('/commands')){
    const input=request.postDataJSON();commands.push(input);
    assert.equal(input.expectedVersion,wire.state.version);
    assert.deepEqual(Object.keys(input).sort(),['action','control','expectedVersion','payload','requestId']);
    const state={...wire.originalInventory,gold:Number(wire.state.gold),classId:'sword',characterId:actor.id};
    let result;
    if(input.action==='forge.execute'){
     assert.deepEqual(Object.keys(input.payload),['operation']);
     assert.deepEqual(Object.keys(input.payload.operation).sort(),['expectedSeq','itemId','medalItemId','targetItemId','type']);
     result=forge.execute(state,input.payload.operation,catalog.items,()=>0,1);
    }else if(input.action==='items.buy-transfer-medal'){
     assert.deepEqual(input.payload,{});
     result=forge.buyTransferMedal(state,catalog.items,{now:2,createId:()=> 'new-medal'});
    }else throw Error('Unexpected command '+input.action);
    assert(result.ok,result.message);
    const {gold,classId,characterId,...next}=result.state;
    wire.state.gold=String(gold);wire.originalInventory=next;wire.state.version++;refreshFighter();
   }else throw Error('Unexpected API path '+p);
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.locator('#gameLoading').waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.MareGameSession?.controlled&&!document.body.classList.contains('online-session-loading'));
  if(await page.locator('#kaizokuGuide').isVisible())await page.locator('[data-kaizoku-guide=skip]').click();
  await page.keyboard.press('f');await page.locator('[data-utility-open="forge"]').click();
  await page.locator('[data-forge-tab="transfer"]').waitFor();
  for(const tab of ['upgrade','transfer','imbue','fusion','reforge','dismantle','repair']){
   await page.locator('[data-forge-tab="'+tab+'"]').click();
   assert.equal(await page.locator('[data-forge-filter="where"],[data-forge-filter="level"]').count(),0,tab+' removes location and minimum level');
   assert.doesNotMatch(await page.locator('.forge2-selection').innerText(),/Localização|Nível mínimo/i);
  }
  await page.locator('[data-forge-tab="upgrade"]').click();
  assert.equal(await page.locator('[data-forge-item]').count(),32,'First mini inventory page contains 32 pieces');
  await page.locator('[data-forge-page="1"]').click();
  assert.equal(await page.locator('[data-forge-item]').count(),9,'Remaining pieces are available on page two');
  await page.locator('[data-forge-tab="transfer"]').click();
  await page.locator('[data-forge-item="transfer-source"]').click();
  assert.equal(await page.locator('[data-forge-item="other-family"]').count(),0,'Gunner weapons cannot receive sword strengthening');
  assert.equal(await page.locator('[data-forge-item="transfer-source"]').count(),0,'Source cannot be its own destination');
  await page.locator('[data-forge-item="transfer-target"]').click();
  console.log('Tabs, 32-item pagination and same-family selection passed.');
  assert.match(await page.locator('.forge-transfer-costs').innerText(),/147\.000/);
  const priceDetail=await page.locator('.forge-transfer-estimate').innerText();
  assert.match(priceDetail,/192\.500/);assert.match(priceDetail,/45\.500/);assert.match(priceDetail,/147\.000/);
  assert.match(await page.locator('.forge-transfer-medal').innerText(),/1 Medalha de Transferência/);
  await page.waitForFunction(()=>document.querySelector('.forge-transfer-medal>img')?.naturalWidth>0);
  for(const [width,height] of [[1366,768],[390,844],[844,390]]){
   console.log('Checking viewport '+width+'x'+height);await page.setViewportSize({width,height});
   await page.waitForFunction(()=>document.querySelector('.forge2-shell')?.getBoundingClientRect().width>0);
   await screenshot('transferencia-'+width);
   const layout=await page.evaluate(()=>{
    const el=document.querySelector('.forge2-shell');
    const r=el.getBoundingClientRect(),button=el.querySelector('[data-forge-action="transfer"]').getBoundingClientRect();
    return {x:r.x,right:r.right,bottom:r.bottom,overflow:el.scrollWidth>el.clientWidth+1,actionBottom:button.bottom,actionHeight:button.height};
   });layouts.push({width,height,...layout});
   assert(layout.actionHeight>0&&!layout.overflow&&layout.x>=-1&&layout.right<=width+1,'Transfer layout fits width '+JSON.stringify(layout));
   await page.locator('[data-forge-action="transfer"]').scrollIntoViewIfNeeded();
   if(width===844)await screenshot('transferencia-'+width+'-acao');
   await page.locator('[data-forge-action="transfer"]').click();
   await page.locator('[data-confirm-cancel]').click();
   assert.equal(commands.length,0,'Transfer action and cancellation are reachable at '+width);
   console.log('Viewport ready '+JSON.stringify({width,height,...layout}));
  }
  await page.setViewportSize({width:1366,height:768});
  const transfer=page.locator('[data-forge-action="transfer"]'),accept=page.locator('[data-confirm-accept]'),cancel=page.locator('[data-confirm-cancel]');
  await transfer.click();
  assert.match(await page.locator('.confirmation-card').innerText(),/147\.000/);
  assert.match(await page.locator('.confirmation-card').innerText(),/Medalha de Transferência/);
  const beforeCancel=JSON.stringify(wire);await cancel.click();
  assert.equal(JSON.stringify(wire),beforeCancel);assert.equal(commands.length,0,'Cancel preserves Berry, medal and both items');
  await transfer.click();
  wire.originalInventory.equipment.weapon.plus=11;wire.originalInventory.forgeSeq++;wire.state.version++;refreshFighter();
  await page.evaluate(()=>MareGameSession.read());
  // Accept revalidates the original terms against the latest real session snapshot.
  await accept.click();
  await page.waitForFunction(()=>document.querySelector('[data-confirm-accept]')?.disabled);
  assert.match(await page.locator('.confirmation-card').innerText(),/origem, o destino ou o custo mudou/);
  assert.equal(commands.length,0);assert.equal(wire.state.gold,'200000');assert.equal(medalCount(),2);
  console.log('Cancel and changed-snapshot rejection preserve all resources.');await cancel.click();
  wire.originalInventory.equipment.weapon.plus=10;wire.state.version++;refreshFighter();
  await page.evaluate(()=>MareGameSession.read());
  await transfer.click();await accept.click();
  await page.waitForFunction(()=>!MareGameSession.busy&&MareGameSession.data.online.originalInventory.forgeSeq===2);
  await page.locator('.confirmation-overlay').waitFor({state:'detached'});
  assert.equal(commands.length,1,'One accept sends one transfer');
  assert.deepEqual(commands[0].payload.operation,{type:'transfer',itemId:'transfer-source',targetItemId:'transfer-target',medalItemId:'transfer-medals',expectedSeq:1});
  assert.equal(wire.state.gold,'53000');assert.equal(medalCount(),1);
  assert.equal(wire.originalInventory.equipment.weapon.plus,0);
  assert.equal(wire.originalInventory.inventory.find(item=>item.id==='transfer-target').plus,10);
  assert.match(await page.locator('#forgeOperationResult').innerText(),/transferid/i);
  console.log('Exact transfer payload, +0/+10 result and 147,000 Berry + one medal consumption passed.');
  await screenshot('transferencia-concluida');
  await page.locator('[data-transfer-medal-store]').click();
  const offer=page.locator('.market-forge-offer');await offer.waitFor();
  assert.match(await offer.innerText(),/50\.000 Berry/);
  await page.waitForFunction(()=>document.querySelector('.market-forge-offer img')?.naturalWidth>0);
  await screenshot('mercado-medalha-1366');
  await page.setViewportSize({width:390,height:844});await screenshot('mercado-medalha-390');
  await offer.locator('[data-buy-transfer-medal]').click();
  assert.match(await page.locator('.confirmation-card').innerText(),/50\.000/);
  await cancel.click();assert.equal(commands.length,1,'Canceling a medal purchase does not charge');
  await offer.locator('[data-buy-transfer-medal]').click();await accept.click();
  await page.waitForFunction(()=>!MareGameSession.busy&&MareGameSession.data.online.state.gold==='3000');
  await page.locator('.confirmation-overlay').waitFor({state:'detached'});
  assert.equal(commands.length,2);assert.equal(commands[1].action,'items.buy-transfer-medal');assert.deepEqual(commands[1].payload,{});
  assert.equal(wire.state.gold,'3000');assert.equal(medalCount(),2);
  await page.locator('#closePanel').click();await page.keyboard.press('i');
  await page.locator('[data-inv-section="bag"]').click();
  await page.locator('.ui-select').filter({has:page.locator('#invCategory')}).getByRole('combobox').click();
  await page.getByRole('option',{name:'CONSUMÍVEIS',exact:true}).click();
  const medalId=wire.originalInventory.inventory.find(item=>item.def===medalDef).id;
  await page.locator('[data-item="'+medalId+'"]').click();
  await page.locator('[data-inv-section="detail"]').click();
  const useMedal=page.locator('[data-open-forge-transfer]');
  assert.match(await useMedal.innerText(),/USAR NA FORJA/);await useMedal.click();
  assert.equal(await page.locator('[data-forge-tab="transfer"]').getAttribute('aria-selected'),'true');
  assert.equal(commands.length,2,'Opening the forge from the medal does not consume it');
  console.log('Official 50,000 Berry offer, purchase cancellation, inventory Consumíveis and USAR NA FORJA passed.');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify({passed:true,layouts,commands:commands.map(({action,payload})=>({action,payload})),gold:wire.state.gold,medals:medalCount()},null,2));
  console.log(JSON.stringify({passed:true,layouts,commands:commands.map(({action,payload})=>({action,payload})),gold:wire.state.gold,medals:medalCount()},null,2));
 }catch(error){
  console.error('Fixture state',JSON.stringify({commands:commands.map(({action,payload})=>({action,payload})),version:wire.state.version,gold:wire.state.gold,seq:wire.originalInventory.forgeSeq}));
  await screenshot('failure').catch(()=>{});throw error;
 }
 finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
