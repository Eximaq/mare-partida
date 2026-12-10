'use strict';
/* Approved sanctuary: the same feet geometry is used by server and client. */
(function(root){
  const MAP_ID='santuario-poneglyphs';
  const polygon=[[240,272],[1296,272],[1424,352],[1424,736],[1264,896],[272,896],[112,752],[112,352]];
  const bridge={x:672,y:880,w:192,h:272};
  const partySpawns=[640,736,832,928].map(x=>Object.freeze({x,y:832}));
  const guardianSpawn=Object.freeze({x:768,y:480}),exit=Object.freeze({x:768,y:1072});
  function contains(x,y){
    if(x>=bridge.x&&x<=bridge.x+bridge.w&&y>=bridge.y&&y<=bridge.y+bridge.h)return true;
    let inside=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const [ax,ay]=polygon[i],[bx,by]=polygon[j];
      if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
    }
    return inside;
  }
  function isWalkable(x,y,radius=14){
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(radius)||radius<0||!contains(x,y))return false;
    // Sample a circular feet footprint against the union, allowing the bridge seam.
    for(let i=0;i<16;i++){
      const angle=i*Math.PI/8;
      if(!contains(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius))return false;
    }
    return true;
  }
  const map={id:MAP_ID,width:1536,height:1152,origin:{x:0,y:0},spawn:{...partySpawns[0]},
    navigationCell:16,terrainWalkable:isWalkable,returnPoint:{...exit,radius:42},
    colliders:[
      {id:'sanctuary-north',x:0,y:0,w:1536,h:240,blocksProjectiles:false},
      {id:'sanctuary-west',x:0,y:240,w:80,h:912,blocksProjectiles:false},
      {id:'sanctuary-east',x:1456,y:240,w:80,h:912,blocksProjectiles:false},
      {id:'sanctuary-south-west',x:0,y:928,w:640,h:224,blocksProjectiles:false},
      {id:'sanctuary-south-east',x:896,y:928,w:640,h:224,blocksProjectiles:false}
    ],
    spawnZones:[],navigationGoals:[...partySpawns,guardianSpawn,exit],
    interactions:[{id:'chronicles-return',...exit,radius:42}]
  };
  const tiles=Object.freeze(Array.from({length:12},(_,i)=>Object.freeze({
    path:'assets/regional-guardians-arena/floor-'+Math.floor(i/4)+'-'+i%4+'.webp',
    x:i%4*384,y:Math.floor(i/4)*384,w:384,h:384
  })));
  function image(path){return new Promise((resolve,reject)=>{
    const img=new root.Image();img.decoding='async';
    img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Falha na textura do santuário: '+path));img.src=path;
  });}
  function createRenderer({loadImage=image}={}){
    let phase='idle',pending=null,images=[];
    function prepare(){
      if(pending)return pending;
      phase='loading';
      pending=Promise.all(tiles.map(tile=>loadImage(tile.path))).then(loaded=>{
        images=loaded;phase='ready';return images;
      },error=>{phase='failed';throw error;});
      return pending;
    }
    function ground(ctx,camera,width,height){
      if(phase!=='ready')return false;
      ctx.save();ctx.imageSmoothingEnabled=false;
      for(let i=0;i<tiles.length;i++){
        const t=tiles[i];
        if(camera&&(t.x+t.w<camera.x||t.y+t.h<camera.y||t.x>camera.x+width||t.y>camera.y+height))continue;
        ctx.drawImage(images[i],t.x,t.y,t.w,t.h);
      }
      ctx.restore();return true;
    }
    return {prepare,ground,state:()=>phase,retry:()=>{if(phase==='failed'){pending=null;images=[];}return prepare();},
      stats:()=>({state:phase,textures:images.length,tiles:tiles.length})};
  }
  const renderer=createRenderer();
  const API={MAP_ID,map,polygon,bridge,partySpawns,guardianSpawn,exit,isWalkable,tiles,createRenderer,...renderer};
  root.MareChroniclesWorld=API;
  if(root.MareWorld?.maps)root.MareWorld.maps[MAP_ID]=map;
  if(typeof module==='object')module.exports=API;
})(globalThis);
