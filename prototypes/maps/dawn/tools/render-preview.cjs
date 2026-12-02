'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createCanvas,Image}=require('@napi-rs/canvas');
const cameraProfile=require('../camera-profile.js');
const root=path.resolve(__dirname,'..');
process.chdir(root);
global.document={createElement:(tag)=>{if(tag!=='canvas')throw new Error('Unexpected DOM element: '+tag);return createCanvas(1,1);}};
global.Image=Image;
require('../map-data.js');
require('../assets/luffy/metadata.js');
require('../terrain.js');require('../wind.js');require('../shore-motion.js');require('../../../../world-ambient-motion.js');require('../world.js');
(async()=>{
  if(!global.DawnLuffyMetadata)throw new Error('Luffy animation metadata was not loaded');
  const start=performance.now();await DawnWorld.init();
  const out=path.resolve(root,'../dawn-output');fs.mkdirSync(out,{recursive:true});
  const player={x:1020,y:1230,dir:'south',walking:false,t:3100};
  const c=createCanvas(DawnMap.width,DawnMap.height);
  DawnWorld.draw(c.getContext('2d'),{x:0,y:0,width:c.width,height:c.height,zoom:1},3100,player,{});
  fs.writeFileSync(path.join(out,'Vila_Dawn_Preview.png'),c.toBuffer('image/png'));
  const overview=createCanvas(1536,1152);
  DawnWorld.renderOverview(overview);
  fs.writeFileSync(path.join(out,'Vila_Dawn_Visao_Geral.jpg'),overview.toBuffer('image/jpeg',93));
  const d=createCanvas(1600,1000);
  DawnWorld.draw(d.getContext('2d'),{x:300,y:550,width:1600,height:1000,zoom:1},3100,player,{});
  fs.writeFileSync(path.join(out,'Vila_Dawn_Detalhe.png'),d.toBuffer('image/png'));
  const viewport={width:1366,height:768},cameraCaptures=[];
  for(const [file,point]of [
    ['Vila_Dawn_Camera_Cais.png',DawnMap.spawn],
    ['Vila_Dawn_Camera_Vila.png',{x:1090,y:1230}]
  ]){
    const actor={x:point.x,y:point.y,dir:'south',walking:false,t:3100};
    const camera=cameraProfile.update({x:0,y:0},actor,DawnMap,viewport,{zoom:1,snap:true});
    const frame=createCanvas(viewport.width,viewport.height);
    DawnWorld.draw(frame.getContext('2d'),camera,3100,actor,{});
    fs.writeFileSync(path.join(out,file),frame.toBuffer('image/png'));
    cameraCaptures.push({file,camera,player:actor});
  }
  console.log(JSON.stringify({ready:DawnWorld.assetsReady,renderer:'@napi-rs/canvas',player,cameraCaptures,layers:DawnWorld.getLayerCounts(),renderMs:Math.round(performance.now()-start),files:fs.readdirSync(out)},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
