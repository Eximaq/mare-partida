'use strict';
// Real portrait renderers, social menu and invitation dialog. Only the online
// account boundary is a fixture; no game save or remote account is modified.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {chromium}=require('playwright');
require('../social-ui.js');global.MareHierarchy=require('../hierarchy-system.js');
const H=require('../hierarchy-ui.js'),P=require('../party-ui.js'),C=require('../coliseu-ui.js'),UI=require('../ui-system.js');
const repo=path.resolve(__dirname,'..'),output=path.resolve(process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-player-menu'));
const SELF='11111111-1111-4111-8111-111111111111',PEER='22222222-2222-4222-8222-222222222222',OFF='33333333-3333-4333-8333-333333333333';
const self={id:SELF,name:'Capitão',level:20,hp:100,maxHp:100,connected:true,online:true,factionId:'pirate',classId:'gunner'};
const peer={...self,id:PEER,name:'Joãozinho',actions:{crew:null,party:null,friend:null,message:null}},offline={...peer,id:OFF,name:'Navegante offline',online:false};
global.MareGameSession={data:{character:self}};
const rank=p=>({...p,player_id:p.id,faction:'pirate',tier:1,class_id:'gunner',power:200});
const hierarchy=H.render({game:{...self,hierarchyTier:1,hierarchyPlayerId:SELF},view:{status:'ready',scope:'all',board:[rank(peer),rank(self)]}}).match(/<ol class="hierarchy-ranking"[\s\S]*?<\/ol>/)[0];
const party=P.compact({leaderId:SELF,members:[self,peer]},false);
const coliseu=C.render('ranking',{self,ranking:[peer,self],history:[],pendingRewards:[]},{session:{available:true,controlled:true,data:{character:self}}});
async function main(){
 fs.mkdirSync(output,{recursive:true});
 const server=http.createServer(async(req,res)=>{
  try{const relative=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/+/,'');if(relative.split('/').includes('..'))throw Error('path');
   const file=path.resolve(repo,relative);if(!file.startsWith(repo+path.sep))throw Error('path');
   const bytes=await fs.promises.readFile(file);res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(bytes);
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--disable-dev-shm-usage','--disable-gpu']});
 const context=await browser.newContext({viewport:{width:1120,height:900}}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.setContent('<!doctype html><html lang="pt-BR"><head><base href="'+base+'"><meta charset="utf-8"></head><body><div id="app" class="hud-nautical"><main id="fixture"><section id="hierarchy" class="fixture-panel hierarchy-panel"><h1>Hierarquia dos Mares</h1>'+hierarchy+'</section><section id="party" class="fixture-panel"><h2>Party</h2>'+party+'</section><section id="social" class="fixture-panel"><h2>Contatos</h2>'+MareSocialUI.portrait(peer)+MareSocialUI.portrait(offline)+MareSocialUI.portrait(self)+'</section></main><canvas id="worldCanvas" width="10" height="10" hidden></canvas></div><dialog id="rankingDialog" class="coliseu-dialog">'+coliseu+'</dialog></body></html>');
  await page.evaluate(()=>{const hierarchy=document.getElementById('hierarchy'),host=document.createElement('div');host.id='panelOverlay';host.className='honors-hd-mode';hierarchy.before(host);host.append(hierarchy);});
  for(const file of ['hierarchy.css','coliseu.css','duel.css','honors-hd.css','party.css','social-ui.css','hud-glass.css','hud-scale.css'])await page.addStyleTag({url:base+file});
  await page.addStyleTag({content:'body{margin:0;background:#10191c;color:#eee;font:16px system-ui}#fixture{width:min(780px,calc(100vw - 32px));margin:30px auto;display:grid;gap:22px}.fixture-panel{background:#151f23;padding:18px;border:1px solid #917646;border-radius:10px}#hierarchy{display:block}.hierarchy-ranking{margin:0}.fixture-panel h1,.fixture-panel h2{margin:0 0 14px}.contact-face{display:inline-flex;margin:6px}.party-member{max-width:100%}#rankingDialog{width:min(850px,calc(100vw - 40px));max-width:none;padding:22px}.coliseu-table-wrap{max-height:60vh}.player-social-popover{font-size:14px}'});
  await page.evaluate(({self,peer,offline,scale})=>{
   window.__menuCalls=[];window.__people={[peer.id]:peer,[offline.id]:offline};
   window.MareUI={hudScaleFor:(0,eval)('('+scale+')')};
   window.MareGameSession={available:true,controlled:true,busy:false,pending:null,data:{character:self,online:{duel:{available:true,incoming:[],outgoing:[],arena:null,peers:[],result:null,serverNow:new Date().toISOString()}}},
    subscribe(){return ()=>{};},async api(url){const id=new URL(url,document.baseURI).searchParams.get('target');return {character:structuredClone(__people[id])};},
    async command(action,payload){__menuCalls.push({action,payload});return {};}};
  },{self,peer,offline,scale:UI.hudScaleFor.toString()});
  await page.addScriptTag({path:path.join(repo,'social-ui.js')});
  await page.addScriptTag({path:path.join(repo,'duel-ui.js')});
  const game=fs.readFileSync(path.join(repo,'game.js'),'utf8'),start=game.indexOf('  let playerMenu,playerMenuAnchor,playerMenuRead=0;'),end=game.indexOf('  async function chooseDisplayTitle()',start);
  assert(start>=0&&end>start,'the test must exercise the existing production social menu');
  await page.addScriptTag({content:'(()=>{const ONLINE_GAME=MareGameSession,$=id=>document.getElementById(id),socialAvailable=()=>true,socialUI={openContact:(person,action)=>__menuCalls.push({action,person}),refreshBadge:async()=>{}},syncOnlineGame=()=>{},toast=()=>{},canvas=$("worldCanvas"),game={},W=10,H=10,camera={screenToWorld:(x,y)=>({x,y})},sharedLobbyPlayers=()=>[];'+game.slice(start,end)+'})()'});
  const pop=()=>page.locator('.player-social-popover'),duelButton=()=>pop().getByRole('button',{name:/^Convidar para duelo/});
  async function open(selector,keyboard=false){
   const target=page.locator(selector);if(keyboard){await target.focus();await page.keyboard.press('Shift+F10');}else await target.click({button:'right'});
   await pop().getByRole('button',{name:'Ver Perfil',exact:true}).waitFor();
   return target;
  }
  async function anchored(target){
   const a=await target.boundingBox(),r=await pop().boundingBox();
   assert(r.x>=7&&r.x+r.width<=1113&&r.y>=7&&r.y+r.height<=893);
   assert(Math.abs((r.x+r.width/2)-(a.x+a.width/2))<1.5,'menu remains centered on its actual scaled portrait');
   assert(Math.abs(r.y+r.height+6-a.y)<1.5||Math.abs(r.y-a.y-a.height-6)<1.5,'menu remains adjacent to its portrait under the 90% HUD scale');
  }
  let target=await open('#hierarchy [data-player-menu-id="'+PEER+'"].hierarchy-portrait-empty');await anchored(target);
  for(const label of ['Ver Perfil','Convidar para trocar','Convidar para tripulação','Convidar para party','Convidar para duelo','Adicionar amigo','Mandar mensagem','Bloquear'])assert.equal(await pop().getByRole('button',{name:label,exact:true}).count(),1);
  await pop().getByRole('button',{name:'Adicionar amigo',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>__menuCalls.at(-1)),{action:'friend.request',payload:{targetId:PEER}});
  target=await open('#hierarchy .hierarchy-row-name[data-player-menu-id="'+PEER+'"]',true);await anchored(target);
  await pop().getByRole('button',{name:'Convidar para party',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>__menuCalls.at(-1)),{action:'party.invite',payload:{targetId:PEER}});
  await open('#party [data-party-portrait="'+PEER+'"]');await duelButton().click();
  assert.equal(await page.locator('#duelDialog').evaluate(el=>el.open),true);
  assert.match(await page.locator('#duelDialog').textContent(),/Joãozinho/);
  await page.locator('#duelTerms input[name=allowPotions][value=false]').check();
  await page.locator('#duelTerms input[name=allowAkuma][value=true]').check();
  await page.locator('#duelTerms button[type=submit]').click();
  assert.deepEqual(await page.evaluate(()=>__menuCalls.at(-1)),{action:'duel.execute',payload:{op:'invite',targetId:PEER,rules:{allowPotions:false,allowAkuma:true}}});
  await open('#social [data-player-menu-id="'+OFF+'"]');
  assert.equal(await duelButton().isDisabled(),true);assert.equal(await pop().getByRole('button',{name:'Adicionar amigo',exact:true}).isEnabled(),true);
  await page.keyboard.press('Escape');
  await page.evaluate(id=>{__people[id].blockedByYou=true;},PEER);
  await open('#social [data-player-menu-id="'+PEER+'"]');assert.equal(await duelButton().isDisabled(),true);
  await page.keyboard.press('Escape');await page.evaluate(id=>{__people[id].blockedByYou=false;},PEER);
  await page.locator('#social [data-social-portrait="'+SELF+'"]').click({button:'right'});assert.equal(await pop().count(),0);
  await page.evaluate(()=>document.getElementById('rankingDialog').showModal());
  target=await open('#rankingDialog [data-player-menu-id="'+PEER+'"]');await anchored(target);
  assert.equal(await pop().evaluate(el=>el.matches(':popover-open')&&el.closest('dialog')?.open),true);
  await page.screenshot({path:path.join(output,'portrait-menu-coliseu.png')});
  await duelButton().click();
  assert.equal(await page.locator('#rankingDialog').evaluate(el=>el.open),false);assert.equal(await page.locator('#duelDialog').evaluate(el=>el.open),true);
  await page.locator('#duelDialog header [data-duel-close]').click();
  await page.setViewportSize({width:390,height:844});
  await open('#hierarchy [data-player-menu-id="'+PEER+'"].hierarchy-portrait-empty');
  const narrow=await pop().boundingBox();assert(narrow.x>=0&&narrow.x+narrow.width<=390&&narrow.y>=0&&narrow.y+narrow.height<=844);
  await page.screenshot({path:path.join(output,'portrait-menu-narrow.png')});
  // The active game HUD owns the modal focus scope; visible siblings are inert.
  await page.keyboard.press('Escape');
  await page.evaluate(()=>document.getElementById('app').prepend(document.getElementById('panelOverlay')));
  await page.addScriptTag({path:path.join(repo,'ui-system.js')});
  for(const width of [390,1120]){
   await page.setViewportSize({width,height:844});
   await page.locator('#hierarchy .hierarchy-row-name[data-player-menu-id="'+PEER+'"]').click({button:'right'});
   const profile=pop().locator('button').first();
   await profile.waitFor();
   await page.evaluate(()=>MareUI.syncModals());
   assert.equal(await profile.evaluate(el=>!!el.closest('[inert]')),false,'The ranking menu accepts input inside the active HUD');
   await profile.click();
   assert.deepEqual(await page.evaluate(()=>[__menuCalls.at(-1).action,__menuCalls.at(-1).person.id]),['profile',PEER]);
   await open('#hierarchy [data-player-menu-id="'+PEER+'"].hierarchy-portrait-empty');
   await pop().getByRole('button',{name:'Convidar para party',exact:true}).click();
   assert.deepEqual(await page.evaluate(()=>__menuCalls.at(-1)),{action:'party.invite',payload:{targetId:PEER}});
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(output,'portrait-menu-report.json'),JSON.stringify({status:'passed',scope:'Actual portrait renderers, menu and duel dialog; fixture account boundary',calls:await page.evaluate(()=>__menuCalls)},null,2));
  console.log('PASS: hierarchy/party/social/Coliseum portraits, self/offline/blocked, preserved actions, duel terms, modal top layer, keyboard and 90%/390px anchoring.');
 }catch(error){
  await page.screenshot({path:path.join(output,'portrait-menu-failure.png')}).catch(()=>{});
  fs.writeFileSync(path.join(output,'portrait-menu-failure.json'),JSON.stringify({error:error.stack,errors,calls:await page.evaluate(()=>window.__menuCalls||[]).catch(()=>[])},null,2));throw error;
 }finally{await context.close();await browser.close();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
