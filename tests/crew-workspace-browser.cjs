/* Real crew UI, contract renderer and published stylesheet cascade.
 * Fixtures replace read/command boundaries only. No live account or reward is used.
 * Catches early Rank C purchases, permanent selections without review, divergent
 * contract progress, mutating ship previews and inaccessible responsive controls.
 */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const out=process.env.MARE_QA_DIR||path.join(root,'tmp/crew-workspace');
const now='2026-12-05T15:00:00.000Z',endAt='2026-12-12T15:00:00.000Z';
const choices=[
 {id:'doctor',name:'Médico',benefit:'Até +15% de vida recuperada por poções',benefitEffect:'de vida recuperada por poções'},
 {id:'command',name:'Oficial de Comando',benefit:'Até +10% de XP de combate',benefitEffect:'de XP de combate'},
 {id:'cook',name:'Cozinheiro',benefit:'Até +10% de Vitalidade',benefitEffect:'de Vitalidade'},
 {id:'carpenter',name:'Carpinteiro',benefit:'Até −25% de Berry no custo de obras',benefitEffect:'de Berry no custo de obras'},
 {id:'navigator',name:'Navegador',benefit:'Até +25% de Berry obtidos de monstros',benefitEffect:'de Berry obtidos de monstros'},
];
const member=(id,name,role,profession,level)=>({id,name,role,classId:'sword',factionId:'pirate',level:75,online:true,equipment:{},power:28470,contribution:200,profession:{id:profession,level}});
const facilities={hull:2,infirmary:2,galley:1,command:1,workshop:1,navigation:1,warehouse:2};
const group={id:'crew-fixture',name:'Bando do Porto',tag:'GPO',flag:'f'.repeat(1024),role:'captain',captainId:'self',policy:'approval',minLevel:10,level:4,xp:3500,levelStartXp:3000,nextLevelXp:5000,treasury:200000,shipStage:2,shipAppearance:'classic',memberCount:3,capacity:16,
 members:[member('self','Navegante','captain','doctor',4),member('peer','Doutora do Porto','officer','doctor',7),member('third','Rosa dos Ventos','member','navigator',3)],
 facilities,history:[],benefits:{doctor:.06,navigator:.05},
 shop:{rankC:{requiredWarehouseLevel:3,warehouseLevel:2,unlocked:false}},
 projects:Object.entries(facilities).map(([facility,level])=>({facility,level,nextLevel:level+1,cost:facility==='hull'?150000:75000,baseCost:facility==='hull'?150000:75000,requiredCrewLevel:4,
   nextBenefit:facility==='hull'?{kind:'capacity',current:16,next:20}:facility==='warehouse'?{kind:'shop',current:false,next:true,requiredLevel:3}:{kind:'profession',id:{infirmary:'doctor',galley:'cook',command:'command',workshop:'carpenter',navigation:'navigator'}[facility],current:facility==='infirmary'?.06:0,next:facility==='infirmary'?.09:.04,currentLevelCap:level*2,nextLevelCap:(level+1)*2}})),
 missions:[
  {id:'mission-kills',type:'kills',title:'Caçada dos Mares',progress:27000,target:160000,xp:800,coins:40,capacity:16,endsAt:endAt,completedAt:null,eloPoints:40},
  {id:'mission-bosses',type:'bosses',title:'Desafio dos Capitães',progress:5,target:32,xp:700,coins:35,capacity:16,endsAt:endAt,completedAt:null,eloPoints:35},
  {id:'mission-donations',type:'donations',title:'Riqueza do Convés',progress:56000,target:56000,xp:450,coins:25,capacity:16,endsAt:endAt,completedAt:now,eloAwarded:25},
  {id:'mission-war',type:'kingdom-war',title:'Guerra dos Reinos',description:'(cause dano, apoie aliados ou defenda/dispute território; cada edição conta uma vez por tripulação)',progress:0,target:1,xp:200,coins:10,capacity:16,endsAt:endAt,completedAt:null},
 ],futureMissions:[]};
const profession={profession:'doctor',level:4,experience:1950,levelStartXp:1800,nextLevelXp:2800,choices,week:{startAt:now,endAt,earnedXp:150,limit:1000,objectives:[
 {id:'donation',title:'Contribuição à Tripulação',description:'Doe Berry à tesouraria.',progress:200,target:4900,xp:150,status:'active',available:true},
 {id:'hunt',title:'Caçada Especial',description:'Derrote monstros de nível 77 (em mapas de caçada acessíveis).',progress:140,target:882,xp:250,status:'active',available:true},
 {id:'collection',title:'O Manual Perdido',description:'Colete Páginas do Manual de Cirurgia ao derrotar Satori (chance por abate: 10%).',progress:14,target:117,xp:400,status:'active',available:true,material:{name:'Páginas do Manual de Cirurgia',icon:'assets/ui/crew/professional-surgery-manual-pages.png',quantity:14}},
 {id:'prison',title:'Desafio em Impel Down',description:'Conclua o andar 13 de Impel Down.',progress:1,target:1,xp:200,status:'complete',available:true},
 {id:'war',title:'Guerra dos Reinos',description:'Participe da Guerra dos Reinos (cause dano, apoie aliados ou defenda/dispute território; uma edição nesta semana).',progress:0,target:1,xp:200,status:'active',available:true,optional:true},
 ]}};
const crew={serverNow:now,blockedUntil:null,group,listing:[],invites:[],applications:[],donation:{used:200,limit:1000,resetsAt:endAt},coins:{balance:138,price:100,claims:[{id:'mission-donations',title:'Riqueza do Convés',coins:25}]},contribution:200};
const fixtures={crew,profession};
const css=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"[^>]*>/g)].map(m=>m[0]).join('\n');
const helpStyles=css.includes('href="hud-context-help.css')?'':'<link rel="stylesheet" href="hud-context-help.css">';
const shell='<div id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay hud-density crew-mode" role="dialog" aria-modal="true" data-ui-panel="crew"><div class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE · MENU</small><h2 id="dialogTitle">Tripulação</h2></div><span id="crewContributionBalance" class="crew-header-wallet" hidden></span><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body"></div></div></div></div>';
function html(){
 const vessel=fs.existsSync(path.join(root,'crew-vessel.js'))?'<script src="crew-vessel.js"></script>':'';
 return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+css+helpStyles+'<style>body{margin:0;background:#10212b}</style>'+shell+
 '<script src="ui-system.js"></script><script src="hud-context-help.js"></script><script src="contracts-board.js"></script><script src="crew-flag.js"></script><script src="cp9-monsters.js"></script><script src="thriller-monsters.js"></script><script src="sabaody-monsters.js"></script><script src="prepared-dungeon-bosses.js"></script><script src="boss-dungeon-system.js"></script>'+vessel+'<script src="crew-ui.js"></script><script>'+String.raw`
 let controller,fixtureData;window.sent=[];window.reviewed=[];window.acceptReview=null;
 const body=document.querySelector('#dialogBody'),overlay=document.querySelector('#panelOverlay');
 window.mount=async function({kind='crew',warehouse=2,role='captain',professionChosen=true,treasury=200000}={}){
   controller?.close();body.innerHTML='';window.sent=[];window.reviewed=[];window.acceptReview=null;
   fixtureData=await (await fetch('/fixture')).json();
   const g=fixtureData.crew.group;g.role=role;g.facilities.warehouse=warehouse;g.shop.rankC={requiredWarehouseLevel:3,warehouseLevel:warehouse,unlocked:warehouse>=3};
   g.treasury=treasury;
   if(!professionChosen)fixtureData.profession.profession=null;
   overlay.className='overlay hud-density '+(kind==='professional'?'contracts-mode':'crew-mode');overlay.dataset.uiPanel=kind==='professional'?'contracts':'crew';
   document.querySelector('#dialogTitle').textContent=kind==='professional'?'Quadro de Contratos':'Tripulação';
   if(kind==='professional'){
     body.innerHTML=MareContractsBoard.render({quests:[],period:'professional'});
     const board=body.querySelector('[data-contract-board]'),tabs=board.querySelector('.contracts-tabs');
     for(const tab of tabs.querySelectorAll('button'))tab.setAttribute('aria-pressed','false');
     tabs.insertAdjacentHTML('beforeend','<button type="button" class="contract-tab ui-button" data-contract-period="professional" aria-pressed="true"><span>PROFISSIONAIS</span></button>');
     board.classList.add('contracts-professional');board.querySelector('.contracts-footer').hidden=true;
     const host=board.querySelector('.contracts-list');
     if(MareCrewUI.bindContracts)window.contractController=MareCrewUI.bindContracts(host,{data:fixtureData.profession,group:g,onChoose:id=>{reviewed.push({title:'Escolher profissão permanente?',message:id});}});
     else host.innerHTML=MareCrewUI.contracts(fixtureData.profession,{group:g});
     return;
   }
   controller=MareCrewUI.create({body,headerBalance:document.querySelector('#crewContributionBalance'),read:async()=>structuredClone(fixtureData),
     command:async(action,payload)=>{sent.push({action,payload});if(action==='crew.appearance')g.shipAppearance=payload.appearance;if(action==='crew.profession')fixtureData.profession.profession=payload.profession;},
     confirm:(title,message,accept)=>{reviewed.push({title,message});window.acceptReview=accept;},selfId:()=> 'self',available:()=>true,canWrite:()=>true,
     art:{hull:{1:{src:'assets/ui/crew/hull-1.png',flagX:55,flagY:6},2:{src:'assets/ui/crew/hull-2.png',flagX:39.4,flagY:2.5},3:{src:'assets/ui/crew/hull-3.png',flagX:48,flagY:3}}}});
   controller.open();
 };
 window.fixtureState=()=>structuredClone(fixtureData);
 window.updateProfessionalProgress=(value)=>{fixtureData.profession.week.objectives.find(x=>x.id==='hunt').progress=value;window.contractController.update(fixtureData.profession,fixtureData.crew.group);};
 `+'</script></html>';
}
const mime={'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/fixture'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(fixtures));}
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html());}
 const file=path.resolve(root,'.'+decodeURIComponent(u.pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end('Not found');}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
async function navigate(page,view){await page.locator('.crew-nav [data-crew-view="'+view+'"]').click();}
async function selectContract(page,id){
 const card=page.locator('[data-professional-contract="'+id+'"]');
 for(let i=0;i<6;i++){
   if(await card.count()&&await card.isVisible()){await card.click();return;}
   const next=page.locator('[data-crew-action="contract-next"]');
   if(!await next.count()||!await next.isEnabled())break;
   await next.click();
 }
 assert.fail('Professional contract '+id+' is unreachable through the compact controls');
}
async function waitForProfessionArt(page){
 await page.waitForFunction(()=>[...document.querySelectorAll('.crew-profession-card')].filter(card=>card.getClientRects().length).every(card=>{const img=card.querySelector('img');return !img||img.complete&&img.naturalWidth>0;}));
}
async function assertProfessionCardsFit(page){
 const clipped=await page.locator('.crew-profession-card').evaluateAll(cards=>cards.filter(card=>card.getClientRects().length).flatMap(card=>{const box=card.getBoundingClientRect();return [...card.children].filter(child=>{const r=child.getBoundingClientRect();return r.top<box.top-1||r.bottom>box.bottom+1||r.left<box.left-1||r.right>box.right+1;}).map(child=>({profession:card.dataset.value,content:child.tagName.toLowerCase(),cardHeight:box.height,childHeight:child.getBoundingClientRect().height}));}));
 assert.equal(clipped.length,0,'Profession portraits and benefits are clipped before permanent selection: '+clipped.map(row=>row.profession+'/'+row.content).join(', '));
}
async function assertPanelFits(page,selector){
 const box=await page.evaluate(selector=>{const e=document.querySelector(selector),body=document.querySelector('#dialogBody'),w=document.querySelector('.crew-window');if(!e)return null;const a=e.getBoundingClientRect(),b=body.getBoundingClientRect();return {top:a.top,bottom:a.bottom,left:a.left,right:a.right,panelTop:b.top,panelBottom:b.bottom,panelLeft:b.left,panelRight:b.right,overflow:w?w.scrollHeight-w.clientHeight:0};},selector);
 assert(box&&box.top>=box.panelTop-1&&box.bottom<=box.panelBottom+1&&box.left>=box.panelLeft-1&&box.right<=box.panelRight+1&&box.overflow<=2,selector+' requires whole-panel scrolling: '+JSON.stringify(box));
}
async function assertContractsProfileFits(page){
 const profile=page.locator('.contracts-list .crew-profession-summary');
 await profile.locator('.crew-profession-portrait img').evaluate(img=>img.decode());
 assert.match(await profile.innerText(),/Médico/);
 assert.match(await profile.innerText(),/XP para o próximo nível/);
 const visible=await profile.evaluate(card=>{
   const list=card.closest('.contracts-list'),viewport=list.getBoundingClientRect(),box=card.getBoundingClientRect();
   return box.top>=viewport.top-1&&box.bottom<=viewport.bottom+1&&box.left>=viewport.left-1&&box.right<=viewport.right+1;
 });
 assert(visible,'The entire profession summary must be visible without scrolling the contracts list');
}
async function fresh(page,options){await page.evaluate(options=>mount(options),options);if(options?.kind!=='professional')await page.locator('.crew-nav').waitFor();}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const errors=[],results=[],layoutMetrics=[];
 try{
 const page=await browser.newPage({viewport:{width:1440,height:950}});page.setDefaultTimeout(4000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://**/*',r=>r.abort());await page.goto('http://127.0.0.1:'+server.address().port+'/');
 const check=async(name,fn)=>{if(process.env.MARE_TEST_FILTER&&!new RegExp(process.env.MARE_TEST_FILTER,'i').test(name))return;try{await page.setViewportSize({width:1440,height:950});await fn();results.push({name,ok:true});}catch(e){results.push({name,ok:false,error:e.message});}};
 await check('Profession benefit help preserves the active source and reading through refresh without changing contracts',async()=>{
   await fresh(page,{});await navigate(page,'profession');
   const help=page.locator('.crew-profession-collective h3 [data-hud-help="crew-profession-help"]');
   assert.equal(await help.count(),1,'the three general explanations need one contextual help in the benefit heading');
   const helpColor=await help.evaluate(node=>getComputedStyle(node).color.match(/[\d.]+/g).slice(0,3).map(Number));
   assert(helpColor[0]>helpColor[1]+40&&helpColor[0]>helpColor[2]+40,'the contextual question mark stays red through the real crew stylesheet cascade');
   const benefit=page.locator('.crew-benefit-summary[data-profession-benefit="doctor"]'),profile=page.locator('.crew-profession-summary');
   assert.match(await benefit.innerText(),/\+6%[\s\S]*Doutora do Porto · Nv\. 7[\s\S]*Enfermaria Nv\. 2 · Nível aproveitado: 4 de 7[\s\S]*Limitado pela instalação/);
   assert.equal(await profile.locator('progress').getAttribute('value'),'150');
   assert.equal(await profile.locator('progress').getAttribute('max'),'1000');
   assert.match(await profile.locator('.crew-profession-next').innerText(),/850 XP/);
   assert.equal(await profile.locator('.crew-profession-potential,.crew-profession-personal').count(),0,'general explanations leave the permanent profile reading');
   const contractsBefore=await page.locator('.crew-profession-contracts').evaluate(node=>node.outerHTML),stateBefore=await page.evaluate(()=>fixtureState());
   await help.click();const popup=page.locator('#hudContextHelp');await popup.waitFor({state:'visible'});
   assert.match(await popup.innerText(),/Vale para todos os membros\. O maior nível da profissão é aproveitado até o limite da instalação\./);
   assert.match(await popup.innerText(),/Até \+15% de vida recuperada por poções/);
   assert.match(await popup.innerText(),/A profissão e seu progresso acompanham o personagem ao sair da tripulação\./);
   assert.deepEqual(await page.evaluate(()=>fixtureState()),stateBefore,'opening help cannot change XP, rewards or the profession');
   await page.evaluate(async()=>{
     const group=fixtureData.crew.group;group.members.find(member=>member.id==='peer').name='Doutora da Maré';group.members.find(member=>member.id==='peer').profession.level=8;group.facilities.infirmary=3;group.benefits.doctor=.09;
     fixtureData.profession.choices.find(choice=>choice.id==='doctor').benefit='Até +18% de vida recuperada por poções <b>extra</b>';await controller.refresh();
   });
   await popup.waitFor({state:'visible'});
   assert.equal(await help.getAttribute('aria-expanded'),'true','an incoming crew update preserves the opened help');
   assert.match(await popup.innerText(),/Até \+18% de vida recuperada por poções/,'help reads the current profession description after repaint');
   assert.match(await popup.innerText(),/<b>extra<\/b>/,'dynamic help descriptions remain text');
   assert.equal(await popup.locator('section p b').count(),0,'dynamic text cannot become template markup');
   assert.match(await benefit.innerText(),/\+9%[\s\S]*Doutora da Maré · Nv\. 8[\s\S]*Enfermaria Nv\. 3 · Nível aproveitado: 6 de 8[\s\S]*Limitado pela instalação/);
   assert.equal(await profile.locator('progress').getAttribute('value'),'150');
   assert.equal(await page.locator('.crew-profession-contracts').evaluate(node=>node.outerHTML),contractsBefore,'benefit updates cannot reorganize or modify weekly contracts');
   await page.keyboard.press('Escape');await popup.waitFor({state:'hidden'}).catch(error=>{throw new Error('Escape after repaint: '+error.message);});assert.equal(await help.evaluate(node=>node===document.activeElement),true,'Escape restores the current trigger after repaint');
   await help.click();await popup.waitFor({state:'visible'});await navigate(page,'missions');await popup.waitFor({state:'hidden'}).catch(error=>{throw new Error('Mission navigation: '+error.message);});
   await navigate(page,'profession');await help.click();await popup.waitFor({state:'visible'});await page.evaluate(()=>controller.close());await popup.waitFor({state:'hidden'}).catch(error=>{throw new Error('Controller close: '+error.message);});
   assert.deepEqual(await page.evaluate(()=>sent),[]);
   await fresh(page,{kind:'professional'});
   assert.equal(await page.locator('[data-hud-help="crew-profession-help"]').count(),0,'the separate Contracts HUD keeps its existing presentation');
   assert.equal(await page.locator('.crew-profession-potential,.crew-profession-personal').count(),2);
 });
 await check('Collective missions show the complete selectable page on phones and keep rewards reachable',async()=>{
   for(const width of [390,320]){
     await page.setViewportSize({width,height:844});await fresh(page,{});await navigate(page,'missions');
     assert.equal(await page.locator('.crew-mission:visible').count(),3,'all objectives on the current page must be directly selectable on phones');
     assert.equal(await page.locator('.crew-mission-pager').count(),0,'three missions fit on one page');
     assert.equal(await page.locator('.crew-nav>button:visible').count(),8,'all crew areas remain available');
     assert.deepEqual(await page.locator('.crew-nav>button').evaluateAll(buttons=>buttons.filter(button=>button.scrollWidth>button.clientWidth+1).map(button=>button.textContent)),[],'tab labels remain readable without cutting a word');
     await page.locator('[data-crew-mission="mission-bosses"]').click();
     const detail=page.locator('[data-crew-mission-detail="mission-bosses"]');
     assert.match(await detail.locator('.crew-mission-rewards').innerText(),/700 XP[\s\S]*35/);
     assert.equal(await page.locator('.crew-mission-grid .crew-mission-rewards').count(),0,'rewards are read once in the selected detail');
     const rules=detail.locator('.crew-mission-rules summary');await rules.focus();await rules.press('Enter');
     assert.equal(await detail.locator('.crew-mission-rules').evaluate(node=>node.open),true);
     assert.match(await detail.locator('.crew-mission-rules').innerText(),/Impel Down, Boss Semanal e Sete Lâminas não contam/);
     const reach=await rules.evaluate(node=>{node.scrollIntoView({block:'nearest'});const r=node.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return hit===node||node.contains(hit);});
     assert.equal(reach,true,'rules must be reachable through the single window scroll');
     const scrollBeforeRefresh=await page.evaluate(()=>{const body=document.querySelector('#dialogBody');body.scrollTop=body.scrollHeight;return body.scrollTop;});
     await page.evaluate(async()=>{fixtureData.crew.group.xp+=1;await controller.refresh();});
     assert.equal(await detail.locator('.crew-mission-rules').evaluate(node=>node.open),true,'an incoming crew update keeps the opened rules');
     assert.equal(await page.locator('#dialogBody').evaluate(node=>node.scrollTop),scrollBeforeRefresh,'an incoming crew update keeps the reading position in the expanded detail');
     assert.equal(await rules.evaluate(node=>document.activeElement===node),true,'keyboard focus stays on the opened help');
     const internalScroll=await page.locator('.crew-window [class]').evaluateAll(nodes=>nodes.filter(node=>['auto','scroll'].includes(getComputedStyle(node).overflowY)&&node.scrollHeight>node.clientHeight+2).map(node=>node.className));
     assert.deepEqual(internalScroll,[],'mission detail must not be clipped into a second scrolling pane');
   }
   await page.setViewportSize({width:1440,height:950});
 });
 await check('Collective mission filters keep pagination and reward commands intact',async()=>{
   for(const width of [390,1440]){
   await page.setViewportSize({width,height:844});await fresh(page,{});await navigate(page,'missions');const before=await page.evaluate(()=>fixtureState());
   await page.locator('[data-crew-action="mission-filter"][data-value="all"]').click();
   assert.equal(await page.locator('.crew-mission:visible').count(),3);
   assert.equal(await page.locator('.crew-mission-pager').count(),1,'a fourth mission needs page navigation');
   await page.locator('[data-crew-action="mission-next"]').click();
   assert.equal(await page.locator('[data-crew-mission-detail]').getAttribute('data-crew-mission-detail'),'mission-war');
   await page.locator('[data-crew-action="mission-prev"]').click();
   assert.equal(await page.locator('[data-crew-mission-detail]').getAttribute('data-crew-mission-detail'),'mission-kills');
   await page.locator('[data-crew-action="mission-filter"][data-value="completed"]').click();
   assert.equal(await page.locator('[data-crew-mission-detail]').getAttribute('data-crew-mission-detail'),'mission-donations');
   assert.match(await page.locator('.crew-mission-detail .crew-mission-rewards').innerText(),/450 XP[\s\S]*25/);
   assert.deepEqual(await page.evaluate(()=>fixtureState()),before,'selection, filters and pages cannot mutate progress');
   await page.locator('.crew-mission-detail [data-crew-action="claim-coins"]').click();
   await page.waitForFunction(()=>sent.length===1);
   assert.deepEqual(await page.evaluate(()=>sent),[{action:'crew.claim-coins',payload:{missionId:'mission-donations'}}]);
   }
 });
 await check('Rank C blocked at warehouse 2 despite enough contribution coins',async()=>{
   await fresh(page,{warehouse:2});await navigate(page,'store');
   const buy=page.locator('[data-crew-action="buy-fragment"]');await buy.waitFor();
   assert.equal(await buy.isDisabled(),true,'Rank C must require warehouse level 3');
   assert.match(await page.locator('.crew-store').innerText(),/Armazém[\s\S]*(?:Nv\.|nível|Nível)[\s\S]*3/u);
   assert.equal((await page.evaluate(()=>sent)).length,0);
   assert.equal(await page.locator('[data-crew-action="claim-coins"]').isEnabled(),true,'Warehouse restriction must not block earned contribution rewards');
 });
 await check('Rank C enabled at warehouse 3 and still costs 100 coins',async()=>{
   await fresh(page,{warehouse:3});await navigate(page,'store');
   assert.equal(await page.locator('[data-crew-action="buy-fragment"]').isEnabled(),true);
   await page.locator('[data-crew-action="buy-fragment"]').click();
   assert.equal((await page.evaluate(()=>sent)).length,0,'A purchase waits for review');
   assert.match((await page.evaluate(()=>reviewed))[0].message,/100/);
   await page.evaluate(()=>acceptReview());
   assert.deepEqual(await page.evaluate(()=>sent),[{action:'crew.buy-fragment',payload:{}}]);
 });
 await check('Collective mission explains the actual event instead of undefined eligibility',async()=>{
   await fresh(page,{});await navigate(page,'missions');
   const text=await page.locator('.crew-panel-inner').innerText();
   assert.doesNotMatch(text,/elegíve(?:l|is)/iu,'Replace undefined eligibility with parenthesized criteria');
   assert.match(text,/\([^)]*(?:caçadas|Party)[^)]*\)/u,'Hunt requirements must be visible in parentheses');
 });

 await check('Profession preview does not commit until separate confirmation',async()=>{
   await fresh(page,{professionChosen:false});await navigate(page,'profession');
   const preview=page.locator('[data-crew-action="profession-preview"][data-value="doctor"]');
   assert.equal(await preview.count(),1,'Each profession needs a non-destructive preview action');
   await preview.click();
   assert.deepEqual(await page.evaluate(()=>sent),[]);
   assert.deepEqual(await page.evaluate(()=>reviewed),[],'Preview must not open the permanent selection review');
   assert.equal((await page.evaluate(()=>fixtureState())).profession.profession,null);
   await waitForProfessionArt(page);
   await page.screenshot({path:path.join(out,'profession-selection-1440.png'),animations:'disabled'});
   await assertProfessionCardsFit(page);
   const confirm=page.locator('[data-crew-action="profession-confirm"]');
   await confirm.click();
   assert.equal((await page.evaluate(()=>sent)).length,0);
   assert.equal((await page.evaluate(()=>reviewed)).length,1);
   await page.evaluate(()=>acceptReview());
   assert.deepEqual(await page.evaluate(()=>sent),[{action:'crew.profession',payload:{profession:'doctor'}}]);
 });
 await check('Profession details separate personal progress from the crew specialist',async()=>{
   await fresh(page,{});await navigate(page,'profession');
   const text=await page.locator('.crew-panel-inner').innerText();
   assert.match(text,/Doutora do Porto/,'Highest profession member must be visible');
   assert.match(text,/Enfermaria/,'The facility limiting the effective bonus must be visible');
   const xp=page.locator('progress[aria-label^="XP profissional"]');
   assert.equal(await xp.getAttribute('value'),'150');
   assert.equal(await xp.getAttribute('max'),'1000');
   assert.match(text,/6%/,'The server effective bonus is used, not the personal or highest level directly');
 });
 await check('Professional contracts keep identical progress in both HUDs and react to a shared update',async()=>{
   await fresh(page,{});await navigate(page,'profession');
   const card=page.locator('[data-professional-contract="hunt"]');
   assert.equal(await card.count(),1,'Compact contract selectors must expose each objective');
   await card.click();
   assert.equal(await page.locator('[data-professional-contract-detail]').getAttribute('data-professional-contract-detail'),'hunt');
   let progress=page.locator('.crew-objective:has([data-professional-contract="hunt"]) progress');
   assert.equal(await progress.getAttribute('value'),'140');assert.equal(await progress.getAttribute('max'),'882');
   const before=await page.evaluate(()=>fixtureState());
   await fresh(page,{kind:'professional'});
   assert.equal(await page.locator('.crew-contracts').count(),1);
   await page.locator('[data-professional-contract="hunt"]').click();
   progress=page.locator('.crew-objective:has([data-professional-contract="hunt"]) progress');
   assert.equal(await progress.getAttribute('value'),'140');assert.equal(await progress.getAttribute('max'),'882');
   assert.deepEqual((await page.evaluate(()=>fixtureState())).profession,before.profession,'Selecting details must not award XP or create a separate progress state');
   await page.evaluate(()=>updateProfessionalProgress(151));
   assert.equal(await progress.getAttribute('value'),'151');assert.equal(await progress.getAttribute('max'),'882');
   assert.deepEqual(await page.evaluate(()=>sent),[]);
 });
 await check('Collective mission selection exposes full criteria without changing progress',async()=>{
   await fresh(page,{});await navigate(page,'missions');const before=await page.evaluate(()=>fixtureState());
   const bosses=page.locator('[data-crew-mission="mission-bosses"]');
   assert.equal(await bosses.count(),1,'Every mission needs selectable details');await bosses.click();
   const detail=page.locator('[data-crew-mission-detail]');
   assert.match(await detail.innerText(),/Masmorra de Chefes/);
   assert.match(await detail.innerText(),/\([^)]*chefes[^)]*\)/iu);
   assert.equal(await page.locator('.crew-mission[data-selected="true"] progress').getAttribute('value'),'5');
   assert.equal(await page.locator('.crew-mission[data-selected="true"] progress').getAttribute('max'),'32');
   assert.deepEqual(await page.evaluate(()=>fixtureState()),before);
   await page.locator('[data-crew-mission="mission-war"]').click();
   assert.match(await detail.innerText(),/Guerra dos Reinos/);assert.match(await detail.innerText(),/\([^)]*(?:dano|território)[^)]*\)/iu);
   assert.equal(await page.locator('.crew-mission[data-selected="true"] progress').getAttribute('max'),'1');
   assert.deepEqual(await page.evaluate(()=>fixtureState()),before);
 });
 await check('Donation shortcuts respect the daily quota and require review even for the full amount',async()=>{
   await fresh(page,{});await navigate(page,'treasury');
   const amount=page.locator('input[name=amount]');
   await page.getByRole('button',{name:'+500',exact:true}).click();
   assert.equal(await amount.inputValue(),'500');
   await page.getByRole('button',{name:'+500',exact:true}).click();
   assert.equal(await amount.inputValue(),'800');
   await amount.fill('42');
   await page.getByRole('button',{name:'Cota máxima'}).click();
   assert.equal(await amount.inputValue(),'800');
   await page.getByRole('button',{name:'Doar Berry'}).click();
   assert.deepEqual(await page.evaluate(()=>sent),[]);
   await page.evaluate(()=>acceptReview());
   await page.waitForFunction(()=>sent.length===1);
   assert.deepEqual(await page.evaluate(()=>sent),[{action:'crew.donate',payload:{amount:800}}]);
 });
 await check('Recruiting controls send only the chosen entry rule and level on save',async()=>{
   await page.setViewportSize({width:390,height:844});await fresh(page,{});await navigate(page,'recruitment');
   await page.getByRole('radio',{name:'Entrada livre'}).click();
   await page.getByRole('button',{name:'Aumentar nível mínimo'}).click();
   assert.equal(await page.locator('input[name=minLevel]').inputValue(),'11');
   assert.deepEqual(await page.evaluate(()=>sent),[]);
   await page.locator('[data-crew-form=recruitment] button[type=submit]').click();
   await page.waitForFunction(()=>sent.length===1);
   assert.deepEqual(await page.evaluate(()=>sent),[{action:'crew.recruitment',payload:{policy:'open',minLevel:11}}]);
 });
 await check('Shipyard quotes the remaining balance or shortfall for the selected work before confirmation',async()=>{
   await fresh(page,{treasury:100000});await navigate(page,'ship');
   const detail=page.locator('.crew-ship-detail'),upgrade=detail.locator('[data-crew-action="upgrade"]');
   assert.match(await detail.innerText(),/Faltam\s+50\.000 Berry/i);
   assert(await upgrade.isDisabled());
   await page.locator('[data-crew-facility="infirmary"]').click();
   assert.match(await detail.innerText(),/Saldo após a obra\s+25\.000 Berry/i);
   await upgrade.click();
   assert.deepEqual(await page.evaluate(()=>sent),[]);
   await page.evaluate(()=>acceptReview());
   await page.waitForFunction(()=>sent.length===1);
   assert.deepEqual(await page.evaluate(()=>sent),[{action:'crew.upgrade',payload:{facility:'infirmary',expectedLevel:2}}]);
 });
 await check('Shipyard keeps all seven destinations in reach without sideways scrolling on phones',async()=>{
   for(const width of [320,390]){
     await page.setViewportSize({width,height:844});await fresh(page,{});await navigate(page,'ship');
     await page.evaluate(()=>document.fonts.ready);
     const list=page.locator('.crew-facilities');
     assert.equal(await list.getByRole('button').count(),7);
     assert(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Installations require horizontal scrolling');
     await list.getByRole('button',{name:/Armazém/}).click();
     await page.locator('[data-crew-action="ship-preview"][data-value="next"]').click();
     assert.match(await page.locator('.crew-ship-caption').innerText(),/Armazém.*3/);
     await page.locator('[data-crew-action="ship-panel"][data-value="details"]').click();
     assert.match(await page.locator('.crew-ship-detail').innerText(),/Rank C/);
     assert.deepEqual(await page.evaluate(()=>sent),[]);
   }
 });
 await check('Ship motion carries the flag and deck together, pauses across previews and respects reduced motion',async()=>{
   await page.emulateMedia({reducedMotion:'no-preference'});
   try{
     await fresh(page,{});await navigate(page,'ship');
     const ship=page.locator('.crew-ship-vessel');
     const moving=()=>ship.evaluate(el=>el.getAnimations().some(a=>a.playState==='running'));
     assert(await moving(),'The vessel should rock as a single unit');
     const flag=await ship.locator('.crew-ship-sail-design').first().getAttribute('src');
     assert.match(flag,/^data:image\/png/);
     await page.getByRole('button',{name:'Pausar movimento do navio'}).click();
     assert.equal(await moving(),false);
     await page.locator('[data-crew-facility="galley"]').click();
     await page.locator('[data-crew-action="ship-preview"][data-value="next"]').click();
     assert.equal(await moving(),false);
     assert.equal(await ship.locator('[data-vessel-layer=galley]').getAttribute('data-level'),'2');
     assert.equal(await ship.locator('.crew-ship-sail-design').first().getAttribute('src'),flag);
     await page.getByRole('button',{name:'Animar navio'}).click();
     assert(await moving());
     await page.emulateMedia({reducedMotion:'reduce'});
     assert.equal(await moving(),false);
     assert.deepEqual(await page.evaluate(()=>sent),[]);
   }finally{await page.emulateMedia({reducedMotion:'no-preference'});}
 });
 await check('Shipyard magnifies the selected installation and its next stage without replacing the ship',async()=>{
   await fresh(page,{});await navigate(page,'ship');
   await page.locator('[data-crew-facility="infirmary"]').click();
   const waitForImages=()=>page.locator('.crew-ship-stage img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
   await waitForImages();
   const enlarged=page.locator('.crew-ship-stage img[src$="infirmary-2.webp"]:visible');
   assert.equal(await enlarged.count(),2,'Deck and enlarged installation must both be visible');
   await page.locator('[data-crew-action="ship-preview"][data-value="next"]').click();
   await waitForImages();
   assert.equal(await enlarged.count(),0);
   const sizes=await page.locator('.crew-ship-stage img[src$="infirmary-3.webp"]:visible').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width));
   assert.equal(sizes.length,2);
   assert(Math.max(...sizes)>Math.min(...sizes)*1.5);
 });
 await check('Selected ship tab stays inside the scaled HUD on phones',async()=>{
   await page.setViewportSize({width:390,height:844});await fresh(page,{});await navigate(page,'ship');
   const tab=await page.locator('.crew-nav [aria-pressed=true]').boundingBox(),nav=await page.locator('.crew-nav').boundingBox();
   assert(tab.x>=nav.x-1&&tab.x+tab.width<=nav.x+nav.width+1,'Selected tab is clipped');
 });
 await check('Ship preview does not mutate facilities or send an upgrade command',async()=>{
   await fresh(page,{});await navigate(page,'ship');await page.locator('[data-crew-facility="infirmary"]').click();
   const before=await page.evaluate(()=>fixtureState());
   const next=page.locator('[data-crew-action="ship-preview"][data-value="next"]');
   assert.equal(await next.count(),1,'Use the same ship scene for current/next preview');await next.click();
   assert.deepEqual(await page.evaluate(()=>fixtureState()),before);assert.deepEqual(await page.evaluate(()=>sent),[]);
   const scene=page.locator('.crew-ship-scene');assert.equal(await scene.count(),1,'No second ship pushes the HUD down');
   await page.locator('[data-crew-action="ship-preview"][data-value="current"]').click();
   assert.deepEqual(await page.evaluate(()=>fixtureState()),before);
 });
 await check('Captain can preview and apply cosmetic ship appearance separately',async()=>{
   await fresh(page,{});await navigate(page,'ship');const before=await page.evaluate(()=>fixtureState());
   await page.locator('.crew-ship-appearances > summary').click();
   const preview=page.locator('[data-crew-action="ship-appearance-preview"][data-value="corsair"]');
   assert.equal(await preview.count(),1);await preview.click();
   assert.deepEqual(await page.evaluate(()=>fixtureState()),before);assert.deepEqual(await page.evaluate(()=>sent),[]);
   await page.locator('[data-crew-action="ship-appearance-apply"]').click();
   if(await page.evaluate(()=>typeof acceptReview==='function'))await page.evaluate(()=>acceptReview());
   await page.waitForFunction(()=>sent.length===1);
   assert.deepEqual(await page.evaluate(()=>sent),[{action:'crew.appearance',payload:{appearance:'corsair'}}]);
   const after=await page.evaluate(()=>fixtureState());assert.deepEqual(after.crew.group.facilities,before.crew.group.facilities);
   assert.equal(after.crew.group.treasury,before.crew.group.treasury);assert.equal(after.crew.group.shipAppearance,'corsair');
 });
 await check('Members cannot apply ship appearance changes',async()=>{
   await fresh(page,{role:'member'});await navigate(page,'ship');
   const apply=page.locator('[data-crew-action="ship-appearance-apply"]');
   assert.equal(await apply.count()===0||await apply.isDisabled(),true,'Only captain may change the persistent appearance');
   assert.deepEqual(await page.evaluate(()=>sent),[]);
 });


 for(const width of [1440,390])await check('Crew navigation and full content stay accessible at '+width+'px',async()=>{
   await page.setViewportSize({width,height:width===390?844:950});await fresh(page,{});
   const layoutIssues=[];
   const checkFit=async selector=>{try{await assertPanelFits(page,selector);}catch(error){layoutIssues.push(error.message);}};
   for(const view of ['overview','missions','profession','ship']){
     if(view!=='overview')await navigate(page,view);
     await page.evaluate(()=>document.fonts.ready);
     const geometry=await page.evaluate(()=>{
       const window=document.querySelector('.crew-window'),body=document.querySelector('#dialogBody'),dialog=document.querySelector('#panelOverlay>.dialog');
       const rect=dialog.getBoundingClientRect();
       const trace=selector=>{const node=document.querySelector(selector);if(!node)return null;const css=getComputedStyle(node),r=node.getBoundingClientRect();return {selector,x:r.x,y:r.y,width:r.width,height:r.height,clientHeight:node.clientHeight,scrollHeight:node.scrollHeight,maxHeight:css.maxHeight,minHeight:css.minHeight,display:css.display,font:css.font,lineHeight:css.lineHeight,padding:css.padding,gap:css.gap,overflowY:css.overflowY};};
       return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,dialogLeft:rect.left,dialogRight:rect.right,
         windowOverflow:window.scrollHeight-window.clientHeight,bodyOverflow:body.scrollHeight-body.clientHeight,
         trace:['#panelOverlay>.dialog','#dialogBody','.crew-window','.crew-banner','.crew-profession-summary','.crew-benefit-summary','.crew-profession-contracts','.crew-ship-stage','.crew-ship-scene','.crew-ship-detail'].map(trace).filter(Boolean),
         tabs:[...document.querySelectorAll('.crew-nav>button')].map(e=>{const r=e.getBoundingClientRect();return {y:r.y,bottom:r.bottom};})};
     });
     layoutMetrics.push({width,view,...geometry});
     if(!(geometry.documentWidth<=width+1&&geometry.dialogLeft>=-1&&geometry.dialogRight<=width+1))layoutIssues.push(view+': HUD must fit the viewport horizontally');
     if(view!=='missions'&&!geometry.tabs.every(r=>Math.abs(r.y-geometry.tabs[0].y)<2))layoutIssues.push(view+': retain a horizontal tab row');
     if(view!=='missions'&&!(geometry.windowOverflow<=2&&geometry.bodyOverflow<=2))layoutIssues.push(view+': whole-panel scroll '+geometry.windowOverflow+'px; body '+geometry.bodyOverflow+'px');
     await page.screenshot({path:path.join(out,view+'-'+width+'.png'),animations:'disabled'});
     if(width===390){
       if(view==='overview'){await page.locator('[data-crew-action="overview-panel"][data-value="benefits"]').click();await checkFit('.crew-overview-benefits');await page.screenshot({path:path.join(out,'overview-benefits-390.png'),animations:'disabled'});}
       if(view==='profession'){await page.locator('[data-crew-action="profession-panel"][data-value="profile"]').click();assert.match(await page.locator('.crew-profession-collective').innerText(),/Doutora do Porto/);await checkFit('.crew-profession-collective');await page.screenshot({path:path.join(out,'profession-profile-390.png'),animations:'disabled'});await page.locator('[data-crew-action="profession-panel"][data-value="contracts"]').click();await checkFit('.crew-profession-contracts');}
       if(view==='ship'){await page.locator('[data-crew-action="ship-panel"][data-value="details"]').click();await checkFit('.crew-ship-detail');assert.equal(await page.locator('[data-crew-action="upgrade"]').isVisible(),true);await page.screenshot({path:path.join(out,'ship-details-390.png'),animations:'disabled'});}
     }
   }
   await navigate(page,'recruitment');assert.equal(await page.locator('.crew-nav [data-crew-view="recruitment"]').getAttribute('aria-pressed'),'true','Last horizontal tab remains reachable');
   await fresh(page,{kind:'professional'});await selectContract(page,'prison');
   assert.match(await page.locator('[data-professional-contract-detail]').innerText(),/andar 13/);
   await page.screenshot({path:path.join(out,'contracts-professional-'+width+'.png'),animations:'disabled'});
   const docWidth=await page.evaluate(()=>document.documentElement.scrollWidth);assert(docWidth<=width+1,'Professional contracts overflow the viewport');
   if(width===390)await page.getByRole('button',{name:'Minha profissão',exact:true}).click();
   await assertContractsProfileFits(page);
   if(width===390){
     await page.screenshot({path:path.join(out,'contracts-profession-profile-390.png'),animations:'disabled'});
     await page.getByRole('button',{name:'Contratos',exact:true}).click();
     assert.match(await page.locator('[data-professional-contract-detail]').innerText(),/andar 13/);
   }
   await fresh(page,{professionChosen:false});await navigate(page,'profession');
   if(width===390){
     for(let i=0;i<4;i++)await page.locator('[data-crew-action="profession-next"]').click();
     assert.equal(await page.locator('[data-crew-action="profession-preview"][aria-pressed="true"]').getAttribute('data-value'),'navigator');
     assert.deepEqual(await page.evaluate(()=>sent),[],'Browsing all professions must not choose one');
   }
   await waitForProfessionArt(page);
   await page.screenshot({path:path.join(out,'profession-selection-'+width+'.png'),animations:'disabled'});
   try{await assertProfessionCardsFit(page);}catch(error){layoutIssues.push(error.message);}
   await checkFit('.crew-profession-selection');
   layoutMetrics.push({width,view:'selection',cards:await page.evaluate(()=>[...document.querySelectorAll('.crew-profession-card')].map(card=>{const css=getComputedStyle(card),r=card.getBoundingClientRect(),img=card.querySelector('img'),s=getComputedStyle(img),copy=card.querySelector('.crew-profession-card-copy'),c=getComputedStyle(copy);return {width:r.width,height:r.height,minHeight:css.minHeight,maxHeight:css.maxHeight,overflow:css.overflow,img:{width:img.clientWidth,height:img.clientHeight,objectFit:s.objectFit,objectPosition:s.objectPosition,position:s.position},copy:{height:copy.clientHeight,scrollHeight:copy.scrollHeight,position:c.position,maxHeight:c.maxHeight,overflow:c.overflow}};}))});
   assert.deepEqual(layoutIssues,[],'Responsive layout issues');
 });

 await check('Professional summary stays readable at 1366 × 768',async()=>{
   await page.setViewportSize({width:1366,height:768});
   await fresh(page,{kind:'professional'});
   await selectContract(page,'prison');
   await assertContractsProfileFits(page);
   await page.screenshot({path:path.join(out,'contracts-professional-1366.png'),animations:'disabled'});
 });

 fs.writeFileSync(path.join(out,'layout-metrics.json'),JSON.stringify(layoutMetrics,null,2));
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,errors},null,2));
 console.log(JSON.stringify({cases:results.length,passed:results.filter(r=>r.ok).length,results,out},null,2));
 assert.deepEqual(errors,[],'Uncaught browser errors');

 assert.equal(results.filter(r=>!r.ok).length,0,'Crew workspace regressions');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
