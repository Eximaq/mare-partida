'use strict';
((root)=>{
const T=root.MareTalents||(typeof require==='function'?require('./talent-system.js'):null)
const glyphs={
star:'M20 2L24 15 37 20 24 24 20 38 16 24 3 20 16 15Z M20 9V31M9 20H31M8 8l4 4M32 8l-4 4M8 32l4-4M32 32l-4-4',
swords:'M4 4L12 7 30 27 27 30 7 12ZM24 33l9-9M29 29l7 7M5 35l11-11M7 24l9 9M23 15L29 7 36 4 33 11 26 18M9 9l13 13',
sword:'M8 32L16 24 M11 19L21 29M14 22L28 5 36 4 33 12 18 26 M5 30L10 35M17 23L33 7',
pierce:'M4 36L35 5M17 9L36 4 31 23 28 12Z M5 23L16 12M17 35L28 24 M5 29L11 23M11 35L17 29',
burst:'M20 1L23 12 33 6 28 17 39 20 28 23 33 34 23 28 20 39 17 28 7 34 12 23 1 20 12 17 7 6 17 12Z M20 14L26 20 20 26 14 20Z',
rush:'M2 14H14L22 20 14 26H2L10 20Z M15 7L31 20 15 33M24 7L39 20 24 33',
feather:'M6 35L28 12M12 29Q5 10 36 4L33 14 27 17 32 17 28 24 21 25 24 28Q19 31 12 29Z M13 24L15 17M18 23L24 21',
boot:'M21 4H33L29 17 33 26 30 32H5Q1 26 10 24L18 18ZM5 28H20L27 23M18 15L28 19M18 11L29 14M3 11H13M6 16H11',
aim:'M2 20Q20-4 38 20Q20 44 2 20ZM13 20a7 7 0 1 1 14 0a7 7 0 1 1-14 0 M18 20h4M20 18v4 M20 3V8 M20 32V37',
pulse:'M7 23Q-5 4 12 5Q17 5 20 12Q29-1 35 10Q40 21 20 36L11 28M2 21H13L17 15 22 27 25 20H37',
shield:'M20 3Q28 8 35 8Q36 28 20 37Q4 28 5 8Q13 8 20 3Z M20 9V30Q30 24 30 12Z M15 11L10 13 13 22',
heart:'M20 35Q-6 15 9 7Q15 3 20 12Q26 3 32 8Q44 18 20 35Z M20 16V26 M15 21H25',
armor:'M12 4L20 10 28 4 36 12 31 17 30 32 20 36 10 32 9 17 4 12ZM20 10V35M9 17L20 22 31 17M10 24L20 28 30 24M9 15L14 10M31 15L26 10',
fist:'M10 21V9Q13 5 16 9V17M16 13V6Q19 2 22 6V16M22 11V8Q25 4 28 8V17M28 11Q32 8 34 12V23L28 34H14L5 22Q3 14 9 17L16 23 21 18 25 22 20 27M13 30H29',
edge:'M5 33Q24 26 35 4Q35 30 5 33ZM12 6V18M6 12H18M18 19l2 2',
curve:'M13 10Q35-1 36 20Q35 39 10 32Q32 31 30 17Q27 8 13 14L18 19 4 14 13 3Z',
drop:'M20 3Q10 18 10 24A10 10 0 0 0 30 24Q30 18 20 3ZM15 24Q14 29 20 30M32 8L35 15 30 15Z',
skull:'M12 28Q1 28 5 14Q8 4 20 4Q32 4 35 14Q39 28 28 28V34H12ZM10 17L17 20Q10 26 10 17ZM30 17L23 20Q30 26 30 17ZM20 23L18 27H22ZM17 31V34M23 31V34',
wind:'M4 14H22A5 5 0 1 0 17 9 M2 20H33A4 4 0 1 0 29 16 M6 26H24A5 5 0 1 1 19 31',
iris:'M3 20Q20 3 37 20Q20 37 3 20ZM20 6V15M20 25V34M6 20H15M25 20H34M16 20a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
sail:'M20 3V27H5Q16 21 20 3ZM24 7Q26 18 35 25H24ZM3 29Q20 34 37 28L30 35H10Z',
bolt:'M22 2L6 23H18L14 38 34 14H22L27 2ZM5 15L11 7M32 25L26 34',
fort:'M6 34L9 17 5 13V5H11V11H17V5H23V11H29V5H35V13L31 17 34 34H24V26Q20 19 16 26V34ZM10 17H30',
anchor:'M16 8a4 4 0 1 1 8 0a4 4 0 1 1-8 0M20 12V36M11 16H29M4 21Q6 33 20 36Q34 33 36 21M4 21L11 26M36 21L29 26',
helm:'M7 20a13 13 0 1 1 26 0a13 13 0 1 1-26 0M16 20a4 4 0 1 1 8 0a4 4 0 1 1-8 0M2 20H16M24 20H38M20 2V16M20 24V38M7 7L17 17M23 23L33 33M7 33L17 23M23 17L33 7',
leaf:'M5 36L27 13M10 30Q1 9 35 4Q34 36 10 30ZM15 25L14 16M20 20L28 21M15 25L21 26',
wall:'M4 12H36V33H4ZM4 19H36M4 26H36M12 12V19M27 12V19M19 19V26M12 26V33M27 26V33M15 7L20 2 25 7',
shatter:'M18 4L6 10 8 23 16 31 13 23 20 15 15 13ZM23 5L34 10 31 23 20 36 25 22 20 20 26 13Z',
fire:'M18 37Q-1 30 12 13L14 22Q25 14 19 3Q31 9 28 19L33 15Q41 31 22 37Q32 27 21 21Q15 27 18 37Z',
parry:'M6 6L12 8 32 29 29 32 8 12ZM24 33L33 24M30 30L36 36M31 6Q23 26 4 31M24 6H31V13M4 24V31H12',
doom:'M20 1L38 20 20 39 2 20ZM20 5L34 20 20 35 6 20ZM20 8L24 18 20 29 16 18ZM11 17L15 23 20 26 25 23 29 17M20 11V31M2 8L12 12M38 8L28 12M3 30L13 28M37 30L27 28',
tempest:'M20 37V5M15 9L20 2 25 9M5 7Q7 25 20 29Q33 25 35 7L30 14M5 7L10 14M9 4Q12 16 20 19Q28 16 31 4M3 20L12 24M37 20L28 24M13 33L20 31 27 33',
oni:'M10 15Q3 11 3 3L14 11 20 9 26 11 37 3Q37 11 30 15L33 21 28 31 20 37 12 31 7 21ZM9 17L18 20 13 22ZM31 17L22 20 27 22ZM15 31L13 25 20 28 27 25 25 31M20 12V22M16 15L20 18 24 15M20 29V33'
}
function glyph(k){
 const line=['doom','tempest','oni'].includes(k)?1.3:2.45
 return '<svg aria-hidden="true" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="'+line+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[k]+'"/></svg>'
}

const colors=['#ff625e','#64afff','#6ae895'], tint=['#ffb1a1','#a8d6ff','#b4f6bc'],roman=['I','II','III','IV','V']
const positions=[
 [[625,447],[694,484],[763,521],[832,558],[901,595],[699,405],[625,524],[769,363],[625,601],[763,638],[851,457],[992,644]],
 [[550,335],[550,279],[550,223],[550,167],[550,111],[470,297],[630,297],[395,259],[705,259],[465,172],[635,172],[550,47]]
]
positions.push(positions[0].map(([x,y])=>[1100-x,y]))
positions[2].push([341,446])
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
function ring(x,y,r,op=1,dash='none',w=.8){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke-opacity="'+op+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>'}
function star(x,y,r,num=8){
 return '<g transform="translate('+x+','+y+')">'+many(num,i=>'<g transform="rotate('+i*360/num+') scale('+(i%2?.56:1)+')"><path d="M0 -'+r+' L'+r*.129+' 0H0Z" fill="currentColor"/><path d="M0 -'+r+' L-'+r*.129+' 0H0Z" fill="none" stroke="currentColor"/></g>')+'</g>'
}
function dial(x,y,r){
 return '<g transform="translate('+x+' '+y+')">'+ring(0,0,r,.7)+ring(0,0,r-6,.5)+ring(0,0,r-11,.5,'1 5',3)+
 many(120,i=>'<path transform="rotate('+i*3+')" d="M0 -'+(r-2)+'v'+(i%5?3:i%10?8:14)+'"/>')+'</g>'
}
function engraving(){
 let seed=411
 const rng=()=> (seed=seed*16807%2147483647)/2147483647
 const corner='<path d="M8 158V8H174M14 117V14H126M20 76V20H84L96 8L108 20L120 8M8 120L20 108L8 96L20 84M42 14L14 42 42 70 70 42 42 14ZM42 26L26 42 42 58 58 42ZM36 42L42 36 48 42 42 48Z"/><path d="M20 126L26 132 20 138 14 132ZM126 20L132 26 138 20 132 14Z"/>'
 return '<svg class="engraving" aria-hidden="true" viewBox="0 0 1100 740" preserveAspectRatio="none" fill="none" stroke="currentColor">'+
 '<defs><filter id="tridentBloom" x="-120%" y="-120%" width="340%" height="340%"><feGaussianBlur stdDeviation="4"/></filter><filter id="tridentFog" x="-140%" y="-140%" width="380%" height="380%"><feGaussianBlur stdDeviation="17"/></filter></defs>'+
 '<g fill="#e4d9c4" stroke="none">'+many(450,()=>'<circle opacity="'+(.05+rng()*.42)+'" cx="'+1100*rng()+'" cy="'+740*rng()+'" r="'+(.2+rng()*.9)+'"/>')+'</g>'+
 '<g opacity=".23">'+dial(550,405,518)+ring(550,405,483)+ring(550,405,465,.6,'3 5')+ring(550,405,275,.5)+ring(550,405,267,.5,'1 6',2)+
 '<g opacity=".16">'+star(550,405,464,16)+'</g>'+many(24,i=>'<path transform="rotate('+i*15+' 550 405)" stroke-opacity=".33" d="M550 365V-160"/>')+'</g>'+
 '<g opacity=".27">'+corner+'<g transform="translate(1100 0) scale(-1 1)">'+corner+'</g><g transform="translate(0 740) scale(1 -1)">'+corner+'</g><g transform="translate(1100 740) scale(-1 -1)">'+corner+'</g></g>'+
 '<g opacity=".18">'+[[550,172,260],[311,558,289],[789,558,289]].map(([x,y,r])=>ring(x,y,r)+ring(x,y,r-7,.6,'3 7')+ring(x,y,r-24,.3)).join('')+'</g>'+
 '<g opacity=".18" stroke-width="1">'+[0,1,2].map(b=>{
 const [x,y]=positions[b][11]
 return dial(x,y,91)+ring(x,y,130)+ring(x,y,104,1,'3 5')+ring(x,y,158,.5)+ring(x,y,176,.4,'8 6')
 }).join('')+'</g></svg>'
}
function buildMap(nodes,names,selected,rank,blocked){
 let art='',buttons=''
 const center=[550,405],paths=[[1,0],[2,1],[3,2],[4,3],[11,4],[5,0],[6,0],[7,5],[8,6],[9,2],[10,2]]
 for(const [b,points] of positions.entries()){
  const list=nodes.filter(n=>n.branch===b), [x,y]=points[11],color=colors[b], light=tint[b]
  const angle=Math.atan2(y-405,x-550)*180/Math.PI, len=Math.hypot(x-550,y-405)
  art+='<g stroke="'+color+'"><g transform="translate(550 405) rotate('+angle+')">'+
  '<path d="M0 0H'+len+'" stroke-width="23" filter="url(#tridentFog)" opacity=".58"/>'+
  '<path d="M0 0H'+len+'" stroke-width="9" filter="url(#tridentBloom)" opacity=".67"/>'+
  '<path opacity=".47" stroke-width="1" d="M0 0L'+len+' -15 M0 0L'+len+' 15 M0 0H'+len+'"/>'+
  '<path d="M0 0 Q'+len*.68+' -13 '+len+' -5M0 0 Q'+len*.68+' 13 '+len+' 5" opacity=".3"/></g>'
  for(const [idx,prior] of [[0,-1],...paths,...(list.length===13?[[12,0]]:[])]){
   const a=prior<0?center:points[prior],z=points[idx],n=list[idx],active=rank(n)>0,side=idx>=5&&idx<11
   const d='M'+a.join(' ')+'L'+z.join(' ')
   if(active)art+='<path d="'+d+'" stroke-width="6" filter="url(#tridentBloom)" opacity=".66"/>'
   art+='<path d="'+d+'" stroke="'+(active?light:side?'#b4b7b9':color)+'" stroke-width="'+(active?2:1.3)+'" opacity="'+(active?.92:side?.49:.65)+'"/>'
   const [xx,yy]=z, r=rank(n),off=!!blocked(n)&&!r,sel=selected===n.id
   const size=n.tier===6?'end':n.tier===5?'mid':n.kind
   const badge=r?(n.tier<5?r:'✓'):off?(n.tier===6?'<svg aria-hidden="true" viewBox="0 0 16 18"><rect x="2" y="7" width="12" height="10" rx="2" fill="currentColor"/><path d="M4 8V5a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>':''):'+'
   buttons+='<button data-talent-select="'+n.id+'" aria-pressed="'+sel+'" aria-label="'+n.name+' · '+(n.tier<5?'Camada '+roman[n.tier]:n.tier===5?'Intermediário':'Final')+' · '+(r?r+' investido':off?'bloqueado':'disponível')+'" class="node '+size+(sel?' picked':'')+(off?' off':r?' on':' free')+'" style="--light:'+light+';--neon:'+color+';left:'+xx/11+'%;top:'+yy/7.4+'%"><span>'+glyph(n.icon)+'</span>'+(badge?'<b>'+badge+'</b>':'')+'</button>'
  }
  art+='</g>'
  const [lx,ly]=[[826,686],[725,83],[274,686]][b]
  buttons+='<div class="branch" style="color:'+light+';left:'+lx/11+'%;top:'+ly/7.4+'%">'+names[b]+'</div>'
 }
 art+='<g color="#f4cb80" stroke="currentColor">'+ring(550,405,47,.5,'2 6',1.5)+dial(550,405,36)+'<circle cx="550" cy="405" r="27" fill="#1c1914"/>'+star(550,405,45)+'<circle cx="550" cy="405" r="7" fill="#fff3cc"/></g>'
 return background+'<svg class="lines" aria-hidden="true" viewBox="0 0 1100 740" preserveAspectRatio="none" fill="none">'+art+'</svg>'+buttons
}
const background=engraving()

const stats={
 crit:'star',critDamage:'swords',penetration:'pierce',physical:'sword',elemental:'fire',magicPen:'bolt',
 accuracy:'aim',speed:'rush',moveSpeed:'boot',range:'iris',evasion:'feather',lifesteal:'drop',
 maxHP:'pulse',hpPct:'pulse',defense:'shield',defPct:'shield',mitigation:'armor',healthRegen:'heart',
 maxEnergy:'anchor',energyPct:'anchor',energyRegen:'wind',energyEfficiency:'sail',aoe:'burst',
 rareChance:'skull',healing:'leaf',healingPct:'leaf',shieldBonus:'fort'
}
const specials=[['shatter','doom'],['fire','tempest'],['parry','oni']]
const fmt=n=>n.toLocaleString('pt-BR')
function bonusPanel(tree,build,mode,E,expanded){
 const groups=tree.branches.map((branch,b)=>{
 const totals=new Map();let pts=0;
 for(const n of branch.nodes){
 const count=build.nodes[n.id]||0;if(!count)continue;
 pts+=count;const prev=totals.get(n.stat);totals.set(n.stat,{n,v:(prev?.v||0)+count*n.value});
 }
 const extras=[tree.keystones[b],tree.ultimates[b]].filter(x=>x&&(x.id===build.keystone||x.id===build.ultimate));
 if(!pts&&!extras.length)return '';
 const rows=Array.from(totals.values(),({n,v})=>{
 const pct=T.isPercent(n.stat),val=(v*(pct?100:1)).toLocaleString('pt-BR',{maximumFractionDigits:2});
 const label=T.statLabel(n.stat);
 return '<div class="atrib"><span>'+E(label)+'</span><strong>+'+val+(pct?'%':'')+'</strong></div>'
 }).join('');
 return '<section style="--tone:'+colors[b]+'"><h3>'+E(branch.name)+'</h3>'+rows+extras.map(x=>'<details class="condicao"><summary>'+E(x.name)+'</summary><p>'+E(x.description)+'</p></details>').join('')+'</section>';
 }).join('');
 return '<details class="passivas" data-talent-bonuses'+(expanded?' open':'')+'><summary class="cab"><span>Bônus ativos</span><small>'+(mode==='pve'?'PvE':'PvP')+'</small></summary><div class="resumo">'+(groups||'<p>Nenhum ponto aplicado.</p>')+'</div></details>';
}
function render({game,mode,draft,selected,busy=false,message='',escapeHTML:E,resetItem,expanded=typeof matchMedia==='function'&&matchMedia('(min-width:1200px)').matches}){
 const id=game.classId,tree=T.getTree(id),names=tree.branches.map(b=>b.name)
 const saved=T.buildFor(game,id,mode),pending=T.spent(draft)-T.spent(saved),cost=T.quote(game,draft,mode)
 const nodes=tree.branches.flatMap((branch,b)=>{
  const regular=branch.nodes.filter(n=>!n.optional)
  const list=[...regular,{...tree.keystones[b],tier:5},{...tree.ultimates[b],tier:6},...branch.nodes.filter(n=>n.optional)]
  return list.map(n=>({...n,branch:b,kind:n.side||n.optional?'side':'main',icon:n.tier<5?stats[n.stat]:specials[b][n.tier-5]}))
 })
 const rank=(n,build=draft)=>n.tier<5?build.nodes[n.id]||0:Number(build[n.tier===5?'keystone':'ultimate']===n.id)
 const blocked=n=>!T.eligibility(game,draft,n.id,mode).ok
 const node=nodes.find(n=>n.id===selected)||nodes[0],r=rank(node),max=node.maxRank||1
 const plan=T.invest(game,draft,node.id,mode),delta=plan.ok?T.quote(game,plan.build,mode)-cost:0
 const points=T.totalEarned(game)-T.spent(draft)
 const caption=node.tier<5?'Camada '+roman[node.tier]:node.tier===5?'Intermediário':'Final'
 const price=delta?fmt(delta)+' berries':'Grátis'
 const modeButton=(m,title,icon)=>'<button data-talent-mode="'+m+'" aria-pressed="'+(mode===m)+'" '+(busy||pending?'disabled':'')+'><span>'+glyph(icon)+'</span><div>'+title+'<small '+(mode===m?'data-talent-points':'')+'>'+(mode===m?points:T.available(game,m))+' PT livres</small></div></button>'
 const map=buildMap(nodes,names,node.id,n=>rank(n),blocked)
 const layers=roman.map((label,i)=>{
   const count=T.branchLayer(tree.branches[node.branch],draft,i)
   return '<button data-tier="'+i+'" aria-pressed="false" title="Destacar camada '+label+'">'+label+'<small>'+count+' PT</small></button>'
 }).join('')
 const action=plan.ok?'<button class="primary" data-talent-add="'+node.id+'" '+(busy?'disabled':'')+'>+ '+(node.tier===6?3:1)+' PT <strong>'+price+'</strong></button>':
 '<div class="blocked">'+(r===max?'Nível máximo':E(plan.message))+'</div>'
 const changes=nodes.filter(n=>rank(n)>rank(n,saved)).map(n=>'<li>'+E(n.name)+' · '+rank(n,saved)+' → '+rank(n)+'</li>').join('')
 const refund=T.refundable(game)
 const note=message&&!message.startsWith('Confira o benefício')&&!message.startsWith('+')&&message!==plan.message?E(message):''
 return '<div class="tridente"><header><div class="title"><span>'+glyph('helm')+'</span><div><h1>'+tree.name+'</h1></div></div>'+
 '<nav aria-label="Distribuição">'+modeButton('pve','PvE','sail')+modeButton('pvp','PvP','swords')+'</nav>'+
 '<div class="money"><div><small>Berries</small><strong>'+fmt(game.gold||0)+'</strong></div><button data-help aria-label="Como funciona" aria-expanded="false">?</button></div></header>'+
 '<main class="com-bonus"><section id="chart" aria-label="Árvore de talentos"><div class="view"><div id="tridentMap">'+map+'</div></div>'+
 '<div class="tools"><button data-zoom="-1" aria-label="Reduzir">−</button><button data-zoom="0" aria-label="Enquadrar">⛶</button><button data-zoom="1" aria-label="Ampliar">+</button></div>'+
 '<div class="hint" hidden>5 PT por camada liberam a próxima no mesmo ramo. Intermediário exige 10 PT comuns no total e 5 na camada I do ramo. Final exige 50 PT comuns no total, 5 na camada V e o intermediário do ramo. Cada ponto pago dá um ponto grátis na mesma camada do outro modo. Confirme ou descarte a prévia para trocar de modo.</div></section>'+
 bonusPanel(tree,saved,mode,E,expanded)+
 '<aside><div id="layers"><h2>Camadas · '+E(names[node.branch])+'</h2><div class="groups">'+layers+'</div></div>'+
 '<div id="inspect" aria-live="polite" style="--neon:'+colors[node.branch]+'">'+
 '<div class="preview">'+glyph(node.icon)+'</div><div class="identity"><small>'+names[node.branch]+' · '+caption+'</small><h2>'+E(node.name)+'</h2></div>'+
 '<div class="ranks">'+many(max,i=>'<i class="'+(r>i?'lit':'')+'"></i>')+'<small>'+r+'/'+max+'</small></div>'+
 '<p>'+E(node.tier<5?T.describeNode(node):node.description)+'</p>'+
 '<div class="spend">'+(note?'<small role="status">'+note+'</small>':'')+'<div class="row">'+
 (r>rank(node,saved)?'<button data-talent-remove="'+node.id+'" aria-label="Retirar da prévia">−</button>':'')+action+'</div>'+
 (pending?'<div class="row review"><details class="trident-review"><summary data-talent-pending>'+pending+' PT na prévia</summary><ul>'+changes+'</ul></details><button data-talent-discard>Descartar</button></div>'+
 '<button class="primary" data-talent-confirm '+(busy||cost>game.gold?'disabled':'')+'>Confirmar <strong>'+(cost?fmt(cost)+' berries':'Grátis')+'</strong></button>'+(cost>game.gold?'<small>Berries insuficientes</small>':''):'')+
 '</div></div><button class="refund" '+(resetItem?'data-use-point-reset="'+E(resetItem.id)+'"':'')+(busy||pending||!resetItem?' disabled':'')+'>↺ Redefinir ambas <b>'+(resetItem?'+'+fmt(refund)+' berries':'Requer item')+'</b></button></aside></main></div>'
}
function mount(body,options){
 const previous=body.querySelector('.tridente .view')
 const x=previous?.scrollLeft||0,y=previous?.scrollTop||0
 let zoom=Number(previous?.dataset.zoom||1)
 const expanded=body.querySelector('[data-talent-bonuses]')?.open
 body.innerHTML=render({...options,expanded})
 const panel=body.querySelector('.tridente'),view=panel.querySelector('.view'),map=view.firstElementChild
 const resize=()=>{view.dataset.zoom=zoom;map.style.width=zoom*100+'%'}
 resize();view.scrollTo(x,y)
 if(options.selected&&matchMedia('(max-width:760px)').matches){
  const action=panel.querySelector('[data-talent-confirm]')||panel.querySelector('.spend')
  action?.scrollIntoView({block:'nearest'})
 }
 panel.querySelectorAll('button[data-zoom]').forEach(button=>button.onclick=()=>{
  const step=Number(button.dataset.zoom),before=zoom
  if(step>0)panel.querySelector('[data-talent-bonuses]').open=false
  zoom=step?Math.min(3,Math.max(1,zoom+.5*step)):1
  resize()
  view.scrollTo((view.scrollLeft+view.clientWidth/2)*zoom/before-view.clientWidth/2,(view.scrollTop+view.clientHeight/2)*zoom/before-view.clientHeight/2)
 })
 panel.querySelector('[data-help]').onclick=event=>{
  const hint=panel.querySelector('.hint')
  hint.hidden=!hint.hidden;event.currentTarget.setAttribute('aria-expanded',String(!hint.hidden))
 }
 panel.querySelectorAll('[data-tier]').forEach(button=>button.onclick=()=>{
  const active=button.getAttribute('aria-pressed')==='false'
  panel.querySelectorAll('[data-tier]').forEach(b=>b.setAttribute('aria-pressed',String(active&&b===button)))
  const ids=T.nodes(options.game.classId).filter(n=>n.tier===Number(button.dataset.tier)).map(n=>n.id)
  map.querySelectorAll('.node').forEach(n=>n.classList.toggle('faded',active&&!ids.includes(n.dataset.talentSelect)))
 })
}
root.MareTridente={render,mount}
if(typeof module!=='undefined')module.exports=root.MareTridente
})(globalThis)
