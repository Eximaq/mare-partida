'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const pets=require('../pet-renderer.js'),war=require('../kingdom-war-presentation.js'),coliseu=require('../coliseu-arena.js');
function petApi(){
 const clip={file:'sprites/onimaru-idle.webp',frames:2,cols:2,rowsPerDirection:1,loop:true};
 return pets.create({manifest:{fps:24,cell:[8,8],anchor:[4,6],directions:['south','north','east','west'],worldPixelScale:.5,
  pets:[{id:'onimaru',nominalWorldHeight:8,clips:{idle:clip,move:clip}}]},
  loadImage:async(url,{width,height})=>{const c=createCanvas(width,height);const ctx=c.getContext('2d');ctx.fillStyle='#ff00ff';ctx.fillRect(0,0,width,height);return c;}});
}
const magenta=canvas=>{const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let n=0;
 for(let i=0;i<pixels.length;i+=4)if(pixels[i]===255&&pixels[i+1]===0&&pixels[i+2]===255&&pixels[i+3])n++;return n;};
test('Guerra dos Reinos paints a living owner pet and hides it with its concealed owner',async()=>{
 const api=petApi();await api.prepare('onimaru',{world:true,move:true});const canvas=createCanvas(400,240);
 const stage={map:{id:'kingdom-war-bastion',width:400,height:240},state:()=> 'ready',ground(ctx){ctx.fillStyle='#222';ctx.fillRect(0,0,400,240);},props:()=>[]};
 const view=war.create({getStage:()=>stage,petRenderer:api});
 const arena={id:'match',mapId:stage.map.id,actors:[{id:'a',hp:100,equippedPetId:'onimaru',hero:{x:180,y:180}}]};
 view.draw(canvas.getContext('2d'),arena,0,{width:400,height:240});assert.ok(magenta(canvas)>0);
 arena.actors[0].petHidden=true;view.draw(canvas.getContext('2d'),arena,.1,{width:400,height:240});assert.equal(magenta(canvas),0);
 view.dispose();
});
test('Coliseu replay paints both equipped companions without modifying replay combat data',async()=>{
 const api=petApi(),canvas=createCanvas(600,400),layout={id:'dressrosa-colosseum',width:3072,height:2304};
 const actors=[{id:'a',equippedPetId:'onimaru'},{id:'b',equippedPetId:'onimaru'}];
 const states=[{id:'a',hp:100,maxHP:100,hero:{x:1400,y:1200,direction:'right'}},{id:'b',hp:100,maxHP:100,hero:{x:1600,y:1200,direction:'left'}}];
 const replay={id:'match',mapId:layout.id,durationMs:1000,actors,frames:[{atMs:0,actors:states},{atMs:1000,actors:structuredClone(states)}]};
 const before=JSON.stringify(replay);
 const view=coliseu.create({canvas,petRenderer:api,document:{},drawActor(){return true;},loadMap:async()=>({layout,
  createRenderer:()=>({prepare:async()=>{},ground(ctx){ctx.fillStyle='#222';ctx.fillRect(0,0,3072,2304);},props:()=>[]})})});
 await view.load(replay);assert.ok(magenta(canvas)>0);assert.equal(view.snapshot().pets.drawn,2);
 assert.equal(JSON.stringify(replay),before);view.dispose();
});
