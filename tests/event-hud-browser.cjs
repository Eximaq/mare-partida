const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {createServer}=require('node:http'),{createRequire}=require('node:module');
const repo=path.resolve(__dirname,'..'),requireRepo=createRequire(path.join(repo,'package.json'));
const output=path.resolve(process.env.MARE_QA_DIR||'/tmp/kaizoku-event-hud-evidence');
const {chromium}=requireRepo('playwright');
const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+['ui-tokens.css','weekly-boss-ui.css','hud-event-theme.css','hud-heading-theme.css','hud-context-help.css'].map(p=>'<link rel="stylesheet" href="/'+p+'">').join('')+'<style>body{margin:0;background:#14222b;color:#eee;font:16px sans-serif}</style><button id="modesMenuTrigger">Modos</button><nav id="modesQuickMenu"><button id="weeklyBossMenu">Boss</button><button id="swordEventMenu">Sete Lâminas</button></nav>'+['sword-compendium.js','hud-context-help.js','weekly-boss-ui.js'].map(p=>'<script src="/'+p+'"></script>').join('')+'</html>';
const types={'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'};
(async()=>{
 const server=createServer(async(req,res)=>{try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p==='/'){res.setHeader('content-type','text/html');res.end(html);return;}const target=path.join(repo,p);const file=await fs.readFile(target);res.setHeader('content-type',types[path.extname(target)]||'application/octet-stream');res.end(file);}catch{res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
 const p=await browser.newPage();const errors=[],missing=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()===404&&!r.url().endsWith('favicon.ico'))missing.push(r.url());});
 try{
  await p.addInitScript(()=>{const now=new Date(),ends=new Date(+now+600000).toISOString(),start=new Date(+now-60000).toISOString();const event={id:'week-fixture',bossId:'akainu',mode:'official',mapId:'marineford',status:'active',openedAt:start,endsAt:ends,minLevel:50,members:20,boss:{name:'Akainu',hp:1000,maxHp:1000}};
  window.MareGameSession={available:true,controlled:true,busy:false,pending:null,read:async()=>{},subscribe:fn=>{window.__eventRefresh=fn;return ()=>{};},data:{online:{world:{mapId:'lobby'},battle:{hp:1000},state:{level:120},weeklyBoss:{serverNow:now.toISOString(),current:null,events:[event],schedule:{entries:[{bossId:'akainu',weekday:0,hour:21,configured:true,nextStartsAt:new Date(+now+86400000).toISOString()},{bossId:'aokiji',weekday:2,hour:21,configured:true,nextStartsAt:new Date(+now+172800000).toISOString()},{bossId:'kizaru',weekday:4,hour:21,configured:true,nextStartsAt:new Date(+now+259200000).toISOString()}]},lootRules:{rankBChance:.01,hakiChance:.01,armamentShare:.5},daily:{boss:'daily-ryuma-alive',status:'open',opensAt:start,endsAt:ends,minLevel:1,members:20}}}}};});
  await p.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
  await fs.mkdir(output,{recursive:true});
  for(const [width,height] of [[1366,768],[390,844],[844,390]]){
   await p.setViewportSize({width,height});
   for(const mode of ['weekly','sword']){
    await p.locator(mode==='weekly'?'#weeklyBossMenu':'#swordEventMenu').click();const d=p.locator(mode==='weekly'?'#weeklyBossDialog':'#swordEventDialog');
    await d.locator('.event-hero img').waitFor();assert.equal(await p.locator('#hudContextHelp:not([hidden])').count(),0,'help should wait for a deliberate interaction');await p.evaluate(()=>document.fonts.ready);
    const box=await d.boundingBox(),dimensions=await d.evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth,height:el.clientHeight,total:el.scrollHeight}));
    assert(dimensions.scroll<=dimensions.client+1,mode+' horizontal overflow');
    assert(dimensions.total<=dimensions.height+1,mode+' should fit the event controls without scrolling');
    await d.screenshot({path:path.join(output,mode+'-'+width+'.png')});
    await d.locator('.hud-help-trigger').click();await p.locator('#hudContextHelp').waitFor({state:'visible'});assert.match(await p.locator('#hudContextHelp').innerText(),/Correio/);
    await p.keyboard.press('Escape');assert.equal(await d.evaluate(el=>el.open),true);await d.locator('.event-close').click();
    console.log(JSON.stringify({mode,width,height,box,dimensions}));
   }
  }
  console.log(JSON.stringify({errors,missing}));assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
