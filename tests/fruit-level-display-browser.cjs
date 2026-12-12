'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(require('node:fs').existsSync('/tmp/chromium')?'/tmp/chromium':undefined),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage();page.setDefaultTimeout(3000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<div id="app"><div id="market"></div><div id="social"></div><section id="chat"><div class="chat-tabs"></div><div id="gameLog"></div><form id="chatForm"><input id="chatInput"><button>Enviar</button></form></section></div>');
  for(const name of ['game-tooltips.js','market-online-ui.js','social-ui.js'])await page.addScriptTag({path:path.resolve(__dirname,'..',name)});
  await page.evaluate(()=>{
   const fruit={instanceId:'fruit',id:'fruit',name:'Supa Supa no Mi',category:'fruits',slot:'akuma_no_mi',rarity:'uncommon',rank:'D',level:77,quantity:1,attributes:{},fruitType:'paramecia'},weapon={instanceId:'weapon',id:'weapon',name:'Espada de teste',category:'weapons',slot:'weapon',rarity:'common',level:42,quantity:1,attributes:{attack:1}};
   window.levelItems=[fruit,weapon];
   const listing=item=>({id:item.id,item,seller:{id:'peer',name:'Nami'},quantity:1,mode:'direct',currency:'berry',status:'active',version:1,feeBps:1000,directPrice:1000,createdAt:'2026-12-10T12:00:00Z',expiresAt:'2099-12-11T12:00:00Z'});
   window.market=MareMarketUI.create({body:document.querySelector('#market'),available:()=>true,controlled:()=>true,selfId:()=> 'self',fetch:async view=>view==='badge'?{pending:0}:{entries:levelItems.map(listing),wallet:{available:'10000',reserved:'0',receivable:'0'},page:1,hasMore:false,feeBps:1000,durations:[24],pending:0,notices:[]}});market.open();
   window.social=MareSocialUI.create({body:document.querySelector('#social'),chat:document.querySelector('#chat'),selfId:()=> 'self',available:()=>true,canWrite:()=>true,item:item=>({...item,gear:item.slot==='weapon'}),read:async()=>({letters:[{id:'mail',title:'Entrega de teste',message:'Itens',source:'system',createdAt:'2026-12-10T12:00:00Z',attachments:levelItems}],pending:1})});social.open('mail');
  });
  await page.waitForSelector('.market-listing');await page.waitForSelector('.social-tile');
  const result=await page.evaluate(()=>{
   const card=document.querySelector('[data-market-id="fruit"].market-listing'),gear=document.querySelector('[data-market-id="weapon"].market-listing');
   return {card:card.textContent,gear:gear.textContent,tooltip:MareTooltips.itemHTML(market.tooltip(card.dataset.marketItem).item),fruitMail:document.querySelector('[data-social-item="mail:mail:fruit"]').getAttribute('aria-label'),gearMail:document.querySelector('[data-social-item="mail:mail:weapon"]').getAttribute('aria-label')};
  });
  assert.doesNotMatch(result.card,/\bLV\b|Tier/);assert.match(result.card,/Rank D/);assert.match(result.gear,/LV\. 42/);
  assert.doesNotMatch(result.tooltip,/\bLV\b|Tier/);assert.doesNotMatch(result.fruitMail,/\bLV\b|Tier/);assert.match(result.gearMail,/LV 42/);assert.deepEqual(errors,[]);
  console.log('PASS fruit levels hidden in market cards, listing tooltip and mail; equipment levels preserved');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
