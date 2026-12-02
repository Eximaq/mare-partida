'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const W=require('../wind.js');
const plant=Object.freeze({id:'dawn-grass-audit',x:400,y:600,w:50,h:40,base:640,wind:Object.freeze({amplitude:3.2,speed:1.2}),feet:Object.freeze([])});

// Reusing a tree's 4–9 px amplitude bends a 40 px plant far too much.
test('vento da vegetação respeita 6% da altura e o teto de 3,2 px',()=>{
  for(const [height,limit]of [[16,.96],[40,2.4],[80,3.2]]){
    const p={...plant,h:height,y:plant.base-height},values=[];
    for(let t=0;t<=30000;t+=113){const x=W.offset(p,0,t);assert(Number.isFinite(x));assert(Math.abs(x)<=limit,'Balanço acima do limite de '+limit+' px para altura '+height);values.push(x);}
    assert(Math.max(...values)-Math.min(...values)>limit,'O vento leve deve continuar perceptível');
  }
  const gentle={...plant,h:80,wind:{amplitude:1.5,speed:1}};
  for(let t=0;t<=12000;t+=97)assert(Math.abs(W.offset(gentle,0,t))<=1.5,'A amplitude explícita menor também deve ser respeitada');
});

// Ignoring speed, quantizing time, shifting the roots or mutating shared prop data breaks this contract.
test('velocidade configurável mantém movimento contínuo, raiz fixa e pausa completa',()=>{
  const before=JSON.stringify(plant),slow={...plant,wind:{amplitude:3.2,speed:.85}};
  assert(Math.abs(W.offset(plant,0,3100)-W.offset(slow,0,3100))>.1,'A velocidade deve alterar o movimento do objeto');
  const frame=1000/60;let moving=0;
  for(let t=0;t<12000;t+=frame){
    const delta=Math.abs(W.offset(plant,0,t+frame)-W.offset(plant,0,t));
    assert(delta<.06,'A planta não pode saltar entre frames');if(delta>1e-6)moving++;
    for(const y of [.85,.9,1])assert.equal(W.offset(plant,y,t),0);
    for(const y of [0,.5,1])assert.equal(W.offset(plant,y,t,false),0);
  }
  assert(moving>700,'Não deve haver poses repetidas por quantização do tempo');
  assert.equal(JSON.stringify(plant),before,'Posição, configuração e colisões permanecem intactas');
});

// Literal snapshots were captured from the approved V3 before extending the helper.
test('árvores sem p.wind preservam exatamente o movimento aprovado',()=>{
  const times=[0,1000,3100,7800,3600000];
  for(const [id,expected]of [
    ['northwest-tree-03',[-4.605655754816182,-4.8692930368660425,5.263419476589454,-3.993328944220333,-1.347830755188014]],
    ['tree-0',[2.556254084139405,-2.4161252230975796,-1.9649571696816048,-1.8745181002191895,-3.953040587725554]],
    ['dawn-east-lane-tree',[5.238516337566272,1.3033946676183297,-4.3609209066479915,3.6260422602910984,-5.997237103780853]]
  ]){
    const tree={id,x:430,y:200,w:290,h:330,base:530};
    W.offset({...tree,wind:{amplitude:1.5,speed:.85}},.2,3100);
    assert.deepEqual(times.map(t=>W.offset(tree,.2,t)),expected,'Uma configuração temporária não deve contaminar a fase em cache');
  }
});
