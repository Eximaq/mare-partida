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
const start=source.indexOf("    b=e.target.closest('[data-talent-mode]');"),end=source.indexOf("    b=e.target.closest('[data-inventory-forge]');",start),handlers=source.slice(start,end);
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
  for(const file of ['ui-system.js','hud-context-help.js','achievement-system.js','ultimate-system.js','talent-system.js','item-art-data.js','item-art.js','talent-ui.js','tridente-ui.js'])await page.addScriptTag({path:path.join(root,file)});
  await page.addScriptTag({content:`(()=>{
   const $=id=>document.getElementById(id),escapeHTML=value=>String(value).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
   let game=MareTalents.migrate({characterId:'fixture-owner',classId:'sword',level:30,gold:500,talentVersion:3,talentLegacyBudget:10,talentBuilds:{sword:{nodes:{'sword-0-0':0},keystone:null,ultimate:null}}});
   let talentMode='pve',talentDraft=null,talentDraftSeq=0,talentDraftKey=null,selectedTalent=null,talentSelection=null,talentMessage='',talentCommitPending=false;
   const currentPanel='character',characterTab='talents',ONLINE_GAME={available:true,controlled:true,busy:false,pending:null},commands=[];
   function renderPanel(){MareTalentUI.unmount();renderTalentPanel($('dialogBody'));MareUI.upgrade($('dialogBody'));}
   async function onlineItemCommand(action,payload){commands.push({action,payload});const result=MareTalents.commit(game,{classId:game.classId,expectedSeq:game.talentSeq,mode:payload.mode,build:payload.build});if(!result.ok)throw Error(result.message);game=result.state;return true;}
   ${functions}
   document.addEventListener('click',e=>{let b;${handlers}});
   window.fixture={snapshot:()=>JSON.parse(JSON.stringify({game,draft:talentDraft,selected:selectedTalent,commands,message:talentMessage,pending:talentCommitPending})),refresh:renderPanel};renderPanel();
  })();`});
  assert.deepEqual(errors,[]);await page.waitForSelector('[data-talent-select]',{state:'attached'});await page.evaluate(()=>document.fonts.ready);
  for(const [width,height] of [[1366,900],[390,844]]){
   await page.setViewportSize({width,height})
   const mode=width>500?'pve':'pvp'
   const id=mode==='pve'?'sword-0-0':'sword-2-0'
   await page.locator('[data-talent-mode="'+mode+'"]').click()
   await page.locator('[data-talent-select="'+id+'"]').click()
   assert.ok(await page.locator('.tridente .view').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1))
   await page.screenshot({path:path.join(out,mode+'.png')})
   assert.equal(await page.locator('.node').count(),36)
   await page.locator('[data-talent-add="'+id+'"]').click()
   assert.equal(await page.evaluate(()=>fixture.snapshot().game.gold),mode==='pve'?500:0)
   assert.match(await page.locator('[data-talent-confirm]').textContent(),mode==='pve'?/500/:/Grátis/)
   await page.locator('[data-talent-discard]').click()
   await page.locator('[data-talent-add="'+id+'"]').click()
   await page.locator('[data-talent-confirm]').click()
   await page.waitForFunction(()=>!fixture.snapshot().pending)
   const state=await page.evaluate(()=>fixture.snapshot())
   assert.equal(state.game.gold,0)
   assert.equal(state.game.talentPayments.sword,500)
   assert.equal(state.commands.length,mode==='pve'?1:2)
   assert.equal(state.game[mode==='pve'?'talentBuilds':'talentPvpBuilds'].sword.nodes[id],1)
   assert.equal(await page.locator('#dialogBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
  }
  assert.deepEqual(errors,[])
  console.log('Tridente desktop/mobile OK')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
