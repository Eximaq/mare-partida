'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'..');
const M=fs.existsSync(path.join(dir,'map-data.js'))?require('../map-data.js'):{};
const W=fs.existsSync(path.join(dir,'world.js'))?require('../world.js'):{};
// These regressions catch blocked arrivals, disconnected attractions, tunnelling,
// an open world boundary, and environment clocks jumping after a pause.
test('a chegada e o retorno mantêm uma rota utilizável',()=>{
  assert.equal(typeof W.isWalkable,'function','navegação do mapa deve existir');
  assert(W.isWalkable(1504,1952));assert(W.isWalkable(1504,2112));
  const route=W.findPath(1504,1952,1504,2112);assert(route.length);
  assert(Math.hypot(route.at(-1).x-1504,route.at(-1).y-2112)<1);
});
test('todas as clareiras e interações são alcançáveis desde a chegada',()=>{
  assert(Array.isArray(M.goals),'metas de exploração devem existir');
  for(const goal of [...M.goals,...M.interactions]){
    assert(W.isWalkable(goal.x,goal.y),goal.id+' alvo bloqueado');
    const route=W.findPath(1504,1952,goal.x,goal.y);assert(route.length,goal.id+' desconectado');
    let a={x:1504,y:1952};for(const b of route){const length=Math.hypot(b.x-a.x,b.y-a.y);for(let d=0;d<=length;d+=7){const u=length?d/length:0;assert(W.isWalkable(a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u),goal.id+' cruza obstáculo');}a=b;}
  }
});
test('a ilha tem costa fechada e não permite chegar à borda do mundo',()=>{
  assert.equal(typeof W.isWalkable,'function');
  for(const p of [[0,1000],[3072,1000],[1504,0],[1504,2304],[100,100],[2900,2100]])assert.equal(W.isWalkable(...p),false);
  assert.equal(W.isWalkable(NaN,100),false);
});
test('um movimento grande não atravessa a formação rochosa',()=>{
  assert.equal(typeof W.move,'function');
  assert(W.isWalkable(1510,1210));assert.equal(W.isWalkable(1510,1015),false);
  const p=W.move(1510,1210,0,-700);assert(p.y>1100);assert(W.isWalkable(p.x,p.y));
});
test('o ambiente pausa sem salto e retoma preservando a pose',()=>{
  assert.equal(typeof W.environmentTime,'function');
  W.setAmbientMotion(true);W.environmentTime(0);assert.equal(W.environmentTime(1000),1000);
  W.setAmbientMotion(false);assert.equal(W.environmentTime(5000),1000);
  assert.equal(W.environmentTime(8000),1000);
  W.setAmbientMotion(true);assert.equal(W.environmentTime(9000),1000);assert(Math.abs(W.environmentTime(9100)-1100)<1e-7);
  assert(Math.abs(W.environmentTime(18000,true)-1100)<1e-7);assert(Math.abs(W.environmentTime(20000,false)-1100)<1e-7);
  assert(Math.abs(W.environmentTime(20100,false)-1200)<1e-7);
});
