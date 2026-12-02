'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas,Image}=require('@napi-rs/canvas');
const map=require('../map-data.js');
const source=name=>fs.readFileSync(path.resolve(__dirname,name),'utf8');

// A small painted fixture exercises the complete renderer without loading the HD atlases.
async function scene(){
  const sprite=createCanvas(128,128),s=sprite.getContext('2d');
  s.fillStyle='#7c5134';s.fillRect(61,2,5,101);s.fillRect(10,102,108,18);
  s.fillStyle='#eedba0';s.beginPath();s.moveTo(61,20);s.lineTo(110,88);s.lineTo(25,88);s.closePath();s.fill();
  s.fillStyle='#c34239';s.fillRect(66,5,30,14);
  const actor=createCanvas(128,16),a=actor.getContext('2d');
  for(let i=0;i<8;i++){a.fillStyle=['#f00','#0f0','#00f','#f0f','#ff0','#0ff','#ddd','#888'][i];a.fillRect(i*16,0,16,16);}
  const objects=[
    {id:'test-ship',kind:'pirateShip',x:12,y:10,w:116,h:150,base:160,water:true,feet:[]},
    {id:'test-boat',kind:'boat',x:160,y:146,w:38,h:62,base:208,water:true,feet:[]},
    {id:'test-tree',kind:'treeA',x:159,y:16,w:65,h:105,base:121,feet:[]},
    {id:'test-mill',kind:'mill',x:12,y:185,w:40,h:65,base:250,feet:[]}
  ];
  const fixture={...map,width:256,height:256,pier:{x:290,y:290,w:10,h:20},land:[[0,0],[256,0],[256,256],[0,256]],objects,interactions:[],
    atlas:Object.fromEntries(['pirateShip','boat','treeA','mill'].map(kind=>[kind,{sheet:'sheet',rect:[0,0,128,128]}])),
    assets:{sheet:sprite.toDataURL(),luffyIdleSouth:actor.toDataURL()}};
  const frames=Array.from({length:8},(_,i)=>({rect:[i*16,0,16,16],anchor:[256,512]}));
  const context=vm.createContext({console,Image,module:{exports:{}},DawnMap:fixture,
    document:{createElement:()=>createCanvas(1,1)},
    DawnLuffyMetadata:{runtimeWorldHeight:24,clips:{idle_brawler_bare:{fps:8,frames:{south:frames},directions:{south:{bodyHeight:512}}}}},
    DawnTerrain:{build(){
      const ground=createCanvas(256,256),g=ground.getContext('2d');g.fillStyle='#438b92';g.fillRect(0,0,256,256);
      return{ground,water:createCanvas(256,256),foam:createCanvas(256,256),shore:[]};
    }}
  });
  for(const file of ['../../../../world-ambient-motion.js','../wind.js','../shore-motion.js','../world.js'])vm.runInContext(source(file),context,{filename:file});
  await context.DawnWorld.init();
  const canvas=createCanvas(256,256),ctx=canvas.getContext('2d'),camera={x:0,y:0,width:256,height:256,zoom:1};
  function frame(time,player=null){context.DawnWorld.draw(ctx,camera,time,player);return Buffer.from(ctx.getImageData(0,0,256,256).data);}
  return{context,world:context.DawnWorld,frame,canvas,objects};
}

test('Ambiente congela a última pose e retoma sem saltar, incluindo navios e vento',async()=>{
  const {world,frame}=await scene();
  const first=frame(1000),moving=frame(3200);
  assert(!moving.equals(first),'A cena ativa precisa se mover');
  world.setWaterMotion(false);
  assert(frame(10000).equals(moving),'Pausar precisa conservar a pose, sem zerar vento ou barco');
  assert(frame(40000).equals(moving),'Todos os efeitos permanecem congelados');
  world.setWaterMotion(true);
  assert(frame(65000).equals(moving),'Retomar não pode incorporar o tempo em pausa');
  assert(!frame(67000).equals(moving),'O ambiente deve voltar a avançar');
});

test('a pausa ambiental não congela a animação do personagem',async()=>{
  const {world,frame}=await scene(),player={x:240,y:245,dir:'south',walking:false};
  frame(1200);world.setWaterMotion(false);
  const a=frame(2000,player),b=frame(2250,player);
  assert(!a.equals(b),'O Luffy continua usando o relógio de animação próprio');
  for(let y=0;y<210;y++)assert(a.subarray(y*256*4,(y+1)*256*4).equals(b.subarray(y*256*4,(y+1)*256*4)),'O restante da cena permanece pausado');
});

test('gerar o minimapa não altera o relógio da cena ao vivo',async()=>{
  const a=await scene(),b=await scene();
  a.frame(20000);b.frame(20000);
  a.world.renderOverview(createCanvas(256,256));
  assert(a.frame(20100).equals(b.frame(20100)),'A captura em 3100 ms não pode alterar o próximo frame');
});

test('navios usam movimento compartilhado e a areia fica em faixas explícitas da praia',async()=>{
  const {context,frame,objects}=await scene(),calls={ships:[],cloth:[],zones:[]},ambient=context.MareAmbientMotion;
  for(const [name,bucket]of [['shipPose','ships'],['cloth','cloth'],['sand','zones']]){
    const original=ambient[name];ambient[name]=function(...args){calls[bucket].push(args);return original(...args);};
  }
  const before=JSON.stringify(objects);frame(5000);
  assert.equal(calls.ships.length,2,'Cada barco recebe balanço do padrão compartilhado');
  assert(calls.cloth.length>0,'A vela/mastro/bandeira existente deve deformar suavemente');
  const zones=calls.zones[0]?.[1];assert(zones?.length>1,'A areia precisa de zonas locais de praia');
  const coast=map.land.slice(5);
  for(const zone of zones){
    for(const [x,y]of [[zone.x,zone.y],[zone.x+zone.w,zone.y],[zone.x,zone.y+zone.h],[zone.x+zone.w,zone.y+zone.h]]){
      assert(map.inside(x,y,map.land),'Partículas não podem nascer no mar');
      assert(!map.onRoad(x,y,0),'Partículas não podem nascer na trilha');
      const distance=Math.min(...coast.slice(1).map((b,i)=>map.distanceToSegment(x,y,coast[i],b)));
      assert(distance<54,'A faixa de areia deve ficar junto à costa, fora do gramado');
    }
  }
  assert.equal(JSON.stringify(objects),before,'Animação não altera posição, bases ou colisões');
});
