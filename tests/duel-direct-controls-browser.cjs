'use strict';
// Real DOM, CSS and duel controller. Only the authenticated session boundary is
// supplied by the fixture; the shipped UI owns focus, confirmation and layout.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),output=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-duel-direct-controls');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--disable-dev-shm-usage','--disable-gpu']});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setContent('<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#173036;min-height:100vh"><main style="padding:24px;color:#e4ce96;font:18px Georgia">Coliseu de Dressrosa</main></body></html>');
  await page.addStyleTag({path:path.join(root,'duel.css')});
  await page.evaluate(()=>{
   const self='11111111-1111-4111-8111-111111111111',opponent='22222222-2222-4222-8222-222222222222',room='33333333-3333-4333-8333-333333333333';
   const online={world:{mapId:'dressrosa-colosseum'},battle:{duelInstanceId:room},duel:{available:true,incoming:[],outgoing:[],serverNow:new Date().toISOString(),
    arena:{id:room,selfId:self,opponentId:opponent,mapId:'dressrosa-colosseum',phase:'active',startsAt:new Date(Date.now()-1000).toISOString(),endsAt:new Date(Date.now()+180000).toISOString(),rules:{allowPotions:true,allowAkuma:false}},
    peers:[{id:opponent,name:'Rival dos Mares',hp:100,maxHp:100,connected:true,instanceId:room,world:{mapId:'dressrosa-colosseum',position:{x:700,y:500}}}],result:null}};
   const listeners=new Set();window.sent=[];
   window.MareGameSession={available:true,controlled:true,busy:false,pending:null,data:{character:{id:self},online},
    subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
    async command(action,payload){sent.push({action,payload});return {requestId:'fixture'};}};
   window.updateDuel=change=>{if(change==='finished'){online.battle.duelInstanceId=null;online.duel.arena=null;}else online.duel.arena.phase=change;for(const fn of listeners)fn();};
  });
  await page.addScriptTag({path:path.join(root,'duel-ui.js')});
  await page.locator('#duelHud').waitFor({state:'visible'});
  assert.equal(await page.locator('#duelHud [data-duel-attack]').count(),0,'attacking does not require or advertise an intermediate HUD button');
  assert.equal(await page.locator('#duelHud').getByText('Desistir',{exact:true}).count(),0,'there is no permanent surrender action beside the enemy');
  const exit=page.getByRole('button',{name:'Sair do duelo',exact:true});assert.equal(await exit.count(),1);
  fs.mkdirSync(output,{recursive:true});
  for(const viewport of [{width:1366,height:900},{width:390,height:844},{width:844,height:390}]){
   await page.setViewportSize(viewport);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const box=await page.locator('#duelHud').boundingBox(),button=await exit.boundingBox();
   assert(box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1,'the compact duel bar stays in the viewport');
   assert(box.height<=90,'the bar leaves the arena clear instead of reserving an action card');
   assert(button.width>=40&&button.height>=40,'the discreet exit remains usable by touch');
   await page.screenshot({path:path.join(output,`duel-controls-${viewport.width}x${viewport.height}.png`)});
  }
  await exit.click();await page.getByRole('dialog').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>sent.length),0,'opening exit must not surrender');
  await page.getByRole('button',{name:'Continuar lutando',exact:true}).click();assert.equal(await page.getByRole('dialog').isVisible(),false);
  await exit.click();await page.locator('[data-duel-confirm-leave]').click();
  assert.deepEqual(await page.evaluate(()=>sent),[{action:'duel.execute',payload:{op:'leave'}}]);
  await page.evaluate(()=>updateDuel('countdown'));assert.equal(await page.locator('#duelHud [data-duel-clock=start]').count(),1);
  await page.evaluate(()=>updateDuel('finished'));assert.equal(await page.locator('#duelHud').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--duel-hud-height')),'');
  assert.deepEqual(errors,[]);
  console.log('PASS: compact duel controls, safe exit, countdown and desktop/portrait/landscape layouts.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
