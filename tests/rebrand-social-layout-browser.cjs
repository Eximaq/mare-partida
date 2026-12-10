'use strict';
// Component integration test: real renderers + the index.html stylesheet cascade.
// Only the server data are fixtures. No game account, save, purchase or live server is used.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const assetsRoot=path.resolve(process.env.MARE_ASSET_ROOT||path.join(root,'assets'));
const out=process.env.MARE_QA_DIR||path.join(root,'tmp/rebrand-social-layout');
const baseline=process.env.MARE_LAYOUT_BASELINE==='1';
const baseRef=process.env.MARE_LAYOUT_BASE_REF||'f8f3ea9d8ae5b4a53b66d0d98bcc0f5c6569d9e2';
const baselineCSS=baseline?execFileSync('git',['show',baseRef+':rebrand-social.css'],{cwd:root,encoding:'utf8'}):null;
const itemCatalog=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=[...index.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"[^>]*>/g)].map(m=>m[0]);
const now='2026-12-04T18:00:00.000Z',endAt='2026-12-11T18:00:00.000Z';
const member=(id,name,role,profession)=>({id,name,role,classId:'sword',level:75,online:true,power:28470,contribution:200,profession:{id:profession,level:4}});
const group={id:'crew-fixture',name:'Bando do Porto',tag:'GPO',flag:'f'.repeat(1024),role:'captain',captainId:'self',policy:'approval',minLevel:10,level:3,xp:610,levelStartXp:500,nextLevelXp:1500,treasury:12000,shipStage:1,memberCount:2,capacity:12,
  members:[member('self','Navegante','captain','doctor'),member('peer','Rosa dos Ventos','officer','navigator')],facilities:{hull:1,infirmary:1,galley:1,command:1,workshop:1,navigation:1,warehouse:1},history:[],benefits:{doctor:.03},
  projects:[{facility:'hull',level:1,nextLevel:2,cost:72000,requiredCrewLevel:2,nextBenefit:{kind:'capacity',current:12,next:16}}],
  missions:[{type:'kills',title:'Caçada dos Mares',progress:27000,target:120000,xp:800,capacity:12,endsAt:endAt}],futureMissions:[]};
const profession={profession:'doctor',level:4,experience:1950,levelStartXp:1800,nextLevelXp:2800,choices:[{id:'doctor',name:'Médico',benefit:'Até +15% de vida recuperada por poções'}],week:{startAt:now,endAt,earnedXp:150,limit:1000,objectives:[
  {id:'donation',title:'Contribuição à Tripulação',description:'Doe Berry à tesouraria.',progress:200,target:4900,xp:150,status:'active'},
  {id:'hunt',title:'Caçada Especial',description:'Derrote monstros da missão.',progress:140,target:882,xp:250,status:'active'},
  {id:'collection',title:'O Manual Perdido',description:'Colete Páginas do Manual de Cirurgia.',progress:14,target:117,xp:400,status:'active'},
  {id:'prison',title:'Desafio em Impel Down',description:'Conclua o andar indicado.',progress:0,target:1,xp:200,status:'active'}]}};
const crew={serverNow:now,blockedUntil:null,group,listing:[],invites:[],applications:[],donation:{used:200,limit:1000,resetsAt:endAt},coins:{balance:138,price:100,claims:[]},contribution:200};
const itemIds=[1,113,6,8,25,9];
const items=Array.from({length:12},(_,i)=>{const catalogId=itemIds[i%itemIds.length],def=itemCatalog.items[catalogId];return {instanceId:'item-'+i,catalogId,name:def.name,slot:def.slot,classId:def.type,category:def.slot==='weapon'?'weapons':'armor',rarity:['epic','rare','uncommon'][i%3],level:20+i,potential:72,upgrade:2,origin:'native',attributes:def.slot==='weapon'?{attack:52,strength:9}:{defense:15,vitality:9},pearls:[],quantity:1};});
const listings=items.map((item,i)=>({id:'listing-'+i,status:'active',item,seller:{id:'peer',name:'Rosa dos Ventos'},mode:i%3===0?'auction':'direct',directPrice:19000+i*1500,buyNow:19000+i*1500,minOffer:1000,highestOffer:2600,quantity:1,version:1,createdAt:now,expiresAt:endAt}));
const shell=`<div id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay hud-density" role="dialog" aria-modal="true"><div class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE · MENU</small><h2 id="dialogTitle"></h2></div><span id="crewContributionBalance" class="crew-header-wallet" hidden></span><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body"></div></div></div></div>`;
const scripts=`<script src="ui-system.js"></script><script src="contracts-board.js"></script><script src="crew-flag.js"></script><script src="crew-ui.js"></script><script src="market-online-ui.js"></script><script>
let controller;const body=document.querySelector('#dialogBody'),overlay=document.querySelector('#panelOverlay');
window.calls=[];window.fixture=async function(mode){controller?.close();body.innerHTML='';document.querySelector('#crewContributionBalance').hidden=true;overlay.className='overlay hud-density '+(mode==='market'?'market-mode':mode==='crew'?'crew-mode':'contracts-mode');overlay.dataset.uiPanel=mode==='professional'?'contracts':mode;document.querySelector('#dialogTitle').textContent=mode==='market'?'Mercado dos Mares':mode==='crew'?'Tripulação':'Quadro de Contratos';
 const read=async url=>(await fetch(url)).json();
 if(mode==='crew'){controller=MareCrewUI.create({body,headerBalance:document.querySelector('#crewContributionBalance'),read:()=>read('/fixture/crew'),command:()=>{throw Error('Unexpected write')},selfId:()=> 'self',available:()=>true,canWrite:()=>true,art:{hull:{1:{src:'assets/ui/crew/hull-1.png',flagX:55,flagY:6},2:{src:'assets/ui/crew/hull-2.png',flagX:39.4,flagY:2.5}}}});controller.open();}
 else if(mode==='market'){controller=MareMarketUI.create({body,fetch:(view,params)=>{calls.push({view,params});return read('/fixture/market?view='+view+'&q='+encodeURIComponent(params?.q||''))},available:()=>true,controlled:()=>true,selfId:()=> 'self',command:()=>{throw Error('Unexpected write')},icon:()=>'<img src="assets/ui/inventory-final/icons/equipment.png" alt="">'});controller.open();}
 else{const data=await read('/fixture/crew');body.innerHTML=MareContractsBoard.render({quests:[],period:'professional'});const board=body.querySelector('[data-contract-board]'),tabs=board.querySelector('.contracts-tabs');for(const other of tabs.querySelectorAll('button'))other.setAttribute('aria-pressed','false');tabs.insertAdjacentHTML('beforeend','<button type="button" class="contract-tab ui-button" data-contract-period="professional" aria-pressed="true"><img class="contract-icon" src="assets/ui/contracts-hd/weekly.png" alt=""><span>PROFISSIONAIS</span></button>');board.classList.add('contracts-professional');board.querySelector('.contracts-footer').hidden=true;const list=board.querySelector('.contracts-list');list.setAttribute('aria-label','Contratos profissionais');list.innerHTML=MareCrewUI.contracts(data.profession);}
};</script>`;
function html(){return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+css.join('\n')+'<style>body{margin:0;background:#10212b}body::after{content:"Captura local de componente · dados demonstrativos";position:fixed;bottom:3px;left:12px;font:11px sans-serif;color:#a8bccb;pointer-events:none}</style>'+shell+scripts+'</html>';}
const mime={'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
let economyFixture=false,developerFixture=false;
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/fixture/crew'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({crew,profession}));}
 if(u.pathname==='/fixture/market'){
  const view=u.searchParams.get('view'),q=u.searchParams.get('q')||'';
  const model={wallet:{available:40000,reserved:0,receivable:0},feeBps:1000,durations:[24,48,72],page:1,hasMore:false,pending:0,
    entries:view==='market'?listings.filter(x=>x.item.name.toLowerCase().includes(q.toLowerCase())):view==='inventory'?items:[]};
  if(economyFixture){
   Object.assign(model,{exchangeAvailable:true,savingsAvailable:true,bankAvailable:developerFixture,listingCurrencies:true,
     kairoseki:{available:'1000',reserved:'0',receivable:'0'}});
   if(view==='exchange')Object.assign(model,{kairosekiAvailable:'1000',ownOffers:[],
    entries:[{id:'offer-1',offered:'kairoseki',berryPerLot:'750',kairosekiPerLot:'1',lotsRemaining:'50',sellerName:'Faroleiro',version:1,own:false}]});
   if(view==='savings')Object.assign(model,{totals:{wallet:'1000',total:'1040',active:'640',pending:'400',withdrawable:'640',nextInterestAt:endAt},
    withdrawals:[{amount:'400',requestedAt:now,dueAt:endAt,completedAt:null}]});
   if(view==='bank')Object.assign(model,{totals:{active:'640',interest:'40',pending:'400',due:'1040',
    reserve:'700',committed:'400',free:'300',rechargeUsed:'300',rechargeIssued:'0',withdrawIssued:'0'}});
  }
  res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(model));
 }
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html());}
 const relative=decodeURIComponent(u.pathname).replace(/^\/+/,''),isAsset=relative.startsWith('assets/');
 const directory=isAsset?assetsRoot:root,file=path.resolve(directory,isAsset?relative.slice(7):relative);
 if(!file.startsWith(directory+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end('Not found');}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
 if(baseline&&u.pathname==='/rebrand-social.css')return res.end(baselineCSS);
 fs.createReadStream(file).pipe(res);
});
const metrics=[];
async function geometry(page){return page.evaluate(()=>{
 const rect=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,client:e.clientWidth,scroll:e.scrollWidth};};
 return {viewport:innerWidth,dialog:rect('#panelOverlay>.dialog'),body:rect('#dialogBody'),nav:rect('.crew-nav'),buttons:[...document.querySelectorAll('.crew-nav>button')].map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}),content:rect('.crew-layout>.crew-panel-inner'),filters:rect('.market-filters'),results:rect('.market-results'),inspect:rect('.market-inspect'),workspace:rect('.market-workspace'),professional:rect('.contracts-professional'),docWidth:document.documentElement.scrollWidth};
});}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const errors=[],violations=[];
 try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());
 await page.goto(url);await page.evaluate(()=>document.fonts.ready);
 const take=async(name)=>{await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});const g=await geometry(page);metrics.push({name,...g});return g;};
 const expect=(condition,message)=>{if(!condition)violations.push(message);};
 const assertSecondaryForm=async(formSelector,summarySelector,label)=>{
  const widths=await page.locator(formSelector).evaluate((form,selector)=>{
   const width=element=>element.getBoundingClientRect().width;
   const summary=selector?form.querySelector(selector):null;
   return {form:width(form),fields:[...form.querySelectorAll(':scope>.market-field')].map(width),
    summary:summary?width(summary):null,
    values:summary?[...summary.querySelectorAll('.market-operation-amount')].map(width):[]};
  },summarySelector);
  assert(widths.form>150,`${label}: form is too narrow ${JSON.stringify(widths)}`);
  if(summarySelector)assert(widths.summary>=widths.form*.95,`${label}: summary inherited half a form column ${JSON.stringify(widths)}`);
  assert(widths.fields.length>0&&widths.fields.every(width=>width>=widths.form*.95),`${label}: secondary form fields must use one full column ${JSON.stringify(widths)}`);
  assert(widths.values.every(width=>width>=Math.min(96,widths.form*.35)),`${label}: currency values are too narrow to read ${JSON.stringify(widths)}`);
  metrics.push({name:label,widths});
 };
 for(const width of [1440,900,390]){
  await page.setViewportSize({width,height:width===390?844:950});await page.evaluate(()=>fixture('crew'));await page.locator('.crew-nav').waitFor();
  let g=await take('crew-overview-'+width);expect(g.buttons.every(r=>Math.abs(r.y-g.buttons[0].y)<2),'crew '+width+': tabs are not a horizontal row');expect(g.content.y>=g.nav.bottom-2,'crew '+width+': content not below tabs');expect(g.dialog.right<=width+1&&g.dialog.x>=-1&&g.docWidth<=width+1,'crew '+width+': viewport overflow');
  await page.locator('.crew-nav [data-crew-view="members"]').click();await page.locator('.crew-roster').waitFor();g=await take('crew-members-'+width);expect(g.content.w>width*.6,'crew '+width+': member content too narrow');
  await page.locator('.crew-nav [data-crew-view="recruitment"]').click();await page.locator('.crew-nav [data-crew-view="recruitment"][aria-pressed="true"]').waitFor();expect(await page.locator('.crew-nav [data-crew-view="recruitment"]').isVisible(),'crew '+width+': final tab unreachable');
  await page.evaluate(()=>fixture('market'));await page.locator('.market-listing').first().waitFor();g=await take('market-'+width);
  expect(g.dialog.right<=width+1&&g.dialog.x>=-1&&g.docWidth<=width+1,'market '+width+': viewport overflow');
  const marketTabs=page.locator('.market-tabs');
  assert(await marketTabs.evaluate(nav=>{
   const rows=[...nav.children].map(tab=>tab.getBoundingClientRect().top);
   return getComputedStyle(nav).overflowX==='auto'&&rows.every(top=>Math.abs(top-rows[0])<2);
  }),`Market tabs stay in one scrollable row at ${width}px`);
  const sort=page.locator('[data-market-form="filters"] .ui-select').filter({has:page.locator('select[name="sort"]')}).getByRole('combobox');
  await sort.click();
  const choices=page.getByRole('listbox',{name:'Ordenar'});
  await choices.waitFor();
  assert(await choices.evaluate(list=>{
   const rect=list.getBoundingClientRect();
   const background=getComputedStyle(list).backgroundColor;
   return rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight&&background==='rgb(20, 22, 25)';
  }),`In-game dropdown stays inside the viewport at ${width}px`);
  await sort.press('ArrowDown');
  assert(await sort.getAttribute('aria-activedescendant'));
  await sort.press('Escape');
  await choices.waitFor({state:'hidden'});
  if(width>=761){expect(g.filters.bottom<=g.results.y+2,'market '+width+': search and filters must stay above offers');expect(g.filters.x<=g.results.x+2&&g.filters.right>=g.inspect.right-2,'market '+width+': search must span the workspace');expect(g.results.right<=g.inspect.x+2,'market '+width+': selected item must retain its own detail column');}
  if(width===1440)expect(g.results.w>g.inspect.w,'market 1440: detail wider than offers');
  await page.locator('.market-listing').nth(1).click();assert.equal(await page.locator('.market-listing[aria-pressed="true"]').getAttribute('data-market-id'),'listing-1');
  await page.locator('[data-market-form="filters"] input[name="q"]').fill('Mosquete');await page.locator('[data-market-form="filters"] button[type="submit"]').click();await page.waitForFunction(()=>document.querySelectorAll('.market-listing').length===2);assert.match(await page.locator('.market-listing').first().innerText(),/Mosquete/);
  await page.locator('[data-market-action="tab"][data-market-id="inventory"]').click();await page.locator('.market-publish-form').waitFor();g=await take('market-announce-'+width);if(width>=761){expect(g.filters.bottom<=g.results.y+2,'announce '+width+': filters must retain the existing top row');expect(g.results.right<=g.inspect.x+2,'announce '+width+': item/form columns changed');}
 }
 economyFixture=true;
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:844});
  developerFixture=false;await page.evaluate(()=>fixture('market'));
  await page.getByRole('button',{name:'Câmbio',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Banco do jogo',exact:true}).count(),0);
  await page.locator('[data-market-action="exchange-select"]').first().click();
  await page.locator('[data-market-form="exchange-accept"]').waitFor();
  await assertSecondaryForm('[data-market-form="exchange-accept"]','.market-exchange-total','selected exchange '+width);
  await take('market-exchange-selected-'+width);
  const back=page.locator('[data-market-action="exchange-back"]');
  if(await back.isVisible())await back.click();
  await page.getByRole('button',{name:'Criar oferta',exact:true}).click();
  const currency=page.getByRole('combobox',{name:/Você oferece/});
  await currency.click();
  const choices=page.getByRole('listbox',{name:'Você oferece'});
  await choices.getByRole('option',{name:'Kairoseki',exact:true}).click();
  await choices.waitFor({state:'hidden'});
  assert.match(await currency.getAttribute('aria-label'),/Kairoseki/);
  await page.getByText('Quantidade desejada em Berry',{exact:true}).waitFor();
  const publish=page.locator('[data-market-form="exchange-publish"]');
  await publish.locator('[name="give"]').fill('40');
  await publish.locator('[name="want"]').fill('750000');
  await assertSecondaryForm('[data-market-form="exchange-publish"]','[data-exchange-quote]','create exchange '+width);
  await take('market-exchange-create-'+width);
  await page.getByRole('button',{name:'Poupança',exact:true}).click();
  await page.locator('.market-savings-view').waitFor();
  await assertSecondaryForm('[data-market-form="savings-deposit"]',null,'savings deposit '+width);
  await take('market-savings-balance-'+width);
  const withdrawals=page.getByRole('button',{name:'Retiradas',exact:true});
  if(await withdrawals.isVisible())await withdrawals.click();
  await page.getByText('Em processamento',{exact:true}).waitFor();
  developerFixture=true;await page.evaluate(()=>fixture('market'));
  await page.getByRole('button',{name:'Banco do jogo',exact:true}).click();
  await page.getByText('Reserva comprometida',{exact:true}).waitFor();
  await page.locator('.market-tabs [data-market-id="inventory"]').click();
  await page.getByRole('combobox',{name:/Moeda do anúncio/}).waitFor();
 }
 await page.setViewportSize({width:1440,height:950});await page.evaluate(()=>fixture('professional'));await page.locator('.crew-objective').last().waitFor();await take('contracts-professional-1440');assert.equal(await page.locator('.crew-objective').count(),4);
 await page.setViewportSize({width:390,height:844});const professional=await take('contracts-professional-390');expect(professional.dialog.right<=391&&professional.dialog.x>=-1&&professional.docWidth<=391&&professional.body.scroll<=professional.body.client+1&&professional.professional.scroll<=professional.professional.client+1,'professional 390: viewport or content overflow');
 assert.deepEqual(errors,[],'Uncaught browser errors');
 fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify({baseline,baseRef,metrics,violations,errors},null,2));
 assert.deepEqual(violations,[],'Layout contract violations');console.log(JSON.stringify({baseline,cases:metrics.length,errors:0,violations:0,out}));
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{fs.writeFileSync(path.join(out,'metrics-partial.json'),JSON.stringify({baseline,metrics,error:e.message},null,2));console.error(e);process.exitCode=1;server.close();});
