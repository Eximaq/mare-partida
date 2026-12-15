'use strict';
// Exercise the real shop/form/confirmation functions and styles; only transport
// is substituted. PostgreSQL invariants live in server-character-rename.test.mts.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'game.js'),'utf8');
const out=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-character-rename');
const stylesheet=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]);
function extract(name){
 const start=new RegExp('  (?:async )?function '+name+'\\(').exec(source);assert(start,name);
 const next=source.slice(start.index+start[0].length).search(/\n  (?:async )?function /);
 return source.slice(start.index,start.index+start[0].length+next);
}
const runtime=['kairosekiOffers','renderKairosekiStore','renderNicknameChange','requestNicknameChange','renameCharacter','handleKairosekiStoreClick','buyKairoseki','compactHudHelp','showConfirmation'].map(extract).join('\n');
const fixture=`
const $=id=>document.getElementById(id),escapeHTML=MareUI.escape;
let currentPanel='kairoseki',kairosekiPanelStamp=null,nicknameDraft=null,nicknameBusy=false;
const kairosekiIcon='assets/ui/character-hud/hd/kairoseki.webp',vipIcon='assets/ui/character-hud/hd/vip-crown.webp';
const game={name:'Nome Atual'},nameSegmenter=new Intl.Segmenter('pt-BR',{granularity:'grapheme'});
const itemDefs=['kairoseki-xp-boost','kairoseki-drop-boost','change-class','change-faction','change-profession','reset-talents','reset-attributes'].map(id=>({id,name:id==='change-profession'?'Mudança de Profissão':id,description:id}));
const MareItemArt={path:(_,item)=>item.id==='change-profession'?'assets/ui/profession-daily/change-profession.webp':kairosekiIcon};
const shop={balance:10n,active:false,vipUntil:0,prices:{'xp-1h':5,'drop-1h':5,'change-class':8,'change-faction':5,'change-profession':5,'reset-talents':7,'reset-attributes':7,'vip-7d':10,'vip-30d':20,'change-name':5}};
const kairosekiStatus=()=>shop,calls=[],messages=[];let nextError=null;
const ONLINE_GAME={available:true,controlled:true,busy:false,pending:null,command:async(action,payload)=>{calls.push({action,payload});if(nextError){const code=nextError;nextError=null;throw {code};}assertRename(action,payload);shop.balance-=5n;game.name=payload.name;return {};}};
function assertRename(action,payload){if(action!=='profile.rename'||Object.keys(payload).join()!=='name')throw Error('invalid fixture command');}
const MareOnlineGameUI={message:error=>error.code};
const syncOnlineGame=()=>renderKairosekiStore(),toast=text=>messages.push(text);
const acquisitionBuffer=new Set(),rewardTimer=null,flushAcquisitionNotices=()=>{};
${runtime}
document.addEventListener('click',handleKairosekiStoreClick);
window.nicknameFixture={calls,messages,tick:()=>renderKairosekiStore(),fail:()=>{nextError='character_name_taken';},state:()=>({name:game.name,balance:String(shop.balance)})};
renderKairosekiStore(true);`;
const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${stylesheet.map(src=>'<link rel="stylesheet" href="/'+src+'">').join('')}<style>body{margin:0}#app{display:block}</style></head><body><div id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay hud-density"><div class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE · MENU</small><h2 id="dialogTitle"></h2></div><button type="button" id="closePanel" class="close-button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body"></div></div></div></div><script src="/ui-system.js"></script><script src="/fixture.js"></script></body></html>`;
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/'){res.setHeader('content-type','text/html');return res.end(html);}
 if(pathname==='/fixture.js'){res.setHeader('content-type','text/javascript');return res.end(fixture);}
 if(stylesheet.includes(pathname.slice(1))||pathname==='/ui-system.js'){
  res.setHeader('content-type',pathname.endsWith('.css')?'text/css':'text/javascript');return res.end(fs.readFileSync(path.join(root,pathname)));
 }
 if(pathname==='/assets/ui/profession-daily/change-profession.webp'){res.setHeader('content-type','image/webp');return res.end(fs.readFileSync(path.join(root,pathname)));}
 if(pathname.startsWith('/assets/')){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="14" fill="#d5bb73"/></svg>');}
 res.writeHead(404);res.end();
});
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
  for(const [width,height] of [[1366,768],[390,844],[320,740]]){
   const page=await browser.newPage({viewport:{width,height}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/');
   const scroll=page.locator('article:has([data-kairoseki-buy="change-profession"])');
   assert.equal(await scroll.locator('.kairoseki-currency strong').innerText(),'5');
   assert.match(await scroll.innerText(),/75%/);
   await scroll.locator('img').first().evaluate(image=>image.decode());
   assert(await scroll.locator('button[data-kairoseki-buy]').isEnabled());
   const service=page.locator('.kairoseki-rename-offer');assert.match(await service.innerText(),/Mudança de nick/);assert.equal(await service.locator('.kairoseki-currency strong').innerText(),'5');
   await service.locator('button').click();
   const input=page.getByLabel('Novo nick');await input.fill('Novo Nave');await page.evaluate(()=>nicknameFixture.tick());assert.equal(await input.inputValue(),'Novo Nave');assert(await input.evaluate(el=>document.activeElement===el));
   await page.getByRole('button',{name:'Continuar',exact:true}).click();assert.match(await page.locator('.confirmation-result').innerText(),/Novo Nave.*5 Kairoseki/);
   await page.locator('[data-confirm-cancel]').click();assert.equal(await page.evaluate(()=>nicknameFixture.calls.length),0);
   await page.evaluate(()=>nicknameFixture.fail());await page.getByRole('button',{name:'Continuar',exact:true}).click();await page.locator('[data-confirm-accept]').click();
   await page.waitForFunction(()=>!document.querySelector('.confirmation-overlay'));
   assert.match(await page.locator('#nicknameError').innerText(),/já está em uso/);assert.equal(await input.inputValue(),'Novo Nave');assert.equal((await page.evaluate(()=>nicknameFixture.state())).balance,'10');
   const fits=await page.locator('[data-nickname-form]').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;});assert(fits,'nickname form must fit '+width);
   await page.screenshot({path:path.join(out,'nickname-'+width+'.png')});
   await page.getByRole('button',{name:'Continuar',exact:true}).click();await page.locator('[data-confirm-accept]').click();
   await page.waitForFunction(()=>nicknameFixture.state().balance==='5');
   assert.deepEqual(await page.evaluate(()=>nicknameFixture.state()),{name:'Novo Nave',balance:'5'});
   assert.equal(await page.locator('[data-nickname-form]').count(),0);
   assert.deepEqual(await page.evaluate(()=>nicknameFixture.calls),[{action:'profile.rename',payload:{name:'Novo Nave'}},{action:'profile.rename',payload:{name:'Novo Nave'}}]);
   assert.deepEqual(errors,[]);await page.close();
  }
  process.stdout.write('PASS: nickname shop, form, confirmation, cancellation, failure and success at 1366, 390 and 320 px\n');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
