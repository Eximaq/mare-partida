// Trusted, versioned map sources only. No browser, network, saves or user code.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createHash}=require('node:crypto');
const scripts=["island-world.js", "lobby-map-data.js", "lobby-world.js", "impel-down-world.js", "alabasta-map-data.js", "alabasta-world.js", "alubarna-map-data.js", "alubarna-world.js", "ember-world.js", "orange-world.js", "conchas-world.js", "dawn-map-data.js", "dawn-world.js", "rare-world.js", "new-islands-data.js", "new-islands-objects.js", "new-islands.js", "pixellab-world-maps-data.js", "conchas-pixellab-data.js", "conchas-structures.js", "pixellab-world-maps.js", "quest-dungeons-data.js", "quest-dungeons-world.js", "skypiea-map-data.js", "skypiea-world.js", "world-map-exports-data.js", "loguetown-map-data.js", "arlong-map-data.js", "baratie-map-data.js", "syrup-map-data.js", "rare-animals-map-data.js", "dawn-village-map-data.js", "conchas-marine-map-data.js", "orange-town-map-data.js", "alabasta-desert-map-data.js", "alubarna-city-map-data.js", "boss-arena-map-data.js", "marineford-map-data.js", "enies-lobby-map-data.js", "late-archipelago-map-data.js", "daily-sword-arena-data.js", "prototypes/maps/dawn/map-data.js", "prototypes/maps/conchas/map-data.js", "prototypes/maps/orange/map-data.js", "prototypes/maps/rare/map-data.js", "east-blue-modular-map-data.js", "world-map-exports.js", "enies-lobby-world.js", "late-archipelago-world.js", "good-valley-map-data.js", "chronicles-world.js", "world-system.js", "archipelago.js"];
const {indexedNavigation}=require('./server-navigation.cjs');
let loaded;
function load(){if(loaded)return loaded;const c=vm.createContext({atob,Math}),hash=createHash('sha256');for(const file of scripts){const source=fs.readFileSync(path.join(__dirname,file),'utf8').replaceAll('\r\n','\n');hash.update(file).update(source);vm.runInContext(source,c,{filename:file,timeout:10000});}
 for(const file of ['server-navigation.cjs','server-terrain-mask.cjs'])hash.update(file).update(fs.readFileSync(path.join(__dirname,file),'utf8').replaceAll('\r\n','\n'));
 const ids={beach:'dawn',swamp:'conchas'},navigation=new Map();
 loaded={originalNavigation:id=>new c.MareWorld.Navigation(c.MareWorld.maps[id],c.MareWorld.maps[id].navigationCell||24),rulesHash:hash.digest('hex'),islands:c.MareArchipelago.islands,mapId:area=>ids[area]||area,maps:c.MareWorld.maps,
 destination(id,faction){
  if(id==='good-valley')return {id,mapId:id,area:null,minLevel:1,spawn:c.MareGoodValleyData.spawnForFaction(faction)};
  const island=c.MareArchipelago.get(id);if(!island)return null;
  const mapId=ids[island.area]||island.area;return {id,mapId,area:island.area,minLevel:island.minLevel,spawn:{...c.MareWorld.maps[mapId].spawn}};
 },
 navigation(id){if(!c.MareWorld.maps[id])throw Error('Unknown map');if(!navigation.has(id))navigation.set(id,indexedNavigation(c.MareWorld.Navigation,c.MareWorld.maps[id],c.MareWorld.maps[id].navigationCell||24,10,{terrainMask:id==='dawn'&&!c.MareMapExports?.get(id)?c.MareDawnData.mask:undefined}));return navigation.get(id);}};return loaded;}
module.exports={load,scripts};
