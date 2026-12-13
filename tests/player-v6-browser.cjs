'use strict';
// Real Chromium, the published entry point and real WebP sources. Only the
// diagnostic hook is injected; no game behavior, network images or paint API is
// substituted. The offline actor is created through the normal creation flow.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const syncFs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const webRoot=path.resolve(process.env.MARE_WEB_ROOT||path.join(root,'dist'));
const output=path.resolve(process.env.MARE_QA_DIR||path.join(root,'artifacts/player-v6-browser'));
const hook=`window.__v6BrowserQA={
  runtime:lobby96,get game(){return game},get world(){return world},
  open:openPanel,close:closePanel,refresh:updateUI,portrait:renderPortrait,
  async sampleWorld(action,direction){
    const c=document.createElement('canvas');c.width=480;c.height=320;
    await lobby96.prepareVisual(game,{action,direction,consumer:'world'});
    const drawn=drawPaperDoll(c.getContext('2d'),240,245,action,direction,.23,1.5,
      action==='death'?1:.34,null,true,false);
    const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let pixels=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i])pixels++;
    return{drawn,pixels,png:c.toDataURL(),pose:lobby96.snapshot().lastPose};
  },
  async sampleV7({classId,action,direction,progress=.4,equipped=true,profile='desktop'}){
    const visual=this.v7Visual??=MarePlayerVisual.create({profile});await visual.ready;
    const weapon={sword:0,brawler:2,gunner:4,rogue:12,cyborg:15,strategist:17,healer:31}[classId];
    const actor={id:'v7-browser-'+classId+'-'+equipped,classId,hp:100,zoanTransformed:false,
      appearance96:{...game.appearance96},equipment:equipped?
        {weapon:{def:weapon},coat:{def:6},legs:{def:21},boots:{def:8},gloves:{def:25}}:{}};
    const options={action,direction,progress,time:progress*1.44,x:320,y:280,scale:1.5,consumer:'shared-lobby'};
    const prepared=await visual.prepareVisual(actor,options);
    const c=document.createElement('canvas');c.width=640;c.height=400;
    const drawn=visual.drawPeer(c.getContext('2d'),actor,options),snapshot=visual.snapshot();
    const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let pixels=0,left=c.width,top=c.height,right=-1,bottom=-1;
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(rgba[(y*c.width+x)*4+3]){
      pixels++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y;
    }
    return{prepared,drawn,pixels,bounds:[left,top,right,bottom],png:c.toDataURL(),
      pose:snapshot.lastPose,runtime:snapshot.runtime.last,errors:snapshot.errors,
      deathDuration:visual.actionDuration(actor,{action:'death'})};
  },
  social(){const c=document.createElement('canvas');c.id='v6SocialProbe';
    c.width=96;c.height=96;document.body.append(c);drawContactPortrait(c,game);return c.id;},
  refreshSocial(){return drawContactPortrait(document.getElementById('v6SocialProbe'),game);}
};\n`;
const mime={'.html':'text/html','.js':'application/javascript','.cjs':'application/javascript','.json':'application/json',
  '.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};

async function serve(){
  if(process.env.MARE_TEST_URL)return{url:process.env.MARE_TEST_URL,close:async()=>{}};
  const server=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    const file=path.resolve(webRoot,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(webRoot+path.sep)){res.writeHead(403);res.end();return;}
    try{const data=await fs.readFile(file);res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(data);}
    catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return{url:'http://127.0.0.1:'+server.address().port+'/?dev=1',close:()=>new Promise(resolve=>server.close(resolve))};
}
async function canvasInfo(page,selector){
  await page.waitForFunction(selector=>{
    const c=document.querySelector(selector);if(!c)return false;
    const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    return p.some((v,i)=>i%4===3&&v>0);
  },selector,{timeout:20000});
  return page.locator(selector).evaluate(c=>{
    const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let pixels=0,left=c.width,top=c.height,right=-1,bottom=-1;
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(p[(y*c.width+x)*4+3]){
      pixels++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y;
    }
    return{width:c.width,height:c.height,pixels,bounds:[left,top,right,bottom],renderer:c.dataset.avatarRenderer||null,png:c.toDataURL()};
  });
}
async function captureCanvas(page,selector,name){
  const info=await canvasInfo(page,selector);
  await fs.writeFile(path.join(output,name+'.png'),Buffer.from(info.png.split(',')[1],'base64'));
  delete info.png;return info;
}

(async()=>{
  await fs.mkdir(output,{recursive:true});
  const host=await serve(),report={status:'running',entry:host.url,webRoot,surfaces:[],scope:{
    ui:'Normal offline creation, HUD, character attributes, inventory and social portraits from the shipped entry point.',
    world:'Production drawPaperDoll consumer with the created actor, sampled on an isolated canvas; terrain and online combat are outside this renderer test.',
    images:'Real shipped WebP/PNG sources; no synthetic image responses.',
    excluded:'VIP account authorization, production server state and full terrain availability.'}};
  let browser,page;
  try{
    const executablePath=process.env.CHROME_PATH||process.env.CHROMIUM_PATH||
      (!syncFs.existsSync(chromium.executablePath())&&syncFs.existsSync('/tmp/chromium')?'/tmp/chromium':undefined);
    browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
    report.browser=browser.version();
    for(const [name,viewport]of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
      const context=await browser.newContext({viewport,deviceScaleFactor:1});
      page=await context.newPage();const errors=[],missing=[],requests=[];
      const surface={name,viewport,errors,missing,requests,worldFrames:[]};report.surfaces.push(surface);
      page.on('pageerror',error=>errors.push(error.message));
      page.on('request',request=>requests.push(new URL(request.url()).pathname));
      page.on('response',response=>{if(response.status()>=400)missing.push({path:new URL(response.url()).pathname,status:response.status()});});
      await page.route('**/game.js*',async route=>{
        const response=await route.fetch(),source=await response.text(),marker='  window.__mareDiagnostics=';
        assert.ok(source.includes(marker),'the production diagnostic hook must be present');
        await route.fulfill({response,body:source.replace(marker,hook+marker)});
      });
      await page.goto(host.url,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.__v6BrowserQA&&window.__mareDiagnostics().lobby96.state==='ready');
      surface.release=await page.evaluate(()=>window.MarePlayerV6Release);
      assert.match(surface.release.revision,/^player-v6-[a-f0-9]+$/);
      assert.equal(surface.release.visualRevision,'v7');
      await page.locator('#characterName').fill('V6 '+name);
      await page.locator('#nextToClass').click();
      await page.locator('#nextToAppearance').click();
      await page.locator('#creation-gender').selectOption('feminino');
      await page.locator('#creation-hairStyle').selectOption('female-wavy');
      await page.locator('#creation-hairColor').selectOption('auburn');
      surface.creation=[];
      const offered=await page.locator('#creation-hairStyle option').evaluateAll(options=>options.map(o=>o.value));
      assert.deepEqual(offered.filter(value=>['female-double-bun','female-curly','female-hime'].includes(value)),[],
        'the three deferred hairstyles cannot appear in the shipped creation catalog');
      for(const hair of ['female-wavy','female-ponytail','female-braid']){
        await page.locator('#creation-hairStyle').selectOption(hair);
        for(const direction of ['south','east','north','west']){
          await page.locator('#appearanceStep [data-appearance-direction="'+direction+'"]').click();
          await page.waitForFunction(([direction,hair])=>__v6BrowserQA.runtime.snapshot().lastPose?.direction===direction&&
            __v6BrowserQA.runtime.snapshot().runtime.last?.selection?.hair===hair&&
            document.getElementById('creationLookState').textContent.startsWith('Prévia atualizada'),[direction,hair]);
          const info=await captureCanvas(page,'#creationLookCanvas',name+'-creation-'+hair+'-'+direction);
          assert.ok(info.pixels>100,'the real customized body must draw');surface.creation.push({hair,direction,...info});
        }
      }
      await page.locator('#creation-hairStyle').selectOption('female-wavy');
      await page.locator('#appearanceStep [data-appearance-direction="south"]').click();
      await page.waitForFunction(()=>__v6BrowserQA.runtime.snapshot().runtime.last?.selection?.hair==='female-wavy'&&
        document.getElementById('creationLookState').textContent.startsWith('Prévia atualizada'));
      surface.creationHorizontalOverflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
      assert.equal(surface.creationHorizontalOverflow,false,'creation must fit the requested viewport');
      await page.screenshot({path:path.join(output,name+'-creation-ui.png'),fullPage:true});
      await page.locator('#createCharacter').click();
      await page.locator('[data-confirm-accept]').click();
      await page.waitForFunction(()=>!!__v6BrowserQA.game);
      await page.evaluate(async()=>{await __v6BrowserQA.runtime.primeWorldVisual(__v6BrowserQA.game,{}).promise;__v6BrowserQA.portrait();});
      surface.saved=await page.evaluate(()=>({classId:__v6BrowserQA.game.classId,appearance:__v6BrowserQA.game.appearance96}));
      assert.equal(surface.saved.appearance.gender,'feminino');assert.equal(surface.saved.appearance.hairStyle,'female-wavy');
      surface.hud=await captureCanvas(page,'#portrait',name+'-hud');
      await page.locator('#characterPosterToggle').click();
      surface.wantedPortrait=await captureCanvas(page,'#wantedPortrait',name+'-wanted');
      await page.locator('#characterPosterToggle').click();
      await page.evaluate(()=>__v6BrowserQA.open('character','status'));
      surface.attributes=await captureCanvas(page,'#characterSprite',name+'-attributes');
      assert.equal(surface.attributes.renderer,'player-v6');
      await page.evaluate(()=>__v6BrowserQA.open('inventory'));
      await page.waitForFunction(()=>document.getElementById('inventorySprite')?.dataset.avatarRenderer==='player-v6');
      surface.inventory=await captureCanvas(page,'#inventorySprite',name+'-inventory');
      assert.equal(surface.inventory.renderer,'player-v6');
      await page.evaluate(()=>{__v6BrowserQA.close();__v6BrowserQA.social();});
      await page.waitForFunction(()=>__v6BrowserQA.refreshSocial());
      surface.social=await captureCanvas(page,'#v6SocialProbe',name+'-social');
      for(const action of ['idle','walk','attack','attack-unarmed','hurt','death','reload','dodge'])for(const direction of ['south','north','east','west']){
        const sample=await page.evaluate(([a,d])=>__v6BrowserQA.sampleWorld(a,d),[action,direction]);
        assert.equal(sample.drawn,true,action+' / '+direction);assert.ok(sample.pixels>100,action+' / '+direction);
        if(action==='death'&&direction==='south')await fs.writeFile(path.join(output,name+'-world-death.png'),Buffer.from(sample.png.split(',')[1],'base64'));
        delete sample.png;surface.worldFrames.push({action,direction,...sample});
      }
      // Exercise the published V7 facade with real sources in both image LODs.
      // Actors here are isolated fixtures: the created character/save is never edited.
      surface.v7Frames=[];
      for(const classId of ['sword','brawler','gunner','rogue','cyborg','strategist','healer']){
        for(const direction of ['south','north','east','west']){
          const skills=[];
          for(const action of ['skill-1','skill-2','dodge']){
            const sample=await page.evaluate(input=>__v6BrowserQA.sampleV7(input),{classId,action,direction,profile:name});
            assert.equal(sample.prepared,true,classId+' '+action+' '+direction+' preparation');
            assert.equal(sample.drawn,true,classId+' '+action+' '+direction+' paint');
            assert.equal(sample.runtime.state,'rendered');
            assert.equal(sample.runtime.action,action==='dodge'?'dodge':'skill');
            assert.equal(sample.runtime.anatomyRevision,'v7');
            assert.equal(sample.runtime.animationId,action==='dodge'?'dodge_'+classId:'skill_'+classId+'_'+(Number(action.slice(-1))-1));
            assert.equal(sample.runtime.direction,direction);assert.ok(sample.pixels>100);
            assert.deepEqual(sample.errors,[]);assert.equal(sample.deathDuration,1.44);
            assert.ok(sample.bounds[0]>0&&sample.bounds[1]>0&&sample.bounds[2]<639&&sample.bounds[3]<399,'V7 frame cannot clip');
            if(action!=='dodge')skills.push(sample.png);
            if(classId==='rogue'&&action!=='dodge')await fs.writeFile(path.join(output,name+'-v7-rogue-'+action+'-'+direction+'.png'),Buffer.from(sample.png.split(',')[1],'base64'));
            delete sample.png;surface.v7Frames.push({classId,action,direction,...sample});
          }
          assert.notEqual(skills[0],skills[1],classId+' must keep distinct skill gestures in '+direction);
        }
      }
      for(const equipped of [false,true])for(const direction of ['south','north','east','west']){
        const stages=[];
        for(const progress of [0,.5,1]){
          const sample=await page.evaluate(input=>__v6BrowserQA.sampleV7(input),{classId:'rogue',action:'death',direction,progress,equipped,profile:name});
          assert.equal(sample.prepared,true);assert.equal(sample.drawn,true);assert.equal(sample.runtime.action,'death');
          assert.equal(sample.runtime.animationId,'death');assert.equal(sample.runtime.durationMs,1440);
          assert.equal(sample.runtime.phase,progress);assert.ok(sample.pixels>100);assert.deepEqual(sample.errors,[]);
          assert.ok(sample.bounds[0]>0&&sample.bounds[1]>0&&sample.bounds[2]<639&&sample.bounds[3]<399,'death must fit the foot-anchored consumer');
          if(progress===1)assert.ok(sample.bounds[2]-sample.bounds[0]>sample.bounds[3]-sample.bounds[1],'the terminal pose must lie down');
          stages.push(sample.png);
          if(direction==='south')await fs.writeFile(path.join(output,name+'-v7-death-'+(equipped?'equipped':'base')+'-'+progress+'.png'),Buffer.from(sample.png.split(',')[1],'base64'));
          delete sample.png;surface.v7Frames.push({classId:'rogue',action:'death',direction,progress,equipped,...sample});
        }
        assert.equal(new Set(stages).size,3,'death must articulate through three visibly different stages');
      }
      surface.diagnostics=await page.evaluate(()=>__mareDiagnostics().lobby96);
      assert.equal(surface.diagnostics.runtime.state,'ready');
      assert.deepEqual(surface.diagnostics.errors,[]);
      assert.deepEqual(errors,[]);
      assert.deepEqual(missing.filter(m=>/\/assets\/player-v6\/|\/player-v6\//.test(m.path)),[],'no V6 source may be missing');
      assert.deepEqual(requests.filter(p=>/\/(?:player-rework-[^/]+\.js|paper-doll-96-lobby\.js|native-head-compat\.js|player-pack\.json)$|\/tools\/(?:paper-doll-96-v3|rework-weapon-layers-hd)\//.test(p)),[],
        'the actual entry point cannot load retired character renderers or atlases');
      delete surface.requests;surface.requestCount=requests.length;
      await context.close();page=null;
    }
    report.status='passed';
    await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
    console.log(JSON.stringify({status:report.status,browser:report.browser,surfaces:report.surfaces.map(s=>({name:s.name,creation:s.creation.length,worldFrames:s.worldFrames.length,v7Frames:s.v7Frames.length,missingUnrelated:s.missing.length})),output}));
  }catch(error){
    report.status='failed';report.error=error.stack;
    if(page){await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});
      report.failureState=await page.evaluate(()=>({body:document.body.innerText.slice(0,2000),diagnostics:window.__mareDiagnostics?.().lobby96})).catch(()=>null);}
    await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));throw error;
  }finally{await browser?.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
