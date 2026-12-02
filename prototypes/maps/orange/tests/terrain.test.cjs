'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const modulePath=path.resolve(__dirname,'../terrain.js');
const T=fs.existsSync(modulePath)?require(modulePath):null;
const source=loadImage(path.resolve(__dirname,'../assets/dawn-materials-v3.png'));
const fixture=y=>({width:1024,height:768,land:[[0,0],[768,0],[768,768],[0,768]],pier:{x:870,y:640,w:80,h:110},roads:[{width:88,points:[[40,y],[680,y]]}],plaza:[],objects:[]});
function pixel(c,x,y){return [...c.getContext('2d').getImageData(x,y,1,1).data];}
// Regression target: a cached full-map illustration ignores moved road data.
test('mover uma estrada nos dados muda o chão nos dois locais, sem substituir a arte inteira',async()=>{
 assert.equal(typeof T?.build,'function','o terreno precisa ser construído a partir dos dados de materiais e caminhos');
 const art=await source;
 const a=T.build(fixture(280),art,createCanvas),b=T.build(fixture(480),art,createCanvas);
 const oldRoad=pixel(a.ground,400,280),newGrass=pixel(b.ground,400,280),oldGrass=pixel(a.ground,400,480),newRoad=pixel(b.ground,400,480);
 assert(oldRoad[0]>oldRoad[1]+12,'a estrada original deve ser terra');
 assert(newGrass[1]>newGrass[0]+12,'o local anterior volta a ser grama');
 assert(oldGrass[1]>oldGrass[0]+12,'o destino era grama');
 assert(newRoad[0]>newRoad[1]+12,'a estrada é desenhada no novo destino');
});
// Regression target: water animation paints over the land or the dock floor.
test('a camada de água separada cobre o mar e exclui terra e cais',async()=>{
 assert.equal(typeof T?.build,'function','o terreno precisa exportar uma camada de água independente');
 const scene=T.build(fixture(280),await source,createCanvas);
 assert.equal(pixel(scene.water,300,400)[3],0,'gramado fora da máscara de água');
 assert.equal(pixel(scene.water,900,680)[3],0,'cais fora da máscara de água');
 assert(pixel(scene.water,940,500)[3]>240,'mar presente na camada animável');
 assert.equal(scene.ground.width,1024);assert.equal(scene.ground.height,768);
});

// The visual stair approach must follow terrace data rather than inherit a flat parade court.
test('escada do terraço é desenhada nas coordenadas do mapa e continua fora do mar',async()=>{
 const art=await source,base={width:1024,height:768,land:[[0,0],[768,0],[768,768],[0,768]],pier:{x:870,y:640,w:80,h:110},roads:[],plaza:[],objects:[]};
 const plain=T.build(base,art,createCanvas),raised=T.build({...base,terrace:{points:[[250,150],[500,150],[500,300],[250,300]],stairs:{x:300,y:300,w:160,h:100}}},art,createCanvas);
 assert.notDeepEqual(pixel(plain.ground,380,340),pixel(raised.ground,380,340),'degraus alteram o chão no acesso');
 assert.equal(pixel(raised.water,380,340)[3],0,'escada no chão, fora da máscara de ondas');
});
