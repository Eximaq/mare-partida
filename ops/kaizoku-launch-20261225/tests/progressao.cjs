'use strict'
const assert=require('node:assert/strict'),mod=k=>require('../../motor/'+k),F=mod('forge-system'),H=mod('hunt-system'),K=mod('character-catalog'),curve=require('../curva.json')
assert.equal(F.generationRules.normalGearChance,.01)
let total=0,xp=0
for(let i=0;i<200;i++){
 const [_,cost,index]=curve.levels[i],l=i+1,[area,base]=curve.islands[index]
 assert.equal(K.xpNeeded(l),cost)
 assert.equal(K.huntExperience[area],base)
 assert.equal(K.latestHuntMap(l).area,area)
 for(let j=0;j<=index;j++)assert.equal(H.mapXpMultiplier(curve.islands[index-j][0],l),[1,.9,.75,.6,.5][Math.min(4,j)])
 if([30,50,60,80,100,125,150,180,200].includes(l))console.log('Nível',l,'abates',total,'saldo',xp/2)
 const unit=base*(l<60?4:1)
 const need=Math.max(0,Math.ceil((2*cost-xp)/unit))
 total+=need;xp+=need*unit-2*cost
}
for(const level of [1,39,40,99,100,200]){
 const m={level,source:'world'},totals={},frags={}
 for(let j=0;j<100000;j++){
  const key=j>=1000?'none':F.rarityFromRoll(j+1,m);totals[key]=(totals[key]||0)+1
  const f=F.rollMapFragment(m,()=>(j+.5)/100000);if(f)frags[f]=(frags[f]||0)+1
 }
 assert.deepEqual(totals,{common:level<100?600:575,uncommon:250,rare:100,epic:50,...level>=100?{legendary:25}:{},none:99000})
 assert.deepEqual(frags,{E:50,...level>=40?{D:30}:{},...level>=100?{C:15}:{}})
}
console.log('PASS 200 custos, 37 mapas, distâncias, portes e fragmentos')
