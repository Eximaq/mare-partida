'use strict';
const installGamePvp=require('./game-pvp-context.cjs');
const ChroniclesWorld=require('../../chronicles-world.js');
const MapPlayerHud=require('../../map-player-hud.js');
const WorldDetailLoader=require('../../world-detail-loader.js');

// Map pixel fixtures keep their authored renderer boundaries while using the
// actual shared dispatch, HUD lifecycle and optional scenery facade from main.
module.exports=function installGameRender(scope){
 installGamePvp(scope);
 if(!Object.hasOwn(scope,'canvas'))scope.canvas={clientWidth:scope.W};
 const skillLighting=['beginSkillVfxFrame','drawSkillRemakeLighting','drawSharedTalentEffects'].map(installGamePvp.declaration);
 require('node:vm').runInContext(skillLighting.join('\n'),scope);
 if(!Object.hasOwn(scope,'MareChroniclesWorld'))scope.MareChroniclesWorld=ChroniclesWorld;
 scope.MareMapPlayerHud={...MapPlayerHud,...scope.MareMapPlayerHud};
 if(!Object.hasOwn(scope,'livingWorld'))scope.livingWorld=WorldDetailLoader.createScene({root:scope,
  loaderOptions:{baseURL:'https://fixture.invalid/',modules:[],schedule:run=>run()}});
 return scope;
};
