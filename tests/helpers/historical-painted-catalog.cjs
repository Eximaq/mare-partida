'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {scripts}=require('../../world-catalog.cjs');
const {indexedNavigation}=require('../../server-navigation.cjs');

// Keep the authored PNG layouts and their landmark regressions executable in
// isolation. Production loads the modular adapter and is covered separately by
// east-blue-modular-integration.test.cjs; this fixture never changes globals.
let loaded;
function load(){
 if(loaded)return loaded;
 const c=vm.createContext({atob,Math,MareCharacters:require('../../character-system.js')});
 for(const file of [...scripts.filter(file=>file!=='east-blue-modular-map-data.js'&&!file.startsWith('prototypes/maps/')),'monster-behavior.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../..',file),'utf8'),c,{filename:file,timeout:3000});
 const navigation=new Map();
 loaded={maps:c.MareWorld.maps,scene:id=>c.MareMapExports.get(id),orangeLayout:c.MareOrangeTownLayout,
  slots:area=>JSON.parse(JSON.stringify(c.MareMonsterBehavior.slots(area))),
  originalNavigation:id=>new c.MareWorld.Navigation(c.MareWorld.maps[id],c.MareWorld.maps[id].navigationCell||24),
  navigation(id){if(!navigation.has(id))navigation.set(id,indexedNavigation(c.MareWorld.Navigation,c.MareWorld.maps[id],c.MareWorld.maps[id].navigationCell||24));return navigation.get(id);}};
 return loaded;
}
module.exports={load};
