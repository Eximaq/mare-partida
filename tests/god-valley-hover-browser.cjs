'use strict';
// Exercise the real event module and the complete shipped CSS cascade. Only
// the session is a local fixture; registration rules remain in the UI model.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

const data={
  available:true,serverNow:'2026-12-03T20:40:00Z',coins:45,registered:false,registration:null,
  canRegister:true,dailyParticipationLocked:false,
  policy:{maxPerFaction:5,maxParticipants:20,maxCoins:10,fragmentCost:30},
  event:{id:'god-valley:2026-12-03:2',editionId:'god-valley:2026-12-03',status:'registration',roomIndex:2,roomCount:3,
    counts:{pirate:4,marine:5,revolutionary:2,government:5},averages:{},bonus:{},scores:{},globalAverage:null,
    registrationOpensAt:'2026-12-03T20:30:00Z',startsAt:'2026-12-03T21:00:00Z',endsAt:'2026-12-03T21:20:00Z'},
  shop:[],arena:null,reward:null,
};

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const page=await browser.newPage(),errors=[],lostBackgrounds=[],observations=[];
  const out=process.env.MARE_QA_DIR||'tmp/god-valley-hover';fs.mkdirSync(out,{recursive:true});
  try{
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('https://**/*',route=>route.abort());
    await page.route(process.env.MARE_TEST_URL,async route=>{
      const response=await route.fetch(),html=await response.text();
      const styles=[...html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*>/g)].map(match=>match[0]).join('\n');
      assert.ok(styles.includes('god-valley-war-ui.css'));
      await route.fulfill({response,body:'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'+
        '<meta name="viewport" content="width=device-width,initial-scale=1">'+styles+
        '<script defer src="god-valley-war-ui.js"></script></head><body>'+
        '<button id="modesMenuTrigger">Modos</button><div id="modesQuickMenu"><button id="goodValleyMenu">God Valley</button></div>'+
        '</body></html>'});
    });
    await page.addInitScript(fixture=>{
      const subscribers=new Set(),commands=[];
      window.__godValleyCommands=commands;
      window.MareGameSession={
        available:true,controlled:true,busy:false,pending:null,
        data:{online:{godValley:fixture,world:{mapId:'lobby'},profile:{factionId:'pirate'},battle:{hp:1000}}},
        subscribe(callback){subscribers.add(callback);return ()=>subscribers.delete(callback);},
        async read(){},
        async command(action,payload){
          commands.push({action,payload});
          if(action!=='godValley.execute'||!['register','unregister'].includes(payload.op))throw Error('Unexpected event command');
          const registered=payload.op==='register';
          Object.assign(fixture,{registered,canRegister:!registered,registration:registered?{factionId:'pirate',status:'registered'}:null});
          fixture.event.counts.pirate=registered?5:4;
          for(const callback of subscribers)callback();
        },
      };
    },data);
    await page.goto(process.env.MARE_TEST_URL);
    await page.evaluate(()=>MareGodValleyWarUI.open());
    await page.evaluate(()=>document.fonts.ready);
    const appearance=button=>button.evaluate(element=>{
      const style=getComputedStyle(element),rect=element.getBoundingClientRect();
      return {backgroundColor:style.backgroundColor,border:style.borderStyle,backgroundImage:style.backgroundImage,backgroundSize:style.backgroundSize,color:style.color,
        opacity:style.opacity,visibility:style.visibility,hover:element.matches(':hover'),
        target:element.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))};
    });
    for(const viewport of [{name:'desktop',width:1536,height:1024},{name:'mobile',width:390,height:844}]){
      await page.setViewportSize({width:viewport.width,height:viewport.height});
      for(const op of ['register','unregister']){
        const label=op+'-'+viewport.name,button=page.locator('[data-god-valley-op="'+op+'"]');
        await button.scrollIntoViewIfNeeded();await page.mouse.move(0,0);
        assert.ok(await button.isVisible(),label+' is visible before hover');
        assert.ok(await button.isEnabled(),label+' is enabled before hover');
        const before=await appearance(button);
        assert.equal(before.backgroundImage,'none',label+' uses the current glass action surface');
        assert.equal(before.border,'solid');
        assert.notEqual(before.backgroundColor,'rgba(0, 0, 0, 0)');
        await page.screenshot({path:path.join(out,label+'-before.png')});
        await button.hover();const hovered=await appearance(button);
        assert.ok(hovered.hover&&hovered.target,label+' receives the mouse pointer');
        assert.ok(await button.isVisible(),label+' remains visible');
        assert.equal(hovered.opacity,'1',label+' stays opaque');
        assert.equal(hovered.visibility,'visible',label+' stays visible');
        assert.equal(hovered.border,'solid');
        assert.notEqual(hovered.backgroundColor,'rgba(0, 0, 0, 0)');
        assert.notEqual(hovered.color,hovered.backgroundColor,label+' preserves readable text');
        if(hovered.backgroundImage!==before.backgroundImage||hovered.backgroundSize!==before.backgroundSize)lostBackgrounds.push(label);
        observations.push({label,before,hovered});
        await page.screenshot({path:path.join(out,label+'-hover.png')});
        await button.click();
        await page.locator('[data-god-valley-op="'+(op==='register'?'unregister':'register')+'"]:enabled').waitFor();
        assert.equal(await page.evaluate(()=>MareGameSession.data.online.godValley.registered),op==='register',label+' click updates registration');
      }
    }
    assert.deepEqual(await page.evaluate(()=>__godValleyCommands),['register','unregister','register','unregister'].map(op=>({action:'godValley.execute',payload:{op}})));
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'hover-observations.json'),JSON.stringify(observations,null,2)+'\n');
    assert.deepEqual(lostBackgrounds,[],'Hover must preserve the visible gold plate for registration and cancellation');
    console.log('God Valley: register/cancel remain visible and clickable on hover in 1536×1024 and 390×844.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
