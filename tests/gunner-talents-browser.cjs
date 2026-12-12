'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||'/tmp/kaizoku-gunner-talents',assets=process.env.MARE_QA_ASSETS||root;
const source=fs.readFileSync(path.join(root,'game.js'),'utf8');
function extract(name){const start=new RegExp('^  (?:async )?function '+name+'\\(', 'm').exec(source);assert(start,name);const end=source.slice(start.index+start[0].length).search(/\n  (?:async )?function /);return source.slice(start.index,start.index+start[0].length+end);}
const functions=['talentPreviewIdentity','ensureTalentDraft','talentEditingBlocked','renderTalentPanel','confirmTalents','activateTalent','removeTalentPreviewPoint','discardTalentPreview','confirmTalentPreview'].map(extract).join('\n');
const start=source.indexOf("    b=e.target.closest('[data-talent-select]');"),end=source.indexOf("    b=e.target.closest('[data-inventory-forge]');",start),handlers=source.slice(start,end);
const links=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)||[]).filter(tag=>fs.existsSync(path.join(root,tag.match(/href="([^"]+)"/)?.[1]||'')));
const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+links.join('')+'<style>body{margin:0;background:#10181d}#app{width:100vw;height:100dvh}</style></head><body><div id="app" class="hud-nautical"><div id="panelOverlay" class="overlay hud-density talents-hd-mode" role="dialog" aria-modal="true" aria-labelledby="dialogTitle"><div class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE</small><h2 id="dialogTitle">Talentos</h2></div><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body"></div></div></div></div></body></html>';
(async()=>{
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://kaizoku.test/**',route=>{
   const url=new URL(route.request().url());if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   for(const base of [root,assets]){const file=path.join(base,decodeURIComponent(url.pathname));if(file.startsWith(base+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});}
   return route.fulfill({status:204,body:''});
  });await page.goto('https://kaizoku.test/');
  await page.addScriptTag({content:'globalThis.MareArchipelago='+JSON.stringify({islands:require('../archipelago.js').islands})+';'});
  for(const file of ['ui-system.js','hud-context-help.js','berry-costs.js','achievement-system.js','ultimate-system.js','talent-system.js','item-art-data.js','item-art.js','talent-ui.js'])await page.addScriptTag({path:path.join(root,file)});
  await page.addScriptTag({content:`(()=>{
   const $=id=>document.getElementById(id),escapeHTML=value=>String(value).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
   let game=MareTalents.migrate({characterId:'gunner-owner',classId:'gunner',level:30,gold:10000,talentVersion:3,talentLegacyBudget:10}),talentDraft=null,talentDraftSeq=0,talentDraftKey=null,selectedTalent=null,talentSelection=null,talentMessage='',talentCommitPending=false;
   const currentPanel='character',characterTab='talents',ONLINE_GAME={available:true,controlled:true,busy:false,pending:null},commands=[];
   function renderPanel(){MareTalentUI.unmount();renderTalentPanel($('dialogBody'));MareUI.upgrade($('dialogBody'));}
   async function onlineItemCommand(action,payload){commands.push({action,payload});const result=MareTalents.commit(game,{classId:game.classId,expectedSeq:game.talentSeq,build:payload.build});if(!result.ok)throw Error(result.message);game=result.state;return true;}
   ${functions}
   document.addEventListener('click',e=>{let b;${handlers}});window.fixture={snapshot:()=>JSON.parse(JSON.stringify({game,draft:talentDraft,selected:selectedTalent,commands})),refresh:renderPanel};renderPanel();
  })();`});
  await page.waitForFunction(()=>document.querySelector('.talent-tree-surface')?.dataset.iconsReady==='true');
  const selector='[data-talent-select="gunner-2-5"]';
  await page.locator(selector).focus();await page.locator(selector).click();
  assert.equal((await page.evaluate(()=>fixture.snapshot())).commands.length,0);assert.match(await page.locator('[data-talent-bonus]').textContent(),/0%/);
  await page.locator('[data-talent-add="gunner-2-5"]').click();let state=await page.evaluate(()=>fixture.snapshot());
  assert.deepEqual(state.draft.nodes,{'gunner-2-5':1});assert.deepEqual(state.game.talentBuilds.gunner.nodes,{});assert.equal(state.commands.length,0);
  assert.match(await page.locator('[data-talent-bonus]').textContent(),/0[.,]5%/);
  for(const [name,width,height] of [['desktop',1366,900],['mobile',390,844],['mobile-393',393,852],['small',320,640]]){
   await page.setViewportSize({width,height});await page.locator('#panelOverlay > .dialog').screenshot({path:path.join(out,'gunner-talents-'+name+'.png')});
   assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));const rect=await page.locator('[data-talent-confirm]').boundingBox();
   assert(rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height);
  }
  await page.locator('[data-talent-confirm]').click();await page.waitForFunction(()=>fixture.snapshot().commands.length===1);
  state=await page.evaluate(()=>fixture.snapshot());assert.deepEqual(state.game.talentBuilds.gunner.nodes,{'gunner-2-5':1});assert.equal(state.commands[0].action,'talents.commit');
  assert.equal(state.game.gold,0);
  assert.deepEqual(errors,[]);console.log('Gunner talents: new icon visible; one-point preview and single confirmation; desktop, 390px, 393px and 320px passed. '+out);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
