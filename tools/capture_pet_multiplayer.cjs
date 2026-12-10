'use strict';
// Replay the two authenticated PostgreSQL snapshots through the shipped page.
// This validates presentation, not latency or a live browser-to-production session.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),input=process.argv[2],out=process.argv[3];
if(!input||!out)throw Error('Usage: node tools/capture_pet_multiplayer.cjs <online-snapshots.json> <output-dir>');
const snapshots=JSON.parse(fs.readFileSync(input,'utf8'));
const forge=require('../forge-system.js'),catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const war=require('../kingdom-war.js'),missing=new Set();
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 // Match tools/dev-gateway.mts: the connected shell has its own /online
 // mount and stylesheet. Omitting the CSS distorts existing promotional UI.
 const relative=pathname==='/'||pathname==='/game'?'/index.html':pathname.startsWith('/online/')?'/apps/account-client/'+pathname.slice('/online/'.length):pathname;
 const file=path.resolve(root,'.'+relative);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){missing.add(pathname.slice(1));res.writeHead(404).end();return;}
 res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');
 if(file.endsWith('index.html')){
  const html=fs.readFileSync(file,'utf8'),boot='<script defer src="/online/game-session.js"></script><script defer src="/online/game-ui.js"></script><link rel="stylesheet" href="/online/game.css">';
  res.end(html.includes('<head>')?html.replace('<head>','<head>'+boot):boot+html);
 }
 else fs.createReadStream(file).pipe(res);
});
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']}),result=[];
 try{
  for(const [key,label] of [['observerA','A · Gonbe'],['observerB','B · Komachiyo']]){
   const wire=structuredClone(snapshots[key]);delete wire.sync;
   const now=new Date().toISOString();wire.world.serverNow=now;wire.world.motionUntil=now;wire.world.path=[];
   for(const peer of wire.lobby.players){peer.world.serverNow=now;peer.world.motionUntil=now;peer.world.path=[];peer.equipment.visual_completo={def:251};}
   // Cosmetic fixture only: use an approved Coby skin already present in the
   // repository; pet identity, ownership, position and stats remain server data.
   wire.originalInventory.equipment.visual_completo=forge.normalizeItem({def:251,id:'qa-coby',level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
   const character={id:wire.state.characterId,name:'Mascote',classId:'sword',factionId:'pirate'};
   const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());
   await page.route('**/v1/**',async route=>{
    const url=new URL(route.request().url());let body;
    if(url.pathname==='/v1/me')body={character};
    else if(url.pathname==='/v1/auth/csrf')body={csrfToken:'qa-read-only'};
    else if(url.pathname.endsWith('/online-state'))body=wire;
    else if(url.pathname.endsWith('/kingdom-war'))body=war.project(null,Date.now());
    else if(url.pathname.endsWith('/crew'))body=url.searchParams.get('view')==='identity'?{identity:null}:{crew:{group:null},profession:null};
    else if(url.pathname.endsWith('/control')||url.pathname.endsWith('/renew'))body={epoch:1,token:'q'.repeat(43)};
    else return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'qa_read_only'})});
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
   });
   await page.goto('http://127.0.0.1:'+server.address().port+'/game');
   await page.waitForFunction(()=>window.MareGameSession?.controlled&&window.__mareDiagnostics?.().pets.owners===2,null,{timeout:45000});
   await page.locator('#gameLoading').waitFor({state:'hidden',timeout:45000});
   if(await page.locator('#kaizokuGuide').isVisible())await page.locator('[data-kaizoku-guide=skip]').click();
   if(await page.locator('#panelOverlay:not(.hidden)').isVisible())await page.locator('#closePanel').click();
   await page.evaluate(label=>{
    const caption=document.createElement('aside');caption.textContent='Observador '+label+' · reprodução de estados autenticados locais';
    caption.style.cssText='position:fixed;z-index:9999;top:12px;left:50%;transform:translateX(-50%);padding:8px 14px;background:#111e;border:1px solid #b79c55;color:#f2e8cc;font:14px sans-serif;pointer-events:none';
    document.body.append(caption);
   },label);
   await page.waitForFunction(()=>window.__mareDiagnostics?.().pets.drawn===2,null,{timeout:15000});
   const presentation=await page.evaluate(()=>{
    const describe=element=>{
     const bounds=element.getBoundingClientRect(),style=getComputedStyle(element);
     return {tag:element.tagName,id:element.id,className:element.className,
      rect:{x:bounds.x,y:bounds.y,width:bounds.width,height:bounds.height},display:style.display,visibility:style.visibility,zIndex:style.zIndex,
      ...(element instanceof HTMLImageElement?{src:element.getAttribute('src'),complete:element.complete,naturalWidth:element.naturalWidth}:{}),
      parent:element.parentElement?.id||element.parentElement?.className||element.parentElement?.tagName};
    };
    return {center:document.elementsFromPoint(innerWidth/2,innerHeight/2).slice(0,8).map(describe),
     visibleBrokenImages:[...document.images].filter(image=>{
      const bounds=image.getBoundingClientRect(),style=getComputedStyle(image);
      return bounds.width>0&&bounds.height>0&&bounds.right>0&&bounds.bottom>0&&bounds.x<innerWidth&&bounds.y<innerHeight&&
       style.display!=='none'&&style.visibility!=='hidden'&&image.complete&&!image.naturalWidth;
     }).map(describe),openDialogs:[...document.querySelectorAll('dialog[open]')].map(describe)};
   });
   fs.writeFileSync(path.join(out,key+'-presentation-diagnostics.json'),JSON.stringify(presentation,null,2));
   assert.deepEqual(presentation.visibleBrokenImages,[],'The captured world must not be covered by broken interface images');
   assert.equal(await page.locator('link[href="/online/game.css"]').evaluate(link=>Boolean(link.sheet)),true,'Use the connected shell stylesheet from the production gateway');
   await page.screenshot({path:path.join(out,key+'-jogo.png')});
   const diagnostics=await page.evaluate(()=>window.__mareDiagnostics().pets);
   assert.deepEqual(errors,[]);result.push({observer:key,equipped:wire.pets.equippedId,peerPets:wire.lobby.players.map(p=>p.equippedPetId),diagnostics,errors});
   await context.close();
  }
  fs.writeFileSync(path.join(out,'full-game-replay.json'),JSON.stringify({source:snapshots.source,method:'Shipped page with recorded authenticated local snapshots; two separate browser contexts; no live production or network latency claim',cosmeticFixture:'Approved Coby skin (catalog 251); no pet identity/stat changes',results:result,missingOptionalAssets:[...missing]},null,2));
  console.log('PASS: both shipped-page observers draw their own pet and the other player’s pet.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
