'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../map-data.js'),W=require('../world.js');

// Loading another area under conchas would break the existing travel/save contract.
test('Cidade das Conchas mantém o contrato da chegada, retorno e quatro setores',()=>{
 assert.equal(M.id,'conchas');assert.equal(M.areaId,'swamp');
 assert.deepEqual(M.spawn,{x:1536,y:1968});
 assert.deepEqual(M.districts.map(d=>d.id).sort(),['areia-sul','caminho-central','praca-das-conchas','ruas-do-porto']);
 assert(W.isWalkable(1536,1968,10));assert(W.isWalkable(1536,2112,10));
 assert(W.findPath(1536,1968,1536,2112,10).length>0);
 assert.equal(M.approved,false);assert.equal(M.productionEnabled,false);
});

// Treating an open gate as a solid rectangular sprite traps the player outside.
test('o portão permite atravessar o centro e mantém as duas colunas sólidas',()=>{
 const gate=M.objects.find(o=>o.kind==='marineGate');assert(gate,'portão modular presente');
 assert.equal(gate.feet.length,2,'as colunas têm duas bases físicas separadas');
 assert(W.isWalkable(1620,1140,10),'centro do portão aberto');
 assert(W.findPath(1620,1240,1620,1060,10).length>0,'o portão liga rua e pátio');
 for(const f of gate.feet)assert.equal(W.isWalkable(f.x+f.w/2,f.y+f.h/2,10),false,'coluna bloqueia os pés');
});

// A landmark/interaction authored inside a collider looks correct but cannot be used.
test('Zoro está no pátio com aproximação livre e poste sólido',()=>{
 const zoro=M.objects.find(o=>o.kind==='zoroCross');assert(zoro,'Zoro separado do terreno');
 const point=M.interactions.find(i=>i.id==='zoro');assert(point,'diálogo de Zoro');
 assert(W.isWalkable(point.x,point.y,10),'a aproximação está livre');
 assert(W.findPath(M.spawn.x,M.spawn.y,point.x,point.y,10).length>0,'cais conecta ao pátio de Zoro');
 const f=zoro.feet[0];assert(f,'o poste tem base física');
 assert.equal(W.isWalkable(f.x+f.w/2,f.y+f.h/2,10),false,'base do poste sólida');
});

// The previous preview left hard limits reachable while the road visually continued.
test('trilhas terminam dentro da cidade e a borda norte/oeste é fechada por cenário',()=>{
 for(const r of M.roads)for(const p of r.points)assert(p[0]>100&&p[1]>100,'nenhuma estrada sai pelo corte do mapa');
 assert.equal(W.isWalkable(20,900,10),false,'mureta oeste impede atingir o corte');
 assert.equal(W.isWalkable(1700,20,10),false,'muro norte impede atingir o corte');
});

// Choosing a paved road must change the actual pixels, not only metadata.
test('ruas de pedra são renderizadas por material e preservam o caminho editável',async()=>{
 const {createCanvas,loadImage}=require('@napi-rs/canvas'),path=require('node:path'),T=require('../terrain.js');
 const art=await loadImage(path.join(__dirname,'../assets/dawn-materials-v3.png'));
 const fixture=material=>({width:768,height:512,land:[[0,0],[620,0],[620,512],[0,512]],pier:{x:660,y:400,w:60,h:80},roads:[{width:88,material,points:[[60,250],[540,250]]}],plaza:[],objects:[]});
 const dirt=T.build(fixture('dirt'),art,createCanvas),paved=T.build(fixture('cobble'),art,createCanvas);
 const pixel=c=>[...c.getContext('2d').getImageData(300,250,1,1).data];
 assert.notDeepEqual(pixel(dirt.ground),pixel(paved.ground),'selecionar pedra muda a rua renderizada');
 assert.equal(paved.water.getContext('2d').getImageData(300,250,1,1).data[3],0,'rua continua fora da água animada');
});
