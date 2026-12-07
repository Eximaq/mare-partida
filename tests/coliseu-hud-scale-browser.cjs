'use strict';
// A popover in the native dialog keeps its ancestor's HUD zoom. Position it
// beside the real pointer target, using screen coordinates at the UI boundary.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">'+
 ['ui-tokens.css','hud-event-theme.css','coliseu.css','hud-scale.css'].map(file=>'<link rel="stylesheet" href="/'+file+'">').join('')+
 ['ui-system.js','coliseu-rules.js','coliseu-ui.js'].map(file=>'<script defer src="/'+file+'"></script>').join('')+
 '</head><body><button id="modesMenuTrigger">Modos</button><nav id="modesQuickMenu"></nav></body></html>';
(async()=>{
 const server=createServer(async(req,res)=>{
  try{
   const pathname=new URL(req.url,'http://localhost').pathname;
   if(pathname==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
   const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
   res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'application/octet-stream');
   res.end(await fs.readFile(file));
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
   const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{
    window.MareGameSession={available:true,controlled:true,busy:false,pending:null,data:{character:{id:'scale-player'}},subscribe(){return ()=>{};},
     async api(){return {self:{id:'scale-player',name:'Nauta',level:20,power:1000,points:0,wins:0},daily:{limit:10,remaining:10},ranking:[],history:[],rewards:[],pendingRewards:[],activeMatch:null,policy:{}};}};
   });
   await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'load'});
   await page.locator('#coliseuMenu').click();await page.locator('[data-coliseu-tab=ranking]').click();
   for(const scale of [1,.75,.5]){
    await page.evaluate(scale=>document.documentElement.style.setProperty('--mare-hud-scale',String(scale)),scale);
    await page.locator('.coliseu-power-info').focus();
    await page.getByRole('tooltip').waitFor({state:'visible'});
    const box=await page.evaluate(()=>({anchor:document.querySelector('.coliseu-power-info').getBoundingClientRect().toJSON(),help:document.querySelector('#coliseuPowerHelp').getBoundingClientRect().toJSON()}));
    assert.ok(box.help.x>=0&&box.help.right<=viewport.width+1&&box.help.y>=0&&box.help.bottom<=viewport.height+1,'popover stays within the viewport');
    assert.ok(Math.abs(box.help.y-box.anchor.bottom-8)<2||Math.abs(box.anchor.y-box.help.bottom-8)<2,'popover stays next to its trigger at '+scale+': '+JSON.stringify(box));
    assert.ok(box.help.x<=box.anchor.right&&box.help.right>=box.anchor.x,'popover and trigger share a horizontal position');
    await page.keyboard.press('Escape');
    await page.locator('[data-coliseu-tab=ranking]').focus();
   }
   assert.deepEqual(errors,[]);await page.close();
  }
  console.log('Coliseu HUD scale: anchored power popover at100%,75%,50% on desktop and mobile passed.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
