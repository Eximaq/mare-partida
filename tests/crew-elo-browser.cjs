'use strict';

// Component browser test: actual crew controller/renderers/styles/assets, with
// fixture responses. Server accounting and authorization have separate tests.
// NODE_PATH=<isolated playwright node_modules> node tests/crew-elo-browser.cjs
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const repo=path.resolve(__dirname,'..');
const output=path.resolve(process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-crew-elo'));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};

(async()=>{
  await fs.mkdir(output,{recursive:true});
  const reports=[],errors=[],requests=[];
  let browser,server,page;
  const save=async(status,error)=>fs.writeFile(path.join(output,'report.json'),JSON.stringify({status,kind:'component-browser',surfaces:reports,errors,requests,...(error?{failure:error.stack||String(error)}:{})},null,2)+'\n');
  try{
    const {chromium}=require('playwright');
    server=createServer(async(req,res)=>{
      try{
        const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
        const file=path.resolve(repo,'.'+pathname),relative=path.relative(repo,file);
        if(relative.startsWith('..'+path.sep)||path.isAbsolute(relative)||!relative)throw Error('outside fixture');
        const data=await fs.readFile(file);
        res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});
        res.end(data);
      }catch{res.writeHead(404);res.end('Not found');}
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
    async function openPage(options){
      const context=await browser.newContext(options),p=await context.newPage();
      page=p;
      p.setDefaultTimeout(15000);
      p.on('pageerror',error=>errors.push(error.message));
      p.on('response',response=>{if(response.status()>=400)requests.push({url:response.url(),status:response.status()});});
      p.on('requestfailed',request=>requests.push({url:request.url(),error:request.failure()?.errorText}));
      await context.route('**/*',route=>{
        const url=route.request().url();
        if(!url.startsWith(origin+'/')&&!url.startsWith('data:')){
          requests.push({url,error:'unexpected external request'});return route.abort();
        }
        return route.continue();
      });
      await p.goto(origin+'/tests/fixtures/crew-elo-preview.html');
      await p.waitForFunction(()=>document.querySelector('.crew-elo-points')?.textContent==='4.250 pontos');
      return p;
    }
    async function imagesLoaded(){
      await page.waitForFunction(()=>{
        const imgs=[...document.querySelectorAll('.crew-elo img')];
        return imgs.length>0&&imgs.every(img=>img.complete&&img.naturalWidth>0);
      });
    }
    async function capture(name){await imagesLoaded();await page.screenshot({path:path.join(output,name+'.png'),fullPage:true});}
    async function fits(name){
      const size=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,panel:document.getElementById('dialogBody').scrollWidth,panelViewport:document.getElementById('dialogBody').clientWidth}));
      assert(size.width<=size.viewport,name+' page overflow: '+JSON.stringify(size));
      assert(size.panel<=size.panelViewport+1,name+' panel overflow: '+JSON.stringify(size));
      return size;
    }
    async function show(label,touch=false){const button=page.getByRole('button',{name:label,exact:true});if(touch)await button.tap();else await button.click();}
    const expected=['lenda','mestre','diamante','platina','ouro','prata','bronze'];

    page=await openPage({viewport:{width:1366,height:900}});
    assert.match(await page.locator('.crew-banner').innerText(),/Ouro/);
    await page.locator('[data-crew-elo-toggle]').focus();
    await page.keyboard.press('Enter');
    assert(await page.locator('[data-crew-elo-details]').evaluate(node=>node.open),'keyboard expands elo detail');
    await page.evaluate(()=>crewEloQA.bump());
    assert(await page.locator('[data-crew-elo-details]').evaluate(node=>node.open),'refresh retains expanded detail');
    assert(await page.locator('[data-crew-elo-toggle]').evaluate(node=>node===document.activeElement),'refresh preserves keyboard focus');
    assert.equal(await page.locator('.crew-elo-points').textContent(),'4.300 pontos');
    assert.match(await page.locator('[data-crew-elo-details]').innerText(),/Faltam 1\.700 pontos para Platina/);
    reports.push({view:'HUD desktop',...await fits('HUD desktop'),keyboard:true,focusPreserved:true});
    await capture('hud-desktop');

    await show('Hierarquia dos Mares');
    assert.equal(await page.locator('.crew-rank-list .crew-row').count(),7);
    assert.deepEqual(await page.locator('.crew-rank-list .crew-elo').evaluateAll(nodes=>nodes.map(node=>node.dataset.elo)),expected,'ranking retains the server order and all seven elos');
    reports.push({view:'Existing ranking desktop',rows:7,...await fits('ranking desktop')});
    await capture('ranking-desktop');
    await show('Lista de tripulações');
    await page.waitForFunction(()=>document.querySelectorAll('.crew-directory-card').length===7);
    assert.equal(await page.locator('.crew-directory-card .crew-elo').count(),7);
    reports.push({view:'Directory desktop',cards:7,...await fits('directory desktop')});
    await capture('listing-desktop');

    page=await openPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    assert(await page.evaluate(()=>matchMedia('(pointer: coarse)').matches),'mobile uses a real touch context');
    await page.locator('[data-crew-elo-toggle]').tap();
    assert(await page.locator('[data-crew-elo-details]').evaluate(node=>node.open),'tap expands detail');
    const touchTarget=await page.locator('[data-crew-elo-toggle]').boundingBox();
    assert(touchTarget.height>=44,'elo detail has a 44px touch target');
    reports.push({view:'HUD mobile',...await fits('HUD mobile'),touchTarget:touchTarget.height});
    await capture('hud-mobile');
    await show('Hierarquia dos Mares',true);
    assert.deepEqual(await page.locator('.crew-rank-list .crew-elo').evaluateAll(nodes=>nodes.map(node=>node.dataset.elo)),expected);
    reports.push({view:'Ranking mobile',rows:7,...await fits('ranking mobile')});
    await capture('ranking-mobile');
    await show('Lista de tripulações',true);
    await page.waitForFunction(()=>document.querySelectorAll('.crew-directory-card').length===7);
    reports.push({view:'Directory mobile',cards:7,...await fits('directory mobile')});
    await capture('listing-mobile');
    await page.locator('.crew-directory-card').first().getByRole('button',{name:'Candidatar-se',exact:true}).tap();
    await page.waitForFunction(()=>crewEloQA.commands.length===1);
    assert.deepEqual(await page.evaluate(()=>crewEloQA.commands),[{action:'crew.apply',payload:{crewId:'crew-6'}}],'elo presentation retains the existing recruitment action');
    await show('HUD da tripulação',true);
    await page.getByRole('button',{name:'Missões coletivas',exact:true}).tap();
    const mission=page.locator('[data-crew-mission-detail="mission-1"]');
    assert.match(await mission.innerText(),/até 150 pontos de elo ao concluir/i);
    await page.evaluate(()=>crewEloQA.completeMission());
    await page.getByRole('button',{name:'Concluídas',exact:true}).tap();
    assert.match(await mission.innerText(),/0 pontos de elo creditados/);
    assert.doesNotMatch(await mission.innerText(),/150 pontos de elo/);
    reports.push({view:'Mission reward',preview:150,awarded:0});
    await page.evaluate(()=>crewEloQA.legend());
    const highest=await page.locator('.crew-banner').innerText();
    assert.match(highest,/30\.125 pontos/);assert.match(highest,/Elo máximo/);
    assert.equal(await page.locator('[data-crew-elo-details]').count(),0,'maximum elo has no imaginary next tier');
    reports.push({view:'Highest elo',...await fits('maximum elo'),points:30125});
    await capture('legend-mobile');
    assert.deepEqual(errors,[],'no browser exceptions');
    assert.deepEqual(requests,[],'no missing assets or external service requests');
    await save('passed');
    console.log('PASS crew elo components: existing HUD/ranking/directory, seven badges, desktop/touch, keyboard, refresh, missions and maximum tier. Fixture transport; no production service calls.');
  }catch(error){
    if(page)await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});
    await save('failed',error);
    throw error;
  }finally{
    await browser?.close();
    if(server?.listening)await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
