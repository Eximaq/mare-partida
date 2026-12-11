'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const fruitId='akuma_kuku_kuku';
function fixture(){
 const context={MareAkuma:{itemData:item=>item?.fruitId?{id:item.fruitId}:null,byId:id=>({id})},
  MareCompendium:{registration:(g,f)=>({possessed:true,eligible:g.akumaCompendiumTiersAvailable!==false&&(g.akumaCompendiumTiers?.[f.id]??1)<5})}};
 vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../notification-system.js'),'utf8'),context);
 return {cache:context.MareNotifications.createProgression(),defs:[],game:{characterId:'captain',akumaCompendium:[fruitId],akumaCompendiumTiers:{},akumaCompendiumTiersAvailable:true,inventory:[{id:'fruit',fruitId}],equipment:{}}};
}
test('registering an awakened compendium tier invalidates the cached HUD notice without changing the fruit',()=>{
 const {cache,defs,game}=fixture();assert.equal(cache.update(game,defs).akuma,1);
 game.akumaCompendiumTiers[fruitId]=5;assert.equal(cache.update(game,defs).akuma,0);
});
test('server availability changes update the compendium notice even when progress stays the same',()=>{
 const {cache,defs,game}=fixture();game.akumaCompendiumTiersAvailable=false;assert.equal(cache.update(game,defs).akuma,0);
 game.akumaCompendiumTiersAvailable=true;assert.equal(cache.update(game,defs).akuma,1);
});
