'use strict';
/* Compact HD prison. World units, source pixels and the old import are independent. */
((root)=>{
 const tileSize=64,rows=["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.","aaaaaaalllllllllllllllllllllaaaaa.","aaaaaaabbbbbbbbbbbbbbbbbbbbbaaaaa.","aaaaaaabbbbbbbbbbbbbbbbbbbbbaaaaa.","aaaaaaabbbbbbbbbbbbbbbbbbbbbaaaaa.","aaaaaaabbbbbccbbbbbbbbbbbbbbaaaaa.","aaaaaaabbbbbbbbbbbbbbbbbbbbbaaaaa.","aaaaaaabbbbbbbbbbbbbbbbbbbbbaaaaa.","aaaaaaabbbbbbbbbbcbbbbbbbbbbaaaaa.","aaaaaaabbbbbbbbbbbcbbccbbcbbaaaaa.","aaaaaaabbcbbbccbbbbbbcbbbcbbaaaaa.","aaaaaaabccbbbbbbbbbbbbbbbbbbaaaaa.","aaaaaaabbbbbbbbbbbbbbbbbbbbbaaaaaa","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],sourceOrigin={x:-1,y:-3};
 // Keep the source rows for the historical import; the new painting has a
 // continuous stone floor. Its bounds include every formerly valid position.
 const floor={x:256,y:460,w:1664,h:672};
 const terrain=(x,y)=>x>=floor.x&&x<=floor.x+floor.w&&y>=floor.y&&y<=floor.y+floor.h?'b':'a';
 const terrainWalkable=(x,y,r=10)=>Number.isFinite(x)&&Number.isFinite(y)&&
  x-r>=floor.x&&x+r<=floor.x+floor.w&&y-r>=floor.y&&y+r<=floor.y+floor.h;
 const colliders=[
  {id:'impel-top-cells',x:256,y:0,w:1664,h:460},
  {id:'impel-west-wall',x:0,y:0,w:256,h:1344},
  {id:'impel-east-wall',x:1920,y:0,w:256,h:1344},
  {id:'impel-south-wall',x:256,y:1132,w:1664,h:212}
 ].map(c=>({...c,isSolid:true,blocksMovement:true,blocksProjectiles:true}));
 const spawn={x:480,y:736},enemySpawn={x:1744,y:736};
 const map={id:'impel-down',width:2176,height:1344,origin:{x:0,y:0},spawn,enemySpawn,colliders,terrainWalkable,playerFootprint:{w:32,h:20},navigationCell:32,
  visualCoverage:{x:0,y:0,width:2176,height:1344,version:2},
  navigationGoals:[enemySpawn,{id:'west-aisle',x:304,y:736},{id:'east-aisle',x:1872,y:736},{id:'north-cells',x:1088,y:496},{id:'south-parapet',x:1088,y:1088}],interactions:[],safeZones:[],spawnZones:[]};
 const source={url:'assets/impel-down/infinite-prison/scene-hd.png',width:1595,height:986};
 let image=null;
 function prepare(){if(!image&&typeof Image==='function'){image=new Image();image.src=source.url;}return image;}
 // Only the stone silhouette is redrawn above actors; no floor is overlaid.
 const polygon=[[32,832],[242,832],[248,812],[304,812],[308,832],[483,832],[489,811],[544,811],[549,832],[711,832],[719,820],[772,820],[787,833],[838,833],[843,820],[892,820],[898,832],[1028,832],[1034,811],[1091,811],[1097,832],[1280,832],[1285,812],[1342,812],[1347,832],[1517,832],[1517,955],[32,955]].map(([x,y])=>({x:x*map.width/source.width,y:y*map.height/source.height}));
 const props=[{id:'impel-front-wall',x:32*map.width/source.width,y:811*map.height/source.height,w:1485*map.width/source.width,h:144*map.height/source.height,base:955*map.height/source.height,tall:true,polygon}];
 function paint(ctx,x,y,w,h){
  if(!image?.complete||!image.naturalWidth||w<=0||h<=0)return false;
  const sx=image.naturalWidth/map.width,sy=image.naturalHeight/map.height;
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,x*sx,y*sy,w*sx,h*sy,x,y,w,h);ctx.restore();return true;
 }
 function ground(ctx,camera,width,height){
  prepare();
  ctx.save();ctx.fillStyle='#101a25';ctx.fillRect(camera.x,camera.y,width,height);
  const x=Math.max(0,Math.floor(camera.x)),y=Math.max(0,Math.floor(camera.y));
  const w=Math.min(map.width,Math.ceil(camera.x+width+2))-x,h=Math.min(map.height,Math.ceil(camera.y+height+2))-y;
  const drawn=paint(ctx,x,y,w,h);ctx.restore();return drawn;
 }
 function drawProp(ctx,p){
  if(!p.polygon?.length)return false;
  ctx.save();ctx.beginPath();for(const [i,point]of p.polygon.entries()){
   if(i)ctx.lineTo(point.x,point.y);else ctx.moveTo(point.x,point.y);
  }
  ctx.closePath();ctx.clip();const drawn=paint(ctx,p.x,p.y,p.w,p.h);ctx.restore();return drawn;
 }
 const api={map,terrain,terrainWalkable,rows,tileSize,sourceOrigin,floor,source,enemySpawn,prepare,get image(){return prepare();},ground,props,drawProp};root.MareImpel=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
