'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const h=require('./rework-audit-support.cjs');

test('explicit technology attack resolves the equipped native attack without changing the actor or clock',async()=>{
 await h.ready();
 for(const weapon of [14,15,117,118,119,120])for(const gender of ['masculino','feminino'])for(const direction of ['north','south','east','west']){
  const player=h.actor({weapon},gender),saved=JSON.stringify(player);
  const canonical=h.world.selectWorldHDOnly(h.api,h.weapons,player,{consumer:'world',action:'attack',direction});
  assert(canonical,`canonical ${weapon}/${gender}/${direction}`);
  const selected=h.world.selectWorldHDOnly(h.api,h.weapons,player,{consumer:'world',action:'attack-tech',direction});
  assert(selected,`explicit tech ${weapon}/${gender}/${direction}`);
  assert.equal(h.api.sourceKeyFor(selected,player),h.api.sourceKeyFor(canonical,player));
  assert.deepEqual(selected.omitted||[],canonical.omitted||[]);
  assert.equal(JSON.stringify(player),saved);
 }
 const wrongClass=h.actor({weapon:114});
 assert.equal(h.world.selectWorldHDOnly(h.api,h.weapons,wrongClass,{consumer:'world',action:'attack-tech',direction:'south'}),null);
 const unknown={...h.actor({weapon:120}),equipment:{weapon:{def:999999}}};
 assert.equal(h.world.selectWorldHDOnly(h.api,h.weapons,unknown,{consumer:'world',action:'attack-tech',direction:'south'}),null);
});
