const assert=require('node:assert/strict');const {chromium}=require('playwright');const fs=require('fs/promises');const out=process.env.MARE_QA_DIR||require('node:path').join(require('node:os').tmpdir(),'mare-inventory-hd-qa');(async()=>{await fs.mkdir(out,{recursive:true});const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});try{const p=await b.newPage({hasTouch:true,viewport:{width:Number(process.env.QA_WIDTH)||1672,height:Number(process.env.QA_HEIGHT)||941}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('**/api/akuma/catalog',r=>r.fulfill({status:404,body:'{}'}));
await p.route('**/__dev_version',r=>r.fulfill({body:'stable'}));
await p.route('**/game.js*',async r=>{const a=await r.fetch();
await r.fulfill({response:a,body:(await a.text()).replace('  window.__mareDiagnostics=','  window.__invQA={get game(){return game},defs:itemDefs,newItem,openPanel,renderPanel,get ui(){return inventoryUI},get feedback(){return activeEquipmentFeedback()},stats:getDerived,get forge(){return forgeUI},save:saveGame,refresh:updateUI,select(id){selectedItem=id;renderPanel()}};\n  window.__mareDiagnostics=').replaceAll('requestAnimationFrame(frame)','window.__testFrame=frame')})});
await p.goto(process.env.MARE_TEST_URL||'http://127.0.0.1:8159/');
await p.waitForFunction(()=>window.__invQA&&__mareDiagnostics().lobby96.state==='ready',null,{timeout:90000});
await p.locator('#characterName').fill('Papacapim');
await p.locator('#nextToClass').click();
await p.locator('#nextToAppearance').click();
await p.locator('#createCharacter').click();
await p.locator('[data-confirm-accept]').click();
await p.getByRole('button',{name:'Pular tutorial',exact:true}).click();
await p.getByRole('button',{name:'Pular tutorial',exact:true}).waitFor({state:'hidden'});
// Seed both categories explicitly: appended garments must not evict every fruit from the fixture.
await p.evaluate(()=>{let q=__invQA,g=q.game;g.level=200;g.inventory=q.defs.filter(x=>x.type==='akuma_no_mi').slice(0,16).concat(q.defs.filter(x=>x.slot&&x.type!=='akuma_no_mi').slice(-49)).map(x=>q.newItem(x,20));let fruit=q.defs.find(x=>x.fruitId==='akuma_gura_gura');g.equipment.akuma_no_mi=q.newItem(fruit);q.openPanel('inventory');q.select(g.equipment.akuma_no_mi.id)});
await p.waitForFunction(()=>{const c=document.getElementById('inventorySprite');return c&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)},{},{timeout:90000});
await p.evaluate(()=>__invQA.renderPanel());
await p.mouse.move(0,0);
await p.locator('.op-inventory-shell img:not([loading=lazy])').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
await p.screenshot({path:out+'/'+(process.env.QA_STAGE||'before')+'.png'});assert.equal(await p.locator('[data-inv-slot]').count(),12);
// Batch selection must describe the actual selection across search results.
const batch=action=>p.locator('[data-batch="'+action+'"]');
const summary=p.locator('.inventory-batch-toolbar [role=status]');
await batch('toggle').click();
assert.equal(await summary.innerText(),'Nenhum selecionado');
assert.equal(await batch('details').count(),0);
const eligible=p.locator('.op-grid button[data-item]:has(.batch-marker)');
await eligible.first().click();
assert.equal(await summary.locator('strong').innerText(),'1 selecionado');
assert.equal(await eligible.first().getAttribute('aria-pressed'),'true');
await p.locator('#invSearch').fill('naoexistezz');
assert.match(await summary.innerText(),/1 fora da página/);
assert(await batch('page').isDisabled());
await p.locator('#invSearch').fill('');
await batch('page').click();
assert(await batch('page').isDisabled());
await batch('clear').click();
assert.equal(await p.locator('.op-grid .batch-selected').count(),0);
await eligible.first().click();
const chosen=await eligible.first().getAttribute('data-item');
await p.evaluate(id=>{const item=__invQA.game.inventory.find(i=>i.id===id);item.locked=true;__invQA.renderPanel()},chosen);
assert.match(await batch('sell').getAttribute('aria-label'),/Item bloqueado/i);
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
assert.equal(await summary.locator('strong').innerText(),'1 selecionado');
assert.match(await summary.innerText(),/3 un\./);
assert(await p.locator('#gameTooltip').isHidden(),'Batch picking keeps the grid unobstructed');
assert.equal(await batch('sell').innerText(),'Vender');
assert.equal(await batch('sell').getAttribute('aria-label'),'Vender por '+sale.price+' Berry');
await batch('sell').click();
await p.locator('[data-confirm-cancel]').click();
assert.equal(await p.evaluate(()=>__invQA.game.gold),sale.gold);
assert.equal(await summary.locator('strong').innerText(),'1 selecionado');
const initialViewport=p.viewportSize();
for(const width of [320,390,768,1672]){
  await p.setViewportSize({width,height:width<400?844:941});
  const bagLink=p.locator('[data-inv-section="bag"]');
  if(await bagLink.isVisible())await bagLink.click();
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
const dim='rgba(0, 0, 0, 0.7)',clear='rgba(0, 0, 0, 0)';
async function checkInventoryShade(){
 const style=await p.evaluate(()=>{
  const overlay=document.getElementById('panelOverlay');
  const targets=[overlay,overlay.querySelector('.dialog'),overlay.querySelector('.op-inventory-shell'),document.getElementById('inventory-detail')];
  return [getComputedStyle(overlay).backgroundColor,...targets.map(el=>getComputedStyle(el).backdropFilter)];
 });
 assert.deepEqual(style,[dim,'none','none','none','none']);
}
await checkInventoryShade();
// The catalog grew, so slice(-49) no longer identifies the same first item as
// before. Seed two distinct charms explicitly for the selection contracts.
const selectionPair=await p.evaluate(()=>{
  const q=__invQA,def=q.defs.find(d=>d.slot==='charm'&&d.rarity==='supreme');
  const first=q.newItem(def,20),second={...structuredClone(first),id:q.newItem(def,20).id,plus:1};
  q.game.inventory.push(first,second);q.select(q.game.equipment.akuma_no_mi.id);
  return {first:first.id,second:second.id,slot:def.slot,items:JSON.stringify({inventory:q.game.inventory,equipment:q.game.equipment})};
});
assert.notEqual(selectionPair.first,selectionPair.second);
assert.equal(selectionPair.slot,'charm');
await settleGrid();
const gridMetrics=()=>p.evaluate(()=>{
  const grid=document.querySelector('.op-grid'),box=grid.getBoundingClientRect();
  return {pageSize:__invQA.ui.pageSize,width:box.width,height:box.height,slots:grid.children.length};
});
async function assertStableGrid(){
  assert(await p.evaluate(async()=>{
    const grid=document.querySelector('.op-grid'),rect=grid.getBoundingClientRect(),size=__invQA.ui.pageSize;
    for(let frame=0;frame<20;frame++){
      await new Promise(requestAnimationFrame);
      const current=document.querySelector('.op-grid'),box=current.getBoundingClientRect();
      if(current!==grid||__invQA.ui.pageSize!==size||box.width!==rect.width||box.height!==rect.height)return false;
    }
    return true;
  }),'The selected-item layout stabilizes without continuous grid reconstruction');
}
const fruitGrid=await gridMetrics();
await p.locator('[data-item="'+selectionPair.first+'"]').click();
await settleGrid();
await assertStableGrid();
const accessoryGrid=await gridMetrics();
assert.equal(await p.locator('[data-item="'+selectionPair.first+'"]').getAttribute('aria-pressed'),'true');
assert.equal(await p.locator('[data-equip="'+selectionPair.first+'"]').count(),1);
assert.equal(await p.evaluate(()=>JSON.stringify({inventory:__invQA.game.inventory,equipment:__invQA.game.equipment})),selectionPair.items,'Fruit-to-accessory selection conserves every item and quantity');
console.log('Fruit-to-accessory layout settled: '+JSON.stringify({before:fruitGrid,after:accessoryGrid}));
await p.evaluate(()=>window.__gridNode=document.querySelector('.op-grid'));
await p.locator('[data-item="'+selectionPair.second+'"]').click();
await assertStableGrid();
assert.deepEqual(await gridMetrics(),accessoryGrid,'Another charm uses the same dimensions and page size');
assert(await p.evaluate(()=>window.__gridNode===document.querySelector('.op-grid')),'Selecting another item without a layout change preserves the exact grid node');
assert.equal(await p.locator('[data-item="'+selectionPair.second+'"]').getAttribute('aria-pressed'),'true');
assert.equal(await p.locator('[data-item="'+selectionPair.first+'"]').getAttribute('aria-pressed'),'false');
assert.equal(await p.locator('[data-equip="'+selectionPair.second+'"]').count(),1);
assert.equal(await p.evaluate(()=>JSON.stringify({inventory:__invQA.game.inventory,equipment:__invQA.game.equipment})),selectionPair.items,'Changing the selected charm preserves every item and quantity');
await checkInventoryShade();
// Reverse DOM order to ensure native top-layer order wins. Closing must
// transfer dimming to the window below without changing the selection.
const shades=await p.evaluate(async()=>{
 const panel=document.getElementById('panelOverlay');
 const a=document.createElement('dialog'),b=document.createElement('dialog');
 document.body.append(b,a);
 async function sample(){
  await new Promise(requestAnimationFrame);
  return [getComputedStyle(panel).backgroundColor,...[a,b].filter(d=>d.open).map(d=>getComputedStyle(d,'::backdrop').backgroundColor)];
 }
 try{
  a.showModal();const first=await sample();
  b.showModal();const second=await sample();
  b.close();const returned=await sample();
  a.close();return [first,second,returned,await sample()];
 }finally{a.remove();b.remove();}
});
assert.deepEqual(shades,[[clear,dim],[clear,clear,dim],[clear,dim],[dim]]);
assert.deepEqual(await p.locator('[data-inv-tab]').evaluateAll(tabs=>tabs.map(tab=>tab.dataset.invTab)),['equipment','visual']);
for(const tab of ['visual','equipment']){await p.locator('[data-inv-tab="'+tab+'"]').click();assert(await p.locator('[data-inv-tab="'+tab+'"]').evaluate(e=>e.classList.contains('active')));}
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
async function verifyInventoryHeading(){
  await p.evaluate(()=>document.fonts.ready);
  const title=await p.locator('.op-title-banner h2').evaluate(async heading=>{
    const topbar=heading.closest('.op-topbar'),box=heading.getBoundingClientRect(),header=topbar.getBoundingClientRect();
    const close=heading.closest('.op-topbar').querySelector('.op-close').getBoundingClientRect();
    const style=getComputedStyle(heading),icon=getComputedStyle(heading,'::before');
    const range=document.createRange(),walker=document.createTreeWalker(heading,NodeFilter.SHOW_TEXT),textRects=[];
    for(let node=walker.nextNode();node;node=walker.nextNode())if(node.textContent.trim()){
      range.selectNodeContents(node);textRects.push(...[...range.getClientRects()].filter(r=>r.width>0&&r.height>0));
    }
    let visible=true,opacity=1;
    for(let node=heading;node;node=node.parentElement){
      const current=getComputedStyle(node);
      visible=visible&&current.display!=='none'&&current.visibility==='visible'&&current.contentVisibility!=='hidden';
      opacity*=Number(current.opacity);
    }
    const sample=document.createElement('canvas');sample.width=sample.height=1;
    const context=sample.getContext('2d');
    const alpha=color=>{context.clearRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);return context.getImageData(0,0,1,1).data[3]/255;};
    let hitTarget=heading;
    while(hitTarget&&hitTarget!==topbar&&getComputedStyle(hitTarget).pointerEvents==='none')hitTarget=hitTarget.parentElement;
    if(hitTarget&&getComputedStyle(hitTarget).pointerEvents==='none')hitTarget=null;
    const unobscured=textRects.length>0&&textRects.every(rect=>{
      const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
      return !!hit&&(heading.contains(hit)||hit===hitTarget);
    });
    const mask=icon.maskImage.match(/^url\((["']?)(.*?)\1\)$/);
    let decodedMask=null;
    if(mask){
      const image=new Image();image.src=mask[2];
      try{await image.decode();decodedMask={url:image.currentSrc||image.src,width:image.naturalWidth,height:image.naturalHeight};}
      catch(error){decodedMask={url:image.src,error:error.message};}
    }
    const contains=(outer,inner)=>inner.left>=outer.left-1&&inner.right<=outer.right+1&&inner.top>=outer.top-1&&inner.bottom<=outer.bottom+1;
    return {label:heading.textContent.trim(),font:parseFloat(style.fontSize),align:style.textAlign,
      visible,textOpacity:opacity*alpha(style.color),iconOpacity:opacity*Number(icon.opacity)*alpha(icon.backgroundColor),unobscured,
      fits:contains(header,box)&&box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight,
      textRects:textRects.length,textFits:textRects.length>0&&textRects.every(r=>contains(box,r)),decodedMask,
      leftInset:box.left-header.left,closeGap:close.left-box.right,
      icon:{display:icon.display,mask:icon.maskImage,width:parseFloat(icon.width),height:parseFloat(icon.height),
        left:parseFloat(icon.left),top:parseFloat(icon.top),center:heading.clientHeight/2,opacity:icon.opacity},
      textInset:parseFloat(style.paddingLeft)};
  });
  assert.equal(title.label,'Inventário');
  assert(title.visible&&title.textRects>0&&title.textOpacity>=.99&&title.iconOpacity>=.99,'Heading text and icon remain effectively visible: '+JSON.stringify(title));
  assert(title.unobscured,'No other layer covers the title text: '+JSON.stringify(title));
  assert(title.decodedMask?.width>0&&title.decodedMask?.height>0&&!title.decodedMask.error,'The nautical mask loads and decodes with valid dimensions: '+JSON.stringify(title));
  assert(title.fits&&title.textFits&&title.font>=16&&title.align==='left','Heading remains legible and contained: '+JSON.stringify(title));
  assert(title.leftInset>=0&&title.leftInset<=32&&title.closeGap>=4,'Title stays left aligned and clear of the close control: '+JSON.stringify(title));
  assert(title.icon.display!=='none'&&title.icon.opacity==='1'&&/vela-de-bordo\.svg/.test(title.icon.mask)&&title.icon.width>=18&&title.icon.width===title.icon.height,'One visible nautical icon retains its square size: '+JSON.stringify(title));
  assert(title.icon.left===0&&Math.abs(title.icon.top-title.icon.center)<=1&&title.textInset>=title.icon.width+4,'Icon is vertically centered with reserved space before the title: '+JSON.stringify(title));
}
await verifyInventoryHeading();
async function verifySlotSpace(){
  await p.evaluate(()=>document.fonts.ready);
  await settleGrid();
  const layout=await p.locator('.op-body-grid').evaluate(body=>{
    const rect=e=>e.getBoundingClientRect(),bag=body.querySelector('.op-bag-panel');
    const grid=bag.querySelector('.op-grid'),wrap=grid.parentElement,items=[...grid.children];
    const g=rect(grid),w=rect(wrap),last=rect(items.at(-1)),b=rect(bag);
    const equipment=[...body.querySelectorAll('.op-equip-side .op-equip-slot')];
    return {bottomGap:rect(body).bottom-b.bottom,gridGap:w.height-g.height,
      slotsGap:g.bottom-last.bottom,heights:items.map(e=>rect(e).height),square:items.every(e=>Math.abs(rect(e).width-rect(e).height)<1),
      equipment:equipment.map(e=>({height:rect(e).height,label:e.querySelector('.op-slot-label').scrollWidth-e.querySelector('.op-slot-label').clientWidth})),
      icons:equipment.flatMap(e=>{const i=e.querySelector('.item-icon');return i?[{width:rect(i).width,height:rect(i).height}]:[]})};
  });
  assert(layout.bottomGap<=10&&layout.gridGap<=14&&Math.abs(layout.slotsGap)<=2,'Backpack and last slot row reach the available bottom: '+JSON.stringify(layout));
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
assert.equal(await p.evaluate(()=>__invQA.defs.filter((d,i)=>!MareItemArt.path(i,d)).length),0,'Every catalog item resolves to HD art');
await p.locator('[data-inv-slot="head"]').click();
const starterHeadgear=await p.evaluate(()=>JSON.stringify({inventory:__invQA.game.inventory,equipment:__invQA.game.equipment,stats:__invQA.stats()}));
const headgearToggle=p.locator('[data-headgear-visibility]');
assert(await headgearToggle.isEnabled(),'The approved V6 head mount supports the starter helmet');
assert.equal(await headgearToggle.getAttribute('aria-pressed'),'true');
await headgearToggle.click();
assert.equal(await headgearToggle.getAttribute('aria-label'),'Mostrar capacete');
assert.equal(await headgearToggle.getAttribute('aria-pressed'),'false');
assert.equal(await p.evaluate(()=>__invQA.game.preferences.hideHeadgear),true);
assert.equal(await p.evaluate(()=>JSON.stringify({inventory:__invQA.game.inventory,equipment:__invQA.game.equipment,stats:__invQA.stats()})),starterHeadgear);
await headgearToggle.click();
assert.equal(await headgearToggle.getAttribute('aria-label'),'Ocultar capacete');
assert.equal(await headgearToggle.getAttribute('aria-pressed'),'true');
assert.equal(await p.evaluate(()=>__invQA.game.preferences.hideHeadgear),false);
assert.equal(await p.evaluate(()=>JSON.stringify({inventory:__invQA.game.inventory,equipment:__invQA.game.equipment,stats:__invQA.stats()})),starterHeadgear);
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
await p.evaluate(()=>{const q=__invQA;q.game.inventory=Array.from({length:250},(_,n)=>q.newItem(q.defs[n%q.defs.length],20));q.ui.page=0;q.renderPanel()});assert.equal(await p.locator('.op-bag-capacity b').innerText(),'250 / 250');assert(await p.locator('[data-inv-page="1"]').first().isEnabled());
// ResizeObserver finishes pagination on a later animation frame. Wait for the
// measured grid and rendered page to agree before capturing a resize anchor.
async function settleGrid(){
  await p.waitForFunction(()=>{
    const grid=document.querySelector('.op-grid'),rect=grid.getBoundingClientRect();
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
await verifyInventoryHeading();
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
await b.close()}catch(e){await b.close();throw e}})().catch(e=>{console.error(e);process.exitCode=1});
