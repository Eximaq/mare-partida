'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createServer}=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
const selectors=['#hudProfileBlock','#mainMenu','#hudActionBlock','#floatingChat','#chatCornerToggle','#panelOverlay > .dialog','.confirmation-card','#gameTooltip','dialog.event-dialog'];
async function main(){
 const server=createServer(async(req,res)=>{
  try{
   const pathname=new URL(req.url,'http://localhost').pathname;
   const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
   if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
   let content=await fs.readFile(file);
   if(pathname==='/')content=content.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace('</body>','<script src="ui-system.js"></script><script src="player-hub.js"></script><script src="game-tooltips.js"></script></body>');
   res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(content);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
 try{
  for(const viewport of [{width:1366,height:768},{width:390,height:844},{width:844,height:390},{width:1440,height:1000}]){
   const page=await browser.newPage({viewport,reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route(/\.(png|webp|svg|woff2?|ttf)(\?|$)/,route=>route.abort());
   await page.addInitScript(()=>localStorage.setItem('mare-partida-player-ui-v1',JSON.stringify({hudScale:50})));
   await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'load'});
   await page.evaluate(()=>{
    document.querySelector('#gameLoading').hidden=true;document.querySelector('#startOverlay').classList.add('hidden');
    const app=document.querySelector('#app');app.inert=false;app.removeAttribute('aria-busy');
    for(const id of ['mainMenu','hudActionBlock'])app.append(document.getElementById(id));
    const chat=document.createElement('section');chat.id='floatingChat';chat.className='floating-chat hud-open';chat.innerHTML='<header class="floating-title">Canal</header><p>Uma mensagem de teste.</p>';app.append(chat);
    const dialog=document.createElement('dialog');dialog.className='event-dialog';dialog.innerHTML='<button>Evento</button>';dialog.style.width='280px';document.body.append(dialog);dialog.show();
    const confirmation=document.createElement('div');confirmation.className='confirmation-overlay';confirmation.innerHTML=MareUI.confirmation({title:'Confirmar',message:'Operação de teste'});confirmation.hidden=true;document.body.append(confirmation);
    const tooltip=document.createElement('div');tooltip.id='gameTooltip';tooltip.textContent='Comparação do equipamento';tooltip.style.width='240px';document.body.append(tooltip);
    const overlay=document.querySelector('#panelOverlay');overlay.classList.remove('hidden');overlay.classList.add('captain-hd-mode');overlay.dataset.uiPanel='settings';
    const body=document.querySelector('#dialogBody');document.querySelector('#dialogTitle').textContent='Configurações';
    function draw(){body.innerHTML=MarePlayerHub.render('settings',{game:{},online:false});}
    MarePlayerHub.configure({redraw:draw});draw();
    document.querySelector('[data-settings-card=interface]').click();
    MareUI.syncModals();
   });
   const geometry=await dimensions(page);
   for(const selector of selectors)assert.ok(Math.abs(geometry[selector].zoom-.9)<.01,selector+' is fixed at 90%');
   assert.ok(geometry['#panelOverlay > .dialog'].width<viewport.width,'settings fits within the viewport');
   assert.equal(await page.locator('#captainHudScale,[data-hud-scale-reset],#hudVisibilityToggle').count(),0);
   assert.equal(await page.getByRole('checkbox',{name:'Mostrar HUD'}).isChecked(),true);
   assert.equal(await page.locator('#hudSettingsShortcut').isVisible(),false);
   const withoutZoom=await page.evaluate(()=>{
    const html=document.documentElement;
    html.style.setProperty('--mare-hud-scale','1');
    const {width,height}=document.querySelector('#worldCanvas').getBoundingClientRect();
    html.style.removeProperty('--mare-hud-scale');
    return {width,height};
   });
   assert.deepEqual(geometry.canvas,withoutZoom,'HUD size must not change the world canvas');
   const trigger=page.locator('[data-captain-setting=density]').locator('..').locator('.ui-select-trigger');
   await trigger.click();
   const option=page.getByRole('option',{name:'Compacta',exact:true});
   const optionBox=await option.boundingBox();
   assert.ok(optionBox.x>=0&&optionBox.y>=0&&optionBox.x+optionBox.width<=viewport.width+1);
   await option.click();
   assert.equal(await page.locator('html').getAttribute('data-mare-density'),'compact');
   // Revert density before comparing drag distances; keyboard motion is screen pixels.
   await page.locator('[data-captain-setting=density]').locator('..').locator('.ui-select-trigger').click();
   await page.getByRole('option',{name:'Completa',exact:true}).click();
   const header=page.locator('#panelOverlay > .dialog > .dialog-header');
   const origin=await header.boundingBox();
   const dx=viewport.width>950?30:7;
   await page.mouse.move(origin.x+origin.width/2,origin.y+origin.height/2);
   await page.mouse.down();await page.mouse.move(origin.x+origin.width/2+dx,origin.y+origin.height/2+10,{steps:5});await page.mouse.up();
   const moved=await header.boundingBox();
   if(viewport.width>950){
    assert.ok(Math.abs(moved.x-origin.x-dx)<2,'drag follows the pointer at 90%');
   }else{
    const frame=await page.locator('#panelOverlay > .dialog').boundingBox();
    assert.ok(frame.x>=0&&frame.x+frame.width<=viewport.width+1,'drag stays within the viewport');
   }
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('mare-partida-player-ui-v1')).hudScale),undefined);
   if(viewport.width===1440){
    for(const [mode,panel] of [['forge-hd-mode','forge'],['contracts-mode','contracts'],['inventory-mode','inventory'],['achievements-hd-mode','achievements']]){
     await page.evaluate(({mode,panel})=>{const overlay=document.querySelector('#panelOverlay');overlay.className='overlay hud-density '+mode;overlay.dataset.uiPanel=panel;},{mode,panel});
     const [actual,base]=await page.locator('#panelOverlay > .dialog').evaluate(node=>{
      const html=document.documentElement,actual=MareUI.hudScaleFor(node);
      html.style.setProperty('--mare-hud-scale','1');const base=MareUI.hudScaleFor(node);
      html.style.removeProperty('--mare-hud-scale');return [actual,base];
     });
     assert.ok(Math.abs(actual-base*.9)<.001,panel+' uses 90% of the existing tall-screen size');
    }
   }
   assert.deepEqual(errors,[]);
   await page.close();
  }
  console.log('HUD scale: desktop/mobile/landscape, fixed 90%, unchanged canvas, legacy preference, density, dropdown and drag passed');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
}
async function dimensions(page){
 return page.evaluate(selectors=>{
  const result={};for(const selector of selectors){const node=document.querySelector(selector),box=node.getBoundingClientRect();let zoom=1;for(let n=node;n;n=n.parentElement)zoom*=Number(getComputedStyle(n).zoom)||1;result[selector]={width:box.width,height:box.height,zoom};}
  const r=document.querySelector('#worldCanvas').getBoundingClientRect();result.canvas={width:r.width,height:r.height};return result;
 },selectors);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
