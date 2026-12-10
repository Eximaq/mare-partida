'use strict';
// The real weekly renderer, binding and contextual help; no server or XP mocks.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const data={profession:'doctor',level:2,experience:140,levelStartXp:100,nextLevelXp:250,
 choices:[{id:'doctor',name:'Médico',benefit:'Até +15% de vida recuperada por poções'}],
 week:{earnedXp:120,limit:1000,endAt:'2026-12-14T03:00:00Z',objectives:[
  {id:'hunt',title:'Patrulha médica',description:'Derrote 24 inimigos na Vila Syrup.',progress:8,target:24,xp:240,status:'active'},
  {id:'collection',title:'Recolher ervas',description:'Reúna materiais durante a caçada.',progress:5,target:12,xp:180,status:'active',optional:true},
  {id:'war',title:'Apoio à tripulação',description:'Participe de uma batalha da tripulação.',progress:0,target:1,xp:200,status:'active',available:false}
 ]}};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:900},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.setContent('<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><body><main id="contracts"></main></body></html>');
  for(const name of ['ui-tokens.css','crew-ui.css','crew-workspace.css','hud-context-help.css'])await page.addStyleTag({path:path.join(root,name)});
  await page.addStyleTag({content:'body{margin:0;padding:16px;background:#09111d;color:#e8edf6;font:14px sans-serif}#contracts{max-width:900px;margin:auto}'});
  for(const name of ['crew-flag.js','crew-ui.js','hud-context-help.js'])await page.addScriptTag({path:path.join(root,name)});
  await page.evaluate(fixture=>{window.binding=MareCrewUI.bindContracts(document.querySelector('#contracts'),{data:fixture});},data);
  const help=page.locator('[data-hud-help="crew-profession-contracts-help"]');
  assert.equal(await help.count(),1,'Weekly explanations belong in the contextual help');
  assert.equal(await page.locator('[data-professional-contract-detail] strong').count(),0,'Do not repeat the selected title in the detail');
  assert.equal(await page.locator('.crew-contract-footer').innerText().then(text=>text.includes('Limite')),false,'The weekly cap already appears in the header');
  assert.match(await page.locator('.crew-week-xp').innerText(),/120.*1\.000/);
  await help.click();await page.locator('#hudContextHelp').waitFor({state:'visible'});
  assert.match(await page.locator('.hud-help-copy').innerText(),/acumulad/i);
  assert.match(await page.locator('.hud-help-copy').innerText(),/mesmo limite/i);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#hudContextHelp').isVisible(),false);
  assert.equal(await help.evaluate(node=>node===document.activeElement),true,'Escape returns focus to the help trigger');
  await page.locator('[data-crew-action="contract-next"]').click();
  assert.equal(await page.locator('[data-professional-contract="collection"]').getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('[data-professional-contract-detail]').innerText(),/Reúna materiais/);
  await help.click();
  await page.evaluate(fixture=>{fixture.week.earnedXp=140;fixture.week.objectives[1].progress=6;binding.update(fixture);},data);
  assert.equal(await page.locator('#hudContextHelp').isVisible(),true,'A progress update preserves an open explanation');
  await page.locator('[data-hud-help-close]').click();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('body').evaluate(node=>node.scrollWidth>innerWidth),false,'Weekly contracts fit a narrow viewport');
  await page.locator('[data-crew-action="contract-next"]').click();
  assert.match(await page.locator('[data-professional-contract-detail]').innerText(),/Requer tripulação/);
  await page.evaluate(()=>binding.close());
  assert.deepEqual(errors,[]);
  console.log('PASS: weekly contracts keep progress, compact details, keyboard help, navigation and mobile fit.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
