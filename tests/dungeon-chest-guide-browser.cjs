'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR;
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const checks=[];
 try{
  for(const [name,width,height]of [['desktop',1366,768],['portrait',393,852],['landscape',852,393]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await page.setContent('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Indicador do baú</title><style>body{margin:0;background:#17282e}canvas{display:block;width:100vw;height:100vh}</style><canvas aria-label="Arena da masmorra e direção do baú"></canvas></html>');
   await page.evaluate(()=>{window.MareBossDungeons={catalog:[]};});
   await page.addScriptTag({path:path.join(root,'boss-dungeon-ui.js')});
   const result=await page.evaluate(({width,height})=>{
    const canvas=document.querySelector('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d'),hero={x:width/2,y:height/2};
    const options={mapId:'quest-dungeons',run:{id:'alvida',runId:'a'},record:{phase:'pending',runId:'a'},
     chest:{x:width+900,y:-500,bounds:{x:width+876,y:-540,w:48,h:48}},camera:{x:0,y:0},hero,width,height};
    const frame=change=>{ctx.clearRect(0,0,width,height);return MareBossDungeonUI.drawChestGuide(ctx,{...options,...change});};
    const painted=()=>{const pixels=ctx.getImageData(0,0,width,height).data;let n=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])n++;return n;};
    frame({record:{phase:'running',runId:'a'}});const runningPixels=painted();
    const pointer=frame({}),pendingPixels=painted();
    frame({record:{phase:'claimed',runId:'a'}});const claimedPixels=painted();
    frame({mapId:'lobby'});const exitPixels=painted();
    const near=frame({chest:{x:width/2,y:height/2+70,bounds:{x:width/2-24,y:height/2+30,w:48,h:48}}}),nearPixels=painted();
    frame({});
    return {runningPixels,pendingPixels,claimedPixels,exitPixels,nearPixels,pointer,near};
   },{width,height});
   assert.equal(result.runningPixels,0);assert.equal(result.claimedPixels,0);assert.equal(result.exitPixels,0);
   assert(result.pendingPixels>100);assert(result.nearPixels>100);assert.equal(result.pointer.onScreen,false);
   assert(result.pointer.x>=32&&result.pointer.x<=width-32&&result.pointer.y>=48&&result.pointer.y<=height-48);
   assert.deepEqual(errors,[]);
   if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'dungeon-chest-guide-'+name+'.png')});}
   checks.push({viewport:name,width,height,...result});await page.close();
  }
  console.log(JSON.stringify({checks}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
