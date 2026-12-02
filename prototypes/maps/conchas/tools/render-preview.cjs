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
require('../terrain.js');require('../wind.js');require('../shore-motion.js');require('../ambient.js');require('../world.js');
(async()=>{
  if(!global.DawnLuffyMetadata)throw new Error('Luffy animation metadata was not loaded');
  const start=performance.now();await ConchasWorld.init();
  const out=path.resolve(root,'../../../../deliverables');fs.mkdirSync(out,{recursive:true});
  const player={x:1755,y:1015,dir:'south',walking:false,t:3100};
  const c=createCanvas(ConchasMap.width,ConchasMap.height);
  ConchasWorld.draw(c.getContext('2d'),{x:0,y:0,width:c.width,height:c.height,zoom:1},3100,player,{});
  fs.writeFileSync(path.join(out,'Cidade_das_Conchas_Preview.png'),c.toBuffer('image/png'));
  const overview=createCanvas(1536,1152);
  ConchasWorld.renderOverview(overview);
  fs.writeFileSync(path.join(out,'Cidade_das_Conchas_Visao_Geral.jpg'),overview.toBuffer('image/jpeg',93));
  const d=createCanvas(1600,1000);
  ConchasWorld.draw(d.getContext('2d'),{x:850,y:250,width:1600,height:1000,zoom:1},3100,player,{});
  fs.writeFileSync(path.join(out,'Cidade_das_Conchas_Detalhe.png'),d.toBuffer('image/png'));
  const viewport={width:1366,height:768},cameraCaptures=[];
  for(const [file,point]of [
    ['Cidade_das_Conchas_Camera_Cais.png',ConchasMap.spawn],
    ['Cidade_das_Conchas_Camera_Marinha.png',{x:1660,y:875}],
    ['Cidade_das_Conchas_Camera_Cidade.png',{x:1030,y:1490}]
  ]){
    const actor={x:point.x,y:point.y,dir:'south',walking:false,t:3100};
    const camera=cameraProfile.update({x:0,y:0},actor,ConchasMap,viewport,{zoom:1,snap:true});
    const frame=createCanvas(viewport.width,viewport.height);
    ConchasWorld.draw(frame.getContext('2d'),camera,3100,actor,{});
    fs.writeFileSync(path.join(out,file),frame.toBuffer('image/png'));
    cameraCaptures.push({file,camera,player:actor});
  }
  const mobileViewport={width:390,height:844},mobilePlayer={x:1545,y:860,dir:'south',walking:false};
  const mobileCamera=cameraProfile.update({x:0,y:0},mobilePlayer,ConchasMap,mobileViewport,{zoom:1,snap:true});
  const mobile=createCanvas(mobileViewport.width,mobileViewport.height);
  ConchasWorld.draw(mobile.getContext('2d'),mobileCamera,3100,mobilePlayer,{});
  fs.writeFileSync(path.join(out,'Cidade_das_Conchas_Camera_Estreita.png'),mobile.toBuffer('image/png'));
  cameraCaptures.push({file:'Cidade_das_Conchas_Camera_Estreita.png',camera:mobileCamera,player:mobilePlayer,scope:'Cenário Canvas em viewport estreito; HUD DOM não capturado.'});
  const report={ready:ConchasWorld.assetsReady,renderer:'@napi-rs/canvas',player,cameraCaptures,layers:ConchasWorld.getLayerCounts(),renderMs:Math.round(performance.now()-start)};
  fs.writeFileSync(path.join(root,'verification/render.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
