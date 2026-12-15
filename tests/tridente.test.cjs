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
for(const id of Object.keys(T.trees))test(id+' permite 3+2, inclusive para investir no terceiro ramo e recarregar',()=>{
 const g=initial(id),nodes={[id+'-0-0']:3,[id+'-1-0']:2,[id+'-2-1']:1}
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
 const r=commit(g,'pvp',{'sword-2-0':5,'sword-1-1':1})
 assert.equal(r.state.gold,7800)
 assert.equal(T.refundable(r.state),2200)
 assert.deepEqual(T.bonuses(r.state),T.bonuses(g))
})
