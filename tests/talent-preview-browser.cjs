'use strict';
// Real talent rules, renderer, styles and delegated game handlers. Only network
// and the surrounding game scene are fixtures; no authoritative API is called.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||'/tmp/kaizoku-talent-preview';
const source=fs.readFileSync(path.join(root,'game.js'),'utf8'),index=fs.readFileSync(path.join(root,'index.html'),'utf8');
function extract(name){
 const start=new RegExp('^  (?:async )?function '+name+'\\(', 'm').exec(source);assert(start,name);
 const end=source.slice(start.index+start[0].length).search(/\n  (?:async )?function /);
 return source.slice(start.index,start.index+start[0].length+end);
}
const functions=['talentPreviewIdentity','ensureTalentDraft','talentEditingBlocked','renderTalentPanel','confirmTalents','activateTalent','removeTalentPreviewPoint','discardTalentPreview','confirmTalentPreview'].map(extract).join('\n');
const start=source.indexOf("    b=e.target.closest('[data-talent-select]');"),end=source.indexOf("    b=e.target.closest('[data-inventory-forge]');",start),handlers=source.slice(start,end);
const links=(index.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)||[]).filter(tag=>fs.existsSync(path.join(root,tag.match(/href="([^"]+)"/)?.[1]||'')));
const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+links.join('')+'<style>body{margin:0;background:#10181d}#app{width:100vw;height:100dvh}</style></head><body><div id="app" class="hud-nautical"><div id="panelOverlay" class="overlay hud-density talents-hd-mode" role="dialog" aria-modal="true" aria-labelledby="dialogTitle"><div class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE</small><h2 id="dialogTitle">Talentos</h2></div><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body"></div></div></div></div></body></html>';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',error=>{errors.push(error.message);console.error('Browser error:',error.message);});
  await page.route('https://kaizoku.test/**',route=>{
   const url=new URL(route.request().url());if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   const file=path.join(root,decodeURIComponent(url.pathname));
   if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   return route.fulfill({status:204,body:''});
  });
  await page.goto('https://kaizoku.test/');
  await page.addScriptTag({content:'globalThis.MareArchipelago='+JSON.stringify({islands:require('../archipelago.js').islands})+';'});
  for(const file of ['ui-system.js','hud-context-help.js','berry-costs.js','achievement-system.js','ultimate-system.js','talent-system.js','item-art-data.js','item-art.js','talent-ui.js'])await page.addScriptTag({path:path.join(root,file)});
  await page.addScriptTag({content:`(()=>{
   const $=id=>document.getElementById(id),escapeHTML=value=>String(value).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
   let game=MareTalents.migrate({characterId:'fixture-owner',classId:'sword',level:30,gold:100000,talentVersion:3,talentLegacyBudget:10,talentBuilds:{sword:{nodes:{'sword-0-0':2},keystone:null,ultimate:null}}});
   let talentDraft=null,talentDraftSeq=0,talentDraftKey=null,selectedTalent=null,talentSelection=null,talentMessage='',talentCommitPending=false;
   const currentPanel='character',characterTab='talents',ONLINE_GAME={available:true,controlled:true,busy:false,pending:null},commands=[];
   function renderPanel(){MareTalentUI.unmount();renderTalentPanel($('dialogBody'));MareUI.upgrade($('dialogBody'));}
   async function onlineItemCommand(action,payload){commands.push({action,payload});const result=MareTalents.commit(game,{classId:game.classId,expectedSeq:game.talentSeq,build:payload.build});if(!result.ok)throw Error(result.message);game=result.state;return true;}
   ${functions}
   document.addEventListener('click',e=>{let b;${handlers}});
   window.fixture={snapshot:()=>JSON.parse(JSON.stringify({game,draft:talentDraft,selected:selectedTalent,commands,message:talentMessage,pending:talentCommitPending})),refresh:renderPanel,setGold:value=>{game.gold=value;renderPanel();}};renderPanel();
  })();`});
  assert.deepEqual(errors,[]);await page.waitForSelector('[data-talent-select]',{state:'attached'});await page.evaluate(()=>document.fonts.ready);
  const stage=async id=>{
   if(await page.locator('[data-talent-return]').isVisible())await page.locator('[data-talent-return]').click();
   await page.locator('[data-talent-select="'+id+'"]').focus();await page.locator('[data-talent-select="'+id+'"]').click();
   assert.equal((await page.evaluate(()=>fixture.snapshot())).selected,id);
   await page.locator('[data-talent-add="'+id+'"]').click();
  };
  await stage('sword-0-0');await stage('sword-1-0');
  let state=await page.evaluate(()=>fixture.snapshot());
  assert.equal(state.commands.length,0);assert.equal(state.game.talentBuilds.sword.nodes['sword-0-0'],2);assert.deepEqual(state.draft.nodes,{'sword-0-0':3,'sword-1-0':1});
  assert.equal(await page.locator('[data-talent-points]').textContent(),'6 PT');assert.equal(await page.locator('[data-talent-pending]').textContent(),'2 PT na prévia');
  assert.equal(await page.locator('[data-talent-berry-cost]').textContent(),'23.300 Berry');
  await page.evaluate(()=>fixture.setGold(23299));assert(await page.locator('[data-talent-confirm]').isDisabled());assert.equal((await page.evaluate(()=>fixture.snapshot())).commands.length,0);
  await page.evaluate(()=>fixture.setGold(100000));assert.equal(await page.locator('[data-talent-confirm]').isDisabled(),false);
  await page.locator('[data-talent-remove="sword-1-0"]').click();assert.equal((await page.evaluate(()=>fixture.snapshot())).commands.length,0);
  await stage('sword-1-0');await page.locator('.talent-preview-changes summary').click();await page.waitForFunction(()=>document.querySelector('.talent-tree-surface')?.dataset.iconsReady==='true');
  for(const [name,width,height] of [['desktop',1366,900],['mobile',390,844],['mobile-393',393,852],['small',320,640]]){
   await page.setViewportSize({width,height});
   const dialog=page.locator('#panelOverlay > .dialog'),rect=await dialog.boundingBox();
   await dialog.screenshot({path:path.join(out,'talent-preview-'+name+'.png')});
   assert(rect&&rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,name+' dialog stays in viewport');
   assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),name+' body has no horizontal overflow');
   const button=await page.locator('[data-talent-confirm]').boundingBox();
   assert(button&&button.x>=0&&button.y>=0&&button.x+button.width<=width&&button.y+button.height<=height,name+' final confirmation remains visible');
   const quote=await page.locator('[data-talent-berry-cost]').boundingBox();assert(quote&&quote.x>=0&&quote.x+quote.width<=width&&quote.y>=0&&quote.y+quote.height<=height,name+' Berry quote remains visible beside confirmation');
   if(width<=760){const size=await page.locator('[data-talent-confirm]').evaluate(e=>({height:e.getBoundingClientRect().height,minHeight:getComputedStyle(e).minHeight,zoom:getComputedStyle(e).zoom,dialogTransform:getComputedStyle(e.closest('.dialog')).transform,overlayTransform:getComputedStyle(e.closest('.overlay')).transform}));assert(button.height>=44,name+' touch target remains at least 44 pixels: '+JSON.stringify(size));}
   for(const [selector,min] of [['[data-talent-pending]',18],['.talent-preview-changes summary',16],['.talent-preview-changes li strong',16],['.talent-preview-changes li small',15]])assert(await page.locator(selector).first().evaluate((e,min)=>parseFloat(getComputedStyle(e).fontSize)>=min,min),name+' preview text stays readable: '+selector);
   assert.equal((await page.evaluate(()=>fixture.snapshot())).commands.length,0,'reviewing the preview cannot spend points');
  }
  await page.locator('[data-talent-remove="sword-1-0"]').click();assert.equal((await page.evaluate(()=>fixture.snapshot())).commands.length,0,'mobile removal only changes the draft');
  await page.locator('[data-talent-discard]').click();state=await page.evaluate(()=>fixture.snapshot());
  assert.equal(state.commands.length,0);assert.deepEqual(state.draft.nodes,{'sword-0-0':2});assert(await page.locator('[data-talent-confirm]').isDisabled());
  await page.setViewportSize({width:390,height:844});await stage('sword-0-0');await stage('sword-1-0');
  await page.locator('[data-talent-confirm]').click();await page.waitForFunction(()=>!fixture.snapshot().pending);
  state=await page.evaluate(()=>fixture.snapshot());assert.equal(state.commands.length,1);assert.equal(state.commands[0].action,'talents.commit');
  assert.deepEqual(Object.keys(state.commands[0].payload),['build']);assert.deepEqual(state.game.talentBuilds.sword.nodes,{'sword-0-0':3,'sword-1-0':1});
  assert.equal(state.game.gold,76700,'one confirmed batch burns exactly its quoted Berry');
  assert(await page.locator('[data-talent-confirm]').isDisabled());assert.equal(await page.locator('[data-talent-remove]').count(),0);
  assert.deepEqual(errors,[]);console.log('Talent preview browser passed: real handlers, staged and applied ranks, remove/discard, one batch command, desktop/390/393/320 layouts. Screenshots: '+out);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
