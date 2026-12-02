'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../map-data.js'),W=require('../world.js');

// Another area's identifiers or relocation would break Orange Town's existing travel contract.
test('Orange Town mantém chegada, retorno, área e cinco setores próprios',()=>{
 assert.equal(M.id,'orange');assert.equal(M.areaId,'orange');assert.equal(M.travelId,'orange-town');
 assert.deepEqual(M.spawn,{x:1536,y:1712});assert.equal(M.safeRadius,140);
 assert.deepEqual(M.districts.map(d=>d.id).sort(),['armazens','cais','jardins','praca','rua']);
 assert(W.isWalkable(1536,1712,140),'área segura da chegada livre de colisão');
 assert(W.isWalkable(1536,1984,10));assert(W.findPath(1536,1712,1536,1984,10).length>0);
 assert.equal(M.approved,false);assert.equal(M.productionEnabled,false);
});

// Buildings and companions cannot be merely named text or inherited Marine scenery.
test('Pet Food e Chouchou são objetos próprios com aproximação acessível',()=>{
 const shop=M.objects.find(o=>o.kind==='petFood'),dog=M.objects.find(o=>o.kind==='chouchou');
 assert(shop&&dog,'loja e cachorro independentes');
 assert.equal(M.atlas.petFood.sheet,'architecture');assert.equal(M.atlas.chouchou.sheet,'landmarks');
 const point=M.interactions.find(i=>i.id==='chouchou');assert(point,'interação próxima de Chouchou');
 assert(W.isWalkable(point.x,point.y,10));assert(W.findPath(M.spawn.x,M.spawn.y,point.x,point.y,10).length>0);
 assert(!M.objects.some(o=>['marineHQ','marineGate','marineShip','zoroCross','watchtower'].includes(o.kind)),'cenário próprio de Orange Town');
});

// A decorative fountain must occupy its basin without cutting all paths across the square.
test('fonte sólida permite circular pelos dois lados da praça',()=>{
 const fountain=M.objects.find(o=>o.kind==='fountain');assert(fountain,'fonte modular presente');
 assert(fountain.fountain,'água da fonte configurada para animação');
 const f=fountain.feet[0];assert(f,'base sólida da fonte');
 assert.equal(W.isWalkable(f.x+f.w/2,f.y+f.h/2,10),false);
 for(const point of [{x:1110,y:1120},{x:1450,y:1120}]){
   assert(W.isWalkable(point.x,point.y,10),'corredor lateral livre');
   assert(W.findPath(M.spawn.x,M.spawn.y,point.x,point.y,10).length>0,'porto conecta a cada lado');
 }
});

// A raised terrace still needs an authored, physically usable approach in a 2D world.
test('terraço do Buggy conecta ao porto sem bloquear a passagem junto aos canhões',()=>{
 assert(M.terrace&&M.terrace.stairs,'terraço com acesso visual');
 const buggy=M.objects.find(o=>o.kind==='buggy');assert(buggy,'Buggy presente como objeto próprio');
 const point=M.interactions.find(i=>i.id==='buggy');assert(point);
 assert(W.isWalkable(point.x,point.y,10));assert(W.findPath(M.spawn.x,M.spawn.y,point.x,point.y,10).length>0);
 for(const r of M.roads)for(const p of r.points)assert(p[0]>100&&p[1]>100,'ruas terminam dentro da cidade');
});
