const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const MareItemArt=require('../item-art.js');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
function extract(name){
  const start=new RegExp('  (?:async )?function '+name+'\\(').exec(source);
  assert.ok(start,name+' exists');
  const next=source.slice(start.index+start[0].length).search(/\n  (?:async )?function /);
  return source.slice(start.index,start.index+start[0].length+next);
}
const resetDefs=[
  {id:'reset-talents',kind:'reset-talents',slot:'consumable',name:'Redefinição de Talentos',description:'Devolve pontos de talentos.',icon_path:'assets/ui/items-approved/item-253.webp'},
  {id:'reset-attributes',kind:'reset-attributes',slot:'consumable',name:'Redistribuição de Atributos',description:'Devolve pontos de atributos.',icon_path:'assets/ui/items-approved/item-254.webp'},
];
test('both point reset consumables appear as distinct shop offers',()=>{
  const itemDefs=[...resetDefs,...['kairoseki-xp-boost','kairoseki-drop-boost','change-class','change-faction'].map(id=>({id,name:id,description:id,icon_path:id+'.png'}))];
  const box={itemDefs,vipIcon:'vip.png',MareItemArt};
  vm.runInNewContext(extract('kairosekiOffers')+';globalThis.offers=kairosekiOffers();',box);
  for(const definition of resetDefs){assert.ok(box.offers[definition.id]);assert.equal(box.offers[definition.id].name,definition.name);assert.equal(box.offers[definition.id].icon,definition.icon_path);}
});
test('reset tokens are visible under the inventory consumables filter',()=>{
  const box={itemDefs:resetDefs,itemBase:item=>resetDefs[item.def],MareAkuma:{isFruit:()=>false}};
  vm.runInNewContext(extract('itemCategory')+';globalThis.category=itemCategory;',box);
  assert.equal(box.category({def:0}),'consumables');assert.equal(box.category({def:1}),'consumables');
});
test('reset purchase reports delivery to the inventory',async()=>{
  const calls=[],messages=[];
  const box={ONLINE_GAME:{command:async(action,payload)=>calls.push([action,payload])},kairosekiStatus:()=>({active:false}),syncOnlineGame(){},toast:message=>messages.push(message),currentPanel:null};
  vm.runInNewContext(extract('buyKairoseki')+';globalThis.buy=buyKairoseki;',box);
  for(const product of ['reset-talents','reset-attributes'])await box.buy(product);
  assert.equal(calls.length,2);assert.deepEqual(JSON.parse(JSON.stringify(calls)),[['kairoseki.buy',{product:'reset-talents'}],['kairoseki.buy',{product:'reset-attributes'}]]);
  for(const message of messages)assert.match(message,/mochila/i);
});
