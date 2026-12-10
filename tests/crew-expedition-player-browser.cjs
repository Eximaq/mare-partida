'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),root=path.resolve(__dirname,'..');
(async()=>{
 const files=['luffy-animation.js','visual-completo-luffy.js','visual-completo-renderer.js','crew-expedition-map.js','assets/monsters/sea-king/neck-rig.js','crew-expedition-renderer.js'];
 const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#102632;color:#eadcc0;font-family:Arial,sans-serif;display:grid;place-items:center;min-height:100dvh}main{width:min(900px,100vw);border:1px solid #847049;border-radius:9px;overflow:hidden}h1{font:700 22px Georgia,serif;margin:0;padding:14px 20px;background:#1c292c}canvas{display:block;width:100%;height:auto;aspect-ratio:4/3;image-rendering:pixelated}</style></head><body><main><h1>Rei dos Mares</h1><canvas id="arena" width="768" height="576"></canvas></main>'+files.map(file=>'<script src="/'+file+'"></script>').join('')+'</body></html>';
 const missing=[],errors=[];
 const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://local');if(url.pathname==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){missing.push(url.pathname);res.statusCode=404;res.end();return;}res.setHeader('Content-Type',file.endsWith('.json')?'application/json':file.endsWith('.js')?'text/javascript':file.endsWith('.png')?'image/png':file.endsWith('.webp')?'image/webp':'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const executablePath=process.env.CHROME_PATH||process.env.CHROMIUM_PATH;
 const browser=await chromium.launch({headless:true,args:process.env.CHROME_ARGS?JSON.parse(process.env.CHROME_ARGS):['--no-sandbox'],...(executablePath?{executablePath}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:850}});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon'))errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.evaluate(async()=>{
   window.clock=0;window.player={id:'real-luffy',name:'Luffy',classId:'sword',factionId:'pirate',level:50,equipment:{weapon:{def:0},visual_completo:{def:246}},preferences:{hideHeadgear:false},hero:{x:470,y:350,direction:'left',moving:0},hp:2000,maxHP:2000,energy:500,maxEnergy:500,auto:true,pose:null};
   await MareCrewExpeditionRenderer.preload(player);
   window.renderer=MareCrewExpeditionRenderer.create({canvas:document.querySelector('canvas'),now:()=>clock,requestFrame:()=>1,cancelFrame:()=>{}});
   window.scene={status:'active',elapsedMs:1000,serverNow:100000,remainingMs:89000,player,boss:{anchor:MareCrewExpeditionMap.layout.bossAnchor,hitPoint:MareCrewExpeditionMap.layout.hitPoint,immortal:true,attack:null},events:[]};
   renderer.update(scene);await renderer.prepare(player);
  });
  const output=path.join(root,'tmp/crew-expedition-arena');fs.mkdirSync(output,{recursive:true});
  const cases=[['idle','idle_sword_sabre'],['walk','walk_sword_sabre'],['attack','attack_sword_sabre'],['skill0','special_sword_tide'],['skill1','special_sword_horizon']];
  for(const [action,want] of cases){
   const state=await page.evaluate(action=>{clock+=250;player.hero.moving=action==='walk'?1:0;player.pose=action==='idle'||action==='walk'?null:{startedAt:100000,duration:1,progress:.4,direction:'left',...(action.startsWith('skill')?{skillIndex:Number(action.slice(-1))}:{})};scene={...scene,elapsedMs:1000+clock,player:{...player,hero:{...player.hero}}};renderer.update(scene);renderer.draw();return MareVisualCompletoRenderer.snapshot();},action);
   assert.equal(state.last?.skinId,'visual_completo_luffy');assert.equal(state.last?.action,want);assert.equal(state.last?.loadout,'sword_sabre');assert.equal(state.last?.consumer,'shared-lobby');assert.equal(state.error,null);
   await page.screenshot({path:path.join(output,'luffy-'+action+'.png')});
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>renderer.draw());await page.screenshot({path:path.join(output,'luffy-mobile.png')});
  await page.evaluate(()=>renderer.dispose());
  assert.deepEqual(missing.filter(file=>file!=='/favicon.ico'),[]);assert.deepEqual(errors,[]);
  console.log('Luffy real: repouso, caminhada, ataque, duas habilidades e celular com arma/skin preservados, sem assets ausentes.');
 }finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
