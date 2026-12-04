'use strict';
// Isolated game session: responsive projection, labels, zoom and inspection.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const out = process.env.MARE_QA_DIR || 'tmp/talents-glass';
const sizes = [[1920,1080],[1366,768],[1280,720],[1024,768],[768,1024],[390,844],[360,800],[844,390]];
function validateLayout() {
  const T=require('../talent-system.js'),UI=require('../talent-ui.js');
  for(const [width,height] of [[804,560],[680,510],[480,390],[330,540],[500,190]]) {
    const frame=UI.presentation?.(width,height)||{width:UI.WIDTH,height:UI.HEIGHT},view=UI.overview(width,height,frame);
    for(const classId of Object.keys(T.trees)) {
      const game=T.migrate({classId,level:60,achievements:{},talentVersion:2,talentBuilds:{}}),config=UI.configFor(game,T.empty(),frame);
      const first=config.nodes.find(n=>n.kind==='common'&&n.branch===0&&n.tier===0),last=config.nodes.find(n=>n.kind==='common'&&n.branch===2&&n.tier===0);
      assert((last.x-first.x)*view.s>=width*.54,'three branches use the viewport width: '+classId+' '+width+'x'+height);
      assert.equal(config.nodes.length,21);
      const original=UI.configFor(game,T.empty());
      const stable=node=>Object.fromEntries(Object.entries(node).filter(([key])=>!['x','y'].includes(key)));
      assert.deepEqual(config.nodes.map(stable),original.nodes.map(stable),'projection preserves talent IDs, assets, ranks and eligibility');
      assert.deepEqual(config.edges.map(({from,to,active})=>({from,to,active})),original.edges.map(({from,to,active})=>({from,to,active})));
      for(const n of config.nodes) {
        const radius=frame.iconSize/2,labelBottom=n.y+frame.labelOffset+(n.kind==='common'?frame.labelLines:frame.specialLabelLines)*frame.labelLine;
        assert(view.x+(n.x-frame.labelWidth/2)*view.s>=0&&view.x+(n.x+frame.labelWidth/2)*view.s<=width,'label horizontal bounds '+n.id);
        assert(view.y+(n.y-radius)*view.s>=0&&view.y+labelBottom*view.s<=height,'icon and reserved label fit '+n.id);
        for(const other of config.nodes.filter(other=>other.id!==n.id&&other.x===n.x&&other.y>n.y))assert(labelBottom<=other.y-radius,'labels stay above the next icon '+n.id);
        assert.equal(UI.hitTest(config,n.x,n.y)?.id,n.id,'click target follows projected icon');
      }
      assert(view.y+(config.root.y+frame.rootLabelOffset+frame.rootFont*1.15)*view.s<=height,'root label fits');
    }
  }
  console.log('PASS talent layout geometry: 7 classes, 21 nodes, full-width branches and reserved label rows.');
}
if(process.argv.includes('--validate-layout')){validateLayout();}else
(async () => {
  validateLayout();
  const {chromium} = require('playwright');
  await fs.mkdir(out, {recursive:true});
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  let page,stage='setup';
  try {
    page = await browser.newPage({viewport:{width:1366,height:768}});const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.route('**/api/akuma/catalog', r=>r.fulfill({status:404,body:'{}'}));
    await page.route('**/__dev_version', r=>r.fulfill({body:'stable'}));
    await page.route('**/game.js*', async route => {
      const response=await route.fetch();
      await route.fulfill({response, body:(await response.text()).replace('  window.__mareDiagnostics=',
        '  window.__characterGlassQA={get game(){return game},openPanel,render:renderPanel,refresh:updateUI,stats:getDerived};\n  window.__mareDiagnostics=')});
    });
    await page.goto(process.env.MARE_TEST_URL || 'http://127.0.0.1:8179/');
    await page.waitForFunction(()=>window.__characterGlassQA);
    await page.locator('#characterName').fill('Nauta Vidro');
    await page.locator('#nextToClass').click();
    await page.locator('#nextToAppearance').click();
    await page.locator('#createCharacter').click();
    await page.locator('[data-confirm-accept]').click();
    await page.waitForFunction(()=>__characterGlassQA.game);
    await page.evaluate(()=>{const q=__characterGlassQA;q.game.level=6;q.game.attributePoints=25;q.refresh();});
    const open=section=>page.evaluate(section=>__characterGlassQA.openPanel(section, 'status'),section);
    async function noOverflow() {
      assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'no horizontal overflow');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no page overflow');
    }
    const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
    const talentState=()=>page.evaluate(()=>JSON.stringify({builds:__characterGlassQA.game.talentBuilds,seq:__characterGlassQA.game.talentSeq}));
    const scale=()=>page.locator('.constellation-canvas').evaluate(e=>e.getBoundingClientRect().width/parseFloat(e.style.width));
    async function geometry(name) {
      await settle();
      const result=await page.locator('.constellation-viewport').evaluate(vp=>{
        const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
        const canvas=vp.querySelector('.constellation-canvas'),view=rect(vp),s=rect(canvas).width/parseFloat(canvas.style.width),lineLimit=Number(canvas.dataset.labelLines);
        const nodes=[...vp.querySelectorAll('[data-talent-select]')].map(e=>{
          const label=e.querySelector('.node-label'),style=getComputedStyle(label);
          return {id:e.dataset.talentSelect,text:label.textContent,icon:rect(e),label:rect(label),lineHeight:parseFloat(style.lineHeight)*s,lineLimit:Number(e.dataset.labelLines),fontSize:parseFloat(style.fontSize)*s};
        });
        const legends=[...vp.querySelectorAll('.talent-branch-legend span')].map(e=>({text:e.textContent,rect:rect(e)}));
        const tiers=[...vp.querySelectorAll('[data-talent-tier]')].map(e=>({text:e.textContent,rect:rect(e)}));
        const bands=[...vp.querySelectorAll('.talent-special-band')].map(e=>({kind:e.classList.contains('talent-special-final')?'final':'mid',rect:rect(e),caption:rect(e.querySelector('b'))}));
        const root={icon:rect(vp.querySelector('.constellation-root')),label:rect(vp.querySelector('.constellation-root strong'))};
        const issues=[],within=(a,b)=>a.left>=b.left-.75&&a.top>=b.top-.75&&a.right<=b.right+.75&&a.bottom<=b.bottom+.75;
        const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.75&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.75;
        for(const n of nodes){
          if(!within(n.icon,view)||!within(n.label,view))issues.push('clipped '+n.id);
          if(n.label.height>n.lineHeight*n.lineLimit+.75)issues.push('too many label lines '+n.id);
          for(const other of nodes.filter(other=>other.id!==n.id)){
            if(overlaps(n.label,other.icon))issues.push('label/icon overlap '+n.id+' / '+other.id);
            if(overlaps(n.label,other.label))issues.push('label/label overlap '+n.id+' / '+other.id);
          }
          for(const other of [...legends,...tiers])if(overlaps(n.label,other.rect)||overlaps(n.icon,other.rect))issues.push('legend/tier overlap '+n.id+' / '+other.text);
          for(const band of bands)if(overlaps(n.label,band.caption)||overlaps(n.icon,band.caption))issues.push('caption overlap '+n.id+' / '+band.kind);
          if(overlaps(n.label,root.icon)||overlaps(n.label,root.label))issues.push('root overlap '+n.id);
        }
        for(const band of bands){
          if(!within(band.rect,view)||!within(band.caption,view))issues.push('clipped special band '+band.kind);
          const selector=band.kind==='final'?'.talent-ultimate':'.talent-keystone';
          for(const e of vp.querySelectorAll(selector)){
            if(!within(rect(e),band.rect)||!within(rect(e.querySelector('.node-label')),band.rect))issues.push('special outside band '+e.dataset.talentSelect);
          }
        }
        for(const item of [...legends,...tiers])if(!within(item.rect,view))issues.push('clipped legend '+item.text);
        if(!within(root.icon,view)||!within(root.label,view))issues.push('clipped root');
        const first=nodes[0].icon,last=nodes[10].icon,spread=(last.left+last.width/2-first.left-first.width/2)/view.width;
        if(spread<.54)issues.push('narrow branches '+spread);
        return {classId:vp.dataset.treeClass,viewport:view,scale:s,lineLimit,spread,nodes,legends,tiers,bands,root,issues};
      });
      // Always retain exact boxes and overview before asserting; CI failures are reviewable.
      await fs.writeFile(path.join(out,name+'-geometry.json'),JSON.stringify(result,null,2));
      await page.screenshot({path:path.join(out,name+'.png')});
      assert.equal(result.nodes.length,21,name+' all nodes');
      assert.equal(result.legends.length,3,name+' branch legends');
      assert.equal(result.tiers.length,5,name+' tier labels');
      assert.deepEqual(result.issues,[],name+' geometry; see screenshot and geometry JSON');
    }
    for(const [width,height] of sizes) {
      stage='viewport-'+width+'x'+height;
      await page.mouse.move(0,0);
      await page.setViewportSize({width,height});
      await open('inventory');
      const box=await page.waitForFunction(()=>{const r=document.querySelector('.op-inventory-shell')?.getBoundingClientRect();return r?.width&&r?.height?r.toJSON():false;});
      const inventory=await box.jsonValue();await box.dispose();
      await page.evaluate(()=>__characterGlassQA.openPanel('character','talents'));
      await page.waitForFunction(()=>document.querySelector('.talent-tree-surface')?.dataset.iconsReady==='true');
      const dialog=await page.locator('#panelOverlay > .dialog').boundingBox();
      assert(dialog.x>=0&&dialog.y>=0&&dialog.x+dialog.width<=width+1&&dialog.y+dialog.height<=height+1,'V4 talent frame stays inside viewport '+width+' '+JSON.stringify({inventory,dialog}));
      await noOverflow();
      assert(await page.locator('#dialogBody').evaluate(e=>e.scrollHeight<=e.clientHeight+1));
      assert.equal(await page.locator('[data-talent-select]').count(),21);
      assert.equal(await page.locator('#panelOverlay > .dialog').evaluate(e=>getComputedStyle(e).borderImageSource),'none');
      await page.locator('[data-tree-zoom=fit]').click();
      await geometry('talents-overview-'+width);
      const before=await talentState(),fitScale=await scale();
      await page.locator('[data-tree-zoom=in]').click();assert(await scale()>fitScale,'manual zoom enlarges overview');
      await page.locator('[data-talent-select]').last().focus();
      assert(await page.locator('[data-talent-select]').last().evaluate(e=>{const range=document.createRange();range.selectNodeContents(e.querySelector('.node-label'));const r=range.getBoundingClientRect(),vp=e.closest('.constellation-viewport').getBoundingClientRect();return r.left>=vp.left-.75&&r.right<=vp.right+.75&&r.top>=vp.top-.75&&r.bottom<=vp.bottom+.75;}),'keyboard focus reveals the full label after zoom');
      await page.locator('.constellation-viewport').focus();await page.keyboard.press('-');
      assert(await scale()>=.58-.001,'keyboard manual zoom retains floor');
      await page.locator('[data-tree-zoom=fit]').click();
      const node=page.locator('[data-talent-select=sword-0-0]');await node.focus();await node.click({modifiers:['Shift']});
      assert(await page.locator('.talent-inspector').isVisible());
      assert(await page.locator('[data-talent-confirm]').isVisible());
      await page.screenshot({path:path.join(out,'talents-'+width+'.png')});
      assert.equal(await talentState(),before,'inspection and zoom do not invest or persist points');
      if(width<=760){
        await page.locator('[data-talent-return]').click();assert(await page.locator('.talent-tree-panel').isVisible());
        await page.locator('[data-tree-zoom=fit]').click();await geometry('talents-return-'+width);
        await page.locator('[data-talent-details]').click();assert(await page.locator('.talent-inspector').isVisible());
      }
    }
    // Long names and branch captions vary by class. Check every real label on desktop and mobile.
    for(const [width,height] of [[1366,768],[390,844]])for(const classId of await page.evaluate(()=>Object.keys(MareTalents.trees))){
      stage='labels-'+classId+'-'+width;
      await page.setViewportSize({width,height});await open('inventory');
      await page.evaluate(classId=>{__characterGlassQA.game.classId=classId;__characterGlassQA.openPanel('character','talents');},classId);
      await page.waitForFunction(()=>document.querySelector('.talent-tree-surface')?.dataset.iconsReady==='true');
      await page.locator('[data-tree-zoom=fit]').click();await geometry(stage);
    }
    assert.deepEqual(errors,[]);console.log('PASS talents glass: 8 viewports, all 21 labels for 7 classes on desktop/mobile, original icons, zoom, inspection, mobile navigation, no overlap/overflow.');
  } catch(error) {
    if(page&&!page.isClosed()){
      await page.screenshot({path:path.join(out,'failure-'+stage+'.png')}).catch(()=>{});
      await fs.writeFile(path.join(out,'failure-'+stage+'.json'),JSON.stringify({stage,error:String(error),stack:error.stack},null,2));
    }
    throw error;
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
