(function(root,factory){
 'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MareCrewExpeditionMap=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const deck=Object.freeze({x:400,y:256,width:224,height:224});
 const layout=Object.freeze({id:'crew-sea-king',name:'Enseada do Rei dos Mares',width:768,height:576,tile:64,
  deck,spawn:Object.freeze({x:470,y:350}),bossAnchor:Object.freeze({x:226,y:390}),hitPoint:Object.freeze({x:382,y:330}),
  waterline:350,durationMs:90000});
 const finite=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
 function walkable(x,y){return Number.isFinite(x)&&Number.isFinite(y)&&x>=deck.x&&x<=deck.x+deck.width&&y>=deck.y&&y<=deck.y+deck.height;}
 function nearest(p){return {x:Math.max(deck.x,Math.min(deck.x+deck.width,Number(p?.x)||layout.spawn.x)),y:Math.max(deck.y,Math.min(deck.y+deck.height,Number(p?.y)||layout.spawn.y))};}
 function navigation(){return {map:layout,walkable,nearest,
  projectileClear:(a,b)=>finite(a)&&finite(b)&&a.x>=0&&a.y>=0&&a.x<=layout.width&&a.y<=layout.height&&b.x>=0&&b.y>=0&&b.x<=layout.width&&b.y<=layout.height,
  path:(from,to)=>finite(from)&&finite(to)?[nearest(to)]:[],
  follow(actor,path,speed,dt){const before={x:actor.x,y:actor.y};let budget=Math.max(0,speed*dt);while(path?.length&&budget>0){const p=nearest(path[0]),dx=p.x-actor.x,dy=p.y-actor.y,d=Math.hypot(dx,dy);if(d<=budget){actor.x=p.x;actor.y=p.y;path.shift();budget-=d;}else{actor.x+=dx/d*budget;actor.y+=dy/d*budget;budget=0;}}Object.assign(actor,nearest(actor));const dx=actor.x-before.x,dy=actor.y-before.y;actor.moving=Math.hypot(dx,dy)>.01?1:0;if(actor.moving)actor.direction=Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'back':'front';}
 };}
 return Object.freeze({layout,navigation,walkable,nearest});
});
