'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const file=path.resolve(__dirname,'../wind.js');
const W=fs.existsSync(file)?require(file):null;
const tree=Object.freeze({id:'northwest-tree-03',x:430,y:200,w:290,h:330,base:530,feet:Object.freeze([{x:553,y:518,w:38,h:20}])});
function wind(){assert(W&&typeof W.offset==='function'&&typeof W.draw==='function','Deformação de vento ainda não implementada');return W;}

// Translating the whole sprite or placing the hinge at the bottom only moves the trunk.
test('raízes e os 15% inferiores permanecem fixos em todos os instantes',()=>{
  const W=wind();
  for(const t of [0,16,1234,3100,123456,3600000]){
    for(const relativeY of [.85,.9,1,1.2])assert.equal(W.offset(tree,relativeY,t),0);
  }
});

// A constant pose or an exaggerated sway breaks either motion or the 9 px silhouette budget.
test('copa se move continuamente dentro da amplitude pequena de uma árvore',()=>{
  const W=wind(),samples=[];
  for(let t=0;t<=30000;t+=100){const x=W.offset(tree,0,t);assert(Number.isFinite(x));assert(Math.abs(x)<=9);samples.push(x);}
  assert(Math.max(...samples)-Math.min(...samples)>6,'A copa precisa ter movimento visível ao longo do tempo');
  const frame=1000/60;
  let movingFrames=0;
  for(let n=0;n<60;n++)if(Math.abs(W.offset(tree,0,1000+(n+1)*frame)-W.offset(tree,0,1000+n*frame))>1e-5)movingFrames++;
  assert(movingFrames>55,'Não pode repetir a mesma pose por vários frames');
});

// A shared phase for every object makes the forest move like one rigid cutout.
test('ids distintos têm fases próprias mesmo na mesma posição',()=>{
  const W=wind(),positions=Array.from({length:12},(_,i)=>W.offset({...tree,id:'tree-'+i},0,3100));
  assert(Math.max(...positions)-Math.min(...positions)>2,'As copas não devem balançar todas juntas');
  assert(new Set(positions.map(x=>x.toFixed(5))).size>=10);
});

// Time quantization or a sawtooth reset makes the crown jump between adjacent frames.
test('movimento não salta entre frames de 60 Hz nem em tempos longos',()=>{
  const W=wind(),frame=1000/60;
  for(const id of ['tree-0','tree-1','tree-2','tree-3']){
    const p={...tree,id};
    for(let t=0;t<=60000;t+=137){
      assert(Math.abs(W.offset(p,0,t+frame)-W.offset(p,0,t))<.18,'Deslocamento entre frames deve permanecer abaixo de 0,18 px');
    }
    assert(Math.abs(W.offset(p,0,3600000+frame)-W.offset(p,0,3600000))<.18);
  }
});

// Reduced-motion mode must stop the deformation, including the slow common gust.
test('movimento reduzido desativa toda deformação',()=>{
  const W=wind();
  for(const t of [0,3100,9000,30000])for(const y of [0,.2,.5,.85,1])assert.equal(W.offset(tree,y,t,false),0);
});

// Random phases, mutable time accumulation or edits to p would break reproducible renders and collision data.
test('resultado é determinístico e preserva o objeto e suas colisões',()=>{
  const W=wind(),before=JSON.stringify(tree);
  const expected=W.offset(tree,.2,7800);
  for(const t of [92000,30,77000,0])W.offset(tree,.2,t);
  assert.equal(W.offset({...tree},.2,7800),expected);
  assert.equal(W.offset(tree,.2,7800),expected);
  assert.equal(JSON.stringify(tree),before);
});

// A uniform translation or hard seam would displace the trunk instead of bending toward a fixed root.
test('deslocamento diminui em direção ao tronco sem degrau na faixa fixa',()=>{
  const W=wind();
  const samples=[0,.25,.5,.75,.85].map(y=>Math.abs(W.offset(tree,y,3100)));
  assert(samples[0]>.1,'A pose escolhida precisa ter vento');
  for(let i=1;i<samples.length;i++)assert(samples[i]<samples[i-1]);
  assert(Math.abs(W.offset(tree,.849,3100))<.02);
  assert.equal(samples.at(-1),0);
});
