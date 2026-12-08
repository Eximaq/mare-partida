'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createServer}=require('node:http');
const {chromium}=require('playwright');
const dist=path.resolve(__dirname,'../dist');
const output=process.env.MARE_QA_DIR||'';
const sizes=[[360,640],[390,844],[640,360],[844,390],[1366,768],[1920,1080]];
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};

async function serve(req,res){
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=path.resolve(dist,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(dist+path.sep))return res.writeHead(403).end();
    const content=await fs.readFile(file);
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
    res.end(content);
  }catch{res.writeHead(404).end();}
}

async function run(){
  if(output)await fs.mkdir(output,{recursive:true});
  const server=createServer(serve);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true});
    const url='http://127.0.0.1:'+server.address().port;
    await exercise(browser,url,true);
    await exercise(browser,url,false);
  }finally{
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
}

async function exercise(browser,url,mobile){
  const viewport=mobile?{width:390,height:844}:{width:1366,height:768};
  const context=await browser.newContext({
    viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',
    ...(output&&mobile?{recordVideo:{dir:output,size:{width:612,height:680}}}:{}),
  });
  try{
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error'&&/bootstrap_failed|operação confirmada/.test(message.text()))console.error(message.text());});
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
    await page.locator('#gameLoading').waitFor({state:'hidden',timeout:120000});
    await page.locator('#characterName').fill('Capitao QA');
    await page.locator('#nextToClass').click();
    await page.locator('#nextToAppearance').click();
    await page.locator('#createCharacter').click();
    await page.locator('[data-confirm-accept]').click();
    const guide=page.locator('#kaizokuGuide');
    const shortcut=page.getByRole('button',{name:'Abrir configurações',exact:true});
    await guide.getByRole('button',{name:'Começar',exact:true}).click();
    await page.locator('[data-island=dawn]').waitFor({state:'visible'});
    await guide.getByRole('button',{name:'Próximo'}).click();
    await page.locator('[data-travel-island=dawn]').waitFor({state:'visible'});
    assert.equal(await shortcut.isVisible(),false);
    assert.equal(await page.locator('#hudVisibilityToggle').count(),0);
    await guide.getByRole('button',{name:'Próximo'}).click();
    await guide.getByRole('button',{name:'Próximo'}).click();
    await page.locator('#inventory-bag').waitFor({state:'visible'});
    await guide.getByRole('button',{name:'Fechar tutorial'}).click();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('mare-partida-player-ui-v1')).tutorialStatus),'dismissed');

    for(const [width,height] of sizes.filter(([width])=>mobile?width<1000:width>1000)){
      await page.setViewportSize({width,height});
      await capture(page,'completa',width,height);
      await setDensity(page,'Compacta');
      await capture(page,'compacta',width,height);
      await setHud(page,false);
      await page.locator('#mainMenu').waitFor({state:'hidden'});
      assert.equal(await page.locator('#worldCanvas').evaluate(node=>getComputedStyle(node).visibility),'visible');
      await capture(page,'minimizada',width,height);
      await setHud(page,true);
      assert.equal(await page.locator('html').getAttribute('data-mare-density'),'compact');
      await setDensity(page,'Completa');
    }

    if(mobile){
      await page.setViewportSize({width:360,height:640});
      const inventorySave=await page.evaluate(()=>{
        const key='mare-partida-save-v1',save=JSON.parse(localStorage.getItem(key));
        const gear=save.inventory[0];
        for(let i=0;i<43;i++)save.inventory.push({...gear,id:'qa-gear-'+i});
        return save;
      });
      // Seed at navigation startup: the live writer saves its current state
      // during beforeunload, which would otherwise replace these extra items.
      await page.addInitScript(save=>localStorage.setItem('mare-partida-save-v1',JSON.stringify(save)),inventorySave);
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('#mainMenu').waitFor({state:'visible',timeout:120000});
      await page.locator('#mainMenu [data-panel=inventory]').tap();
      await page.locator('[data-inv-section=bag]').tap();
      const scrollable='.op-body-grid,.op-bag-panel,.op-grid-wrap';
      const room=()=>page.locator(scrollable).evaluateAll(nodes=>Math.max(...nodes.map(node=>node.scrollHeight-node.clientHeight)));
      const scrollRoom=await room();
      if(scrollRoom<56)await page.setViewportSize({width:640,height:360});
      const item=page.locator('#inventory-bag [data-item]').nth(14);
      const details=page.locator('#inventory-detail');
      await item.scrollIntoViewIfNeeded();
      const box=await item.boundingBox();
      const before=await page.locator(scrollable).evaluateAll(nodes=>nodes.reduce((sum,node)=>sum+node.scrollTop,0));
      const touch=await context.newCDPSession(page);
      const x=box.x+box.width/2,y=box.y+box.height/2;
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      for(let offset=20;offset<=120;offset+=20)
        await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-offset}]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.waitForFunction(({selector,top})=>Array.from(document.querySelectorAll(selector)).reduce((sum,node)=>sum+node.scrollTop,0)>top,{selector:scrollable,top:before});
      await details.waitFor({state:'hidden'});
      await item.tap();
      await details.waitFor({state:'visible'});
      await page.setViewportSize({width:844,height:390});
      await details.waitFor({state:'visible'});
      const equip=details.locator('[data-equip]:enabled').first();
      await equip.tap();
      await details.locator('[data-unequip]').waitFor();
      assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('mare-partida-save-v1')).equipment.boots));
      if(output)await page.screenshot({path:path.join(output,'inventario-paisagem.png')});
      await page.locator('#panelOverlay :is(.op-close,#closePanel):visible').last().click();
      const chat=page.locator('#chatCornerToggle');
      await chat.click();
      await page.locator('#chatInput').fill('Teste do canal');
      await page.locator('#chatForm button[type=submit]').click();
      await page.locator('#gameLog').getByText('Anotação local: Teste do canal').waitFor();
      await page.locator('[data-close-window=chat]').click();
      await setHud(page,false);await setHud(page,true);
      assert.equal(await chat.getAttribute('aria-expanded'),'false');
    }else{
      await page.keyboard.press('i');
      await page.locator('#inventory-bag').waitFor({state:'visible'});
      await page.keyboard.press('Escape');
      await page.locator('#panelOverlay').waitFor({state:'hidden'});
    }
    assert.deepEqual(errors,[]);
  }finally{await context.close();}
}

async function setDensity(page,label){
  await page.locator('#captainMenuTrigger').click();
  await page.locator('[data-captain-section=settings]').click();
  await page.locator('[data-settings-card=interface]').click();
  const native=page.locator('[data-captain-setting=density]');
  const option=await native.locator('option').filter({hasText:label}).getAttribute('value');
  await native.selectOption(option,{force:true});
  await page.locator('#closePanel').click();
}

async function setHud(page,visible){
  const shortcut=page.getByRole('button',{name:'Abrir configurações',exact:true});
  if(visible){
   await shortcut.click();
  }else{
   await page.locator('#captainMenuTrigger').click();
   await page.locator('[data-captain-section=settings]').click();
   await page.locator('[data-settings-card=interface]').click();
  }
  const checkbox=page.getByRole('checkbox',{name:'Mostrar HUD'});
  await checkbox.setChecked(visible);
  assert.equal(await checkbox.isChecked(),visible);
  assert.equal(await page.locator('#panelOverlay').isVisible(),true);
  assert.equal(await page.locator('#panelOverlay').evaluate(node=>node.inert),false);
  if(visible) await page.locator('#closePanel').click();
  else await page.keyboard.press('Escape');
  await page.locator('#panelOverlay').waitFor({state:'hidden'});
  assert.equal(await shortcut.isVisible(),!visible);
  assert.equal(await page.locator('#mainMenu').isVisible(),visible);
}
async function capture(page,state,width,height){
  if(output)await page.screenshot({path:path.join(output,state+'-'+width+'x'+height+'.png')});
}
run().catch(error=>{console.error(error);process.exitCode=1;});
