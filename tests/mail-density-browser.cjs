'use strict';
// Real Correio controller, UI button enhancement and stylesheet cascade; only deliveries are fixtures.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(root,'tmp/mail-density');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=[...index.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"[^>]*>/g)].map(m=>m[0]).join('\n');
const shell='<div id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay social-mode hud-density" data-ui-panel="social-mail" role="dialog" aria-modal="true" aria-labelledby="dialogTitle"><div class="dialog"><div class="dialog-header"><div><h2 id="dialogTitle">Correio</h2></div><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body"></div></div></div><section id="fixtureChat" hidden><div class="chat-tabs"></div><div id="gameLog"></div><form id="chatForm"><input id="chatInput"><button>Enviar</button></form></section></div>';
const script=`<script src="ui-system.js"></script><script src="social-ui.js"></script><script>
const now=new Date().toISOString();window.calls=[];let letters=Array.from({length:9},(_,i)=>({
 id:'mail-'+i,source:['dungeon','event','system','market'][i%4],title:['Baú de Morgan','Recompensa da temporada','Entrega do porto','Venda concluída'][i%4]+' '+(i+1),
 message:'Sua recompensa está pronta para resgate. '+('A tripulação reconhece sua jornada e envia os itens conquistados. '.repeat(5))+'<b>Boa viagem!</b>',
 createdAt:now,readAt:i%2?now:null,claimedAt:null,
 attachments:Array.from({length:i===1?5:2},(_,n)=>({id:'item-'+i+'-'+n,name:n?'Pérola da Vitalidade':'Casaco da Marinha',rarity:n?'epic':'rare',level:35,quantity:n?4:1,icon:'assets/ui/inventory-final/icons/equipment.png'}))
}));
window.controller=MareSocialUI.create({body:document.querySelector('#dialogBody'),chat:document.querySelector('#fixtureChat'),available:()=>true,canWrite:()=>true,selfId:()=> 'self',selfName:()=> 'Navegante',item:i=>i,draw:()=>{},mailReceived:()=>{},alert:message=>{throw Error(message)},
 read:async q=>q.view==='badge'?{pending:letters.filter(x=>!x.claimedAt).length}:q.view==='mail'?{pending:letters.filter(x=>!x.claimedAt).length,unread:letters.filter(x=>!x.readAt).length,letters:letters.filter(x=>!x.archived&&!!x.claimedAt===(q.tab==='claimed')),nextCursor:null}:{conversations:[]},
 command:async(action,payload)=>{calls.push({action,payload});if(action==='mail.read')letters.find(l=>l.id===payload.mailId).readAt=now;if(action==='mail.claim')letters.find(l=>l.id===payload.mailId).claimedAt=now;if(action==='mail.archive')letters.find(l=>l.id===payload.mailId).archived=true;return {mail:{claimed:action==='mail.claim'?[payload.mailId]:[]}};}
});document.addEventListener('DOMContentLoaded',()=>controller.open('mail'),{once:true});
</script>`;
const mime={'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+css+'<style>body{margin:0;background:#10212b}</style>'+shell+script+'</html>');}
 const file=path.resolve(root,'.'+decodeURIComponent(u.pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
async function squareAttachments(page){
 await page.waitForFunction(()=>[...document.querySelectorAll('.social-tile img')].filter(img=>img.getClientRects().length).every(img=>img.complete&&img.naturalWidth>0));
 const tiles=await page.locator('.social-tile:visible').evaluateAll(elements=>elements.map(el=>({
  enhanced:el.classList.contains('ui-button'),width:el.offsetWidth,height:el.offsetHeight,minHeight:getComputedStyle(el).minHeight
 })));
 const sizes=[...new Map(tiles.map(x=>[x.width+'x'+x.height,x])).values()];
 assert(tiles.length>0&&tiles.every(x=>x.enhanced),'Attachment buttons receive the real UI enhancement');
 assert(tiles.every(x=>Math.abs(x.width-x.height)<1),'Square attachment slots: '+JSON.stringify(sizes));
 return sizes;
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const metrics=[],errors=[];
 try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.locator('.social-letter').nth(8).waitFor();
 for(const [width,height,minVisible] of [[1440,900,5],[390,844,3],[844,390,1]]){
  await page.setViewportSize({width,height});await page.evaluate(()=>document.fonts.ready);
  const layout=await page.locator('.mail-list').evaluate(list=>{
   const r=list.getBoundingClientRect(),rows=[...list.querySelectorAll('.social-letter')].map(x=>x.getBoundingClientRect());
   return {visible:rows.filter(x=>x.top>=r.top&&x.bottom<=r.bottom).length,rowHeight:rows[0].height,overflow:list.scrollWidth>list.clientWidth+1,right:r.right,bottom:r.bottom};
  });metrics.push({width,height,...layout,attachments:await squareAttachments(page)});
  await page.screenshot({path:path.join(out,'correio-'+width+'.png')});
  assert(layout.visible>=minVisible,'Compact mail shows several complete deliveries: '+JSON.stringify({width,...layout}));
  assert(!layout.overflow&&layout.right<=width+1&&layout.bottom<=height+1,'Mail fits viewport');
 }
 await page.setViewportSize({width:1440,height:900});
 const rows=page.locator('.social-letter'),first=rows.nth(0),second=rows.nth(1);
 assert.equal(await page.locator('.mail-expanded:visible').count(),0,'Full messages start collapsed');
 await first.locator('[data-social-action="mail-toggle"]').click();
 await first.locator('.mail-expanded').waitFor();
 assert.match(await first.locator('.mail-message').textContent(),/<b>Boa viagem!<\/b>/,'Mail message stays literal text');
 assert.equal(await first.locator('.mail-message b').count(),0,'Mail message cannot add markup');
 await page.waitForFunction(()=>document.querySelector('.social-letter').dataset.mailState==='read');
 assert.deepEqual(await page.evaluate(()=>calls.filter(c=>c.action==='mail.read')),[{action:'mail.read',payload:{mailId:'mail-0'}}]);
 await second.locator('[data-social-action="mail-toggle"]').click();
 assert.equal(await page.locator('.mail-expanded:visible').count(),1,'Only the selected message expands');
 assert.equal(await second.locator('.mail-expanded .social-tile').count(),5,'Expanded delivery exposes every attachment');
 await squareAttachments(page);
 assert(await second.locator('[data-social-action="mail-toggle"]').evaluate(el=>document.activeElement===el),'Repainting preserves the selected control');
 await page.screenshot({path:path.join(out,'correio-aberto-1440.png')});
 await page.setViewportSize({width:390,height:844});
 assert(await second.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Full message fits on mobile');
 await squareAttachments(page);
 await page.screenshot({path:path.join(out,'correio-aberto-390.png')});
 await second.locator('[data-social-action="mail-claim"]').click();
 await page.waitForFunction(()=>document.querySelectorAll('.social-letter').length===8);
 assert.deepEqual(await page.evaluate(()=>calls.filter(c=>c.action==='mail.claim')),[{action:'mail.claim',payload:{mailId:'mail-1'}}],'Claim targets the selected delivery once');
 assert(await page.locator('.mail-list').evaluate(el=>document.activeElement===el),'Claiming a delivery keeps keyboard focus in the mail list');
 await page.locator('[data-social-action="mail-tab"][data-social-id="claimed"]').click();
 await page.locator('.social-letter[data-mail-state="claimed"]').waitFor();
 await page.locator('[data-social-action="mail-archive"]').click();
 await page.getByText('Nenhuma recompensa resgatada.',{exact:true}).waitFor();
 const touch=await browser.newPage({hasTouch:true});touch.on('pageerror',e=>errors.push(e.message));
 await touch.goto('http://127.0.0.1:'+server.address().port+'/');await touch.locator('.social-letter').nth(8).waitFor();
 await touch.locator('.social-letter').nth(1).locator('[data-social-action="mail-toggle"]').click();
 for(const [width,height] of [[390,844],[844,390]]){
  await touch.setViewportSize({width,height});await touch.evaluate(()=>document.fonts.ready);
  assert(await touch.evaluate(()=>matchMedia('(pointer: coarse)').matches),'Touch layout is exercised');
  metrics.push({width,height,touch:true,attachments:await squareAttachments(touch)});
  await touch.screenshot({path:path.join(out,'correio-toque-'+width+'.png')});
 }
 await touch.close();
 assert.equal(errors.length,0,errors.join('\n'));
 console.log(JSON.stringify({passed:true,metrics,commands:await page.evaluate(()=>calls)},null,2));
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
