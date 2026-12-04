const assert=require('node:assert/strict');const {chromium}=require('playwright');const fs=require('fs/promises');const out=process.env.MARE_QA_DIR||require('node:path').join(require('node:os').tmpdir(),'mare-inventory-hd-qa');(async()=>{await fs.mkdir(out,{recursive:true});const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});let p;const errors=[];try{p=await b.newPage({hasTouch:true,viewport:{width:Number(process.env.QA_WIDTH)||1672,height:Number(process.env.QA_HEIGHT)||941}});p.on('pageerror',e=>errors.push(e.message));
await p.route('**/api/akuma/catalog',r=>r.fulfill({status:404,body:'{}'}));
await p.route('**/__dev_version',r=>r.fulfill({body:'stable'}));
await p.route('**/game.js*',async r=>{const a=await r.fetch();
await r.fulfill({response:a,body:(await a.text()).replace('  window.__mareDiagnostics=','  window.__invQA={get game(){return game},defs:itemDefs,newItem,itemIcon,openPanel,renderPanel,get ui(){return inventoryUI},get feedback(){return activeEquipmentFeedback()},stats:getDerived,get forge(){return forgeUI},save:saveGame,refresh:updateUI,select(id){selectedItem=id;renderPanel()}};\n  window.__mareDiagnostics=').replaceAll('requestAnimationFrame(frame)','window.__testFrame=frame')})});
await p.goto(process.env.MARE_TEST_URL||'http://127.0.0.1:8159/');
await p.waitForFunction(()=>window.__invQA&&__mareDiagnostics().lobby96.state==='ready',null,{timeout:90000});
await p.locator('#characterName').fill('Papacapim');
await p.locator('#nextToClass').click();
await p.locator('#nextToAppearance').click();
await p.locator('#createCharacter').click();
await p.locator('[data-confirm-accept]').click();
// Seed both categories explicitly: appended garments must not evict every fruit from the fixture.
await p.evaluate(()=>{let q=__invQA,g=q.game;g.level=200;g.inventory=q.defs.filter(x=>x.type==='akuma_no_mi').slice(0,16).concat(q.defs.filter(x=>x.slot&&x.type!=='akuma_no_mi').slice(-49)).map(x=>q.newItem(x,20));let fruit=q.defs.find(x=>x.fruitId==='akuma_gura_gura');g.equipment.akuma_no_mi=q.newItem(fruit);q.openPanel('inventory');q.select(g.equipment.akuma_no_mi.id)});
await p.waitForFunction(()=>{const c=document.getElementById('inventorySprite');return c&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)},{},{timeout:90000});
await p.evaluate(()=>__invQA.renderPanel());
await p.mouse.move(0,0);
await p.locator('.op-inventory-shell img:not([loading=lazy])').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
await p.screenshot({path:out+'/'+(process.env.QA_STAGE||'before')+'.png'});assert.equal(await p.locator('[data-inv-slot]').count(),12);
// Inspect existing fruits through the real renderer: legacy skills without a
// cost show their cooldown, while finite costs remain visible and inspection
// never writes character state or the save.
const fruitInspectionSnapshot=()=>p.evaluate(()=>({game:JSON.stringify(__invQA.game),save:localStorage.getItem(MareDev.key(location.search))}));
const fruitInspectionBefore=await fruitInspectionSnapshot();
const inspectedFruitIds=await p.evaluate(()=>({
  kuku:__invQA.game.inventory.find(item=>__invQA.defs[item.def]?.fruitId==='akuma_kuku_kuku')?.id,
  gura:__invQA.game.equipment.akuma_no_mi.id
}));
assert(inspectedFruitIds.kuku,'The existing inventory fixture owns Kuku-Kuku');
await p.evaluate(id=>__invQA.select(id),inspectedFruitIds.kuku);
assert.equal(await p.locator('#inventory-detail .op-detail-head h3').innerText(),'Kuku-Kuku no Mi');
assert.doesNotMatch(await p.locator('#inventory-detail').innerText(),/\b(?:undefined|NaN)\b/,'A legacy skill must not display invalid data');
const visibleFruitSkills=()=>p.locator('#inventory-detail .op-active-skills .op-skill-row').evaluateAll(rows=>rows.map(row=>({name:row.querySelector('strong').innerText,detail:row.querySelector('small').innerText})));
assert.deepEqual(await visibleFruitSkills(),[{name:'Banquete Relâmpago',detail:'15 s'}]);
assert.deepEqual(await fruitInspectionSnapshot(),fruitInspectionBefore,'Inspecting Kuku-Kuku preserves the full character state and save');
await p.evaluate(id=>__invQA.select(id),inspectedFruitIds.gura);
assert.equal(await p.locator('#inventory-detail .op-detail-head h3').innerText(),'Gura-Gura no Mi');
assert.deepEqual(await visibleFruitSkills(),[
  {name:'Rachadura Espacial',detail:'45 Energia · 18 s'},
  {name:'Quebra-Crânio',detail:'55 Energia · 24 s'},
  {name:'Exército de um Homem Só',detail:'60 Energia · 30 s'}
],'Existing finite energy costs and cooldowns remain visible');
assert.deepEqual(await fruitInspectionSnapshot(),fruitInspectionBefore,'Restoring the equipped Gura selection preserves the full character state and save');
// Batch selection must describe the actual selection across search results.
const batch=action=>p.locator('[data-batch="'+action+'"]');
const summary=p.locator('.inventory-batch-toolbar [role=status]');
await batch('toggle').click();
assert.match(await summary.innerText(),/Marque os itens/);
assert.equal(await batch('details').count(),0);
const eligible=p.locator('.op-grid button[data-item]:has(.batch-marker)');
await eligible.first().click();
assert.match(await summary.innerText(),/1 item/);
assert.equal(await eligible.first().getAttribute('aria-pressed'),'true');
await p.locator('#invSearch').fill('naoexistezz');
assert.match(await summary.innerText(),/1 fora desta página/);
assert(await batch('page').isDisabled());
await p.locator('#invSearch').fill('');
await batch('page').click();
assert(await batch('page').isDisabled());
await batch('clear').click();
assert.equal(await p.locator('.op-grid .batch-selected').count(),0);
await eligible.first().click();
const chosen=await eligible.first().getAttribute('data-item');
await p.evaluate(id=>{const item=__invQA.game.inventory.find(i=>i.id===id);item.locked=true;__invQA.renderPanel()},chosen);
assert.match(await p.locator('.inventory-batch-toolbar').innerText(),/Item bloqueado/i);
assert(await batch('sell').isDisabled());
await p.evaluate(id=>{__invQA.game.inventory.find(i=>i.id===id).locked=false;__invQA.renderPanel()},chosen);
await batch('clear').click();
const sale=await p.evaluate(()=>{
  const q=__invQA;
  const id=[...document.querySelectorAll('.op-grid [data-item]')].map(el=>el.dataset.item).find(id=>{
    const item=q.game.inventory.find(i=>i.id===id);
    return item&&!MareInventoryBatch.reason(item,q.defs,q.game.equipment);
  });
  const item=q.game.inventory.find(i=>i.id===id);
  item.quantity=3;
  q.renderPanel();
  return {id,price:(3*MareInventoryBatch.price(item)).toLocaleString('pt-BR'),gold:q.game.gold};
});
await p.locator('[data-item="'+sale.id+'"]').click();
assert.match(await summary.innerText(),/3 unidades/);
assert(await p.locator('#gameTooltip').isHidden(),'Batch picking keeps the grid unobstructed');
assert.equal(await batch('sell').innerText(),'Vender · '+sale.price+' Berry');
await batch('sell').click();
await p.locator('[data-confirm-cancel]').click();
assert.equal(await p.evaluate(()=>__invQA.game.gold),sale.gold);
assert.match(await summary.innerText(),/1 item marcado/);
const initialViewport=p.viewportSize();
for(const width of [320,390,768,1672]){
  await p.setViewportSize({width,height:width<400?844:941});
  await settleGrid();
  const toolbar=p.locator('.inventory-batch-toolbar');
  assert(await toolbar.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Selection controls fit at '+width);
  await p.locator('#inventory-bag').screenshot({path:out+'/selection-'+width+'.png'});
}
await p.setViewportSize(initialViewport);
await settleGrid();
await batch('toggle').click();
await p.evaluate(id=>{delete __invQA.game.inventory.find(i=>i.id===id).quantity},sale.id);
await p.evaluate(()=>__invQA.select(__invQA.game.equipment.akuma_no_mi.id));
const slots=await p.locator('[data-inv-slot]').evaluateAll(xs=>xs.map(x=>x.dataset.invSlot));assert(slots.includes('belt'));assert(slots.includes('akuma_no_mi'));
await p.evaluate(()=>window.__gridNode=document.querySelector('.op-grid'));
await p.locator('[data-item]').first().click();assert(await p.evaluate(()=>window.__gridNode===document.querySelector('.op-grid')),'Selection preserves grid DOM');
assert.deepEqual(await p.locator('[data-inv-tab]').evaluateAll(es=>es.map(e=>e.dataset.invTab)),['equipment','visual'],'Only the two current inventory presentation tabs are exposed');
for(const tab of ['visual','equipment']){await p.locator('[data-inv-tab="'+tab+'"]').click();assert(await p.locator('[data-inv-tab="'+tab+'"]').evaluate(e=>e.classList.contains('active')&&e.getAttribute('aria-pressed')==='true'));assert.deepEqual(await p.locator('[data-inv-tab]').evaluateAll(es=>es.map(e=>e.dataset.invTab)),['equipment','visual']);}
await p.locator('#invSearch').fill('naoexistezz');assert.equal(await p.locator('[data-item]').count(),0);
const compact=await p.locator('.op-inventory-shell').evaluate(shell=>{
  const rect=selector=>shell.querySelector(selector).getBoundingClientRect();
  const tray=rect('.op-grid-wrap'),grid=rect('.op-grid'),character=rect('.op-character-panel'),privacy=rect('.op-hide-check');
  const tab=shell.querySelector('[data-inv-tab=equipment]');
  const button=tab.getBoundingClientRect();
  const label=document.createRange();
  label.selectNodeContents(tab.querySelector('span'));
  const parts=[tab.querySelector('img').getBoundingClientRect(),...label.getClientRects()];
  return {slots:shell.querySelector('.op-grid').children.length,pageSize:__invQA.ui.pageSize,
    equipmentFits:parts.every(part=>part.left>=button.left+2&&part.right<=button.right-2&&part.top>=button.top&&part.bottom<=button.bottom),
    trayGap:tray.height-grid.height,profileGap:character.bottom-privacy.bottom};
});
assert.deepEqual({slots:compact.slots,equipmentFits:compact.equipmentFits},{slots:compact.pageSize,equipmentFits:true},'Empty results fill a complete page and the Equipment tab contains its label and icon');
assert(compact.trayGap<28&&compact.profileGap<32,JSON.stringify(compact));
await verifyHeader();
async function verifyHeader(){
  await p.locator('.op-title-banner img').evaluate(img=>img.decode());
  const header=await p.locator('.op-topbar').evaluate(bar=>{
    const frame=bar.closest('.op-inventory-shell').getBoundingClientRect(),r=bar.getBoundingClientRect();
    const icon=bar.querySelector('.op-title-banner img'),i=icon.getBoundingClientRect(),title=bar.querySelector('.op-title-banner h2 span');
    const range=document.createRange();range.selectNodeContents(title);const text=[...range.getClientRects()];
    const close=bar.querySelector('.op-close').getBoundingClientRect();
    const inside=box=>box.width>0&&box.height>0&&box.left>=r.left-1&&box.right<=r.right+1&&box.top>=r.top-1&&box.bottom<=r.bottom+1;
    // Decorative icons ignore pointer events. Enable hit testing only for this overlap check.
    const pointerEvents=icon.style.pointerEvents;
    let iconUncovered;
    try{
      icon.style.pointerEvents='auto';
      iconUncovered=document.elementFromPoint(i.left+i.width/2,i.top+i.height/2)===icon;
    }finally{
      icon.style.pointerEvents=pointerEvents;
    }
    return {title:title.textContent,source:icon.getAttribute('src'),iconLoaded:icon.complete&&icon.naturalWidth>0,
      frameFits:frame.left>=0&&frame.top>=0&&frame.right<=innerWidth+1&&frame.bottom<=innerHeight+1,
      barFits:r.left>=frame.left-1&&r.right<=frame.right+1&&r.top>=frame.top-1&&r.bottom<=frame.bottom+1,
      iconFits:inside(i),titleFits:text.length>0&&text.every(t=>inside(t)&&t.left>=i.right-1&&t.right<=close.left-1),closeFits:inside(close),
      iconUncovered};
  });
  assert.equal(header.title,'Inventário');assert.match(header.source,/assets\/ui\/inventory-reference\/bag\.png/);
  assert(header.iconLoaded&&header.frameFits&&header.barFits&&header.iconFits&&header.titleFits&&header.closeFits&&header.iconUncovered,'V4 title, native icon and close control remain visible inside the frame: '+JSON.stringify(header));
  await p.locator('.op-close').click({trial:true});
}
async function verifySlotSpace(){
  await p.evaluate(()=>document.fonts.ready);
  await settleGrid();
  const layout=await p.locator('.op-body-grid').evaluate(body=>{
    const rect=e=>e.getBoundingClientRect(),bag=body.querySelector('.op-bag-panel');
    const grid=bag.querySelector('.op-grid'),wrap=grid.parentElement,items=[...grid.children];
    const g=rect(grid),w=rect(wrap),last=rect(items.at(-1)),b=rect(bag),cells=items.map(rect);
    const rows=cells.filter((cell,i)=>!i||cell.top>cells[i-1].top+1),gap=parseFloat(getComputedStyle(grid).rowGap)||0;
    const equipment=[...body.querySelectorAll('.op-equip-side .op-equip-slot')];
    return {bottomGap:rect(body).bottom-b.bottom,gridGap:w.height-g.height,
      slotsGap:g.bottom-last.bottom,slotHeight:cells[0].height,rowGap:gap,firstRowGap:cells[0].top-g.top,
      packedRows:rows.every((row,i)=>!i||Math.abs(row.top-rows[i-1].bottom-gap)<1.5),
      cellsFitWidth:cells.every(cell=>cell.left>=g.left-1&&cell.right<=g.right+1),
      heights:items.map(e=>rect(e).height),square:items.every(e=>Math.abs(rect(e).width-rect(e).height)<1),
      equipment:equipment.map(e=>({height:rect(e).height,label:e.querySelector('.op-slot-label').scrollWidth-e.querySelector('.op-slot-label').clientWidth})),
      icons:equipment.flatMap(e=>{const i=e.querySelector('.item-icon');return i?[{width:rect(i).width,height:rect(i).height}]:[]})};
  });
  assert(layout.bottomGap<=10&&layout.gridGap<=14,'Backpack uses the available body height: '+JSON.stringify(layout));
  assert(layout.packedRows&&Math.abs(layout.firstRowGap)<2&&layout.cellsFitWidth,'Square slots form compact rows without horizontal clipping: '+JSON.stringify(layout));
  assert(layout.slotsGap>=-1&&layout.slotsGap<layout.slotHeight+layout.rowGap+2,'Unused bottom space is smaller than one further slot row: '+JSON.stringify(layout));
  assert(Math.max(...layout.heights)-Math.min(...layout.heights)<1,'Filled and empty slots have equal height');
  assert(layout.square,'Every backpack slot stays square, including empty slots: '+JSON.stringify(layout));
  assert(layout.equipment.every(e=>e.height>=54&&e.label<=2),'Equipment has room for icons and full labels');
  assert(layout.icons.every(i=>i.width>=30&&Math.abs(i.width-i.height)<1),'Equipment icons retain square proportions');
}
await verifySlotSpace();
const glows=await p.locator('.op-equip-slot.filled').first().evaluate(slot=>{
  const styles={};
  const initial=slot.className;
  try{
    for(const rarity of ['common','uncommon','rare','epic','legendary','supreme']){
      slot.className=initial.replace(/rarity-\w+/, 'rarity-'+rarity);
      styles[rarity]=getComputedStyle(slot).boxShadow;
    }
    return styles;
  }finally{slot.className=initial;}
});
assert.equal(new Set(Object.values(glows)).size,6,'Every rarity has a distinct rim glow');

await p.locator('#invSearch').fill('');
await p.locator('#invSort').selectOption('name');assert.equal(await p.locator('#invSort').inputValue(),'name');
await p.locator('#invRarity').selectOption('epic');assert(await p.locator('[data-item]').count()>0);
await p.locator('#invRarity').selectOption('all');
await p.locator('#invCategory').selectOption('fruits');assert((await p.locator('[data-item]').count())>0);
await p.locator('#invCategory').selectOption('all');
const head=await p.evaluate(()=>{const q=__invQA,d=q.defs.find(x=>x.name==='Capacete do Corsário'),i=q.newItem(d,25);q.game.inventory.push(i);q.select(i.id);return i.id});
await p.locator('[data-equip="'+head+'"]').click();assert.equal(await p.evaluate(()=>__invQA.game.equipment.head.id),head);assert.equal(await p.locator('[data-unequip="head"]').count(),1);assert.equal(await p.locator('[data-equip]').count(),0);
// Exercise the requested contextual actions on a disposable gear item.
const actionItem=await p.evaluate(()=>{const q=__invQA,i=q.newItem(q.defs[0],20);q.game.inventory.push(i);q.game.gold=10000;q.select(i.id);return {id:i.id,price:14+i.level*7+i.plus*18}});
assert.equal(await p.locator('.op-item-actions .op-action').count(),4);
assert.equal(await p.getByText('Anunciar no Mercado',{exact:true}).count(),0);assert.equal(await p.getByText('Depositar no Cofre',{exact:true}).count(),0);
await p.locator('[data-inv-lock="'+actionItem.id+'"]').click();assert(await p.locator('[data-sell="'+actionItem.id+'"]').isDisabled());
const lockedGold=await p.evaluate(()=>__invQA.game.gold);await p.locator('[data-inv-lock="'+actionItem.id+'"]').click();
await p.locator('[data-inventory-forge="'+actionItem.id+'"]').click();assert.equal(await p.evaluate(()=>__invQA.forge.itemId),actionItem.id);assert.equal(await p.evaluate(()=>__invQA.forge.tab),'upgrade');
await p.evaluate(id=>{__invQA.openPanel('inventory');__invQA.select(id)},actionItem.id);
await p.locator('[data-equip="'+actionItem.id+'"]').click();assert(await p.locator('[data-sell="'+actionItem.id+'"]').isDisabled());assert.equal(await p.locator('.op-item-actions .op-action').count(),4);
await p.locator('[data-unequip="weapon"]').click();await p.locator('[data-sell="'+actionItem.id+'"]').click();assert.equal(await p.evaluate(id=>__invQA.game.inventory.some(i=>i.id===id),actionItem.id),false);assert.equal(await p.evaluate(()=>__invQA.game.gold),lockedGold+actionItem.price);
const missingCatalogArt=await p.evaluate(async()=>{
  const fallback=__invQA.defs.map((def,index)=>({def,index})).filter(({def,index})=>!MareItemArt.path(index,def));
  const results=await Promise.all(fallback.map(async({def,index})=>{
    const markup=__invQA.itemIcon(index,def.name);
    const image=new DOMParser().parseFromString(markup,'text/html').querySelector('img');
    const source=image?.getAttribute('src');
    if(!def.icon_path||source!==def.icon_path)return {index,name:def.name,source};
    const rendered=new Image();
    rendered.src=source;
    try{await rendered.decode();return null;}
    catch{return {index,name:def.name,source};}
  }));
  return results.filter(Boolean);
});
assert.deepEqual(missingCatalogArt,[],'Catalog items outside the HD atlas render their canonical native art');
await p.locator('[data-inv-slot="head"]').click();
assert(await p.locator('[data-headgear-visibility]').isDisabled(),'starter helmet is automatically hidden');
const manualHead=await p.evaluate(()=>{const q=__invQA,i=q.newItem(q.defs[129],25);q.game.inventory.push(i);q.select(i.id);return i.id;});
await p.locator('[data-equip="'+manualHead+'"]').click();
await p.locator('[data-inv-slot="head"]').click();
const before=await p.evaluate(()=>JSON.stringify({e:__invQA.game.equipment,s:__invQA.stats()}));
await p.locator('[data-headgear-visibility]').click();assert.equal(await p.evaluate(()=>JSON.stringify({e:__invQA.game.equipment,s:__invQA.stats()})),before);
await p.locator('[data-unequip="head"]').click();assert.equal(await p.evaluate(()=>__invQA.game.equipment.head),null);
const countBefore=await p.evaluate(()=>__invQA.game.inventory.length+Object.values(__invQA.game.equipment).filter(Boolean).length);const powerBefore=await p.evaluate(()=>__invQA.stats().power);await p.locator('[data-auto-equip]').click();assert((await p.evaluate(()=>__invQA.stats().power))>=powerBefore);assert.equal(await p.evaluate(()=>__invQA.game.inventory.length+Object.values(__invQA.game.equipment).filter(Boolean).length),countBefore,'Equip best conserves inventory items');
await p.evaluate(()=>{__invQA.game.hp=1;__invQA.game.potions=4;__invQA.select('virtual-potion')});await p.locator('[data-inv-use-potion]').click();assert((await p.evaluate(()=>__invQA.game.hp))>1);
await p.evaluate(()=>{const q=__invQA;q.game.inventory=[];q.game.potions=q.game.materials=0;q.renderPanel()});assert.equal(await p.locator('[data-item]').count(),0);assert.match(await p.locator('.op-page-count').innerText(),/0.+0 de 0/);
const fullPage=await p.evaluate(()=>__invQA.ui.pageSize);
assert.equal(await p.locator('.op-grid > .op-item.empty').count(),fullPage);
await verifySlotSpace();
await p.evaluate(()=>{const q=__invQA;q.game.inventory=[q.newItem(q.defs[0],1)];q.renderPanel()});
assert.equal(await p.locator('.op-grid > .op-item:not(.empty)').count(),1);
assert.equal(await p.locator('.op-grid > .op-item.empty').count(),fullPage-1);
await verifySlotSpace();
await p.screenshot({path:out+'/inventory-partial.png'});
await p.evaluate(()=>{const q=__invQA;q.game.inventory=Array.from({length:120},(_,n)=>q.newItem(q.defs[n%q.defs.length],20));q.ui.page=0;q.renderPanel()});assert.equal(await p.locator('.op-bag-capacity b').innerText(),'120 / 120');assert(await p.locator('[data-inv-page="1"]').first().isEnabled());
// ResizeObserver finishes pagination on a later animation frame. Wait for the
// measured grid and rendered page to agree before capturing a resize anchor.
async function settleGrid(){
  // V4 shows one region at a time on phones. Measure the backpack only after
  // opening its real navigation tab, rather than treating a hidden 0x0 grid as
  // a pagination mismatch. Desktop focus is left untouched.
  const bag=p.locator('#inventory-bag');
  if(!await bag.isVisible())await p.locator('[data-inv-section=bag]').click();
  await bag.waitFor({state:'visible'});
  await p.waitForFunction(()=>{
    const grid=document.querySelector('.op-grid'),rect=grid.getBoundingClientRect();
    if(rect.width<1||rect.height<1)return false;
    const measured=MareUI.inventoryGrid(innerWidth,{width:grid.clientWidth,height:grid.clientHeight,gap:parseFloat(getComputedStyle(grid).columnGap)||0});
    const key=[rect.width,rect.height,__invQA.ui.pageSize,__invQA.ui.page].join(':');
    const now=performance.now(),last=window.__invGridSettled;
    if(!last||last.key!==key)window.__invGridSettled={key,since:now};
    return measured.pageSize===__invQA.ui.pageSize&&grid.children.length===measured.pageSize&&last?.key===key&&now-last.since>=250;
  });
}
// Earlier item actions leave timed feedback and toast messages inside the dialog.
// Let those finish so only viewport height changes during this resize assertion.
await p.waitForFunction(()=>!__invQA.feedback&&!document.querySelector('#toastContainer')?.childElementCount);
await p.evaluate(()=>__invQA.renderPanel());
await settleGrid();
await p.locator('[data-inv-page="1"]').first().click();assert.equal(await p.evaluate(()=>__invQA.ui.page),1);
const resizeAnchor=await p.locator('.op-grid [data-item]').first().getAttribute('data-item');
const beforeResize=await p.evaluate(()=>__invQA.ui.pageSize);
await p.locator('#invSearch').focus();
await p.setViewportSize({width:1672,height:640});
await p.waitForFunction(previous=>__invQA.ui.pageSize!==previous,beforeResize);
await settleGrid();
assert(await p.locator('.op-grid [data-item="'+resizeAnchor+'"]').count(),'Height-only resize retains the previously first visible item');
assert(await p.locator('#invSearch').evaluate(e=>e===document.activeElement),'Height-only resize preserves search focus');
await p.setViewportSize({width:1672,height:941});
await p.waitForFunction(previous=>__invQA.ui.pageSize===previous,beforeResize);
await settleGrid();
await p.evaluate(()=>{let q=__invQA;q.ui.page=0;q.ui.sort='recent';q.game.inventory=q.defs.filter(x=>x.type==='akuma_no_mi').slice(0,16).concat(q.defs.filter(x=>x.slot&&x.type!=='akuma_no_mi').slice(-49)).map(x=>q.newItem(x,20));q.game.name='Capitão de Nome Bastante Comprido';q.renderPanel();q.select(q.game.equipment.akuma_no_mi.id)});
for(const [width,height] of [[1920,1080],[1672,941],[1366,768],[1280,720],[1024,768],[393,852],[360,800],[320,568],[844,390]]){await p.setViewportSize({width,height});
await p.evaluate(()=>__invQA.renderPanel());
await p.mouse.move(0,0);const overflow=await p.locator('.op-body-grid').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));assert(overflow.scroll<=overflow.width+1,'horizontal overflow '+width+': '+JSON.stringify(overflow));const close=await p.locator('.op-close').boundingBox();assert(close.y>=0&&close.y+close.height<=height,'close remains visible');
await verifyHeader();
await p.screenshot({path:out+'/inventory-'+width+'.png'});}
await p.setViewportSize({width:393,height:852});
await p.evaluate(()=>__invQA.renderPanel());
await p.locator('.op-section-nav a[href="#inventory-bag"]').click();
await p.waitForFunction(()=>{
  const bag=document.getElementById('inventory-bag').getBoundingClientRect();
  const body=document.querySelector('.op-body-grid').getBoundingClientRect();
  return bag.top>=body.top-2&&bag.top<body.top+24;
});
assert(await p.locator('.op-pagination').evaluate(footer=>{
  const centerY=selector=>{const r=footer.querySelector(selector).getBoundingClientRect();return r.top+r.height/2;};
  return Math.abs(centerY('.op-bag-capacity')-centerY('button'))<4&&Math.abs(centerY('.op-page-count')-centerY('button'))<4;
}),'Capacity, range and pagination share one row on a standard phone');
await p.screenshot({path:out+'/inventory-mochila-393.png'});
await p.setViewportSize({width:1366,height:768});
await p.locator('.op-close').click();for(const faction of ['pirate','marine','revolutionary','government'])for(const level of [49,50,51]){await p.evaluate(({faction,level})=>{__invQA.game.factionId=faction;__invQA.game.level=level;__invQA.refresh()}, {faction,level});await p.evaluate(()=>document.fonts.ready);await p.waitForFunction(()=>[...document.querySelectorAll('.topbar img')].every(i=>i.complete));const snapshot=()=>p.locator('.topbar').evaluate(e=>({text:e.innerText,box:[e.clientWidth,e.clientHeight],styles:[getComputedStyle(e).backgroundImage,getComputedStyle(e).borderImageSource,getComputedStyle(e).fontFamily],images:[...e.querySelectorAll('img')].map(i=>i.getAttribute('src'))}));const pre=await snapshot();await p.evaluate(()=>__invQA.openPanel('inventory'));await p.locator('.op-close').click();assert.deepEqual(await snapshot(),pre,'HUD layout, content and materials preserved '+faction+' '+level);}
await p.evaluate(()=>{const q=__invQA;q.game.name='Papacapim';q.game.factionId='pirate';q.game.level=200;q.game.appearance96=MareCharacterAppearance.normalize({...MareCharacterAppearance.read(q.game),gender:'feminino',hairStyle:'hair-bob',hairColor:'violet',skinColor:'brown'});q.renderPanel();q.openPanel('inventory')});
await p.waitForFunction(()=>{const c=document.getElementById('inventorySprite');return c&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)},{},{timeout:90000});await p.mouse.move(0,0);await p.screenshot({path:out+'/inventory-female.png'});
await p.evaluate(()=>__invQA.save());const saved=await p.evaluate(()=>JSON.stringify({equipment:__invQA.game.equipment,appearance:__invQA.game.appearance96,preferences:__invQA.game.preferences}));await p.reload();await p.locator('#gameLoading').waitFor({state:'hidden'});await p.waitForFunction(()=>window.__invQA&&__mareDiagnostics().lobby96.state==='ready'&&document.getElementById('startOverlay').classList.contains('hidden'));assert.equal(await p.evaluate(()=>JSON.stringify({equipment:__invQA.game.equipment,appearance:__invQA.game.appearance96,preferences:__invQA.game.preferences})),saved,'Equipment and cosmetics survive reload');await p.evaluate(()=>__invQA.openPanel('inventory'));await p.locator('.op-close').tap();await p.keyboard.press('i');assert(await p.locator('.op-inventory-shell').isVisible());await p.keyboard.press('Escape');assert(await p.locator('#panelOverlay').isHidden());
await p.evaluate(()=>{const q=__invQA;for(let i=0;i<20;i++){q.openPanel('inventory');q.openPanel('inventory')} });assert.equal(await p.locator('#inventorySprite').count(),1,'Repeated opens keep one preview');assert.equal(await p.locator('.op-inventory-shell').count(),1);
assert.deepEqual(errors,[]);console.log('Inventory: 12 slots, tabs, filtering, selection, equip/remove, headgear, empty/full, pagination, 9 viewports, HUD 4 factions at 49/50/51 passed');
}catch(e){
  if(p&&!p.isClosed()){
    await p.screenshot({path:out+'/failure.png'}).catch(()=>{});
    const metrics=await p.evaluate(()=>{
      const rect=e=>e?.getBoundingClientRect().toJSON()||null,grid=document.querySelector('.op-grid'),bag=document.querySelector('#inventory-bag'),shell=document.querySelector('.op-inventory-shell');
      return {viewport:{width:innerWidth,height:innerHeight},mobileSection:shell?.dataset.mobileSection,
        pageSize:window.__invQA?.ui.pageSize,page:window.__invQA?.ui.page,tab:window.__invQA?.ui.tab,
        grid:rect(grid),bag:rect(bag),shell:rect(shell),header:rect(document.querySelector('.op-topbar')),close:rect(document.querySelector('.op-close')),
        children:grid?.children.length,bagDisplay:bag?getComputedStyle(bag).display:null,
        measured:grid&&window.MareUI?MareUI.inventoryGrid(innerWidth,{width:grid.clientWidth,height:grid.clientHeight,gap:parseFloat(getComputedStyle(grid).columnGap)||0}):null};
    }).catch(error=>({diagnosticError:error.message}));
    await fs.writeFile(out+'/failure.json',JSON.stringify({error:e.message,metrics,pageErrors:errors},null,2)).catch(()=>{});
    console.error({inventoryFailure:metrics});
  }
  throw e;
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
