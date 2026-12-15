'use strict';
// Real collection/controller/sprite renderer. Authenticated transport is the
// isolated boundary fixture; this is a UI exercise, not an online-account test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR;
const styles=Array.from(fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g),match=>match[0]).join('');
const scripts=['hud-context-help.js','pet-rules.js','pet-renderer.js','pet-ui.js'];
const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'<body><main id="app" class="hud-nautical"><div id="panelOverlay" class="overlay hud-density character-mode pet-hd-mode" data-ui-panel="character" role="dialog" aria-modal="true" aria-label="Janela de jogo"><section class="dialog"><header class="dialog-header"><div><small>KAIZOKU IDLE</small><h2 id="dialogTitle">Mascote</h2></div><button id="closePanel" aria-label="Fechar">×</button></header><div id="dialogBody" class="dialog-body"></div></section></div></main>'+scripts.map(src=>'<script src="/'+src+'"></script>').join('')+'</body></html>';
const server=http.createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(pathname==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(html);}const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}res.writeHead(200,{'content-type':({'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json'})[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'}),errors=[];
  if(out)fs.mkdirSync(out,{recursive:true});
  const capture=async name=>{const bounds=await page.evaluate(()=>{const action=document.querySelector('[data-pet-action]').getBoundingClientRect(),dialog=document.querySelector('.dialog').getBoundingClientRect();return {bottom:action.bottom,limit:dialog.bottom};});assert.ok(bounds.bottom<=bounds.limit+1,'primary action stays inside dialog '+name+' '+JSON.stringify(bounds));if(out)await page.screenshot({path:path.join(out,name+'.png')});};
  page.on('pageerror',error=>errors.push(error.message));await page.goto('http://127.0.0.1:'+server.address().port);
  assert.equal(await page.evaluate(()=>typeof globalThis.MarePetUI?.mount),'function','Mascote mounts the real collection controller');
  await page.evaluate(()=>{
   window.serverState={equippedId:'den_den_mushi',passiveActive:true,mode:'pve',inCombat:false,entries:MarePetRules.catalog.map(p=>({id:p.id,unlocked:p.id==='den_den_mushi',eligible:p.id==='hattori',source:p.id==='den_den_mushi'?'objectives':null,...(p.unlock.kind==='fragments'?{fragments:{total:0,usable:0,required:20}}:{})}))};
   const goal=MarePetRules.byId('hattori').requirements;
   const objectives={level:{current:70,required:goal.level,met:true},power:{current:32480,required:goal.power,met:true},complementary:{completed:2,required:2,metCount:2,objectives:[{id:'attribute',label:'Destreza',current:288,required:goal.attribute,met:true},{id:'bounty',label:'Recompensa do cartaz',current:1870000,required:goal.bounty,met:true},{id:'crew',label:'Nível da tripulação',current:0,required:goal.crewLevel,met:false}]}};
   serverState.entries.find(e=>e.id==='hattori').requirements=objectives;
   serverState.entries.find(e=>e.id==='gonbe').fragments={total:25,usable:19,required:20};
   window.sent=[];window.hold=false;window.fail=false;window.vipVisits=0;window.ready=true;
   window.uiState=MarePetUI.createState();uiState.selected='hattori';
   window.panel=MarePetUI.mount(document.querySelector('#dialogBody'),{state:uiState,getSnapshot:()=>serverState,isReady:()=>ready,viewVip:()=>vipVisits++,command:async(action,petId)=>{
    sent.push({action,petId});if(hold)await new Promise(resolve=>window.release=resolve);if(fail)throw Error('Conexão interrompida. Tente novamente.');
    const entry=serverState.entries.find(e=>e.id===petId);
    if(action==='unlock'){if(!entry?.eligible||entry.unlocked)throw Error('Resgate inválido');entry.unlocked=true;entry.eligible=false;entry.source=petId==='hattori'?'objectives':'fragments';if(entry.fragments){entry.fragments.total-=20;entry.fragments.usable-=20;}}
    else if(action==='equip'){if(serverState.inCombat||!entry?.unlocked)throw Error('Equipamento inválido');serverState.equippedId=petId;}
    else if(action==='unequip'){if(serverState.inCombat)throw Error('Combate ativo');serverState.equippedId=null;}
    return true;
   }});
  });
  assert.equal(await page.locator('[data-pet-select]').count(),10);
  assert.equal(await page.evaluate(()=>{const card=document.querySelector('[data-pet-select="hattori"]'),preview=document.querySelector('[data-pet-preview]');panel.refresh();return card===document.querySelector('[data-pet-select="hattori"]')&&preview===document.querySelector('[data-pet-preview]');}),true,'unchanged server reads retain the existing preview and cards');
  assert.match(await page.locator('[data-pet-objectives]').innerText(),/2\/2/);
  assert.equal(await page.locator('[data-pet-objective]').count(),3);
  assert.equal(await page.locator('[data-pet-action="unlock"]').isDisabled(),false);
  await page.locator('[data-pet-preview][data-ready="true"]').waitFor();
  await capture('mascote-desbloquear-1440');
  const toggle=page.getByRole('button',{name:'Buscar e filtrar'});
  assert.equal(await toggle.count(),1,'filters open on demand');
  assert.equal(await page.locator('[data-pet-query]').isVisible(),false);
  assert.ok(await page.evaluate(()=>document.querySelector('.pet-grid').getBoundingClientRect().top>=document.querySelector('.pet-identity').getBoundingClientRect().bottom),'the collection sits below the selected companion');
  await toggle.click();
  await page.locator('[data-pet-query]').press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.ok(await toggle.evaluate(e=>e===document.activeElement));
  assert.equal(await page.locator('[data-pet-pause]').count(),1,'animated preview has a pause control');
  await page.locator('[data-pet-pause]').click();assert.equal(await page.locator('[data-pet-pause]').getAttribute('aria-pressed'),'true');
  const beforeGesture=await page.evaluate(()=>sent.length);await page.locator('[data-pet-interact]').click();
  assert.equal(await page.locator('[data-pet-interact]').isDisabled(),true);assert.equal(await page.evaluate(()=>sent.length),beforeGesture,'gesture never sends an economy or combat command');
  await page.locator('[data-hud-help="pet-collection-help"]').click();await page.locator('#hudContextHelp').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>sent.length),0);await page.keyboard.press('Escape');
  await page.evaluate(()=>hold=true);await page.locator('[data-pet-action="unlock"]').click();
  assert.equal(await page.locator('[data-pet-action="unlock"]').isDisabled(),true);
  assert.equal(await page.locator('[data-pet-select="hattori"]').getAttribute('data-pet-state'),'available','no optimistic ownership before server confirmation');
  await page.evaluate(()=>{document.querySelector('[data-pet-action="unlock"]').click();hold=false;release();});
  await page.locator('[data-pet-action="equip"]').waitFor();assert.equal(await page.evaluate(()=>sent.length),1,'one in-flight command');
  await page.locator('[data-pet-action="equip"]').click();await page.locator('[data-pet-action="unequip"]').waitFor();
  assert.match(await page.locator('[data-pet-active]').innerText(),/Hattori/);
  await page.evaluate(()=>{serverState.inCombat=true;panel.refresh();});assert.equal(await page.locator('[data-pet-action="unequip"]').isDisabled(),true);assert.match(await page.locator('[data-pet-mode]').innerText(),/pause a caçada/);
  await page.evaluate(()=>{serverState.inCombat=false;serverState.mode='pvp';serverState.passiveActive=false;panel.refresh();});assert.match(await page.locator('[data-pet-mode]').innerText(),/PvP/);assert.match(await page.locator('[data-pet-active]').innerText(),/inativa/i);assert.equal(await page.locator('[data-pet-select="hattori"]').getAttribute('data-pet-state'),'equipped');
  await page.evaluate(()=>{serverState.mode='pve';serverState.passiveActive=true;panel.refresh();});
  await page.locator('[data-pet-select="gonbe"]').click();assert.match(await page.locator('[data-pet-fragments]').innerText(),/19\s*\/\s*20/);assert.match(await page.locator('[data-pet-fragments]').innerText(),/25.*total/);assert.match(await page.locator('[data-pet-fragments]').innerText(),/6.*bloquead/);assert.equal(await page.locator('[data-pet-action="unlock"]').isDisabled(),true);await page.locator('[data-pet-preview][data-ready="true"]').waitFor();await capture('mascote-fragmentos-bloqueados-1440');
  await page.evaluate(()=>{const entry=serverState.entries.find(e=>e.id==='gonbe');entry.fragments.usable=20;entry.eligible=true;panel.refresh();});
  await page.locator('[data-pet-action="unlock"]').click();await page.locator('[data-pet-action="equip"]').waitFor();assert.equal(await page.evaluate(()=>serverState.entries.find(e=>e.id==='gonbe').fragments.total),5);
  await page.locator('[data-pet-select="chouchou"]').click();await page.locator('[data-pet-preview][data-ready="true"]').waitFor();await capture('mascote-vip-1440');await page.locator('[data-pet-action="vip"]').click();assert.equal(await page.evaluate(()=>vipVisits),1);assert.match(await page.locator('[data-pet-obtaining]').innerText(),/permanente/i);
  await page.evaluate(()=>{serverState.entries.find(e=>e.id==='onimaru').eligible=true;fail=true;panel.refresh();});await page.locator('[data-pet-select="onimaru"]').click();await page.locator('[data-pet-action="unlock"]').click();await page.waitForFunction(()=>document.querySelector('[data-pet-message]')?.textContent.includes('interrompida'));assert.equal(await page.locator('[data-pet-select="onimaru"]').getAttribute('data-pet-state'),'available');
  await page.evaluate(()=>{const entry=serverState.entries.find(e=>e.id==='onimaru');entry.unlocked=true;entry.eligible=false;serverState.equippedId='onimaru';serverState.mode='pvp';serverState.passiveActive=true;panel.refresh();});await page.locator('[data-pet-select="onimaru"]').click();
  assert.match(await page.locator('[data-pet-active]').innerText(),/10%/);assert.doesNotMatch(await page.locator('[data-pet-active]').innerText(),/15%/);assert.match(await page.locator('[data-pet-mode]').innerText(),/10%/);await page.locator('[data-pet-preview][data-ready="true"]').waitFor();await capture('mascote-onimaru-pvp-1440');
  await page.evaluate(()=>{serverState.entries.find(e=>e.id==='onimaru').unlocked=false;serverState.equippedId='hattori';serverState.passiveActive=false;panel.refresh();});
  await toggle.click();
  await page.locator('[data-pet-query]').fill('kung fu');assert.equal(await page.locator('[data-pet-select]').count(),1);assert.equal(await page.locator('[data-pet-select]').getAttribute('data-pet-select'),'kung_fu_dugong');await page.locator('[data-pet-clear]').click();
  await page.locator('[data-pet-rank]').selectOption('S');assert.equal(await page.locator('[data-pet-select]').count(),2);await page.locator('[data-pet-rank]').selectOption('all');
  await page.locator('[data-pet-toggle]').click();
  await page.evaluate(()=>{
   const goal=MarePetRules.byId('den_den_mushi').requirements,entry=serverState.entries.find(e=>e.id==='den_den_mushi');
   window.previousDen=structuredClone(entry);serverState.mode='pve';serverState.passiveActive=true;
   Object.assign(entry,{unlocked:false,eligible:true,source:null,requirements:{level:{current:35,required:goal.level,met:true},power:{current:10810,required:goal.power,met:true},complementary:{completed:2,required:2,metCount:2,objectives:[{id:'attribute',label:'Força ou Destreza',current:199,required:goal.attribute,met:true},{id:'bounty',label:'Recompensa do cartaz',current:980000,required:goal.bounty,met:true},{id:'crew',label:'Nível da tripulação',current:0,required:goal.crewLevel,met:false}]}}});
   uiState.selected='den_den_mushi';panel.refresh();
  });
  await page.locator('[data-pet-preview][data-ready="true"]').waitFor();await capture('mascote-den-den-mushi-1440');
  assert.match(await page.locator('[data-pet-objective="bounty"]').innerText(),/900\.000/,'Den goal preserves the owner-specified cartaz value');
  await page.evaluate(()=>{Object.assign(serverState.entries.find(e=>e.id==='den_den_mushi'),previousDen);});
  await page.evaluate(()=>{fail=false;serverState.mode='pve';serverState.passiveActive=true;uiState.selected='hattori';panel.refresh();});
  for(const [width,height] of [[1440,900],[1024,768],[390,844],[320,700]]){
   await page.setViewportSize({width,height});await page.evaluate(()=>{uiState.detailOpen=false;panel.refresh();});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'viewport fits '+width);
   assert.equal(await page.locator('#dialogBody').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'body fits '+width);
   if(width===1024)assert.ok(await page.locator('.pet-preview').evaluate(e=>e.clientWidth>300),'tablet keeps the harbor at full panel width');
   if(width<=760){
    await toggle.click();
    assert.ok(await page.locator('[data-pet-rank]').isVisible());
    await page.locator('[data-pet-toggle]').click();
   }
   if(width<=760){assert.equal(await page.locator('[data-pet-select]').count(),4);await page.locator('[data-pet-next]').click();await page.locator('[data-pet-next]').click();assert.equal(await page.locator('[data-pet-select]').count(),2);await page.locator('[data-pet-prev]').click();await page.locator('[data-pet-prev]').click();}
   assert.equal(await page.locator('[data-pet-select]').evaluateAll(cards=>cards.some(card=>card.querySelector('img').getBoundingClientRect().bottom>card.querySelector('strong').getBoundingClientRect().top+1)),false,'card artwork never covers names '+width);
   if(out)await page.screenshot({path:path.join(out,'mascote-colecao-'+width+'.png')});
   await page.locator('[data-pet-select="hattori"]').click();
   await page.locator('[data-pet-preview][data-ready="true"]').waitFor();
   if(out)await page.screenshot({path:path.join(out,'mascote-detalhes-'+width+'.png')});
   assert.equal(await page.locator('[data-pet-action]').isVisible(),true,'primary action remains available '+width);
   assert.equal(await page.locator('.pet-detail-content').evaluate(el=>el.scrollHeight>el.clientHeight+1),false,'all three goals fit without scrolling '+width);
   assert.ok(await page.locator('.pet-obtaining').evaluate(el=>el.scrollHeight<=el.clientHeight+1),'the objective rule fits above the action '+width);
   if(width<=760){await page.locator('[data-pet-back]').click();assert.equal(await page.locator('[data-pet-select="hattori"]').isVisible(),true);}
  }
  await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>{ready=false;panel.refresh();});assert.equal(await page.locator('[data-pet-action]').isDisabled(),true,'inactive session cannot mutate');
  await page.evaluate(()=>{serverState=null;panel.refresh();});assert.equal(await page.locator('[data-pet-select]').count(),10);assert.match(await page.locator('[data-pet-mode]').innerText(),/online/);
  await page.evaluate(()=>panel.unmount());assert.deepEqual(errors,[]);
  console.log('PASS Mascote HUD: authoritative unlock/equip, no optimistic grant, duplicate pending guard, two-of-three, locked fragments, VIP link, PvP notice, failed command, filters, mobile pagination, desktop/mobile viewports and cleanup. Transport was simulated; no live account was used.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
