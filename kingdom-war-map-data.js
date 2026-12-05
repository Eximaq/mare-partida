(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MareKingdomWarMapData=api;
})(globalThis,function(){
  'use strict';
  // This geometry belongs to war instances only, never to normal world travel.
  const id='kingdom-war-bastion',name='Bastião dos Reinos';
  const width=2304,height=1536,floor={x:256,y:480,w:1792,h:768};
  const playerFootprint={w:32,h:20},spawn={x:512,y:896},enemySpawn={x:1792,y:896};
  function terrainWalkable(x,y,r=10){
    if(![x,y,r].every(Number.isFinite)||r<0)return false;
    const side=Math.max(playerFootprint.w/2,r),top=Math.max(playerFootprint.h,r);
    return x>=floor.x+side&&x<=floor.x+floor.w-side&&y>=floor.y+top&&y<=floor.y+floor.h-r;
  }
  const colliders=[
    {id:'bastion-north-wall',x:256,y:0,w:1792,h:480},
    {id:'bastion-west-wall',x:0,y:0,w:256,h:1536},
    {id:'bastion-east-wall',x:2048,y:0,w:256,h:1536},
    {id:'bastion-south-wall',x:256,y:1248,w:1792,h:288}
  ].map(c=>({...c,isSolid:true,blocksMovement:true,blocksProjectiles:true}));
  const map={id,name,width,height,origin:{x:0,y:0},spawn,enemySpawn,colliders,terrainWalkable,
    playerFootprint,navigationCell:32,visualCoverage:{x:0,y:0,width,height,version:1},
    navigationGoals:[{id:'west-muster',...spawn},{id:'east-muster',...enemySpawn},
      {id:'duel-court',x:1152,y:896},{id:'north-passage',x:1152,y:560},{id:'south-passage',x:1152,y:1184}],
    interactions:[],safeZones:[],spawnZones:[]};
  function spawnFor(side,index){
    if(side!=='attack'&&side!=='defend')throw new TypeError('Lado da arena inválido');
    if(!Number.isInteger(index)||index<0||index>=12)throw new RangeError('Posição da formação inválida');
    const x=spawn.x+(index%3-1)*64,y=spawn.y+(Math.floor(index/3)-1.5)*64;
    return {x:side==='attack'?x:width-x,y,direction:side==='attack'?'right':'left',moving:0};
  }
  return {id,name,map,floor,spawn,enemySpawn,terrainWalkable,spawnFor};
});
