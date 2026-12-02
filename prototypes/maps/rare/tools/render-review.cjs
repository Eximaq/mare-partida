'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');process.chdir(root);
global.document={createElement:tag=>{if(tag!=='canvas')throw new Error('Elemento não suportado: '+tag);return createCanvas(1,1);},hidden:false};global.Image=Image;
const map=require('../map-data.js');require('../../dawn/assets/luffy/metadata.js');require('../terrain.js');
const cameraProfile=require('../../dawn/camera-profile.js'),world=require('../world.js');
const output=path.resolve(process.argv[2]||path.join(root,'verification'));
(async()=>{
  fs.mkdirSync(output,{recursive:true});const start=performance.now();await world.init();
  const hero={x:1510,y:1340,dir:'south',walking:false};
  const views=[
    {name:'Ilha_Animais_Raros_HD.png',width:3072,height:2304,camera:{x:0,y:0,width:map.width,height:map.height,zoom:1},hero},
    {name:'Ilha_Animais_Raros_Visao_Geral.jpg',width:1536,height:1152,camera:{x:0,y:0,width:map.width,height:map.height,zoom:.5},hero},
    {name:'Ilha_Animais_Raros_Detalhe.jpg',width:1366,height:768,focus:{x:1510,y:1100},hero},
    {name:'Ilha_Animais_Raros_Mobile.png',width:393,height:852,focus:{x:1510,y:1340},hero},
    {name:'Ilha_Animais_Raros_Chegada.jpg',width:1366,height:768,focus:map.spawn,hero:{...map.spawn,dir:'north',walking:false}}
  ];
  const captures=[];
  for(const view of views){
    const canvas=createCanvas(view.width,view.height),camera=view.camera||cameraProfile.update(null,view.focus,map,view,{zoom:1,snap:true});
    world.draw(canvas.getContext('2d'),camera,6400,view.hero,{snapshot:true});
    fs.writeFileSync(path.join(output,view.name),canvas.toBuffer(view.name.endsWith('.png')?'image/png':'image/jpeg',93));
    captures.push({file:view.name,width:view.width,height:view.height,camera,hero:view.hero});
  }
  const report={renderer:'@napi-rs/canvas / real RareWorld.draw',browserPlaytestCompleted:false,elapsedMs:Math.round(performance.now()-start),...world.snapshot(),captures};
  fs.writeFileSync(path.join(output,'render-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
