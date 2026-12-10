'use strict';
// Visual check of the shipped Canvas nameplate component, not a production
// gameplay session. Input/authority is covered by the client and engine tests.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const output=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-pvp-target');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--disable-dev-shm-usage','--disable-gpu']});
 try{
  const page=await browser.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  await page.setContent('<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#08151c;color:#f6e9ce;font:16px Segoe UI,system-ui,sans-serif;padding:24px}main{max-width:920px;margin:auto}h1{font-size:26px;margin:0 0 10px}p{line-height:1.5;color:#c3d3d8}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px}article{min-width:0;background:#102b32;border:1px solid #314c50;border-radius:10px;padding:14px}h2{font-size:18px;color:#e3c591;margin:0}canvas{display:block;width:100%;height:290px}small{color:#aabfc3}@media(max-width:500px){body{padding:16px}h1{font-size:23px}}</style><main><h1>Alvo fixo no PvP</h1><p>Uma mira vermelha identifica o jogador selecionado acima do nome e do título.</p><section><article><h2>Sem seleção</h2><canvas id="before"></canvas><small>Nome, título, nível e recursos atuais.</small></article><article><h2>Alvo selecionado</h2><canvas id="after"></canvas><small>O indicador permanece durante a movimentação.</small></article></section></main></html>');
  await page.addScriptTag({path:path.resolve(__dirname,'../map-player-hud.js')});
  fs.mkdirSync(output,{recursive:true});
  for(const viewport of [{width:1366,height:900},{width:390,height:844}]){
   await page.setViewportSize(viewport);
   const result=await page.evaluate(()=>{
    const counts=[];
    for(const id of ['before','after']){
     const canvas=document.getElementById(id),width=Math.round(canvas.getBoundingClientRect().width);
     canvas.width=width;canvas.height=290;
     const ctx=canvas.getContext('2d');ctx.fillStyle='#102b32';ctx.fillRect(0,0,width,290);
     const x=width/2;
     // Neutral position reference: no substitute or regenerated game sprite.
     ctx.fillStyle='#1f4249';ctx.beginPath();ctx.ellipse(x,250,35,10,0,0,Math.PI*2);ctx.fill();
     ctx.fillStyle='#355b61';ctx.fillRect(x-11,195,22,48);ctx.fillRect(x-14,176,28,25);
     MareMapPlayerHud.beginFrame(ctx);
     MareMapPlayerHud.draw(ctx,x,140,'Rival dos Mares',{hp:750,maxHP:1000,energy:360,maxEnergy:500},
      {level:80,title:'Almirante',titleColor:'#83d7f0',targeted:id==='after'});
     MareMapPlayerHud.flush(ctx);
     const pixels=ctx.getImageData(Math.round(x)-15,70,30,25).data;let red=0;
     for(let i=0;i<pixels.length;i+=4)if(pixels[i]>180&&pixels[i]>pixels[i+1]*1.5&&pixels[i]>pixels[i+2]*1.25)red++;
     counts.push(red);
    }
    return {counts,overflow:document.documentElement.scrollWidth>innerWidth};
   });
   assert.equal(result.overflow,false);assert.equal(result.counts[0],0);assert(result.counts[1]>40);
   await page.screenshot({path:path.join(output,`pvp-target-${viewport.width}x${viewport.height}.png`),fullPage:true});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[],'the marker requires no network resource');
  console.log('PASS: PvP target reticle in real Chromium at 1366×900 and 390×844, no external resources or page errors.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
