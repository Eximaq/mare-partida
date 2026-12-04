'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');
const render=source.slice(source.indexOf('  function renderKairosekiStore('),source.indexOf('  async function buyKairoseki('));
function fixture(balance=0n,ready=true){
  const products={'xp-1h':5,'drop-1h':5,'change-class':8,'change-faction':5,'vip-7d':10,'vip-30d':20};
  const state={balance,active:false,vipUntil:0,prices:{...products}};
  let focused=null;
  const body={innerHTML:'',dataset:{},contains:()=>true,querySelector:selector=>({focus:()=>focused=selector})};
  const nodes={panelOverlay:{dataset:{}},dialogBody:body,dialogTitle:{textContent:''}};
  const context={kairosekiPanelStamp:null,$:id=>nodes[id],kairosekiStatus:()=>state,
    ONLINE_GAME:{available:true,controlled:ready,busy:false,pending:null},document:{activeElement:{dataset:{kairosekiBuy:'vip-7d'}}},
    kairosekiIcon:'coin.png',escapeHTML:v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;'),
    kairosekiOffers:()=>Object.fromEntries(Object.keys(products).map(id=>[id,{name:id,hint:'Condições completas '+id,icon:id+'.png'}])),Intl,BigInt};
  vm.runInNewContext(render+';this.draw=renderKairosekiStore;',context);
  return {state,context,body,draw:()=>context.draw(true),focus:()=>focused};
}
test('store separates boosts, consumables and VIP without losing purchases or full help',()=>{
  const f=fixture(9n);f.draw();
  for(const group of ['Boosts','Consumíveis','VIP'])assert.match(f.body.innerHTML,new RegExp('<h3[^>]*>'+group+'</h3>'));
  const offers=[...f.body.innerHTML.matchAll(/data-kairoseki-buy="([^"]+)"[^>]*>/g)];
  assert.equal(offers.length,6);
  for(const [tag,id] of offers)assert.equal(tag.includes('disabled'),id.startsWith('vip-'));
  assert.equal((f.body.innerHTML.match(/data-kairoseki-help=/g)||[]).length,6);
  assert.match(f.body.innerHTML,/Condições completas change-class/);
});
test('store keeps live prices, ownership locks and focused purchase on refresh',()=>{
  const f=fixture(12n);f.state.prices['vip-7d']=13;f.draw();
  assert.match(f.body.innerHTML,/data-kairoseki-buy="vip-7d"[^>]*disabled/);
  f.state.balance=13n;f.draw();
  assert.doesNotMatch(f.body.innerHTML,/data-kairoseki-buy="vip-7d"[^>]*disabled/);
  assert.equal(f.focus(),'[data-kairoseki-buy="vip-7d"]');
  f.context.ONLINE_GAME.controlled=false;f.draw();
  assert.equal([...f.body.innerHTML.matchAll(/data-kairoseki-buy="[^"]+"[^>]*disabled/g)].length,6);
});
