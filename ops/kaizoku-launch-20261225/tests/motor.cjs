'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const mod=id=>require('../../motor/'+id)
const C=mod('character-system'),R=mod('attribute-rules'),T=mod('talent-system'),B=mod('combat-balance'),P=mod('akuma-passives'),Pet=mod('pet-rules'),F=mod('forge-system'),Sets=mod('equipment-sets')
const M={rng:s=>()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)},K=mod('character-catalog'),{classes,factions}=K.create({characters:C})
const D=mod('item-catalog').create({forge:F,prison:mod('prison-system'),haki:mod('haki-system'),akuma:mod('akuma-system'),hakiProgression:mod('haki-progression')}).items
const ids=['sword','brawler','gunner','rogue','cyborg','strategist','healer'],keys=R.keys
const slots=['weapon','head','coat','gloves','belt','legs','boots','cloak','ring','necklace','charm']
const col=mod('coliseu-combat.cjs'),now=1797800000000
function items(id,level,rarity,seed,potential=50,plus=0){
 const random=M.rng(seed*13+117),next=M.rng(seed*19+421),equipment={}
 const pool=rarity==='epic'?[292,293,294]:[301,302,303]
 const set=rarity==='epic'?150:171
 const ix=[D.findIndex(d=>d.type===id&&d.rarity===rarity&&!d.unavailable),...Array.from({length:7},(_,i)=>set+i),...pool]
 for(const def of ix){
  const d=D[def];assert.equal(d.rarity,rarity)
  equipment[d.slot]=F.generateItem({id:'case-'+def,def,level,rarity,plus},D,random,{potential})
 }
 assert.deepEqual(Object.keys(equipment).sort(),[...slots].sort())
 return F.aggregate(equipment,D,level,undefined,id)
}
function tal(id,i){
 if(i<0)return T.empty()
 const t=T.trees[id],z={...T.empty(),nodes:Object.fromEntries(t.branches[i].nodes.filter(k=>!k.side&&!k.optional).map(k=>[k.id,10])),keystone:t.keystones[i].id,ultimate:t.ultimates[i].id}
 assert.equal(T.validate(id,z,54),'');return z
}
function fighter(id,level,gear,key='auto',branch=-1,factionId='government',pvp=false){
 const attributes=key==='auto'?R.distribute(C.earned(level),id).allocation:{...C.empty(),[key]:C.earned(level)}
 const build=tal(id,branch),g={classId:id,level,attributes,talentBuilds:{[id]:build}}
 const b=C.derive(g,classes[id],factions[factionId],gear,{pvp})
 const t=T.spent(build)>0?T.applyStats(b,g):b
 const a=P.apply(t,undefined,{magic:!!C.roles[id].magic,healer:id==='healer',tier:0,pvp})
 const stats=R.finalize(Pet.applyStats(R.finalize(a,1),null,{pvp}))
 assert(Number.isFinite(stats.power)&&stats.power>0)
 return {classId:id,level,stats,baseStats:{...b,hierarchyTier:1},build,factionId}
}
function arena(u,v,seed){
 let score=0,draws=0,seconds=0
 for(const [x,y] of [['a','b'],['b','a']]){
 const w=col.simulate(x,y,{a:{id:'a',name:'a',...u},b:{id:'b',name:'b',...v}},{rng:M.rng(seed),startedAt:now})
 assert(w.frames.length>1)
 for(const frame of w.frames)for(const actor of frame.actors)assert(Number.isFinite(actor.hp)&&Number.isFinite(actor.energy)&&actor.hp>=0)
 score+=w.winnerId==='a'?1:w.winnerId?0:.5;draws+=Number(!w.winnerId);seconds+=w.durationMs/1000
 }
 return {score:score/2,draws,seconds:seconds/2}
}
const league=mod('coliseu-rules'),curve=require('../curva.json')
assert.equal(curve.levels.length,200)
curve.levels.forEach(([_,cost],i)=>assert.equal(K.xpNeeded(i+1),cost))
const rng=M.rng(41)
let n=0
for(const [def,d] of D.entries())if(slots.includes(d.slot)&&!d.unavailable){
 for(const [idx,rarity] of ['common','uncommon','rare','epic','legendary','supreme'].entries()){
 const it=F.generateItem({def,id:'test'+def,level:55,rarity,plus:0},D,rng,{potential:14})
 if(it.generation?.version!==2){if(d.slot==='weapon'&&!ids.includes(d.type))continue;throw Error('gen '+def+' '+d.name)}
 const stats=F.itemStats(it,D),k=it.extras.map(e=>e.stat)
 assert.deepEqual(F.normalizeItem(it,D).extras,it.extras)
 assert.equal(new Set(k).size,F.rarity[it.rarity].extras)
 assert.equal(stats.energy,0)
 assert.equal(Object.values(stats.attributes).filter(Boolean).length,k.length)
 if(d.slot==='weapon'&&ids.slice(0,5).includes(d.type))assert(!k.includes('spirit')&&!k.includes('intelligence'))
 assert(stats.attack>0&&stats.hp>0&&stats.defense>0)
 n++
 }
}
console.log({gear:n,levels:curve.levels.length})
let wins=Object.fromEntries(ids.map(k=>[k,0])),battles=0
for(let i=0;i<3;i++){
 const group=ids.map((id,j)=>fighter(id,85,items(id,85,'epic',j*41+i), 'auto',i,'government',true))
 for(let a=0;a<7;a++)for(let b=a+1;b<7;b++){
  const r=arena(group[a],group[b],11+i*7+b);wins[ids[a]]+=2*r.score;wins[ids[b]]+=2-2*r.score;battles+=2
 }
}
console.log({wins,battles})
const self={id:'m',power:50000,accountId:'a',level:60,points:0}
const alt={...self,id:'alt'},near={...self,id:'n',accountId:'b',level:90,power:51000},far={...self,id:'f',accountId:'c',power:100000}
assert.deepEqual(league.opponentHall(self,[self,near,near,alt,far]),[near])
assert.equal(league.applyScore(1000,'win',1000).delta,10)
assert.equal(league.applyScore(1000,'win',500).delta,5)
assert.equal(league.applyScore(1000,'loss',1000).delta,-10)
assert.equal(league.applyScore(1000,'draw',1000).delta,0)
for(const size of [10,50,100,500,1000,2000]){
 const ps=Array.from({length:size},(_,id)=>({id:String(id),accountId:String(id),power:Math.round(2000*Math.pow(20,rng())),points:Math.floor(2000*rng())}))
 const t=performance.now();let soft=0,unfair=0,repeat=0,count=0,gap=0,total=0,empty=0,max=0
 for(const p of ps){
 const recentIds=[]
 for(let i=0;i<10;i++){
  const pool=league.opponentHall(p,ps,{recentIds})
  if(!pool.length){empty++;continue}
  for(const other of pool){
    const diff=Math.abs(other.power/p.power-1);assert(diff<=.2500001);assert(other.accountId!==p.accountId);gap+=diff;max=Math.max(diff,max);if(diff>.2000001)unfair++;total++
  }
  count++
  if(league.score('win',p.points,pool[0].points)===5)soft++;const o=pool[0].id;if(recentIds.includes(o))repeat++;recentIds.unshift(o);if(recentIds.length>5)recentIds.pop()
 }
 }
 console.log({size,empty,over20:+(100*unfair/total).toFixed(2),winsAt5:+(100*soft/count).toFixed(2),mean:+(gap*100/total).toFixed(2),max,repeat:+(repeat*100/count).toFixed(2),ms:+(performance.now()-t).toFixed(1)})
}

console.log('maxRSS KiB',process.resourceUsage().maxRSS)
