'use strict';
// Test-only probes installed on the offline Playwright page. Never change the
// production bundle or persist test inventory on a player's account.
function installProbes() {
  window.inventoryQA={counts:{},skip:'',wrap(name,fn){
    return function(...args){
      const qa=window.inventoryQA;
      if(qa.skip===name)return;
      const t=performance.now();
      try{return fn.apply(this,args);}
      finally{
        const stat=qa.counts[name]??={calls:0,ms:0,max:0};
        const elapsed=performance.now()-t;
        stat.calls++;stat.ms+=elapsed;stat.max=Math.max(stat.max,elapsed);
      }
    };
  }};
}
function instrument(source,names,marker) {
  const hooks=names.map(name=>name+'=window.inventoryQA.wrap("'+name+'",'+name+');').join('\n');
  assert.ok(source.includes(marker));
  return source.replace(marker,hooks+'\n'+marker);
}
const assert=require('node:assert/strict');

async function profile(page,cdp){
  await cdp.send('Performance.enable');
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  async function run(label,op,skip='',css=''){
    const before=await metrics();
    const result=await page.evaluate(async({op,skip,css})=>{
      const q=window.shadeQA,p=window.inventoryQA;
      const style=document.getElementById('profile-style')||document.head.appendChild(document.createElement('style'));
      style.id='profile-style';style.textContent=css;
      p.skip=skip;
      const tick=()=>new Promise(requestAnimationFrame);
      const start=await tick();
      while((await tick())-start<500){}
      p.counts={};
      let changes=0;
      const observer=new MutationObserver(list=>{changes+=list.length;});
      const panel=document.getElementById('panelOverlay');
      observer.observe(panel,{subtree:true,attributes:true,childList:true});
      const t0=performance.now();
      if(op==='open')q.openPanel('inventory');
      if(op==='select')document.querySelector('.op-grid [data-item]')?.click();
      const sync=performance.now()-t0;
      const t1=await tick(),t2=await tick();
      const init=p.counts;
      p.counts={};changes=0;
      let t=t2;
      const frames=[];
      while(t-t2<3000){
        const now=await tick();
        frames.push(now-t);t=now;
      }
      observer.disconnect();
      const stats=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,[v.calls,+v.ms.toFixed(1),+v.max.toFixed(1)]]));
      const out={fps:+(frames.length*1000/(t-t2)).toFixed(2),n:frames.length,
        p95:+frames.sort((a,b)=>a-b)[Math.ceil(frames.length*.95)-1].toFixed(1),
        mutations:changes,nodes:panel.querySelectorAll('*').length,
        items:q.game.inventory.length,tiles:panel.querySelectorAll('.op-grid [data-item]').length,
        animations:panel.getAnimations({subtree:true}).length,work:stats(p.counts)};
      if(op)out.opening={sync:+sync.toFixed(1),twoFrames:Math.round(t2-t0),work:stats(init)};
      return out;
    },{op,skip,css});
    const after=await metrics();
    // CDP totals also cover the settling period. JS counts below cover only the sample.
    for(const key of ['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration'])
      result[key]=Math.round((after[key]-before[key])*1000);
    console.log('INVENTORY_PROFILE',label,JSON.stringify(result));
  }
  await page.mouse.move(0,0);
  await page.evaluate(()=>shadeQA.closePanel());
  await run('closed');
  await run('small','open');
  await page.evaluate(()=>{
    const q=shadeQA;
    q.closePanel();
    const defs=q.defs.filter(x=>x.slot&&x.type!=='akuma_no_mi');
    q.game.inventory=Array.from({length:240},(_,i)=>q.newItem(defs[i%defs.length],1));
  });
  await run('fullClosed');
  await run('full','open');
  await run('fullOldCadence',null,'oldCadence');
  await run('fullAgain');
  const grid=await page.locator('.op-grid').elementHandle();
  await run('detail','select');
  assert.ok(await grid.evaluate(el=>el===document.querySelector('.op-grid')),'item detail retains the grid');
  await run('oldCadence',null,'oldCadence');
  const search=page.locator('#invSearch');
  await search.focus();
  const before=await page.evaluate(()=>{
    const grid=document.querySelector('.op-grid-wrap');
    grid.scrollTop=20;
    return grid.scrollTop;
  });
  await run('fullMapRate',null,'fullMapRate');
  assert.ok(await search.evaluate(el=>document.activeElement===el),'HUD refresh retains focus');
  assert.equal(await page.locator('.op-grid-wrap').evaluate(el=>el.scrollTop),before);
  await search.blur();
  await run('noAvatar',null,'drawInventoryAvatar');
  await run('noComparison',null,'refreshInventoryComparison');
  await run('noTilePaint',null,'','#panelOverlay .op-grid{opacity:0!important}');
  await run('noHudFilters',null,'','body *,body *::before,body *::after{backdrop-filter:none!important}');
  await run('noPanelPaint',null,'','#panelOverlay{opacity:0!important}');
  await run('noHudRefresh',null,'updateUI');
  await run('noWorld',null,'drawWorld');
  await run('oldCadenceAgain',null,'oldCadence');
  await run('restored');
  await page.evaluate(()=>shadeQA.closePanel());
  await run('closedAgain');
}

module.exports={profile,installProbes,instrument};
