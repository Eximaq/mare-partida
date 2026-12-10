'use strict';
// Browser QA only. Consumes public snapshots from the authenticated local test.
// No production account, unlock, payment, inventory or game database mutation.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.PET_QA_OUT||path.join(root,'../qa'));
const snapshots=path.join(out,'pet-multiplayer-snapshots.json');
const {chromium}=require(require.resolve('playwright',{paths:[root,process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES].filter(Boolean)}));
const mime={'.html':'text/html','.js':'application/javascript','.json':'application/json','.png':'image/png','.webp':'image/webp','.css':'text/css'};
async function main(){
 assert.ok(fs.existsSync(snapshots),'First run the authenticated pet multiplayer integration test to export snapshots.');fs.mkdirSync(out,{recursive:true});
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'),file=url.pathname==='/__qa/pet-snapshots.json'?snapshots:path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(file!==snapshots&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','public,max-age=3600');fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox'],executablePath:process.env.PET_QA_BROWSER||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
  const errors=[],page=await browser.newPage({viewport:{width:1280,height:850},deviceScaleFactor:1});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/tests/fixtures/pet-world-demo.html');
  await page.evaluate(()=>petDemo.ready);await page.evaluate(()=>petDemo.freeze());
  const state=await page.evaluate(()=>petDemo.snapshot());assert.equal(state.observerA.render.drawn,2);assert.equal(state.observerB.render.drawn,2);
  assert.deepEqual(state.observerA.peers,['komachiyo']);assert.deepEqual(state.observerB.peers,['gonbe']);
  await page.screenshot({path:path.join(out,'kaizoku-mascotes-dois-observadores.png'),fullPage:true});
  const performance=[];for(const count of [0,20,40])performance.push(await page.evaluate(count=>petDemo.benchmark(count),count));
  assert.equal(performance[2].scene.drawn,40);assert.equal(performance[2].additionalAtlasRequests,0);
  await page.click('#motion');await page.evaluate(()=>{petDemo.resume();});await page.waitForTimeout(500);
  assert.equal((await page.evaluate(()=>petDemo.snapshot())).observerA.render.drawn,2);
  await page.setViewportSize({width:390,height:844});await page.click('#idle');await page.evaluate(()=>petDemo.freeze(2));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:path.join(out,'kaizoku-mascotes-observadores-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  const report={kind:'Executed Chromium Canvas benchmark and replay of authenticated local public snapshots',browser:browser.version(),viewport:{width:1280,height:850},
   measurement:'Isolated follower update, depth ordering and Canvas draws with a one-pixel synchronous readback;120 warmup+600 measured frames. Not complete-game FPS.',state,performance,errors};
  fs.writeFileSync(path.join(out,'pet-visual-performance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
