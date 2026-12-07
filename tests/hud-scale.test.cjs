'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../player-hub.js'),'utf8');
const KEY='mare-partida-player-ui-v1';
function load(saved){
  const storage=new Map([[KEY,JSON.stringify(saved)]]),listeners={},style=new Map();
  const document={documentElement:{dataset:{},style:{setProperty:(key,value)=>style.set(key,value)}},
    addEventListener:(type,fn)=>listeners[type]=fn,querySelector:()=>null,getElementById:()=>null};
  const context={document,localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}};
  vm.runInNewContext(source,context);context.MarePlayerHub.configure();
  return {api:context.MarePlayerHub,storage,style,listeners};
}
const target=(selector,value)=>({value,matches:s=>s===selector,closest:s=>s===selector?{value}:null});
test('a escala é restaurada separadamente da densidade e das posições da HUD',()=>{
  const {api,style}=load({hudScale:75,density:'compact',hudPositions:{inventory:{x:20,y:30}},tutorialStatus:'complete'});
  assert.equal(api.getPreferences().hudScale,75);
  assert.equal(api.getPreferences().density,'compact');
  assert.equal(api.readHudPositions().inventory.x,20);
  assert.equal(style.get('--mare-hud-scale'),'0.75');
});
test('o controle salva a escala no mesmo registro sem alterar posições nem as demais preferências',()=>{
  const {listeners,storage,api}=load({density:'standard',hudPositions:{forge:{x:12,y:7}},tutorialStatus:'dismissed'});
  listeners.change({target:target('[data-captain-hud-scale]','70')});
  const saved=JSON.parse(storage.get(KEY));
  assert.equal(saved.hudScale,70);
  assert.equal(saved.hudPositions.forge.x,12);
  assert.equal(saved.tutorialStatus,'dismissed');
  assert.equal(load(saved).api.getPreferences().hudScale,70);
  listeners.click({target:target('[data-hud-scale-reset]')});
  assert.equal(api.getPreferences().hudScale,100);
});
test('preferências antigas e porcentagens inválidas mantêm a interface em um tamanho utilizável',()=>{
  for(const hudScale of [undefined,null,0,-2,Infinity,'75','invalid',150]){
    const {api}=load({hudScale});
    assert.equal(api.getPreferences().hudScale,100,String(hudScale));
  }
  const {listeners,api}=load({hudScale:80});
  listeners.change({target:target('[data-captain-hud-scale]','invalid')});
  assert.equal(api.getPreferences().hudScale,80);
});
