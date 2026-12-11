'use strict';
// Local game in a disposable browser profile. No account, external requests or shared save.
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'), out=process.env.MARE_QA_DIR;
const mime={'.js':'application/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json','.avif':'image/avif'};
const qa="window.__huntHudQA={enter:enterHunt,leave:returnLobby,game:()=>game,update:updateUI,pause:()=>{autoPlay=false;},fruit:on=>{game.equipment.akuma_no_mi=on?newItem(itemDefs.find(d=>d.fruitId==='akuma_mera_mera')):null;syncFruitVfx();session.elapsed=73;session.xp=598;updateUI();},target:()=>{world.target=world.mobs.find(m=>m.alive);updateUI();return !!world.target;}};";
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});try{
 const p=await b.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});p.setDefaultTimeout(15000);
 const errs=[];p.on('pageerror',e=>{errs.push(e.message);console.error(e.message);});
 await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='localhost')return r.abort();
  let name=decodeURIComponent(u.pathname.slice(1))||'index.html',f=path.resolve(root,name);
  if(!f.startsWith(root+path.sep)||!fs.statSync(f,{throwIfNoEntry:false})?.isFile())return r.fulfill({status:404,body:''});
  if(name==='game.js'){const src=fs.readFileSync(process.env.HUD_GAME_FILE||f,'utf8');assert(src.includes('window.__mareDiagnostics='));return r.fulfill({contentType:mime['.js'],body:src.replace('window.__mareDiagnostics=',qa+'window.__mareDiagnostics=')});}
  if(name==='hud-zoom-expedition.css'&&process.env.HUD_CSS_FILE)f=process.env.HUD_CSS_FILE;
  return r.fulfill({contentType:mime[path.extname(f)]||'application/octet-stream',path:f});
 });
 await p.goto('http://localhost/?dev=1',{waitUntil:'domcontentloaded'});
 await p.locator('#characterName').fill('Navegante');await p.locator('#nextToClass').click();await p.locator('#nextToAppearance').click();await p.locator('#createCharacter').click();await p.locator('[data-confirm-accept]').click();
 await p.waitForFunction(()=>window.__huntHudQA?.game());assert(await p.locator('#huntXpTracker').isHidden());
 await p.evaluate(()=>{__huntHudQA.enter();__huntHudQA.pause();});await p.waitForFunction(()=>__huntHudQA.target());
 const records=[];
 for(const [w,h] of [[1366,768],[844,390],[390,844],[320,568]]){
  await p.setViewportSize({width:w,height:h});
  for(const full of [false,true]){
   await p.evaluate(full=>__huntHudQA.fruit(full),full);
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
   const state=await p.evaluate(()=>{const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height}};
    const tracker=document.getElementById('huntXpTracker');
    const s=getComputedStyle(tracker),a=getComputedStyle(document.getElementById('hudActionBlock'));
    const buttons=[...document.querySelectorAll('#hudActionBlock .action-row button')].filter(e=>e.getBoundingClientRect().width).map(e=>e.getBoundingClientRect().top);
    return {inside:tracker.hasAttribute('data-above'),buttonsTop:Math.min(...buttons),visible:s.visibility,alpha:s.opacity,overflow:a.overflow,clip:a.clipPath,bar:rect('hudActionBlock'),xp:rect('huntXpTracker'),target:rect('targetHud'),journey:rect('journeyHud'),progress:tracker.querySelector('#huntXpProgress').style.width,
     fit:tracker.scrollWidth<=tracker.clientWidth+1,passive:getComputedStyle(tracker).pointerEvents==='none'};});
   records.push({w,h,full,...state});console.log(JSON.stringify({w,h,full,...state}));
   if(out){fs.mkdirSync(out,{recursive:true});if(!full&&(w===1366||w===390))await p.screenshot({path:path.join(out,'hunt-'+w+'.png')});}
   if(process.env.HUD_BASELINE)continue;
   const {xp:x,bar:a,target:t}=state;
   assert(t.w===0||t.h===0,'duplicate target visible');assert(x.w>60&&x.w<=(state.inside?245:156)&&x.h>14,'XP dimensions');
   assert(x.x>=0&&x.r<=w+.5&&x.y>=0&&x.b<=h+.5,'outside viewport');
   assert(x.x>=a.r+2||(state.inside&&x.y>=a.y&&x.b<=state.buttonsTop-2),'covers skills');if(w===1366)assert(x.x>=a.r+2&&Math.abs(x.b-a.b)<8,'desktop dock');
   assert(state.visible==='visible'&&state.alpha==='1'&&state.overflow==='visible','readout clipped or invisible');
   assert(state.fit&&state.passive&&state.progress,'contents and progress');
  }
 }
 await p.evaluate(()=>__huntHudQA.leave());await p.waitForFunction(()=>document.getElementById('huntXpTracker').hidden);
 assert.deepEqual(errs,[]);if(out)fs.writeFileSync(path.join(out,'geometry.json'),JSON.stringify(records,null,2));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
