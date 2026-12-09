'use strict';
// Runs the real client. Only HTTP transport is isolated; server inventory
// transactions are covered by server-original-inventory.test.mts.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const forge=require('../forge-system.js');
const catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const characters=require('../character-system.js'),birth=require('../character-catalog.js').create({characters});
const root=path.resolve(__dirname,'..');
const out=process.env.MARE_QA_DIR||path.join(require('node:os').tmpdir(),'mare-inventory-drag');
const actor={id:'11111111-1111-4111-8111-111111111111',name:'Navegante',classId:'sword',factionId:'pirate'};
const make=(def,id)=>forge.normalizeItem({def,id,level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
const fruitDef=catalog.items.findIndex(item=>item.type==='akuma_no_mi');
const gear=()=>({catalogId:'original-game-v1',equipment:Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(slot=>[slot,slot==='weapon'?make(0,'old-sword'):null])),inventory:[make(1,'new-sword'),make(8,'boots'),make(4,'wrong-class'),{...make(6,'locked-coat'),locked:true},make(fruitDef,'fruit')],potions:4,manaPotions:2,materials:10,forgeVersion:forge.VERSION,forgeSeq:0,forgeHistory:[]});
const wire={marketAvailable:true,socialAvailable:true,state:{characterId:actor.id,version:1,level:20,experience:'80',gold:'10000'},originalInventory:gear(),inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],attributes:{allocated:{strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0},available:0},progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:65,playerMaxHp:65},kairoseki:'120',kairosekiShop:{vipUntil:0,dropBoostUntil:0,serverNow:Date.now(),crewCreationCost:10,prices:{'xp-1h':5,'drop-1h':5,'vip-7d':10,'vip-30d':20}}};
function refreshFighter(){const stats=characters.derive({classId:'sword',level:wire.state.level,attributes:wire.attributes.allocated},birth.classes.sword,birth.factions.pirate,forge.aggregate(wire.originalInventory.equipment,catalog.items));wire.combatPreview={rulesetId:'original-character-v1',stats,maxHp:stats.maxHP};}
refreshFighter();
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const boot='<link rel="stylesheet" href="/apps/account-client/game.css"><script defer src="/apps/account-client/game-session.js"></script><script defer src="/apps/account-client/game-ui.js"></script>';
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.resolve(root,pathname==='/'?'index.html':'.'+decodeURIComponent(pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');if(pathname==='/'){const html=fs.readFileSync(file,'utf8');return res.end(html.includes('account-client/game-session.js')?html:html.replace(/<script defer src="game\.js/,boot+'<script defer src="game.js'));}fs.createReadStream(file).pipe(res);});
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,serviceWorkers:'block'});
 const errors=[],commands=[];let reject=false,hold=null,releasePending;
 page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.route('https://**/*',route=>route.abort());
  await page.route('**/v1/**',async route=>{
   const request=route.request(),url=new URL(request.url()),p=url.pathname,q=url.searchParams;let body={};
   if(p==='/v1/me')body={character:actor};
   else if(p==='/v1/auth/csrf')body={csrfToken:'inventory-drag-fixture'};
   else if(p==='/v1/referrals')body={registered:0,qualified:0,claimed:[],link:'https://example.invalid/referral'};
   else if(p.endsWith('/online-state'))body=wire;
   else if(p.endsWith('/control')||p.endsWith('/renew'))body={epoch:1,token:'x'.repeat(43)};
   else if(p.endsWith('/kingdom-war')&&request.method()==='GET')body=require('../kingdom-war.js').project(null,Date.now());
   else if(p.endsWith('/social'))body={friendRequests:0,unreadMessages:0,pending:0,tradeInvites:0,marketPending:0};
   else if(p.endsWith('/market'))body=q.get('view')==='badge'?{pending:0}:{wallet:{available:Number(wire.state.gold),reserved:0,receivable:0},feeBps:1000,durations:[24,48,72],page:1,hasMore:false,pending:0,entries:[]};
   else if(p.endsWith('/commands')){
    const input=request.postDataJSON();commands.push(input);if(hold)await hold;
    if(reject){reject=false;return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({error:'item_not_equippable'})});}
    assert.equal(input.expectedVersion,wire.state.version);assert.deepEqual(Object.keys(input).sort(),['action','control','expectedVersion','payload','requestId']);
    if(input.action==='items.equip'){
     assert.deepEqual(Object.keys(input.payload),['itemId']);const item=wire.originalInventory.inventory.find(i=>i.id===input.payload.itemId);assert(item);
     const def=catalog.items[item.def];assert(def.slot);assert(def.slot!=='weapon'||def.type==='sword');
     const previous=wire.originalInventory.equipment[def.slot];wire.originalInventory.inventory=wire.originalInventory.inventory.filter(i=>i.id!==item.id);wire.originalInventory.equipment[def.slot]=item;if(previous)wire.originalInventory.inventory.push(previous);
    }else if(input.action==='items.unequip'){
     assert.deepEqual(Object.keys(input.payload),['slot']);const item=wire.originalInventory.equipment[input.payload.slot];assert(item);assert(wire.originalInventory.inventory.length<250);
     wire.originalInventory.equipment[input.payload.slot]=null;wire.originalInventory.inventory.unshift(item);
    }else throw Error('Unexpected command '+input.action);
    wire.state.version++;refreshFighter();
   }else throw Error('Unexpected API path '+p);
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.locator('#gameLoading').waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.MareGameSession?.controlled&&!document.body.classList.contains('online-session-loading'));
  if(await page.locator('#kaizokuGuide').isVisible())await page.locator('[data-kaizoku-guide=skip]').click();
  await page.keyboard.press('i');await page.locator('.op-inventory-shell').waitFor();
  // Keep a bounded, passive event history so a CI failure can distinguish a
  // rejected/cancelled gesture, a replaced panel and a command still in flight.
  await page.evaluate(()=>{
   const events=[];let shell=document.querySelector('.op-inventory-shell'),renders=0;
   const describe=node=>{const el=node?.closest?.('[data-item],[data-inv-slot]');return el?{item:el.dataset.item||null,slot:el.dataset.invSlot||null,inert:el.inert}:node?.tagName||null;};
   const record=(type,detail={})=>{
    const session=window.MareGameSession;
    events.push({type,at:Math.round(performance.now()),renders,version:session?.data?.online?.state?.version,busy:session?.busy,pending:session?.pending?.action||null,ghost:!!document.querySelector('.inventory-drag-ghost'),...detail});
    if(events.length>64)events.shift();
   };
   window.inventoryDragTrace={events,record};
   for(const type of ['pointerdown','pointermove','pointerup','pointercancel','dragstart'])window.addEventListener(type,event=>{
    if(type==='pointermove'&&!event.buttons)return;
    const point={x:Math.round(event.clientX),y:Math.round(event.clientY)};
    record(type,{...point,pointer:event.pointerType,target:describe(event.target),hit:describe(document.elementFromPoint(point.x,point.y)),source:describe(document.querySelector('.inventory-drag-source'))});
   },{capture:true,passive:true});
   new MutationObserver(()=>{const next=document.querySelector('.op-inventory-shell');if(next!==shell){shell=next;renders++;record('shell-replaced');}}).observe(document.querySelector('#dialogBody'),{childList:true});
   record('inventory-open');
  });
  const bag=id=>page.locator('[data-item="'+id+'"]'),slot=id=>page.locator('[data-inv-slot="'+id+'"]');
  const center=async locator=>{await locator.waitFor({state:'visible'});return locator.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});};
  const settled=()=>page.waitForFunction(()=>{const ready=!MareGameSession.busy&&!MareGameSession.pending;if(ready)window.inventoryDragTrace.record('transport-settled');return ready;});
  const read=async()=>{wire.state.version++;refreshFighter();await page.evaluate(()=>MareGameSession.read());};
  // First regression: a mouse drag must issue the normal equip intent, swap the
  // equipped sword back into the bag, and never mutate the confirmed state early.
  await bag('new-sword').dragTo(slot('weapon'));
  await page.waitForTimeout(150);
  assert.equal(commands.length,1,'Dragging a backpack weapon to its slot must equip it');
  await settled();assert.deepEqual(commands[0].payload,{itemId:'new-sword'});
  assert.equal(wire.originalInventory.equipment.weapon.id,'new-sword');
  assert(wire.originalInventory.inventory.some(item=>item.id==='old-sword'));
  await slot('weapon').dragTo(page.locator('#inventory-bag .op-grid-wrap'));
  await settled();assert.equal(wire.originalInventory.equipment.weapon,null,'Dragging equipment back to the bag removes it');
  assert.deepEqual(commands.at(-1).payload,{slot:'weapon'});
  const escapeStart=await center(bag('old-sword'));
  await page.mouse.move(escapeStart.x,escapeStart.y);await page.mouse.down();await page.mouse.move(escapeStart.x+18,escapeStart.y+10);
  await page.locator('.inventory-drag-ghost').waitFor();await page.keyboard.press('Escape');
  assert(await page.locator('#panelOverlay').isVisible(),'The first Escape cancels the drag and keeps the inventory open');
  assert.equal(await page.locator('.inventory-drag-ghost').count(),0);await page.mouse.up();
  assert.equal(commands.length,2,'Escape does not equip an item');
  await page.keyboard.press('Escape');assert(await page.locator('#panelOverlay').isHidden(),'A second Escape uses the normal close action');
  await page.keyboard.press('i');await page.locator('.op-inventory-shell').waitFor();
  const before=commands.length;
  await bag('boots').dragTo(slot('weapon'));assert.equal(commands.length,before,'A different equipment slot is not a valid drop');
  await bag('wrong-class').dragTo(slot('weapon'));assert.equal(commands.length,before,'Incompatible class cannot be equipped by dragging');
  await bag('boots').dragTo(page.locator('#inventory-detail'));assert.equal(commands.length,before,'Dropping outside a target changes nothing');
  await bag('virtual-potion').dragTo(slot('weapon'));assert.equal(commands.length,before,'Consumables cannot become equipment');
  await bag('locked-coat').dragTo(slot('coat'));await settled();assert.equal(wire.originalInventory.equipment.coat.id,'locked-coat','Locking protects sale, and continues to allow equipping');
  await bag('fruit').dragTo(slot('akuma_no_mi'));await settled();assert.equal(wire.originalInventory.equipment.akuma_no_mi.id,'fruit','Fruit dragging retains its normal equip command');
  await slot('akuma_no_mi').dragTo(page.locator('#inventory-bag .op-grid-wrap'));await settled();assert.equal(wire.originalInventory.equipment.akuma_no_mi,null);
  // Pending and rejected commands preserve confirmed inventory; repeated drag is
  // blocked until the original request completes, including drags of other items.
  hold=new Promise(resolve=>{releasePending=resolve;});
  const pendingCount=commands.length;await bag('boots').dragTo(slot('boots'));
  await page.waitForFunction(()=>MareGameSession.busy);
  assert.equal(wire.originalInventory.equipment.boots,null);
  await bag('old-sword').dragTo(slot('weapon'));assert.equal(commands.length,pendingCount+1);
  releasePending();hold=null;await settled();assert.equal(wire.originalInventory.equipment.boots.id,'boots');
  reject=true;const prior=JSON.stringify(wire.originalInventory);
  await bag('old-sword').dragTo(slot('weapon'));await settled();assert.equal(JSON.stringify(wire.originalInventory),prior,'Server rejection keeps inventory and equipment');
  // A changed authoritative snapshot removes the original source mid-gesture.
  // Releasing over a valid slot must not equip the tile that now occupies it.
  const startMouse=await center(bag('old-sword')),weaponDrop=await center(slot('weapon'));
  await page.mouse.move(startMouse.x,startMouse.y);await page.mouse.down();await page.mouse.move(weaponDrop.x,weaponDrop.y,{steps:4});
  await page.locator('.inventory-drag-ghost').waitFor();
  await page.screenshot({path:path.join(out,'inventory-drag-desktop.png')});
  const removed=wire.originalInventory.inventory.find(item=>item.id==='old-sword');
  wire.originalInventory.inventory=wire.originalInventory.inventory.filter(item=>item.id!==removed.id);await read();
  const changedCount=commands.length;await page.mouse.up();
  assert.equal(commands.length,changedCount,'A source removed by a new snapshot cannot become a different dragged item');
  assert.equal(await page.locator('.inventory-drag-ghost').count(),0);
  wire.originalInventory.inventory.push(removed);await read();
  // Re-read current capacity at release. A full bag prevents unequip, and leaves
  // every real item in its original location.
  const originalBag=[...wire.originalInventory.inventory];
  wire.originalInventory.inventory=[...originalBag,...Array.from({length:250-originalBag.length},(_,i)=>make(8,'full-'+i))];await read();
  const fullCount=commands.length;await slot('boots').dragTo(page.locator('#inventory-bag .op-grid-wrap'));
  assert.equal(commands.length,fullCount,'A full inventory refuses unequip before issuing a command');assert.equal(wire.originalInventory.equipment.boots.id,'boots');
  wire.originalInventory.inventory=originalBag;await read();
  // A quick touch swipe remains a native pan gesture; a hold starts a drag that can cross the
  // compact inventory's section tabs without triggering item details.
  await page.setViewportSize({width:390,height:844});
  await page.locator('[data-inv-section="bag"]').click();
  const cdp=await page.context().newCDPSession(page);
  async function touch(type,x,y){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1,radiusX:4,radiusY:4}]});}
  const start=await center(bag('old-sword')),equipTab=await center(page.locator('[data-inv-section="equipment"]'));
  await touch('touchStart',start.x,start.y);await page.waitForTimeout(420);
  await touch('touchMove',equipTab.x,equipTab.y);await page.waitForTimeout(350);
  await page.waitForFunction(()=>document.querySelector('.op-inventory-shell').dataset.mobileSection==='equipment');
  const weapon=await center(slot('weapon'));await touch('touchMove',weapon.x,weapon.y);
  await page.screenshot({path:path.join(out,'inventory-drag-mobile.png')});
  await touch('touchEnd');await settled();
  assert.equal(wire.originalInventory.equipment.weapon.id,'old-sword','Touch drag equips through the mobile section tabs');
  const take=await center(slot('weapon')),bagTab=await center(page.locator('[data-inv-section="bag"]'));
  await touch('touchStart',take.x,take.y);await page.waitForTimeout(420);await touch('touchMove',bagTab.x,bagTab.y);await page.waitForTimeout(350);
  await page.waitForFunction(()=>document.querySelector('.op-inventory-shell').dataset.mobileSection==='bag');
  const destination=await center(page.locator('#inventory-bag .op-grid-wrap'));await touch('touchMove',destination.x,destination.y);await touch('touchEnd');await settled();
  assert.equal(wire.originalInventory.equipment.weapon,null,'Touch drag unequips into the mobile bag');
  const cancelCount=commands.length,pos=await center(bag('old-sword'));
  await touch('touchStart',pos.x,pos.y);await page.waitForTimeout(420);await touch('touchCancel');assert.equal(commands.length,cancelCount);
  assert.equal(await page.locator('.inventory-drag-ghost').count(),0,'Cancelled gestures remove their visual preview');
  // Ordinary taps and the keyboard continue to use the existing detail actions.
  await bag('old-sword').tap();await page.locator('[data-equip="old-sword"]').click();await settled();
  assert.equal(wire.originalInventory.equipment.weapon.id,'old-sword');
  // Ordinary swipes remain native gestures. The panel's existing nested
  // overscroll containment is unchanged; dragging adds no scroll container.
  await page.setViewportSize({width:390,height:568});await page.locator('[data-inv-section="equipment"]').click();
  await page.evaluate(()=>{
   window.dragSwipe={moves:0,prevented:false,cancelled:false};
   document.addEventListener('touchmove',event=>{dragSwipe.moves++;dragSwipe.prevented||=event.defaultPrevented;},{passive:true});
   document.addEventListener('pointercancel',()=>{dragSwipe.cancelled=true;},{once:true});
  });
  const swipe=await center(slot('coat')),swipeCount=commands.length;
  await touch('touchStart',swipe.x,swipe.y);await touch('touchMove',swipe.x,swipe.y-35);await touch('touchMove',swipe.x,swipe.y-110);await touch('touchEnd');
  const swipeEvents=await page.evaluate(()=>dragSwipe);
  assert(swipeEvents.moves>0&&!swipeEvents.prevented&&swipeEvents.cancelled,'A quick swipe lets the browser take over the native pan gesture');
  assert.equal(commands.length,swipeCount);assert.equal(await page.locator('.inventory-drag-ghost').count(),0,'A quick swipe does not start dragging');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({status:'passed',mouse:['equip','unequip','wrong-slot','wrong-class','cancel','escape','consumable','locked','fruit','pending','rejection','full-bag','changed-source'],touch:['section-drag','unequip','cancel','tap','native-swipe'],commands:commands.length,captures:out}));
 }catch(error){
  console.error('INVENTORY_DRAG_FAILURE',JSON.stringify({commands:commands.map(({action,payload,expectedVersion})=>({action,payload,expectedVersion})),fixture:{version:wire.state.version,equipment:Object.fromEntries(Object.entries(wire.originalInventory.equipment).map(([slot,item])=>[slot,item?.id||null]))},client:await page.evaluate(()=>({section:document.querySelector('.op-inventory-shell')?.dataset.mobileSection,width:innerWidth,bag:[...document.querySelectorAll('[data-item]')].map(el=>el.dataset.item),busy:MareGameSession.busy,pending:MareGameSession.pending,ghost:!!document.querySelector('.inventory-drag-ghost'),events:window.inventoryDragTrace?.events||[]}))}));
  await page.screenshot({path:path.join(out,'failed.png')});throw error;
 }finally{releasePending?.();await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
