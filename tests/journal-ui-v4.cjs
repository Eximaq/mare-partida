'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
async function install(page){
  await page.route('**/journal-feed.json',r=>r.fulfill({json:[
  {id:'ref-one',type:'update',date:'03/12/2026',title:'Novas telas de entrada e carregamento',summary:'A entrada ganhou uma nova apresentação com navegação entre login, cadastro e recuperação de acesso. A tela animada de carregamento acompanha a preparação do personagem e do mapa. Se houver uma falha, o botão Tentar novamente fica visível.'},
  {id:'ref-two',type:'update',date:'02/12/2026',title:'Zoans HD e automação de combate',summary:''},...Array.from({length:4},(_,i)=>({id:'archive-'+i,type:'update',date:'01/12/2026',title:'Publicação do arquivo '+(i+1),summary:'Conteúdo de conferência da rolagem.'}))]}));
  await page.route('**/v1/beta-supporter',r=>r.fulfill({json:{enabled:true,amountCents:9990}}));
}
async function verify(page,character){
  const qc=async name=>page.screenshot({path:path.join(process.env.MARE_QA_DIR,name+'.png'),animations:'disabled'});
  await page.locator('#captainMenuTrigger').click();await page.locator('[data-captain-section=journal]').click();
  const dlg=page.locator('.journal-window');await dlg.waitFor();await dlg.locator('[data-journal-page=welcome]').click();
  assert.equal(await dlg.locator('details[open]').count(),0);
  await page.locator('.journal-cover img').evaluate(im=>im.decode());await page.waitForFunction(()=>document.querySelector('[data-journal-price]')?.textContent.includes('99,90'));await qc('70');
  await dlg.locator('summary').first().click();assert.equal(await dlg.locator('details[open]').count(),1);await dlg.locator('summary').first().click();
  assert.equal(await dlg.locator('.journal-votes a').count(),2);assert((await dlg.locator('.journal-votes a').first().getAttribute('href')).includes(character.id));
  await dlg.locator('[data-journal-optout]').check();assert.equal(await page.evaluate(id=>MarePlayerHub.welcomeHidden(id),character.id),true);await dlg.locator('[data-journal-optout]').uncheck();
  await dlg.locator('[data-journal-page=news]').click();await dlg.locator('[data-journal-tab=update]').click();await dlg.locator('.captain-news-item').first().waitFor();
  await dlg.locator('.captain-morgan').evaluate(im=>im.decode());await qc('71');
  await dlg.locator('[data-journal-tab=event]').click();assert.equal(await dlg.locator('.captain-news-item').count(),0);
  await page.setViewportSize({width:390,height:844});
  for(const [id,n] of [['welcome',70],['news',71]]){await dlg.locator('[data-journal-page='+id+']').click();assert(await dlg.evaluate(e=>e.scrollWidth<=e.clientWidth+1));await qc(n+'-mobile');}
  await page.locator('#closePanel').click();
  console.log('Jornal online conferido em desktop e celular. Abas, filtros, expansões, links e preferência confirmados.');

}
module.exports={install,verify};
