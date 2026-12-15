'use strict';
// Exercise the real forge renderer, catalogue and stylesheet cascade without booting the world.
// Regression: a decorative third column must not squeeze the operation or pearl choices.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {createServer}=require('node:http'),{chromium}=require('playwright');
const F=require('../forge-system.js'),UI=require('../forge-ui.js'),art=require('../item-art.js');
require('../game-tooltips.js');
const C=require('../character-system.js'),birth=require('../character-catalog.js').create({characters:C});
const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const root=path.resolve(__dirname,'..'),evidence=process.env.MARE_QA_DIR;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(n);
const make=(def,id,rarity='rare',plus=0)=>F.normalizeItem({def,id,level:20,plus,rarity,locked:false,potential:80,durability:30000},defs,()=>.5);
const weapon=make(0,'equipped-sword','supreme',5);weapon.sockets[0]='pearl_int_1';
const inventory=Array.from({length:40},(_,i)=>make(i%25,'gear-'+i,'rare'));
for(const [def,d] of defs.entries())if(d.kind==='pearl')for(let n=0;n<(d.pearlId==='pearl_for_1'?7:1);n++)inventory.push(make(def,d.pearlId+'-'+n));
for(const [def,d] of defs.entries())if(d.kind==='forge-booster')inventory.push({...make(def,'forge-booster-'+d.forgeEffect),qty:2});
const medal=defs.findIndex(d=>d.id==='transfer-medal');inventory.push({...make(medal,'medal'),qty:3});
const game=F.migrate({characterId:'forge-layout',level:30,classId:'sword',factionId:'pirate',gold:1000000,materials:10000,forgeSeq:0,attributes:C.empty(),equipment:{weapon},inventory},defs);
const icon=(key,name='')=>`<img class="item-icon item-icon-hd" src="${E(art.path(key,defs[key]))}" alt="${E(name)}" draggable="false">`;
const derive=g=>C.derive(g,birth.classes.sword,birth.factions.pirate,F.aggregate(g.equipment,defs));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
let styles;const missing=new Set();
async function fixture(url){
 globalThis.innerWidth=Number(url.searchParams.get('width')||1440);globalThis.innerHeight=Number(url.searchParams.get('height')||900);
 const tab=url.searchParams.get('tab')||'imbue',fusionMode=url.searchParams.get('mode')||'equipment';
 const ui={tab,fusionMode,itemId:weapon.id,socket:Number(url.searchParams.get('socket')||1),pearlItemId:'pearl_for_1-0',pearlFusionIds:Array.from({length:5},(_,n)=>'pearl_for_1-'+n),fusionIds:Array.from({length:F.equipmentFusionCount},(_,n)=>'gear-'+n),filters:{},pearlFilters:{},transferSlot:'target',transferSourceId:weapon.id,transferTargetId:'gear-0',dismantleIds:Array.from({length:20},(_,n)=>'gear-'+n),reforgeMode:url.searchParams.get('reforgeMode')||'line',selectionOpen:url.searchParams.get('picker')==='1',list:url.searchParams.get('list')==='1'};
 const result=url.searchParams.has('result')?{type:tab==='fusion'?(fusionMode==='pearls'?'fuse':'fuseEquipment'):tab,success:tab!=='upgrade',message:tab==='upgrade'?'Falha: o aprimoramento voltou de +5 para +4.':'Operação concluída com sucesso.',cost:{gold:31680,materials:35},...(tab==='reforge'?{before:weapon.extras,after:weapon.extras.map(x=>({...x,value:x.value+1}))}:{})}:null;
 const before=JSON.stringify(game),body=UI.render({game,defs,item:game.equipment.weapon,ui,result,derive,icon,escapeHTML:E,fmt});
 assert.equal(JSON.stringify(game),before,'Rendering must not change equipment, resources or pearl inventory');
 return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">${styles}</head><body><main id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay hud-density forge-hd-mode" data-ui-panel="forge" role="dialog" aria-modal="true" aria-labelledby="dialogTitle"><div class="dialog"><header class="dialog-header"><div><small>KAIZOKU IDLE · MENU</small><h2 id="dialogTitle">Forja das Correntes</h2></div><button id="closePanel" class="close-button" type="button" aria-label="Fechar janela">×</button></header><div id="dialogBody" class="dialog-body">${body}</div></div></div></main><script src="/ui-system.js"></script><script src="/hud-context-help.js"></script><script>MareUI.upgrade(document.getElementById('panelOverlay'));</script></body></html>`;
}
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(await fixture(url));}
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(root+path.sep))throw Error('Outside fixture');
  const contents=await fs.readFile(file);res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(contents);
 }catch{if(req.url.startsWith('/assets/'))missing.add(req.url.split('?')[0].slice(1));res.writeHead(404);res.end();}
});
async function geometry(page,width,tab,mode){
 return page.evaluate(({width,tab,mode})=>{
  const problems=[],rect=e=>e.getBoundingClientRect(),layout=document.querySelector('.forge2-layout'),operation=document.querySelector('.forge2-operation');
  const lr=rect(layout),op=rect(operation),rounded=r=>({x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)});
  if(document.querySelector('.forge-reference-sidebar,img[src*="forge-reference/smith.png"]'))problems.push('The smith portrait and its column are still rendered');
  if(document.querySelector('[data-forge-filter=where],[data-forge-filter=level]'))problems.push('Removed location/minimum-level filters returned');
  if(layout.scrollWidth>layout.clientWidth+2)problems.push('Forge layout overflows horizontally');
  if(operation.scrollWidth>operation.clientWidth+2)problems.push('Operation overflows horizontally');
  if(width>=1101&&Math.abs(op.right-lr.right)>3)problems.push({issue:'Operation must occupy the former portrait column',layout:rounded(lr),operation:rounded(op)});
  if(width>=1101&&innerHeight>=700){
   const catalogue=document.querySelector('.forge2-catalog,.forge2-fusion-pearl-grid');
   if(catalogue&&catalogue.scrollHeight>catalogue.clientHeight+2)problems.push({issue:'The paginated mini inventory still needs vertical scrolling on desktop',clientHeight:catalogue.clientHeight,scrollHeight:catalogue.scrollHeight});
  }
  for(const button of document.querySelectorAll('.forge2-operation button')){
   const r=rect(button),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   if(!r.width||!r.height)continue;
   if(r.y<0||r.bottom>innerHeight+1||!button.disabled&&(!hit||!button.contains(hit)))problems.push({issue:'Operation action should be visible before scrolling',action:button.dataset.forgeAction||button.dataset.hudHelp||button.dataset.forgeBooster,bounds:rounded(r)});
  }
  {
   for(const e of document.querySelectorAll('.forge2-operation :is(.forge2-costs,.forge2-chance,.forge2-risk,.forge-transfer-note,.forge2-disabled-reason)')){
    const r=rect(e);if(!r.width||!r.height)continue;
    let clipped=r.top<0||r.bottom>innerHeight+1;
    for(let parent=e.parentElement;parent&&parent!==document.body;parent=parent.parentElement){const style=getComputedStyle(parent),p=rect(parent);if(['auto','scroll','hidden'].includes(style.overflowY)&&(r.top<p.top-2||r.bottom>p.bottom+2))clipped=true;}
    if(clipped)problems.push({issue:'Cost, chance or warning requires scrolling',text:e.textContent.trim(),bounds:rounded(r)});
   }
   for(const e of document.querySelectorAll('.forge2-operation-content,.forge-result-scroll,.forge-imbue-equipment,.forge-imbue-pearls .forge2-pearl-grid,.forge-upgrade-overview,.forge2-reforge-lines,.forge-dismantle-grid')){
    if(e.clientHeight&&e.scrollHeight>e.clientHeight+2)problems.push({issue:'Primary operation should fit without vertical scrolling',element:e.className,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight});
   }
  }
  if([...document.querySelectorAll('.forge2-tile .forge2-plus')].some(el=>el.textContent==='+0')){
   problems.push({issue:'Unenhanced items should not clutter the grid with +0'});
  }
  if(tab==='imbue'&&width>=1101){
   const grid=document.querySelector('.forge2-pearl-grid'),gr=rect(grid);
   const shown=[...grid.querySelectorAll('[data-forge-pearl]')].filter(e=>{const r=rect(e);return r.top>=gr.top-1&&r.bottom<=gr.bottom+1&&r.left>=gr.left-1&&r.right<=gr.right+1;});
   if(shown.length<10)problems.push({issue:'Pearl choices should use enough room for at least ten fully visible options',shown:shown.length,grid:rounded(gr)});
  }
  if(tab==='fusion'&&mode==='pearls'){
   const materials=document.querySelector('.forge2-fusion-materials'),tools=materials.querySelector('.forge2-fusion-tools'),b=rect(tools);
   for(const label of materials.querySelector('h4').childNodes){
    const range=document.createRange();range.selectNodeContents(label);
    for(const a of range.getClientRects())if(a.right>b.left+1&&a.left<b.right-1&&a.bottom>b.top+1&&a.top<b.bottom-1)problems.push('Pearl material heading overlaps the clear-selection action');
   }
   for(const button of document.querySelectorAll('[data-forge-fusion-pearl]')){
    const r=rect(button);
    if([...button.children].some(child=>{const c=rect(child);return c.top<r.top-1||c.bottom>r.bottom+1;})){
     problems.push('Pearl catalogue contents overlap adjacent choices');break;
    }
   }
  }
  return problems;
 },{width,tab,mode});
}
(async()=>{
 const index=await fs.readFile(path.join(root,'index.html'),'utf8');styles=[...index.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/g)].map(m=>m[0]).join('\n');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const page=await browser.newPage({reducedMotion:'reduce'}),errors=[],failures=[];
 page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(8000);
 try{
  if(evidence)await fs.mkdir(evidence,{recursive:true});
  const tabs=process.env.MARE_FORGE_TABS?.split(',')||['upgrade','transfer','imbue','fusion','reforge','dismantle','repair'];
  const sizes=process.env.MARE_FORGE_VIEWPORT?[process.env.MARE_FORGE_VIEWPORT.split('x').map(Number)]:[[1440,900],[1366,768],[1024,768],[768,1024],[390,844],[360,640],[320,568],[844,390],[667,375]];
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});
   for(const tab of tabs)for(const mode of tab==='fusion'?['equipment','pearls']:['equipment']){
    const url='http://127.0.0.1:'+server.address().port+'/?tab='+tab+'&mode='+mode+'&width='+width+'&height='+height;
    await page.goto(url);
    await page.evaluate(()=>document.fonts.ready);
    const problems=await geometry(page,width,tab,mode);
    if(problems.length)failures.push({width,height,tab,mode,problems});
    if(evidence)await page.screenshot({path:path.join(evidence,tab+'-'+mode+'-'+width+'x'+height+'.png')});
    for(const button of await page.locator('[data-forge-action]').all()){
     await button.scrollIntoViewIfNeeded();
     const visible=await button.evaluate(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>0&&r.y>=0&&r.bottom<=innerHeight+1&&!!hit&&e.contains(hit);});
     if(!visible)failures.push({width,height,tab,mode,problem:'Forge action is clipped or obscured',action:await button.getAttribute('data-forge-action')});
    }
    if(tab==='imbue'){
     const preview=page.locator('.forge-imbue-preview-toggle');await preview.click();
     assert.equal(await page.locator('#hudContextHelp .forge2-preview').isVisible(),true,'Attribute preview remains available without expanding the operation');
     const popup=await page.locator('#hudContextHelp').evaluate(e=>({clientHeight:e.clientHeight,scrollHeight:e.scrollHeight}));
     if(popup.scrollHeight>popup.clientHeight+2)failures.push({width,height,tab,mode,problem:'Attribute preview should fit without scrolling',...popup});
     await page.keyboard.press('Escape');
     assert.equal(await preview.evaluate(e=>document.activeElement===e),true,'Closing preview restores focus to its trigger');
     await page.goto(url+'&socket=0');
     const occupied=await geometry(page,width,tab,mode);if(occupied.length)failures.push({width,height,tab,mode,state:'occupied socket',problems:occupied});
     assert.equal(await page.locator('[data-forge-action=remove]').count(),1,'Selecting an occupied socket exposes its removal action and fee');
    }
    if(tab==='transfer'){
     await page.locator('[data-hud-help=forgeTransferHelp]').click();
     const popup=await page.locator('#hudContextHelp').evaluate(e=>({clientHeight:e.clientHeight,scrollHeight:e.scrollHeight}));
     if(popup.scrollHeight>popup.clientHeight+2)failures.push({width,height,tab,mode,problem:'Transfer rules should fit without scrolling',...popup});
     await page.keyboard.press('Escape');
    }
    if(tab==='upgrade')for(const help of await page.locator('.forge-booster-help,[data-hud-help=forgeUpgradePreview]').all()){
     await help.click();
     const popup=await page.locator('#hudContextHelp').evaluate(e=>({clientHeight:e.clientHeight,scrollHeight:e.scrollHeight}));
     if(popup.scrollHeight>popup.clientHeight+2)failures.push({width,height,tab,mode,problem:'Upgrade explanation should fit without scrolling',help:await help.getAttribute('data-hud-help'),...popup});
     await page.keyboard.press('Escape');
    }
    await page.goto(url+'&result=1');
    const resultProblems=await geometry(page,width,tab,mode);
    if(resultProblems.length)failures.push({width,height,tab,mode,state:'result visible',problems:resultProblems});
    if(evidence)await page.screenshot({path:path.join(evidence,tab+'-'+mode+'-'+width+'x'+height+'-result.png')});
    for(const list of [0,1]){
     await page.goto(url+'&picker=1&list='+list);
     const picker=await page.evaluate(()=>{
      const problems=[],selection=document.querySelector('.forge2-selection');
      for(const e of selection.querySelectorAll('.forge-selection-content,.forge2-catalog,.forge2-fusion-pearl-grid'))if(e.clientHeight&&e.scrollHeight>e.clientHeight+2)problems.push({issue:'Picker page must fit without scrolling',element:e.className,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight});
      for(const e of selection.querySelectorAll('[data-forge-item],[data-forge-fusion-pearl],.forge2-pagination button')){
       const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
       if(r.width&&(!hit||!e.contains(hit)||r.bottom>innerHeight+1))problems.push({issue:'Picker item or pagination is clipped',item:e.dataset.forgeItem||e.dataset.forgeFusionPearl||e.ariaLabel});
      }
      return problems;
     });
     if(picker.length){failures.push({width,height,tab,mode,list:!!list,state:'picker open',problems:picker});if(evidence)await page.screenshot({path:path.join(evidence,'picker-'+tab+'-'+mode+'-'+width+'x'+height+'-'+list+'.png')});}
    }
   }
  }
  if(evidence){await fs.writeFile(path.join(evidence,'layout.json'),JSON.stringify(failures,null,2));await fs.writeFile(path.join(evidence,'missing-assets.json'),JSON.stringify([...missing],null,2));}
  assert.deepEqual(errors,[],'Forge fixture must render without runtime errors');
  assert.deepEqual(failures,[],'Forge controls, pearl workspace and expanded inventory must fit');
  console.log('Forge layout: seven tabs, both fusion modes, pearl preview and reachable actions passed at '+sizes.length+' viewports.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
