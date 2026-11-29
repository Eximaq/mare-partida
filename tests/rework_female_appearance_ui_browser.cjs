'use strict';
// Create and edit a female character through the real unlocked controls.
const path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const out=process.env.MARE_EVIDENCE_DIR||'artifacts/rework-female-appearance-ui';
fs.mkdirSync(out,{recursive:true});
const failures=[],applied={gender:'feminino'};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}});
  await page.route('**/game.js*',async route=>{
   const response=await route.fetch(),source=await response.text();
   const observer="let __lastRealWorldDraw=null,__realWorldDraws=0;const __observeWorldDraw=lobby96.draw.bind(lobby96);lobby96.draw=function(c,p,o){const result=__observeWorldDraw(c,p,o);if(o.consumer==='world'&&c.canvas.id==='worldCanvas'){const snapshot=lobby96.snapshot();__lastRealWorldDraw={count:++__realWorldDraws,at:performance.now(),returned:result,action:o.action,direction:o.direction,scene:o.scene,viewport:[innerWidth,innerHeight],canvas:[c.canvas.width,c.canvas.height],snapshot,heroScreen:camera.worldToScreen(world.hero.x,world.hero.y),camera:{x:camera.x,y:camera.y,width:camera.width,height:camera.height,masked:camera.masked}};}return result;};window.__reworkDefaultQA=Object.freeze({read(){return JSON.parse(JSON.stringify({identity:game?{classId:game.classId,appearance:game.appearance96,equipment:game.equipment,equippedIds:Object.fromEntries(Object.entries(game.equipment).map(([slot,item])=>[slot,item?.def??null]))}:null,snapshot:lobby96.snapshot(),worldDraw:__lastRealWorldDraw}));}});";
   assert(source.includes('  window.__mareDiagnostics='));
   await route.fulfill({response,body:source.replace('  window.__mareDiagnostics=',observer+'  window.__mareDiagnostics=')});
  });
  await page.goto(process.env.MARE_TEST_URL,{waitUntil:'networkidle',timeout:120000});
  await page.locator('#characterName').fill('Feminina QA');
  await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();
  assert(await page.locator('#creation-gender option[value=feminino]').isEnabled());
  await page.locator('#creation-gender').selectOption('feminino');
  await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(()=>__reworkDefaultQA.read().identity?.appearance.gender==='feminino');
  await page.locator('#mainMenu [data-panel=inventory]').click();
  for(const slot of ['weapon','coat']){
   await page.locator('[data-inv-slot='+slot+']').click();await page.locator('[data-unequip='+slot+']').click();
  }
  await page.keyboard.press('Escape');
  const equipment=await page.evaluate(()=>__reworkDefaultQA.read().identity.equipment),evidence=[];
  async function record(label){
   await page.waitForFunction(()=>{
    const draw=__reworkDefaultQA.read().worldDraw?.snapshot?.nativeHD?.last;
    return draw?.state==='rendered'&&draw.source?.startsWith('female-shared:');
   },null,{timeout:90000});
   const q=await page.evaluate(()=>__reworkDefaultQA.read());
   await page.screenshot({path:path.join(out,'female-'+label+'.png')});
   for(const [field,value]of Object.entries(applied))if(q.identity.appearance[field]!==value)failures.push(label+': saved '+field+' differs from '+value);
   assert.deepEqual(q.identity.equipment,equipment,'appearance edits preserve equipment');
   const missing=q.worldDraw?.snapshot?.defaultHD?.last?.unrepresentedAppearance||[];
   if(label!=='base'&&missing.includes(label.replace('-reload','')))failures.push(label+': saved appearance is not drawn');
   evidence.push({label,q});fs.writeFileSync(path.join(out,'female-editor.json'),JSON.stringify(evidence,null,2));
  }
  await record('base');
  for(const [field,value]of [['hairStyle','hair-bob'],['hairColor','pink'],['eyeStyle','face-focused'],['eyeColor','green'],['skinColor','dark']]){
   await page.locator('#characterMenuTrigger').click();await page.locator('[data-character-section=status]').click();await page.locator('[data-character-section=appearance]').click();
   const control=page.locator('#profileAppearance [data-appearance='+field+']');
   assert(await control.isEnabled());assert(await page.locator('[data-appearance-apply]').isEnabled());
   const before=await page.evaluate(()=>__reworkDefaultQA.read().identity.appearance);
   await control.selectOption(value);
   assert.deepEqual(await page.evaluate(()=>__reworkDefaultQA.read().identity.appearance),before,'unsaved draft preserves appearance');
   await page.locator('[data-appearance-apply]').click();applied[field]=value;
   await page.waitForFunction(([field,value])=>__reworkDefaultQA.read().identity.appearance[field]===value,[field,value]);
   await page.keyboard.press('Escape');await record(field);
   await page.reload({waitUntil:'networkidle',timeout:120000});await record(field+'-reload');
  }
  assert.deepEqual(failures,[],'Every saved field must reach the dressed female world renderer');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
