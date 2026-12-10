'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const file=path.join(__dirname,'../crew-expedition-renderer.js');
const Renderer=fs.existsSync(file)?require(file):{};
test('o renderer desenha a arte real e converte o toque sem distorcer o mapa',async()=>{
 assert.equal(typeof Renderer.create,'function','o desafio precisa de um renderer funcional');
 const canvas=createCanvas(768,576);canvas.getBoundingClientRect=()=>({left:10,top:20,width:384,height:288});
 const image=await loadImage(path.join(__dirname,'../assets/monsters/sea-king/idle.webp'));
 let time=0,drawn=0,scheduled=0,cancelled=0;
 const renderer=Renderer.create({canvas,now:()=>time,loadBoss:async()=>image,drawActor:(ctx,player)=>{drawn++;assert.equal(player.id,'self');ctx.fillStyle='#f0b040';ctx.fillRect(player.hero.x-6,player.hero.y-32,12,32);return true;},requestFrame:()=>++scheduled,cancelFrame:()=>cancelled++});
 const snapshot={status:'active',elapsedMs:1000,serverNow:100000,player:{id:'self',name:'Desafiante',classId:'sword',factionId:'pirate',hero:{x:470,y:350,direction:'left',moving:0},hp:100,maxHP:100,energy:50,maxEnergy:50,pose:null},boss:{anchor:{x:180,y:390},hitPoint:{x:382,y:330},immortal:true,attack:null},events:[]};
 renderer.update(snapshot);await renderer.prepare(snapshot.player);
 assert.ok(drawn>0,'o personagem precisa aparecer antes de liberar a arena');
 assert.deepEqual(renderer.toWorld(202,164),{x:384,y:288});
 assert.equal(renderer.toWorld(0,0),null);
 const a=canvas.toBuffer('image/png');time=250;renderer.draw();const b=canvas.toBuffer('image/png');
 assert.notDeepEqual(a,b,'o repouso original e o mar devem ter movimento');
 renderer.dispose();assert.equal(cancelled,1);assert.equal(renderer.draw(),false);
});
test('o enquadramento mantém o mapa em paisagem e rejeita toque na margem',async()=>{
 assert.equal(typeof Renderer.create,'function');
 const canvas=createCanvas(600,240);canvas.getBoundingClientRect=()=>({left:0,top:0,width:600,height:240});
 const renderer=Renderer.create({canvas,drawActor:()=>true,loadBoss:()=>loadImage(path.join(__dirname,'../assets/monsters/sea-king/idle.webp')),requestFrame:()=>1,cancelFrame:()=>{}});
 await renderer.prepare({id:'self'});
 assert.equal(renderer.toWorld(10,120),null);assert.deepEqual(renderer.toWorld(300,120),{x:384,y:288});renderer.dispose();
});
