'use strict';
const fs=require('node:fs'),path=require('node:path');
const {root,preview,createCanvas,world,map,camera}=require('./bootstrap.cjs')();
(async()=>{
  await world.init();const out=path.resolve(root,'../deliverables');fs.mkdirSync(out,{recursive:true});
  const player={...map.overviewPoint,t:3100};
  if(!world.isWalkable(player.x,player.y,10))throw new Error('Overview actor is outside the original floor');
  const full=createCanvas(map.width,map.height);world.draw(full.getContext('2d'),{x:0,y:0,width:map.width,height:map.height,zoom:1},3100,player);
  fs.writeFileSync(path.join(out,'Masmorra_dos_Chefes_Mapa.png'),full.toBuffer('image/png'));
  const overview=createCanvas(1536,1152);world.renderOverview(overview);fs.writeFileSync(path.join(out,'Masmorra_dos_Chefes_Visao_Geral.jpg'),overview.toBuffer('image/jpeg',93));
  fs.copyFileSync(path.join(out,'Masmorra_dos_Chefes_Visao_Geral.jpg'),path.join(preview,'preview.jpg'));
  const captures=[];
  for(const [file,point,viewport]of [
    ['Masmorra_dos_Chefes_Entrada.png',map.spawn,{width:1366,height:768}],
    ['Masmorra_dos_Chefes_Arena.png',map.enemySpawn,{width:1366,height:768}],
    ['Masmorra_dos_Chefes_Recompensa.png',map.interactions[0],{width:1366,height:768}],
    ['Masmorra_dos_Chefes_Estreito.png',map.spawn,{width:390,height:844}]
  ]){
    const actor={x:point.x,y:point.y,dir:'north',walking:false};
    const view=camera.update(null,actor,map,viewport,{zoom:1,snap:true}),frame=createCanvas(viewport.width,viewport.height);
    world.draw(frame.getContext('2d'),view,3100,actor);fs.writeFileSync(path.join(out,file),frame.toBuffer('image/png'));captures.push({file,camera:view,actor});
  }
  const report={ready:world.assetsReady,renderer:'MareBossArenaLiving via @napi-rs/canvas',width:map.width,height:map.height,layers:world.getLayerCounts(),captures,scope:'Renderizador real integrado no PR; exportação Canvas, sem captura de navegador ou sessão de combate.'};
  fs.writeFileSync(path.join(preview,'verification/render.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;});
