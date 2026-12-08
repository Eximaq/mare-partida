'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../player-hub.js'),'utf8');
const KEY='mare-partida-player-ui-v1';

function load(saved){
 const storage=new Map([[KEY,JSON.stringify(saved)]]);
 const document={documentElement:{dataset:{},style:{setProperty(){}}},addEventListener(){},querySelector:()=>null,getElementById:()=>null};
 const context={document,localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}};
 vm.runInNewContext(source,context);
 context.MarePlayerHub.configure();
 return {api:context.MarePlayerHub,storage};
}

test('old scale overrides are discarded independently of density and position preferences',()=>{
 const {api,storage}=load({hudScale:75,density:'compact',hudPositions:{inventory:{x:20,y:30}},tutorialStatus:'complete'});
 assert.equal(api.getPreferences().hudScale,undefined);
 assert.equal(api.getPreferences().density,'compact');
 assert.equal(api.readHudPositions().inventory.x,20);
 api.saveInterface({hudMinimized:true});
 const saved=JSON.parse(storage.get(KEY));
 assert.equal(saved.hudScale,undefined);
 assert.equal(saved.tutorialStatus,'complete');
 assert.equal(load(saved).api.getPreferences().hudMinimized,true);
});

test('interface settings render a reversible visibility checkbox and no sizing control',()=>{
 for(const hidden of [true,false]){
  const {api}=load({hudMinimized:hidden});
  api.selectInterfaceSettings();
  const html=api.render('settings',{game:{},online:false});
  assert.match(html,/<span>Mostrar HUD<\/span><input type="checkbox" data-captain-hud-visible[^>]*>/);
  assert.equal(html.match(/<input[^>]*data-captain-hud-visible[^>]*>/)[0].includes('checked'),!hidden);
  assert.doesNotMatch(html,/captainHudScale|data-hud-scale-reset/);
 }
});
