'use strict';
const assert=require('node:assert/strict');
require('../sprite-combat-v2-data.js');require('../sprite-combat-v2.js');
const S=globalThis.MareSpriteCombatV2,D=globalThis.MareSpriteCombatV2Data.helmeppo;
const dirs=['south','north','west','east'],diag=['south-west','south-east','north-west','north-east'];
for(const dir of dirs){
 const old=S.resolve('helmeppo','idle',dir);
 assert.equal(old.clip,D.clips.idle[dir],'idle asset identity must stay exactly the original');
 const attack=S.resolve('helmeppo','attack',dir).clip;
 assert.equal(attack,D.clips.attack[dir]);
 assert.equal(attack.impact_frame,18);
 const hurt=S.resolve('helmeppo','hurt',dir);
 assert.equal(hurt.facing,dir);
 assert.equal(hurt.clip.playback_seconds,.18);
}
for(const dir of diag)for(const a of ['walk','attack','hurt']){
 const p=S.resolve('helmeppo',a,dir);
 assert.equal(p.facing,dir.split('-')[0]);
 assert.ok(p.requested);
}
const loads=[];
global.Image=class{set src(url){const list=Object.values(D.clips).flatMap(d=>Object.values(d));const c=list.find(x=>x.image===url);this.url=url;this.complete=true;this.naturalWidth=c.size*c.frames;this.naturalHeight=c.size;loads.push(url);}addEventListener(){}};
const all=[];
const c={save(){},restore(){},translate(){},rotate(){},drawImage(...args){all.push(args.slice(1))}};
for(const dir of dirs){
 for(const a of ['idle','walk','attack','hurt'])assert.ok(S.draw(c,'helmeppo',200,200,{action:a,direction:dir,time:.15,progress:.5,height:108.16}));
 const dimensions=[];
 for(let n=0;n<29;n++){
  assert.ok(S.draw(c,'helmeppo',200,200,{action:'walk',direction:dir,progress:n/29,height:108.16}));
  dimensions.push(all.at(-1).slice(6));
 }
 assert.ok(dimensions.every(x=>JSON.stringify(x)===JSON.stringify(dimensions[0])),'No frame-dependent scaling');
}
assert.equal(S.resolve('cocox','hurt','north').facing,'south','Other enemies unaffected');
console.log('Helmeppo: reference idle intact, no per-frame scale, contact 18, four directional reactions and diagonal handling passed.');
