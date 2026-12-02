'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../map-data.js'),W=require('../world.js');
const plants=()=>M.objects.filter(p=>p.vegetation);

// Adding decorative plants as solid props must not trap the player on the lawn.
test('a vegetação nova pode ser atravessada sem criar obstáculos no gramado',()=>{
 const entries=plants();assert(entries.length>0,'A vila precisa conter a nova vegetação independente');
 for(const p of entries){
  const x=p.x+p.w/2,y=p.base;
  assert(W.isWalkable(x-12,y,10),p.id+': acesso livre junto à planta');
  const moved=W.move(x-12,y,24,0,10);
  assert(Math.hypot(moved.x-(x+12),moved.y-y)<.01,p.id+': folhas não bloqueiam os pés');
 }
});

// A new decorative cluster must not cover the path or an existing interaction.
test('plantas preservam os corredores e o espaço de uso das interações',()=>{
 const entries=plants();assert(entries.length>0,'A composição precisa incluir as plantas solicitadas');
 for(const p of entries){
  const x=p.x+p.w/2,y=p.base-p.h*.33,r=Math.max(p.w/2,p.h*.45)+8;
  assert(!M.onRoad(x,y,r),p.id+': corredor visual da estrada livre');
  for(const target of M.interactions){
   const dx=Math.max(p.x-target.x,0,target.x-p.x-p.w),dy=Math.max(p.y-target.y,0,target.y-p.base);
   assert(Math.hypot(dx,dy)>target.radius+10,p.id+': aproximação livre de '+target.id);
  }
 }
});
