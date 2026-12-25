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
const H=mod('haki-system.js'),A=mod('akuma-system.js'),pet=mod('pet-rules.js'),style=mod('style-snapshot.cjs'),trees=mod('apps/game-server/dist/characters/trees.cjs')
function completo(id,l,i,seed,fac,fruta){
 const g=items(id,l,i===2?'epic':'legendary',seed,55,[1,4,7][i])
 g.pearlPercent={strength:.03,dexterity:.03,vitality:.03,intelligence:.03,spirit:.03}
 const equippedPetId=['hattori','salome','karoo'][i],fruitId='akuma_'+fruta,def=D.findIndex(x=>x.fruitId===fruitId)
 assert(def>=0)
 const gear=A.applyGear(g,{def,id:'fruta',type:'akuma_no_mi'},D,undefined,0)
 const f=fighter(id,l,gear,'auto',i,fac,true)
 const ranks=Object.fromEntries(H.progression.nodes.map(n=>[n.id,n.max]))
 const hg=H.migrate({has_haki_unlocked:true,haki:{current:100,auto:i===1?'observation':'armament',mastery:{...H.progression.empty(),ranks}}})
 assert(Object.keys(hg.haki.mastery.ranks).length)
 const ts=T.applyStats(f.baseStats,{classId:id,talentBuilds:{[id]:f.build}})
 const hs=H.stats(ts,hg),ps=P.apply(hs,fruitId,{tier:0,magic:!!C.roles[id].magic,healer:id==='healer',pvp:true})
 f.stats=R.finalize(pet.applyStats(R.finalize(ps,1),equippedPetId,{pvp:true}))
 Object.assign(f,{fruitId,haki:hg.haki,equippedPetId})
 Object.assign(f.baseStats,{equippedPetId,petPassiveEnabled:true})
 const t=trees.filter(t=>t.classId===id)[i]
 style.attach(f,{style:t.id,ranks:t.nodes.map(n=>n.maxLevel)})
 assert(Object.getOwnPropertySymbols(f.baseStats).length)
 return f
}

const pool=['suna_suna','bara_bara','hie_hie','uo_seiryu','goro_goro','nikyu_nikyu','neko_leopard','moku_moku','soru_soru','hito_nika','magu_magu','supa_supa']
const fac=['marine','government','pirate','revolutionary']
for (let j=0;j<6;j++)for(let li=0;li<4;li++)for(let i=0;i<3;i++){
 const l=[85,120,155,180][li],k=li*3+i,seed=91370+li*107+i*361
 const x=pool[k],y=pool[(k+j+1)%12],id=ids[j]
 for(const [fr,other] of [[x,y],[y,x],[x,x],[y,y]]){
 const h=completo('healer',l,i,seed,fac[li],fr)
 const v=completo(id,l,i,seed+17,fac[(li+1)%4],other)
 let score=0,draws=0
 for(const [a,b] of [['a','b'],['b','a']]){
 const w=col.simulate(a,b,{a:{...h,id:'a',name:'a'},b:{...v,id:'b',name:'b'}},{rng:M.rng(seed+j*7),startedAt:now})
 assert(w.frames.length>1)
 for(const frame of w.frames)for(const actor of frame.actors)assert(Number.isFinite(actor.hp)&&Number.isFinite(actor.energy)&&actor.hp>=0)
 score+=w.winnerId==='a'?1:w.winnerId?0:.5;draws+=Number(!w.winnerId)
 }
 console.log(JSON.stringify({l,i,id,fr,other,ph:h.stats.power,pv:v.stats.power,score,draws}))
 }
}
