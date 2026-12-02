'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const file=path.resolve(__dirname,'../shore-motion.js');const S=fs.existsSync(file)?require(file):null;
// Breaks if the crest is only a stationary opacity pulse, or moves away from land.
test('a onda avança do mar até a costa e depois recua',()=>{
 assert.equal(typeof S?.profile,'function','precisa existir movimento de aproximação da costa');
 const start=S.profile(0,0,0,12),contact=S.profile(3000,0,0,12),receding=S.profile(4100,0,0,12);
 assert(start.offset>70);assert(contact.offset<=-10);assert(receding.offset>contact.offset+8);
 assert.equal(start.alpha,0);assert(contact.alpha>.25);
});
// Breaks if pausing resets timestamps but the renderer still emits moving wave fronts.
test('movimento reduzido não emite frentes de onda animadas',()=>{
 assert.equal(typeof S?.profile,'function');
 assert.equal(S.profile(1800,20,0,10,false).alpha,0);
 assert.equal(S.profile(3100,20,1,10,false).alpha,0);
});
test('a frente visível avança sem saltos entre quadros',()=>{
 assert.equal(typeof S?.profile,'function');
 for(let t=100;t<4900;t+=16){const a=S.profile(t,0,0,12),b=S.profile(t+16,0,0,12);if(a.alpha>.03&&b.alpha>.03)assert(Math.abs(a.offset-b.offset)<1.5);}
});
