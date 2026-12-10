'use strict';
/* Real Chromium component verification; the command boundary is a test fixture.
 * Server transactions/combat are covered separately by integration tests.
 * CHROMIUM_PATH=/path/to/chrome node tools/verify_chronicles_browser.cjs /tmp/output
 */
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const ROOT=path.resolve(__dirname,'..');
const OUTPUT=path.resolve(process.argv[2]||path.join(ROOT,'..','chronicles-browser-verification'));
const {xpNeeded}=require('../apps/game-server/dist/gameplay/character.js');
const rules=require('../chronicles-rules.cjs');
const items=require('../apps/game-server/dist/gameplay/catalog.js').getGameCatalog().items;
const reference=Object.fromEntries(rules.guardians.map(g=>[g.id,{...rules.rewards(g.id,xpNeeded),materialName:items[g.materialDef].name,fragmentName:items[g.fragmentDef].name,poneglyph:items[g.poneglyphDef]}]));
require('../item-art-data.js');require('../item-art.js');require('../chronicles-ui.js');
const archipelago=require('../archipelago.js'),voyage=require('../voyage-ui.js');
const region=archipelago.regions.find(r=>r.id==='east-blue'),islands=archipelago.list(region.id),selected=islands[0];
function dropMarkup(enabled){
 const guardian=rules.guardianForRegion(region.id);
 const rendered=voyage.voyage({region,regions:archipelago.regions,islands,selected,game:{level:200,preferences:{}},canTravel:true,scene:'lobby',chroniclesDrop:enabled?{guardian,definition:items[guardian.poneglyphDef],chance:.001}:null}).body;
 return rendered.match(/<div class="voyage-destination-loot">[\s\S]*?<\/div>/)[0];
}

let playwright;
try{playwright=require('playwright');}catch{playwright=require(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||'', 'playwright'));}
const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Crônicas · Verificação de componentes</title>
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/weekly-boss-ui.css"><link rel="stylesheet" href="/inventory-reference.css"><link rel="stylesheet" href="/hud-glass.css"><link rel="stylesheet" href="/expedition-compact.css"><link rel="stylesheet" href="/hud-clarity.css"><link rel="stylesheet" href="/hud-event-theme.css"><link rel="stylesheet" href="/hud-heading-theme.css"><link rel="stylesheet" href="/hud-context-help.css"><link rel="stylesheet" href="/chronicles.css">
<style>body{margin:0;min-width:0;display:block;background:#0c2026}#fixtureStage{position:fixed;inset:0;display:grid;place-items:center}#fixtureArena{width:100%;height:100%;object-fit:contain}#fixtureLaunch{position:fixed;bottom:12px;left:12px;padding:10px;z-index:3}</style></head><body>
<main id="fixtureStage"><canvas id="fixtureArena" width="1536" height="1152" aria-label="Santuário e guardião aprovados"></canvas></main><button id="fixtureLaunch" data-chronicles-challenge="benn-beckman">Desafiar Guardião</button>
<script src="/chronicles-rules.js"></script><script src="/chronicles-world.js"></script><script src="/chronicles-art.js"></script><script src="/item-art-data.js"></script><script src="/item-art.js"></script><script src="/chronicles-ui.js"></script><script src="/hud-context-help.js"></script>
<script>
const REFERENCE=${JSON.stringify(reference)};
const R=MareChroniclesRules,listeners=new Set(),calls=[];
const mock={available:true,controlled:true,busy:false,pending:false,data:{character:{id:'self',name:'Capitão'},online:{state:{level:200,hp:100},world:{mapId:'lobby'},chronicles:{catalog:R.guardians.map(g=>({...g,...REFERENCE[g.id],effectivePoneglyphChance:.001})),encounter:null},originalInventory:{inventory:[{id:'stone',def:262,qty:2}]}}}},
 notify=()=>{for(const listener of listeners)listener();};
mock.subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn);};
let currentGuardian='benn-beckman',running=true;
function encounter(id,status='preparing'){
 currentGuardian=id;const g=R.getGuardian(id);return {id:'fixture-'+id,guardianId:id,status,nonce:'00000000-0000-4000-8000-000000000001',leaderId:'self',startedAt:new Date().toISOString(),durationMs:65000,members:[{id:'self',name:'Capitão',level:200,ready:false,connected:true,hasPoneglyph:true},{id:'healer',name:'Médica',level:g.level,ready:true,connected:true,hasPoneglyph:true},{id:'sword',name:'Espadachim',level:g.level,ready:true,connected:true,hasPoneglyph:true},{id:'hunter',name:'Caçadora',level:g.level,ready:true,connected:true,hasPoneglyph:true}]};
}
mock.command=async(action,payload)=>{
 calls.push({action,payload});mock.busy=true;notify();await new Promise(resolve=>setTimeout(resolve,35));
 let e=mock.data.online.chronicles.encounter;
 if(payload.op==='prepare')mock.data.online.chronicles.encounter=encounter(payload.guardianId);
 if(payload.op==='ready')e.members[0].ready=payload.ready;
 if(payload.op==='start'){if(!e.members.every(m=>m.ready))throw Error('not ready');e.status='active';e.members.forEach(m=>m.consumed=true);mock.data.online.world.mapId='santuario-poneglyphs';mock.data.online.originalInventory.inventory[0].qty=1;await assets(e.guardianId);}
 if(payload.op==='return'){mock.data.online.chronicles.encounter=null;mock.data.online.world.mapId='lobby';}
 if(payload.op==='leave')e.status='abandoned';
 mock.busy=false;notify();
};
const ui=MareChroniclesUI.mount(mock,{releaseKeys(){},close(){},message:message=>{window.fixtureError=message;}});
async function assets(id){await Promise.all([MareChroniclesWorld.prepare(),MareChroniclesArt.prepare(id)]);}
const canvas=document.getElementById('fixtureArena'),ctx=canvas.getContext('2d');
let frames=[],previous=0,drawTimes=[];
function draw(time){
 if(!running)return;
 const started=performance.now();ctx.fillStyle='#0c2026';ctx.fillRect(0,0,1536,1152);
 MareChroniclesWorld.ground(ctx,{x:0,y:0},1536,1152);
 MareChroniclesArt.draw(ctx,{guardianId:currentGuardian,x:768,y:480,moving:true,emberFacing:'south'},time/1000);
 if(window.fixtureWarning)MareChroniclesArt.ground(ctx,{telegraph:window.fixtureWarning});
 if(window.fixturePressure)MareChroniclesArt.pressure(ctx,{guardianId:currentGuardian,x:768,y:480,chroniclesPressure:window.fixturePressure},{y:330});
 if(window.fixtureAction){MareChroniclesArt.draw(ctx,{guardianId:currentGuardian,x:768,y:480,chroniclesAction:window.fixtureAction},time/1000);MareChroniclesArt.vfx(ctx,{guardianId:currentGuardian,x:768,y:480,chroniclesAction:window.fixtureAction});}
 if(previous)frames.push(time-previous);previous=time;drawTimes.push(performance.now()-started);requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
window.fixture={mock,calls,ui,assets,notify,encounter,
 voyage(enabled){let container=document.getElementById('app');if(!container){container=document.createElement('div');container.id='app';container.style.cssText='position:fixed;inset:auto 12px 16px auto;display:block;width:min(520px,calc(100vw - 24px));height:auto;max-width:none;padding:0;z-index:40';document.body.append(container);}container.innerHTML='<div id="panelOverlay" class="hud-density voyage-hd-mode" data-ui-panel="map" style="position:static;display:block;padding:12px;background:#141b22;overflow:visible">'+(enabled?${JSON.stringify(dropMarkup(true))}:${JSON.stringify(dropMarkup(false))})+'</div>';},pause(){running=false;},resume(){if(!running){running=true;previous=0;requestAnimationFrame(draw);}},
 async select(id,status='preparing'){mock.data.online.chronicles.encounter=encounter(id,status);notify();await assets(id);},
 async stage(status){const e=mock.data.online.chronicles.encounter;e.status=status;e.durationMs=65000;e.rewards={eligible:true,xp:String(REFERENCE[e.guardianId].xp),berry:String(REFERENCE[e.guardianId].berry),drops:[{defIndex:R.getGuardian(e.guardianId).materialDef,name:REFERENCE[e.guardianId].materialName,qty:1,mailbox:true},{defIndex:R.getGuardian(e.guardianId).fragmentDef,name:REFERENCE[e.guardianId].fragmentName,qty:1}]};notify();},
 resetMetrics(){frames=[];drawTimes=[];previous=0;},metrics(){return {frames:frames.length,elapsedMs:frames.reduce((a,b)=>a+b,0),fps:frames.length*1000/frames.reduce((a,b)=>a+b,0),maxFrameMs:Math.max(...frames),meanDrawMs:drawTimes.reduce((a,b)=>a+b,0)/drawTimes.length};}
};
</script></body></html>`;
async function snapshot(page,file){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
  await page.evaluate(()=>fixture.pause());
  try{await page.screenshot({path:file,animations:'disabled',timeout:15000});}
  finally{await page.evaluate(()=>fixture.resume());}
}
async function main(){
  await fs.mkdir(OUTPUT,{recursive:true});
  const requests=[];
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost');
      if(url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end(html);return;}
      if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
      const file=path.resolve(ROOT,'.'+decodeURIComponent(url.pathname));
      if(!file.startsWith(ROOT+path.sep)||!['.js','.cjs','.css','.webp','.png','.json','.woff','.woff2','.ttf'].includes(path.extname(file)))throw Error('not allowed');
      const buffer=await fs.readFile(file);requests.push({path:url.pathname,bytes:buffer.length});
      const type={'.js':'text/javascript','.cjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png'}[path.extname(file)]||'application/octet-stream';
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'public,max-age=3600'});res.end(buffer);
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await playwright.chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const report={scope:'Real Chromium component verification; command boundary uses fixture snapshots. No claim of a live server session.',browser:await browser.version(),viewports:[],assets:[],errors:[]};
  try{
    const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
    page.on('pageerror',e=>{report.errors.push(e.message);console.error('Browser:',e.message);});
    const failed=[];page.on('response',r=>{if(r.status()>=400)failed.push(r.url());});
    await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
    assert.equal(await page.evaluate(()=>MareChroniclesArt.stats().length),0,'No guardian atlas at boot');
    assert.equal(await page.evaluate(()=>MareChroniclesWorld.state()),'idle','No arena textures at boot');
    await page.locator('#fixtureLaunch').click();
    await page.waitForSelector('#chroniclesDialog[open]');
    await page.waitForFunction(()=>MareChroniclesArt.state('benn-beckman')==='ready');
    assert.equal(await page.locator('[data-chronicles-op="start"]').isEnabled(),false);
    assert.equal(await page.evaluate(()=>fixture.mock.data.online.originalInventory.inventory[0].qty),2);
    await page.locator('[data-chronicles-op="ready"]').click();
    await page.waitForFunction(()=>!document.querySelector('[data-chronicles-op="start"]').disabled);
    await page.locator('[data-chronicles-op="start"]').click();
    await page.waitForFunction(()=>MareChroniclesWorld.state()==='ready'&&!document.getElementById('chroniclesDialog').open);
    const sent=await page.evaluate(()=>fixture.calls);
    assert.deepEqual(sent.map(c=>c.payload.op),['prepare','ready','start']);
    assert.equal(sent[1].payload.nonce,sent[2].payload.nonce);
    await page.locator('#chroniclesEncounterHud').click();
    assert.equal(await page.locator('[data-chronicles-op="start"]').count(),0);
    await page.locator('[data-chronicles-close]').last().click();
    await page.evaluate(()=>fixture.stage('won'));
    await page.waitForSelector('#chroniclesDialog[open]');
    assert.ok((await page.locator('.chronicles-earned').textContent()).includes(new Intl.NumberFormat('pt-BR').format(reference['benn-beckman'].xp)));
    for(const viewport of [{width:1280,height:800},{width:390,height:844},{width:360,height:640},{width:844,height:390}]){
      await page.setViewportSize(viewport);
      for(const status of ['preparing','active','won']){
        await page.evaluate(status=>fixture.select('benn-beckman',status),status);
        if(status==='won')await page.evaluate(()=>fixture.stage('won'));
        if(status==='active')await page.locator('#chroniclesEncounterHud').click();
        await page.waitForFunction(()=>document.getElementById('chroniclesDialog').open);
        const box=await page.locator('#chroniclesDialog').boundingBox();
        const widths=await page.evaluate(()=>{const d=document.getElementById('chroniclesDialog');return {scroll:d.scrollWidth,client:d.clientWidth,scrollHeight:d.scrollHeight,clientHeight:d.clientHeight};});
        assert.ok(box.x>=0&&box.x+box.width<=viewport.width+1,'Dialog fits viewport');
        assert.ok(widths.scroll<=widths.client+1,'No horizontal overflow');
        assert.ok(box.y>=0&&box.y+box.height<=viewport.height+1,'Dialog height fits viewport');
        assert.ok(widths.scrollHeight<=widths.clientHeight+1,'No vertical scrolling in confirmation or result');
        console.log('Capturing',viewport.width,status,JSON.stringify(box));
        await snapshot(page,path.join(OUTPUT,viewport.width+'-'+status+'.png'));
        report.viewports.push({viewport,status,box,widths});
        await page.locator('[data-chronicles-close]').first().click();
      }
    }
    await page.setViewportSize({width:1280,height:800});
    const ids=await page.evaluate(()=>MareChroniclesRules.guardians.map(g=>g.id));
    for(const id of ids){
      const before=requests.length,started=Date.now();
      await page.evaluate(id=>fixture.select(id,'active'),id);
      await page.evaluate(()=>document.getElementById('chroniclesDialog').open&&document.getElementById('chroniclesDialog').close());
      const firstLoadMs=Date.now()-started;
      const count=requests.length;const cachedMs=await page.evaluate(async id=>{const t=performance.now();await fixture.assets(id);return performance.now()-t;},id);
      assert.equal(requests.length,count,'Warm encounter does not fetch textures again');
      await page.evaluate(()=>fixture.resetMetrics());
      await page.waitForFunction(()=>fixture.metrics().frames>=90);
      const metric=await page.evaluate(()=>fixture.metrics());
      report.assets.push({id,loadState:requests.length===before?'already-cached':'first-selected-load',measuredSelectionMs:firstLoadMs,cachedReadyMs:cachedMs,cachedReadyDisplay:cachedMs===0?'below timer resolution':cachedMs+'ms',requests:requests.slice(before),metrics:metric});
      await snapshot(page,path.join(OUTPUT,'arena-'+id+'.png'));
    }
    await page.evaluate(()=>{fixturePressure={phase:'warning',startsAt:Date.now()+5000};fixtureWarning={shapes:[{shape:'cone',origin:{x:768,y:480},angle:Math.PI/2,range:280,spread:1.5},{shape:'ring',center:{x:1080,y:600},radius:160,innerRadius:80}],remaining:.45,total:1};});
    await snapshot(page,path.join(OUTPUT,'arena-telegraphs.png'));
    report.voyage=[];
    for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
      await page.setViewportSize(viewport);await page.evaluate(()=>fixture.voyage(false));
      const before=await page.locator('.voyage-destination-loot').boundingBox();
      await page.evaluate(()=>fixture.voyage(true));
      const after=await page.locator('.voyage-destination-loot').boundingBox();
      assert.equal(await page.locator('[aria-label="Drops possíveis"] li').count(),3,'The Poneglyph shares the Akuma fragment row');
      console.log('Voyage height',viewport.width,JSON.stringify({before,after}));
      await snapshot(page,path.join(OUTPUT,'drop-debug-'+viewport.width+'.png'));
      assert.ok(after.height<=before.height+2,'The new icon does not add a row or enlarge the HUD');
      const icon=page.locator('.chronicles-drop-compact');await icon.hover();
      await page.waitForSelector('#hudContextHelp:not([hidden])');
      const copy=await page.locator('#hudContextHelp').textContent();
      assert.match(copy,/Poneglyph da Aurora/);assert.match(copy,/0,1%/);assert.match(copy,/Benn Beckman/);assert.match(copy,/Nv. 40/);assert.match(copy,/Consumível · Negociável/);
      await snapshot(page,path.join(OUTPUT,viewport.width+'-archipelago-drop.png'));
      report.voyage.push({viewport,before,after});
      await page.evaluate(()=>{MareHudHelp.close();document.getElementById('app').remove();});
    }
    assert.deepEqual(report.errors,[]);assert.deepEqual(failed,[],'All referenced assets load');
    const artRequests=requests.filter(r=>r.path.startsWith('/assets/regional-bosses-hd/'));
    assert.equal(artRequests.length,21,'Each selected guardian loads one JSON and two WebP sheets');
    assert.equal(requests.filter(r=>r.path.startsWith('/assets/regional-guardians-arena/')).length,12);
    report.totalAssetBytes=requests.filter(r=>r.path.startsWith('/assets/')).reduce((sum,r)=>sum+r.bytes,0);
    report.commands=sent;report.passed=true;
    await fs.writeFile(path.join(OUTPUT,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({passed:true,browser:report.browser,viewports:report.viewports.length,guardians:ids.length,totalAssetBytes:report.totalAssetBytes,output:OUTPUT}));
  }catch(error){report.passed=false;report.failure=error.message;await fs.writeFile(path.join(OUTPUT,'report.json'),JSON.stringify(report,null,2)+'\n');throw error;}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
