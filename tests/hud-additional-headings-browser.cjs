'use strict';
// CSS integration in Chromium. These fixtures retain the production header
// structures; no game session, rewards or combat are exercised by this test.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createServer}=require('node:http');
const {chromium}=require('playwright');
const repo=path.resolve(__dirname,'..');
const output=path.resolve(process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-additional-headings'));
const help=(id,label)=>`<button type="button" class="hud-help-trigger" data-hud-help="${id}" aria-label="${label}" aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">?</span></button>`;
const fixtures=[
  {id:'coliseuDialog',className:'coliseu-dialog',title:'coliseuTitle',label:'Liga do Coliseu',long:'Liga do Coliseu — Recompensas da temporada',header:'<header class="coliseu-header"><span>Kaizoku Idle</span><h2 id="coliseuTitle">Liga do Coliseu</h2><button type="button" data-coliseu-close aria-label="Fechar Liga do Coliseu">×</button></header>'},
  {id:'duelDialog',className:'duel-dialog',title:'duelTitle',label:'Convidar para duelo',long:'Convidar para duelo no Coliseu de Dressrosa',header:'<header><h2 id="duelTitle">Convidar para duelo</h2><button type="button" data-duel-close aria-label="Fechar convite">×</button></header>'},
  {id:'chroniclesDialog',className:'event-dialog chronicles-dialog',title:'chroniclesTitle',label:'Crônicas do Século Perdido',long:'Crônicas do Século Perdido — Santuário dos Poneglyphs',header:'<header class="event-header"><div><small>SANTUÁRIO DOS PONEGLYPHS</small><h2 id="chroniclesTitle">Crônicas do Século Perdido</h2></div><div class="event-header-tools">'+help('chroniclesHelp','Regras das Crônicas')+'<button type="button" class="event-close" data-chronicles-close aria-label="Fechar Crônicas">×</button></div></header>'},
  {id:'dailyLoginDialog',className:'',title:'dailyLoginTitle',label:'Login diário',long:'Login diário — Recompensas da semana',header:'<header class="daily-login-heading"><div><h2 id="dailyLoginTitle">LOGIN DIÁRIO'+help('daily-login-help','Ajuda: Regras e recompensas')+'</h2></div><button type="button" class="referral-close" data-login-close aria-label="Fechar Login Diário">×</button></header>'},
];
const types={'.css':'text/css','.woff2':'font/woff2','.ttf':'font/ttf','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};
async function run(){
  await fs.mkdir(output,{recursive:true});
  const index=await fs.readFile(path.join(repo,'index.html'),'utf8');
  const styles=[...index.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(match=>match[0]).join('\n');
  const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'<style>body{margin:0;background:#111719}dialog>main{padding:16px;color:#efe6d3;font:14px/1.5 var(--kaizoku-interface)}</style></head><body>'+fixtures.map(f=>`<dialog id="${f.id}" class="${f.className}" aria-labelledby="${f.title}">${f.header}<main>Conteúdo da janela</main></dialog>`).join('')+'</body></html>';
  const server=createServer(async(req,res)=>{
    try{
      const pathname=new URL(req.url,'http://localhost').pathname;
      if(pathname==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
      if(pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
      const file=path.resolve(repo,'.'+decodeURIComponent(pathname));
      if(!file.startsWith(repo+path.sep))throw Error('path');
      res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
    const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
    await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
    await page.evaluate(()=>document.fonts.ready);
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:900});
      for(const fixture of fixtures){
        const dialog=page.locator('#'+fixture.id);
        for(const long of [false,true]){
          await page.evaluate(({fixture,long})=>{
            document.querySelectorAll('dialog[open]').forEach(d=>d.close());
            const d=document.getElementById(fixture.id),title=document.getElementById(fixture.title);
            title.firstChild.textContent=long?fixture.long:fixture.label;
            d.showModal();
          },{fixture,long});
          const result=await dialog.evaluate(d=>{
            const h=d.querySelector('h2'),header=d.querySelector('header'),hb=header.getBoundingClientRect(),db=d.getBoundingClientRect();
            const controls=[...header.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {label:b.getAttribute('aria-label'),help:b.hasAttribute('data-hud-help'),left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};});
            const range=document.createRange();range.selectNode(h.firstChild);
            const text=[...range.getClientRects()].map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom}));
            return {viewport:innerWidth,scale:Number(getComputedStyle(d).zoom)||1,dialog:{left:db.left,right:db.right},header:{left:hb.left,right:hb.right,top:hb.top,bottom:hb.bottom},controls,text,fontSize:parseFloat(getComputedStyle(h).fontSize),overflow:d.scrollWidth-d.clientWidth};
          });
          const context=`${fixture.id} ${width}px ${long?'long':'normal'}`;
          assert(result.dialog.left>=-1&&result.dialog.right<=width+1,context+' dialog stays in viewport');
          assert(result.overflow<=1,context+' has no horizontal overflow');
          assert(result.fontSize>=18,context+' keeps a readable title');
          for(const rect of result.text){
            assert(rect.left>=result.header.left-1&&rect.right<=result.header.right+1,context+' title stays inside header');
            for(const button of result.controls)assert(rect.right<=button.left+1||rect.left>=button.right-1||rect.bottom<=button.top+1||rect.top>=button.bottom-1,context+' text does not overlap '+button.label);
          }
          for(const button of result.controls){
            assert(button.left>=result.header.left-1&&button.right<=result.header.right+1,context+' control stays inside header: '+button.label);
            if(width<=760){const minimum=(button.help?32:44)*result.scale-1;assert(button.width>=minimum&&button.height>=minimum,context+' reachable control: '+button.label+' '+button.width+'×'+button.height);}
          }
          for(const button of await dialog.locator('header button').all()){
            await button.click({trial:true});
            await button.focus();
            assert(await button.evaluate(b=>b===document.activeElement),context+' control receives keyboard focus');
          }
          await dialog.screenshot({path:path.join(output,`${fixture.id}-${width}-${long?'long':'normal'}.png`)});
        }
      }
    }
    console.log('PASS: 24 header layouts, 320/390/1440px; readable text, reachable controls, no overlap/overflow.');
    console.log('Screenshots: '+output);
  }finally{
    await browser?.close();await new Promise(resolve=>server.close(resolve));
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
