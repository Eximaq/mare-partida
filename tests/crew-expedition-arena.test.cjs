'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const ui=fs.existsSync(require('node:path').join(__dirname,'../crew-expedition-arena.js'))?require('../crew-expedition-arena.js'):{};
const data={serverNow:100000,status:'active',remainingMs:90000,rules:{durationMs:90000,maxCoins:8},run:{id:'run',status:'active',damage:1000,coins:0,materials:0,snapshot:{remainingMs:90000,damage:1000,estimatedCoins:2,player:{hp:80,maxHP:100,energy:30,maxEnergy:50}}}};
test('o relógio usa o instante do servidor, limita 90 s e aguarda liquidação confirmada',()=>{
 assert.equal(typeof ui.readout,'function');
 const m=ui.readout(data,1000,61000);assert.equal(m.seconds,30);assert.equal(m.finished,false);assert.equal(m.coins,2);
 const expired=ui.readout(data,1000,100000);assert.equal(expired.seconds,0);assert.equal(expired.finished,false);
 assert.equal(ui.readout(data,1000,0).seconds,90);
});
test('o resultado usa moedas e materiais confirmados, inclusive abandono',()=>{
 assert.equal(typeof ui.readout,'function');
 const result=ui.readout({...data,status:'finished',run:{...data.run,status:'completed',coins:4,materials:10,crewXp:40}},0,1000);
 assert.equal(result.finished,true);assert.equal(result.coins,4);assert.equal(result.materials,10);assert.equal(result.crewXp,40);
 const left=ui.readout({...data,status:'finished',run:{...data.run,status:'abandoned',coins:0,materials:0}},0,1000);
 assert.equal(left.coins,0);assert.equal(left.materials,0);
});
test('a arena transforma apenas cliques do mapa em movimento ou seleção do chefe',()=>{
 assert.equal(typeof ui.mapIntent,'function');
 assert.deepEqual(ui.mapIntent({x:180,y:250}),{type:'target'});
 assert.deepEqual(ui.mapIntent({x:500,y:400}),{type:'move',x:500,y:400});
 assert.equal(ui.mapIntent({x:NaN,y:0}),null);
 assert.equal(ui.mapIntent(null),null);
});
