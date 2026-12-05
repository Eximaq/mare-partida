'use strict';
const fs=require('node:fs'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const source={main:execFileSync('git',['show',(process.env.MARE_BASE_REF||'origin/main')+':combat-vfx.js'],{encoding:'utf8'}),pr:fs.readFileSync('combat-vfx.js','utf8')};
 const rows=[];
 try{
 for(const [version,js] of Object.entries(source))for(let attempt=0;attempt<4;attempt++){
  const ctxt=await browser.newContext();
  try{
  const page=await ctxt.newPage();
  await page.route('**/vfx-measure',r=>r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><canvas width="320" height="180"></canvas>'}));
  const cdp=await ctxt.newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto(new URL('vfx-measure',process.env.MARE_TEST_URL).href);
  await page.addScriptTag({path:'combat-vfx-data.js'});
  await page.addScriptTag({content:js});
  const result=await page.evaluate(async version=>{
   const fx=MareCombatVfx,data=fx.data;
   const ctx=document.querySelector('canvas').getContext('2d');
   const frames=[],effects=[];
   const next=()=>new Promise(requestAnimationFrame),start=performance.now();
   let previous=await next(),first=null;
   let castAt=null;
   if(version==='pr')fx.preload(['sword','heal','stun','bind','armorDown','armorUp','buff','explosion']);
   for(let index=0;index<100;index++){
    const time=await next();frames.push(time-previous);previous=time;
    if(index===12)castAt=time;
    if(index>=12&&first===null&&fx.draw(ctx,'sword',32,32,0))first=index===12?0:time-castAt;
    if(index>=20&&index%5===0){
     const kind=['sword','punch','mage','dagger','explosion'][((index-20)/5)%5];
     if(version==='pr')fx.preload([kind,'heal','stun','bind','armorDown','armorUp','buff']);
     effects.push({kind,when:time,life:data.effects[kind].duration});
    }
    for(let i=effects.length-1;i>=0;i--){
     const e=effects[i],age=time-e.when;
     if(age>=e.life)effects.splice(i,1);
     else for(let j=0;j<24;j++)fx.draw(ctx,e.kind,64+j*4,64,age);
    }
   }
   while(effects.length){
    const time=await next();for(let i=effects.length-1;i>=0;i--)if(time-effects[i].when>=effects[i].life)effects.splice(i,1);
   }
   const entries=performance.getEntriesByType('resource').filter(r=>r.name.includes('/assets/combat-vfx/'));
   return {first,medianFrame:frames.slice(1).sort((a,b)=>a-b)[50],maxFrame:Math.max(...frames.slice(1)),framesOver34:frames.slice(1).filter(n=>n>34).length,assets:entries.length,overflow:effects.length,duration:performance.now()-start};
  },version);
  await cdp.send('HeapProfiler.collectGarbage');
  const {metrics}=await cdp.send('Performance.getMetrics');
  rows.push({version,...result,heapKiB:Math.round(metrics.find(m=>m.name==='JSHeapUsedSize').value/1024)});
  }finally{await ctxt.close();}
 }
 console.log(JSON.stringify(rows,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
