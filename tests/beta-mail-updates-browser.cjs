const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH});
  try {
    const p = await browser.newPage({viewport:{width:390,height:800}});
    const base=process.env.MARE_TEST_URL || 'http://beta.test';
    await p.route(base + '/__mail_test', route => route.fulfill({contentType:'text/html; charset=utf-8',body:
      '<!doctype html><html data-server-updates><meta name="viewport" content="width=device-width,initial-scale=1"><main></main><section id="chat"><div class="chat-tabs"></div><div id="gameLog"></div><input id="chatInput"></section></html>'}));
    await p.goto(base+'/__mail_test');
    if(process.env.MARE_TEST_URL) await p.addScriptTag({url:base+'/social-ui.js'});
    else await p.addScriptTag({content:fs.readFileSync(process.env.MARE_SOCIAL_UI||'social-ui.js','utf8')});
    if(!process.env.MARE_TEST_URL) await p.route('**/online/server-updates.json', r=>r.fulfill({json:[{id:'v1',date:'2026-11-28',title:'Novo compêndio',changes:['Espadas por rank <teste>']}]}));
    await p.evaluate(()=>{
      window.queries=[];
      const o={chat:document.querySelector('#chat'),body:document.querySelector('main'),available:()=>true,canWrite:()=>true,
        read:async q=>{queries.push(q.tab);return {pending:0,letters:[]}}};
      MareSocialUI.create(o).open('mail');
    });
    await p.getByRole('button',{name:'A resgatar · 0'}).waitFor();
    const updates=p.getByRole('button',{name:'Atualizações do servidor',exact:true});
    assert.equal(await updates.count(),1,'O Correio precisa oferecer as notas da beta');
    await updates.click();
    await p.locator('[data-release-id]').first().waitFor({timeout:10000});
    assert.equal(await updates.getAttribute('aria-pressed'),'true');
    if(!process.env.MARE_TEST_URL) assert.match(await p.locator('[data-release-id]').innerText(),/Espadas por rank <teste>/);
    assert.equal(await p.getByRole('button',{name:'Resgatar tudo'}).count(),0);
    await p.getByRole('button',{name:'Resgatadas',exact:true}).click();
    await p.getByRole('button',{name:'Arquivar resgatadas'}).waitFor();
    assert.deepEqual(await p.evaluate(()=>queries),['pending','claimed']);
    console.log('PASS Correio, notas e retorno às entregas');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
