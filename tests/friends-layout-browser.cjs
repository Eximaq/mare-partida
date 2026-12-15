'use strict';
// Real Friends renderer and the complete index.html CSS cascade. Only contact data are fixtures.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(process.env.MARE_FRIENDS_ROOT||path.join(__dirname,'..'));
const out=process.env.MARE_QA_DIR||path.join(root,'tmp/friends-layout');
const styles=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"[^>]*>/g)].map(match=>match[0]);
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles.join('\n')}
<body><div id="app" class="app-shell hud-nautical"><section id="panelOverlay" class="overlay hud-density social-mode" data-ui-panel="social-friends" role="dialog" aria-modal="true" aria-labelledby="dialogTitle"><div class="dialog"><header class="dialog-header"><div><h2 id="dialogTitle">Amigos</h2></div><button class="close-button" aria-label="Fechar">×</button></header><div id="dialogBody" class="dialog-body"></div></div></section>
<section id="fixtureChat" hidden><div class="chat-tabs"><button data-chat-channel="all">Geral</button></div><div id="gameLog"></div><form id="chatForm"><input id="chatInput" aria-label="Mensagem"><button aria-label="Enviar">Enviar</button></form></section></div>
<script src="character-catalog.js"></script><script src="ui-system.js"></script><script src="crew-flag.js"></script><script src="crew-ui.js"></script><script src="social-ui.js"></script><script>
const contacts=[
 {id:'first',name:'COMKU DITODS',level:60,classId:'fighter',factionId:'revolutionary',crew:{tag:'JS',flag:'f'.repeat(1024)}},
 {id:'second',name:'ExiMaq',level:57,classId:'assassin',factionId:'marine',crew:{tag:'PT',flag:'f'.repeat(1024)}},
 {id:'long',name:'Navegante das Correntes do Novo Mundo',level:120,classId:'sword',factionId:'government',crew:{tag:'MAR',flag:'f'.repeat(1024)}},
].map((contact,index)=>({...contact,online:index===2,publicProfile:index===2?{power:26840,title:'Pirata Promissor'}:undefined,lastActivity:'2026-12-10T15:20:00Z',appearance96:{},equipment:{},actions:{message:null,party:index===2?null:'party_player_unavailable',crew:'crew_already_joined'}}));
const classes={fighter:'Lutador',assassin:'Assassino',sword:'Espadachim'};
const social=MareSocialUI.create({
 body:document.getElementById('dialogBody'),chat:document.getElementById('fixtureChat'),available:()=>true,canWrite:()=>true,selfId:()=> 'self',selfName:()=> 'Navegante',
 className:id=>classes[id],faction:id=>MareUI.factionText(id),identity:MareCrewUI.identity,draw(){},
 async read(query){
  if(query.view==='profile')return {character:{...contacts.find(contact=>contact.id===query.target),publicProfile:{power:26840,equipmentHidden:true,title:'Navegante',titles:{options:[]}}}};
  return {friends:contacts,matches:[],incoming:[],outgoing:[],blocked:[],conversations:[],onlineCount:1};
 },
 command(){throw Error('Unexpected mutation in layout test');},openPanel(){},openChat(){},chatObscured:()=>true,item:item=>item,category:()=> 'materials',mailReceived(){},alert(message){throw Error(message);}
});social.open('friends');
</script></body></html>`;
const mime={'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((request,response)=>{
 const pathname=new URL(request.url,'http://localhost').pathname;
 if(pathname==='/'){response.setHeader('Content-Type','text/html; charset=utf-8');return response.end(html);}
 const file=path.resolve(root,'.'+decodeURIComponent(pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){response.writeHead(404);return response.end();}
 response.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(response);
});
function geometry(){
 const collisions=[],overflow=[],buttons=[];
 const intersects=(a,b)=>a.right>b.left+1&&a.left<b.right-1&&a.bottom>b.top+1&&a.top<b.bottom-1;
 for(const [index,row] of [...document.querySelectorAll('[data-friends-section="contacts"] .social-line')].entries()){
  const box=row.getBoundingClientRect(),controls=[...row.querySelectorAll('.social-actions button')];
  buttons.push(controls.map(control=>control.dataset.socialAction));
  const controlsBoxes=controls.map(control=>control.getBoundingClientRect());
  for(const [position,control] of controlsBoxes.entries()){
   if(control.left<box.left-1||control.right>box.right+1||control.top<box.top-1||control.bottom>box.bottom+1)overflow.push({index,control:controls[position].dataset.socialAction});
   if(controlsBoxes.slice(position+1).some(other=>intersects(control,other)))collisions.push({index,control:controls[position].dataset.socialAction});
  }
  const walker=document.createTreeWalker(row.querySelector('.social-person-meta'),NodeFilter.SHOW_TEXT);let node;
  while((node=walker.nextNode())){
   if(!node.textContent.trim())continue;
   const range=document.createRange();range.selectNodeContents(node);
   for(const text of range.getClientRects()){
    if(controlsBoxes.some(control=>intersects(text,control)))collisions.push({index,text:node.textContent});
    if(text.left<box.left-1||text.right>box.right+1)overflow.push({index,text:node.textContent});
   }
  }
 }
 return {collisions,overflow,buttons,documentOverflow:document.documentElement.scrollWidth>innerWidth+1};
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;const evidence=[],failures=[],errors=[],missing=[];
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const viewport of [{width:1440,height:900},{width:508,height:780},{width:390,height:844},{width:360,height:800},{width:320,height:720}]){
   const page=await browser.newPage({viewport});page.on('pageerror',error=>errors.push(error.message));
   page.on('response',response=>{if(response.status()>=400&&/\.(css|js)(?:\?|$)/.test(response.url()))missing.push(response.url());});
   await page.route('https://**/*',route=>route.abort());
   await page.goto('http://127.0.0.1:'+server.address().port+'/');
   await page.locator('[data-friends-section="contacts"] .social-line').nth(2).waitFor();await page.evaluate(()=>document.fonts.ready);
   assert.equal(await page.locator('[data-friends-section="contacts"] .faction-label').count(),3,'The real catalog must render each contact faction');
   const first=page.locator('[data-friends-section="contacts"] .social-person-meta').first();
   assert.match(await first.innerText(),/Online/,'Connected friends are listed first');
   assert.match(await first.innerText(),/26\.840/,'Power is visible without opening a profile');
   assert.match(await first.innerText(),/Pirata Promissor/);
   assert.doesNotMatch(await page.locator('[data-friends-section="contacts"]').innerText(),/NaN|undefined/);
   const result=await page.evaluate(geometry);evidence.push({viewport,...result});
   for(const actions of result.buttons)assert.deepEqual(actions,['private','profile','party','crew','trade-person','remove','block'],'All seven original contact actions remain available');
   if(result.collisions.length||result.overflow.length||result.documentOverflow)failures.push({viewport,...result});
   await page.screenshot({path:path.join(out,'friends-'+viewport.width+'.png'),animations:'disabled'});
   await page.locator('#socialFriendsFilter').fill('ExiMaq');
   assert.equal(await page.locator('[data-friends-section="contacts"] .social-line').count(),1,'The real filter narrows the visible contacts');
   assert.match(await page.locator('[data-friends-section="contacts"] .social-person').innerText(),/ExiMaq/);
   const profile=page.getByRole('button',{name:'Ver perfil',exact:true});
   await profile.focus();assert.equal(await profile.evaluate(element=>element===document.activeElement),true,'Profile remains keyboard reachable');
   await page.keyboard.press('Enter');await page.locator('.social-public-profile').waitFor();
   await page.locator('[data-social-action="profile-close"]').click();await page.locator('.friends-clean').waitFor();
   await page.locator('#socialFriendsFilter').fill('');assert.equal(await page.locator('[data-friends-section="contacts"] .social-line').count(),3);
   await page.close();
  }
  fs.writeFileSync(path.join(out,'friends-layout.json'),JSON.stringify(evidence,null,2));
  assert.deepEqual(missing,[],'The complete stylesheet cascade and real UI scripts must load');
  assert.deepEqual(errors,[],'Friends navigation must not throw');
  assert.deepEqual(failures,[],'Contact names, metadata and actions must not overlap or overflow');
  console.log('PASS Amigos: real renderer/CSS, seven controls, long identities, filter and keyboard profile navigation; five viewports without overlap or overflow.');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
