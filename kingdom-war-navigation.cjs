'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const data=require('./kingdom-war-map-data.js');
const {indexedNavigation}=require('./server-navigation.cjs');
let arena;
function navigation(){
  if(arena)return arena;
  // Use the canonical navigation implementation without registering a travel
  // destination or changing the authoritative world's versioned source list.
  const context=vm.createContext({Math});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'world-system.js'),'utf8'),context,
    {filename:'world-system.js',timeout:3000});
  arena=indexedNavigation(context.MareWorld.Navigation,data.map,data.map.navigationCell,10);
  return arena;
}
module.exports={navigation};
