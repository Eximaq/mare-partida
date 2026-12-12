'use strict';
// Uses the real event module, shipped CSS and presentation code. The local
// session provides deterministic room transitions; it never contacts a game.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const styles=[...html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*>/g)].map(m=>m[0]).join('\n');
const pageHtml='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+
 '<script defer src="apps/account-client/game-ui.js"></script><script defer src="hud-context-help.js"></script><script defer src="god-valley-war-ui.js"></script></head><body>'+
 '<button id="modesMenuTrigger">Modos</button><div id="modesQuickMenu"><button id="goodValleyMenu">God Valley</button></div></body></html>';
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.ttf':'font/ttf','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://local.test').pathname;
 if(pathname==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end(pageHtml);return;}
 const file=path.resolve(root,'.'+decodeURIComponent(pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 fs.readFile(file,(error,body)=>{res.writeHead(error?404:200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(error?'Missing fixture asset':body);});
});
const data={available:true,serverNow:'2026-12-09T20:40:00Z',coins:45,registered:false,registration:null,canRegister:true,dailyParticipationLocked:false,
 policy:{maxPerFaction:5,maxParticipants:20,maxCoins:10,fragmentCost:30},
 event:{id:'god-valley:2026-12-09:2',editionId:'god-valley:2026-12-09',status:'registration',roomIndex:2,roomCount:3,
 counts:{pirate:4,marine:5,revolutionary:2,government:5},averages:{},bonus:{},scores:{},globalAverage:null,
 registrationOpensAt:'2026-12-09T20:30:00Z',startsAt:'2026-12-09T21:00:00Z',endsAt:'2026-12-09T21:20:00Z'},
 shop:[{branch:'observation',name:'Fragmento de Haki da Observação',price:30},{branch:'armament',name:'Fragmento de Haki do Armamento',price:30}],arena:null,reward:null};
function sharedPlayers(source){const start=source.indexOf('  function sharedLobbyPlayers('),end=source.indexOf('\n  function drawSharedLobbyPlayer(',start);assert.ok(start>=0&&end>start);return source.slice(start,end);}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const page=await browser.newPage(),errors=[],observations=[],out=process.env.MARE_QA_DIR||'/tmp/kaizoku-hud-qa/god-valley';fs.mkdirSync(out,{recursive:true});
 try{
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://**/*',route=>route.abort());
  await page.addInitScript(fixture=>{
   const subscribers=new Set();window.__gvCommands=[];
   window.MareGameSession={available:true,controlled:true,busy:false,pending:null,
    data:{character:{id:'self'},online:{godValley:fixture,world:{mapId:'lobby'},profile:{factionId:'pirate'},battle:{hp:1000}}},
    subscribe(callback){subscribers.add(callback);return()=>subscribers.delete(callback);},async read(){},
    async command(action,payload){
     __gvCommands.push({action,payload});if(action!=='godValley.execute'||!['register','unregister'].includes(payload.op))throw Error('Unexpected mutation');
     const registered=payload.op==='register';Object.assign(fixture,{registered,canRegister:!registered,registration:registered?{factionId:'pirate',status:'registered'}:null});
     fixture.event.counts.pirate=registered?5:4;for(const notify of subscribers)notify();
    }};
   window.__gvEnter=()=>{fixture.event.status='active';fixture.arena={id:fixture.event.id,mapId:'good-valley',endsAt:fixture.event.endsAt};fixture.registration={status:'active'};
    MareGameSession.data.online.world.mapId='good-valley';for(const notify of subscribers)notify();};
   window.__gvNotify=()=>{for(const notify of subscribers)notify();};
  },data);
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.evaluate(()=>MareGodValleyWarUI.open());await page.evaluate(()=>document.fonts.ready);
  for(const viewport of [{name:'desktop',width:1366,height:900},{name:'mobile',width:390,height:844},{name:'landscape',width:844,height:390}]){
   await page.setViewportSize(viewport);
   await page.getByRole('tab',{name:'Guerra de facções'}).click();
   const dialog=page.locator('#godValleyDialog');
   const dimensions=await dialog.evaluate(el=>({clientHeight:el.clientHeight,scrollHeight:el.scrollHeight,width:el.getBoundingClientRect().width,viewportWidth:innerWidth}));
   assert.ok(dimensions.scrollHeight<=dimensions.clientHeight+1,viewport.name+' main action must fit without scrolling: '+JSON.stringify(dimensions));
   assert.ok(dimensions.width<=dimensions.viewportWidth,viewport.name+' dialog fits horizontally');
   const action=page.locator('[data-god-valley-op="register"]');assert.ok(await action.isEnabled());
   const before=await action.evaluate(el=>getComputedStyle(el).backgroundImage);await action.hover();
   assert.equal(await action.evaluate(el=>getComputedStyle(el).backgroundImage),before,'hover preserves the register surface');
   assert.equal(before,'none');
   assert.ok(await action.evaluate(el=>getComputedStyle(el).borderStyle==='solid'&&getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'));await action.click();
   await page.locator('[data-god-valley-op="unregister"]:enabled').waitFor();
   await page.locator('[data-god-valley-op="unregister"]').click();
   await page.locator('[data-god-valley-op="register"]:enabled').waitFor();
   await page.screenshot({path:path.join(out,viewport.name+'-war.png')});
   await page.locator('[data-hud-help="god-valley-help"]').click();
   const help=page.locator('#hudContextHelp');assert.ok(await help.isVisible());
   assert.match(await help.innerText(),/10 moedas/);assert.equal(await help.locator('dl>div').count(),7);
   await page.evaluate(()=>__gvNotify());assert.ok(await help.isVisible(),'polling preserves contextual help');
   const helpBounds=await help.boundingBox();assert.ok(helpBounds.y>=0&&helpBounds.x>=0,'rules stay in the viewport');
   await help.locator('[data-hud-help-close]').click();assert.ok(await help.isHidden());assert.ok(await action.isEnabled());
   await page.getByRole('tab',{name:'Loja da facção'}).click();
   assert.equal(await page.locator('[data-god-valley-buy]:enabled').count(),2);
   const shopDimensions=await dialog.evaluate(el=>({clientHeight:el.clientHeight,scrollHeight:el.scrollHeight}));
   assert.ok(shopDimensions.scrollHeight<=shopDimensions.clientHeight+1,viewport.name+' shop fits without scrolling: '+JSON.stringify(shopDimensions));
   await page.screenshot({path:path.join(out,viewport.name+'-shop.png')});
   observations.push({viewport,war:dimensions,shop:shopDimensions});
  }
  await page.evaluate(()=>__gvEnter());assert.equal(await page.locator('#godValleyDialog').evaluate(el=>el.open),false,'arena entry dismisses registration');
  assert.ok(await page.locator('#godValleyWarHUD').isVisible());
  await page.locator('[data-god-valley-open]').click();await page.evaluate(()=>__gvNotify());
  assert.equal(await page.locator('#godValleyDialog').evaluate(el=>el.open),true,'a deliberate reopen survives polling');
  assert.equal(await page.evaluate(()=>__gvCommands.length),6,'only registration and cancellation buttons send commands');
  // A comparison is optional so ordinary CI does not depend on a shallow
  // checkout's parent. Local measurements name the exact pre-change commit.
  const baselineRef=process.env.MARE_BASE_REF||null;
  const baseline=baselineRef?sharedPlayers(execFileSync('git',['show',baselineRef+':game.js'],{cwd:root,encoding:'utf8'})):null;
  const current=sharedPlayers(fs.readFileSync(path.join(root,'game.js'),'utf8'));
  const performanceResult=await page.evaluate(({baseline,current})=>{
   const epoch=Date.parse('2026-12-09T21:00:00Z'),frames=1200,UI=MareOnlineGameUI;
   function run(source){
    let clock=100,samples=0,drawn=0;const room='room-20';
    const peers=Array.from({length:20},(_,i)=>({id:'p'+i,connected:true,instanceId:room,classId:i%2?'gunner':'sword',hp:500,maxHp:500,energy:300,maxEnergy:300,attackPoses:[],
     fruitId:'akuma_doru_doru',fruitVisual:{fruitId:'akuma_doru_doru',effects:{shots:[{kind:'doru',started:epoch/1000,until:epoch/1000+30,x:i*20,y:100,samples:[{at:epoch/1000,x:i*20,y:100},{at:epoch/1000+30,x:i*20+400,y:100}]}]}},
     world:{mapId:'good-valley',position:{x:600+i*20,y:700},path:[],speed:100,direction:'right',serverNow:new Date(epoch+clock).toISOString(),motionUntil:new Date(epoch+clock).toISOString()}}));
    const online={battle:{godValleyInstanceId:room},godValley:{arena:{id:room},peers}};
    const scope={ONLINE_GAME:{available:true,data:{character:{id:'p0'},online}},sharedLobbyFrame:null,noSharedPlayers:new Set(),scene:'battlefield',world:{time:0},lastTime:100,performance:{now:()=>clock},mapKey:()=> 'good-valley',
     navigator:()=>({path:(_from,to)=>[to]}),lobby96:{retainPeers(){}},warmCombatImpactArt(){},MareOnlineGameUI:{...UI,createPeerFruitPresentation(...args){const p=UI.createPeerFruitPresentation(...args);return {...p,sample(time){samples++;return p.sample(time);}};}}};
    const read=new Function('scope','with(scope){'+source+';return sharedLobbyPlayers;}')(scope),started=performance.now();
    for(let frame=0;frame<frames;frame++){
     clock=100+frame*1000/60;scope.lastTime=clock;scope.world.time=clock/1000;
     if(frame%15===0)online.godValley={...online.godValley,peers:peers.map(p=>({...p,world:{...p.world,serverNow:new Date(epoch+clock).toISOString()}}))};
     read();read();const visible=read();drawn+=visible.length;
    }
    return {ms:performance.now()-started,samples,peersConsumed:drawn,frames};
   }
   if(baseline)run(baseline);run(current);const before=[],after=[];
   for(let n=0;n<5;n++){if(n%2){after.push(run(current));if(baseline)before.push(run(baseline));}else{if(baseline)before.push(run(baseline));after.push(run(current));}}
   const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
   return {scope:'Chromium CPU timing of the actual shared peer presentation consumer; 20 actors, 19 peers, three consumers per frame, 15-frame snapshots. Not full-game FPS.',before,after,
    beforeMedianMs:before.length?median(before.map(x=>x.ms)):null,afterMedianMs:median(after.map(x=>x.ms))};
  },{baseline,current});
  for(const run of performanceResult.before)assert.equal(run.samples,run.frames*19*3);
  for(const run of performanceResult.after){assert.equal(run.samples,run.frames*19);assert.equal(run.peersConsumed,run.frames*19);}
  await page.addScriptTag({url:'combat-vfx-data.js'});await page.addScriptTag({url:'combat-vfx.js'});
  await page.evaluate(()=>MareCombatVfx.preload(['gunner','mage','disparoPreciso','chamaConcentrada']));
  await page.waitForFunction(()=>['gunner','mage','disparoPreciso','chamaConcentrada'].every(kind=>MareCombatVfx.ready(kind)));
  const projectileResult=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.id='gvProjectileProof';canvas.width=960;canvas.height=540;
   const ctx=canvas.getContext('2d'),actors=new Map(Array.from({length:20},(_,i)=>['p'+i,{id:'p'+i,classId:i%2?'gunner':'strategist',x:80+i%5*180,y:85+Math.floor(i/5)*125}]));
   let shots=0,drawn=0,future=0,expired=0;
   for(let i=1;i<20;i++){
    const actor=actors.get('p'+i),target=actors.get('p'+((i+1)%20)),events=[
     {seq:1,type:'projectile',kind:i%2?'gunner':'mage',id:target.id,x:actor.x,y:actor.y,at:1000,attackSeq:1,source:i%3?'basic':'class',...(i%3?{}:{skillIndex:0})},
     {seq:2,type:'damage',id:target.id,at:1010,attackSeq:1,amount:100}];
    const options={sourceId:actor.id},visible=MareOnlineGameUI.recordedProjectiles(events,actors,1060,options);
    shots+=visible.length;for(const shot of visible)drawn+=Number(MareCombatVfx.drawProjectile(ctx,shot));
    future+=MareOnlineGameUI.recordedProjectiles(events,actors,999,options).length;
    expired+=MareOnlineGameUI.recordedProjectiles(events,actors,5000,options).length;
   }
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let painted=0;
   for(let i=3;i<pixels.length;i+=4)if(pixels[i])painted++;
   document.getElementById('godValleyDialog').close();canvas.style.cssText='position:fixed;inset:0;max-width:100%;max-height:100%;background:#101516;z-index:9999';document.body.append(canvas);
   return {actors:actors.size,shots,drawn,future,expired,painted};
  });
  assert.equal(projectileResult.actors,20);assert.equal(projectileResult.shots,19);assert.equal(projectileResult.drawn,19);
  assert.equal(projectileResult.future,0);assert.equal(projectileResult.expired,0);assert.ok(projectileResult.painted>1000,'approved sprite sheets really paint visible pixels');
  await page.setViewportSize({width:1024,height:600});await page.locator('#gvProjectileProof').screenshot({path:path.join(out,'nineteen-projectiles.png')});
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify({observations,baselineRef,performance:performanceResult,projectiles:projectileResult},null,2)+'\n');
  console.log(JSON.stringify({ui:observations,baselineRef,performance:{beforeMedianMs:performanceResult.beforeMedianMs,afterMedianMs:performanceResult.afterMedianMs,beforeSamples:performanceResult.before[0]?.samples??null,afterSamples:performanceResult.after[0].samples,peersConsumed:performanceResult.after[0].peersConsumed,frames:1200},projectiles:projectileResult},null,2));
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
