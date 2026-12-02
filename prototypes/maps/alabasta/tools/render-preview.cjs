'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../alabasta-output');
process.chdir(root);fs.mkdirSync(out,{recursive:true});
global.document={createElement:tag=>{if(tag!=='canvas')throw Error('Unexpected element: '+tag);return createCanvas(1,1);}};
global.Image=Image;
const M=require('../map-data.js');require('../../dawn/assets/luffy/metadata.js');require('../terrain.js');require('../ambient.js');
const W=require('../world.js'),C=require('../camera-profile.js');
(async()=>{
 const started=performance.now();await W.init();
 const general=createCanvas(1536,1152);W.renderOverview(general);
 fs.writeFileSync(path.join(out,'Deserto_Alabasta_Visao_Geral.jpg'),general.toBuffer('image/jpeg',94));
 const frames=[];
 for(const [name,focus,viewport]of [
  ['Deserto_Alabasta_Caravana.png',M.spawn,{width:1366,height:768}],
  ['Deserto_Alabasta_Oasis.png',{x:1050,y:1125},{width:1366,height:768}],
  ['Deserto_Alabasta_Ruinas.png',{x:1506,y:663},{width:1366,height:768}],
  ['Deserto_Alabasta_Mobile.png',M.spawn,{width:390,height:844}]
 ]){
  const player={...focus,dir:'south',walking:false},camera=C.update({},player,M,viewport,{zoom:1,snap:true});
  const c=createCanvas(viewport.width,viewport.height);W.draw(c.getContext('2d'),camera,3100,player);
  fs.writeFileSync(path.join(out,name),c.toBuffer('image/png'));frames.push({name,camera,player});
 }
 const report={ready:W.assetsReady,renderer:'@napi-rs/canvas',layers:W.getLayerCounts(),frames,renderMs:Math.round(performance.now()-started)};
 fs.writeFileSync(path.join(out,'render-verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
})().catch(e=>{console.error(e);process.exitCode=1;});
