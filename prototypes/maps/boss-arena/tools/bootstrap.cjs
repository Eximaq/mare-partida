'use strict';
const path=require('node:path');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'../../../..'),preview=path.resolve(__dirname,'..');
function configure(){
  process.chdir(root);global.Image=Image;
  global.document={hidden:false,createElement:tag=>{if(tag!=='canvas')throw new Error('Unexpected DOM element '+tag);return createCanvas(1,1);}};
  global.MareMapExportData={};
  global.BOSS_ARENA_EMBEDDED_ASSETS={};
  for(const key of ['architecture','props','materials'])global.BOSS_ARENA_EMBEDDED_ASSETS[key]=path.join(root,'assets/quest-dungeons/boss-arena-living',key+'.png');
  require(path.join(root,'boss-arena-map-data.js'));require(path.join(root,'world-ambient-motion.js'));
  require(path.join(root,'boss-arena-living-data.js'));require(path.join(root,'boss-arena-living-terrain.js'));require(path.join(root,'boss-arena-living.js'));
  require(path.join(preview,'preview-data.js'));require(path.join(preview,'assets/luffy/metadata.js'));
  for(const [key,file]of Object.entries(BossPreviewMap.assets))global.BOSS_ARENA_EMBEDDED_ASSETS[key]=path.join(preview,file);
  require(path.join(preview,'world.js'));
  return{root,preview,createCanvas,world:BossPreviewWorld,map:BossPreviewMap,renderer:MareBossArenaLiving,camera:require(path.join(preview,'camera-profile.js'))};
}
module.exports=configure;
