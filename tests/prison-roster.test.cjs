'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../prison-system.js'),E=require('../world-battle.cjs'),party=require('../party-rules.cjs');
test('100 fixed encounters use the approved roster without random draws',()=>{
 const names=new Map(['instancias','impel-down'].flatMap(folder=>require('../docs/prisioneiros-hd/'+folder+'/animacoes.json').monstros.map(m=>[m.etapa,m.nome])));
 const used=new Set();
 for(let f=1;f<=100;f++){
  const m=P.rollEncounter(f,E.prisonCatalog,()=>assert.fail('random draw'));
  const key=f%10===9&&Math.floor(f/10)%2?'9B':String(f%10||f);
  assert.equal(m.name,names.get(key));used.add(m.name);
  assert.equal(P.resolveEncounter(m,E.prisonCatalog).name,m.name);
  assert.equal(P.floorDetails(f,E.prisonCatalog).monsters[0].name,m.name);
  assert.equal(!!m.prisonElite,f%5===0);
  const a=P.advanceProfile(f);
  if(f%5===0)assert(a.stun>0&&a.cooldown>=15);
 }
 assert.equal(used.size,20);
});
test('advance requires distance, stuns only on contact, respects cooldown and roots',()=>{
 const m={floor:60,reach:60},target={};
 assert.equal(P.advance(m,210,0,true),false);
 assert.equal(P.advance(m,210,1,false),false);
 assert(P.advance(m,210,2,true));
 assert.equal(P.advance(m,40,2.2,true),false);
 assert(P.impact(m,40,2.2,true)>0);
 assert.equal(P.impact(m,40,2.3,true),0);
 assert.equal(P.advance(m,200,10,true),false);
 assert(P.advance(m,200,25,true));
 assert.equal(P.impact(m,40,25.1,false),0);
 assert.equal(P.advanceProfile(1).stun,0);
});
test('Berry preserves one final payout, rotates remainders and falls back to killer',()=>{
 for(let n=1;n<=4;n++){
  const ids=['a','b','c','d'].slice(0,n);
  for(let total=0;total<=37;total++){
   const amounts=Object.values(party.berryShares(total,ids,'a',12));
   assert.equal(amounts.reduce((a,b)=>a+b,0),total);
   assert(Math.max(...amounts)-Math.min(...amounts)<=1);
  }
 }
 assert.deepEqual(party.berryShares(7,[],'k',3),{k:7});
 assert.deepEqual(party.berryShares(5,['a','b'],'a',1),{a:2,b:3});
});
