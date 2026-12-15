const {test}=require('node:test'),assert=require('node:assert/strict')
const T=require('../talent-system.js')
const UI=require('../tridente-ui.js')
for(const id of Object.keys(T.trees))test(id+' tem encaixes acessíveis para cada talento, incluindo especiais',()=>{
 const game=T.migrate({classId:id,level:80,gold:500})
 const html=UI.render({game,mode:'pvp',draft:T.empty(),escapeHTML:String})
 const all=[...T.nodes(id),...T.trees[id].keystones,...T.trees[id].ultimates]
 assert.equal((html.match(/data-talent-select=/g)||[]).length,all.length)
 for(const n of all)assert.ok(html.includes('data-talent-select="'+n.id+'"'))
 assert.ok(!html.includes('undefined'))
})
const initial=(classId='sword',gold=10000)=>T.migrate({classId,level:60,gold,inventory:[{id:'reset',def:0,qty:1}]})
const commit=(g,mode,nodes)=>T.commit(g,{mode,classId:g.classId,expectedSeq:g.talentSeq,build:{...T.empty(),nodes}})
for(const id of Object.keys(T.trees))test(id+' soma 3+2 no mesmo ramo, isola os demais e recarrega',()=>{
 const g=initial(id),nodes={[id+'-0-0']:3,[id+'-0-s0']:2,[id+'-0-1']:1}
 for(const mode of ['pve','pvp']){
  assert.equal(commit(g,mode,{[id+'-0-0']:5,[id+'-1-1']:1}).ok,false)
  assert.equal(commit(g,mode,{[id+'-0-0']:3,[id+'-1-0']:2,[id+'-2-s1']:1}).ok,false)
  assert.equal(commit(g,mode,nodes).ok,true)
 }
 const result=commit(g,'pve',nodes)
 assert.ok(result.ok,result.message)
 assert.equal(result.state.gold,4655)
 assert.deepEqual(T.buildFor(T.migrate(result.state)).nodes,nodes)
 assert.equal(commit(g,'pvp',{...nodes,[id+'-0-0']:2}).ok,false)
 assert.equal(T.nodes(id).length,id==='gunner'?31:30)
})
for(const first of ['pve','pvp'])test('crédito por camada e reembolso único, começando pelo '+first,()=>{
 const other=first==='pve'?'pvp':'pve'
 const a=commit(initial('sword',500),first,{'sword-0-0':1}).state
 assert.equal(a.gold,0)
 const b=commit(T.migrate(a),other,{'sword-2-0':1}).state
 assert.equal(b.gold,0)
 assert.equal(T.buildFor(b, 'sword',first).nodes['sword-0-0'],1)
 assert.equal(T.buildFor(b, 'sword',other).nodes['sword-2-0'],1)
 assert.equal(T.refundable(b),500)
 assert.equal(commit(b,other,{'sword-2-0':2}).ok,false)
 const after=T.reset(b)
 assert.equal(T.reset(after).gold,500)
 assert.equal(T.spent(T.buildFor(after,'sword','pvp')),0)
 assert.equal(T.spent(T.buildFor(after)),0)
})
test('pontos legados não criam berries e créditos da camada I não cobrem II',()=>{
 const g=initial()
 g.talentBuilds.sword.nodes['sword-0-0']=8
 assert.equal(T.reset(g).gold,g.gold)
 const r=commit(g,'pvp',{'sword-2-0':5,'sword-2-1':1})
 assert.equal(r.state.gold,7800)
 assert.equal(T.refundable(r.state),2200)
 assert.deepEqual(T.bonuses(r.state),T.bonuses(g))
})

test('Devoção não abre Presença, e os totais dos especiais continuam globais',()=>{
 const g=initial('healer'),base={...T.empty(),nodes:{'healer-0-0':10}}
 assert.equal(T.invest(g,base,'healer-1-1').ok,false)
 assert.equal(T.invest(g,base,'rejuvenation').ok,false)
 const split={...T.empty(),nodes:{'healer-0-0':5,'healer-1-0':5}}
 assert(T.invest(g,split,'rejuvenation').ok)
 const nodes={'healer-1-0':10,'healer-1-1':10,'healer-2-0':5}
 for(let i=0;i<5;i++)nodes['healer-0-'+i]=5
 const full={nodes,keystone:'chain',ultimate:'eternalBlessing'}
 assert.equal(T.validate('healer',full,54),'')
 assert(T.validate('healer',{...full,keystone:'rejuvenation'},54))
 assert(T.validate('healer',{...full,keystone:'rejuvenation',ultimate:'guardianAngel'},54))
})
test('Preserva compras antigas sem abrir novos avanços no ramo ou no outro modo',()=>{
 const old={...T.empty(),nodes:{'healer-0-0':5,'healer-1-1':5}}
 const g=T.migrate({...initial('healer'),talentBuilds:{healer:old}})
 assert.deepEqual(T.buildFor(g),old)
 assert.equal(T.invest(g,old,'healer-1-2').ok,false)
 assert.equal(commit(g,'pvp',old.nodes).ok,false)
 assert.equal(commit(g,'pve',{...old.nodes,'healer-1-0':1}).ok,true)
})
test('Quadro soma somente o confirmado do modo atual e respeita os ramos',()=>{
 const g=initial('healer');g.talentBuilds.healer.nodes={'healer-0-0':5}
 const draft={...T.empty(),nodes:{'healer-0-0':7}}
 assert.match(UI.render({game:g,mode:'pve',draft,escapeHTML:String}),/data-talent-bonuses[\s\S]*?Devoção[\s\S]*?\+10</)
 assert.match(UI.render({game:g,mode:'pvp',draft:T.empty(),escapeHTML:String}),/Nenhum ponto aplicado/)
})

test('PvP restored on a class switch retains legacy purchases without opening new ranks',()=>{
 for(const id of Object.keys(T.trees)){
  const saved={...T.empty(),nodes:{[id+'-0-0']:5,[id+'-1-1']:1}}
  assert.equal(T.validate(id,saved,6,saved),'')
  assert(T.validate(id,saved,5,saved))
  assert(T.validate(id,saved,6))
  assert(T.validate(id,{...saved,nodes:{...saved.nodes,[id+'-1-1']:2}},7,saved))
 }
})
