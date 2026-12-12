'use strict';
/* Compendium presentation over the canonical catalog. No combat textures or gameplay writes. */
((root)=>{
  if(typeof module!=='undefined'){
    require('./akuma-system.js');require('./character-system.js');require('./forge-system.js');require('./item-art.js');require('./awakening-system.js');require('./awakening-ui.js');
  }
  const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const describe=value=>(root.MareTooltips||(typeof module!=='undefined'?require('./game-tooltips.js'):null))?.describe(value)??value;
  const types=Object.freeze({all:'Todas',paramecia:'Paramecia',zoan:'Zoan',logia:'Logia'});
  const typeIcons={all:'assets/ui/character-menu/akuma.webp'};
  const typeGlyph=id=>id==='all'?'<img src="'+typeIcons.all+'" alt="">':'<span class="comp-type-glyph comp-type-'+id+'" aria-hidden="true"></span>';
  const fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
  const createState=()=>({type:'all',rank:'all',rarity:'all',query:'',sort:'rank',selected:null,view:'collection',awakening:null,page:0,pageSize:8,mobileView:'collection',detailTab:'codex',detailPages:{}});
  const classification=f=>{const id=root.MareAkuma.rarityFor(f),r=root.MareForge.rarity[id];return {id,name:r.name,color:r.color};};
  const artwork=f=>root.MareItemArt.path(null,{fruitId:f.id})||f.icon_path;
  function registration(game,f,capacity=250){
    const A=root.MareAkuma,W=root.MareAwakening;
    const registered=A.registered(game).includes(f.id),registeredTier=registered?A.registeredTier(game,f.id):0;
    const equipped=game?.equipment?.akuma_no_mi?.fruitId===f.id;
    const possessed=equipped||(game?.inventory||[]).some(i=>i.fruitId===f.id);
    const available=!!A.byId(f.id),supported=W.supported(f.id),tier=W.tier(game,f.id),targetTier=Math.max(registeredTier,tier);
    const hasProgress=!registered||tier>registeredTier,unavailable=tier>1&&game?.akumaCompendiumTiersAvailable===false;
    // The existing offline base demonstration grants a first copy. Tier records
    // and every online registration always require a fruit already possessed.
    const demonstration=!game?.onlineFruits&&!registered&&tier===1;
    const space=possessed||(game?.inventory||[]).length<capacity;
    const eligible=available&&hasProgress&&!unavailable&&(possessed||demonstration&&space);
    let label,reason;
    if(!available){label='INDISPONÍVEL';reason='Fruta ainda indisponível no catálogo atual.';}
    else if(!hasProgress){label=registeredTier===5?'CÓDICE COMPLETO':registeredTier>1?'TIER '+registeredTier+' REGISTRADO':'REGISTRADA';reason='Registro permanente, mesmo sem uma cópia na mochila.';}
    else if(unavailable){label='REGISTRO INDISPONÍVEL';reason='O registro dos tiers está temporariamente indisponível. Tente novamente após a atualização.';}
    else if(!possessed&&!demonstration){label='FRUTA NÃO POSSUÍDA';reason=registered?'Tenha uma cópia desta fruta para registrar o aprimoramento.':'Obtenha esta fruta no jogo para registrá-la.';}
    else if(!space){label='MOCHILA CHEIA';reason='Libere um espaço na mochila.';}
    else{label=registered?'REGISTRAR TIER '+targetTier:targetTier>1?'REGISTRAR ATÉ TIER '+targetTier:'REGISTRAR FRUTA';reason=demonstration&&!possessed?'O registro atual concede uma cópia quando você ainda não possui a fruta. Não há custo de Berry.':'Registro permanente. Não consome a fruta, Berry ou Essências.';}
    const hpAt=value=>A.compendiumAwakeningBonus({akumaCompendium:[f.id],akumaCompendiumTiers:{[f.id]:value}})*100;
    const milestones=Array.from({length:supported?5:1},(_,index)=>{
      const value=index+1;return {tier:value,hp:value===1?.1:Math.round((hpAt(value)-hpAt(value-1))*10)/10,strength:value===1?.1:0,registered:registeredTier>=value,ready:eligible&&value>registeredTier&&value<=targetTier};
    });
    return {registered,registeredTier,equipped,possessed,available,supported,tier,targetTier,hasProgress,unavailable,eligible,label,reason,milestones};
  }
  function model(game,state,capacity=250,defs=[]){
    const A=root.MareAkuma,registered=new Set(A.registered(game)),catalog=A.catalog;
    const registrations=new Map(catalog.map(f=>[f.id,registration(game,f,capacity)]));
    const awakeningReadyIds=new Set(catalog.filter(f=>root.MareAwakening?.requirements(game,f.id,defs).ready).map(f=>f.id));
    const rows=catalog.filter(f=>(state.type==='all'||A.familyFor(f)===state.type)&&(state.rank==='all'||f.rank===state.rank)&&(state.rarity==='all'||classification(f).id===state.rarity)&&fold(f.name).includes(fold(state.query.trim())));
    const rankIndex=r=>A.ranks.indexOf(r);
    rows.sort((a,b)=>Number(awakeningReadyIds.has(b.id))-Number(awakeningReadyIds.has(a.id))||(state.sort==='name'?a.name.localeCompare(b.name,'pt-BR'):state.sort==='registered'?Number(registered.has(b.id))-Number(registered.has(a.id))||rankIndex(b.rank)-rankIndex(a.rank):rankIndex(b.rank)-rankIndex(a.rank)));
    const pageSize=Number.isInteger(state.pageSize)&&state.pageSize>0?Math.min(12,state.pageSize):8,pageCount=Math.max(1,Math.ceil(rows.length/pageSize)),page=Math.max(0,Math.min(pageCount-1,Number.isInteger(state.page)?state.page:0));
    const selected=rows.find(f=>f.id===state.selected)||rows[0]||null;
    const status=selected?registrations.get(selected.id):null;
    const totalBonuses=source=>{const strength=Math.round((root.MareCharacters.compendiumMultiplier(A.registered(source).length)-1)*10000)/100;return {hp:Math.round((strength+A.compendiumAwakeningBonus(source)*100)*10)/10,strength};};
    const current=totalBonuses(game),after=status?.eligible?totalBonuses(A.register(game,selected.id).state):current;
    return {rows,pageRows:rows.slice(page*pageSize,(page+1)*pageSize),page,pageSize,pageCount,selected,registered,registrations,awakeningReadyIds,awakeningReadyCount:awakeningReadyIds.size,count:registered.size,bonus:current.strength,
      registering:state.registering||null,registrationError:selected&&state.registrationError?.fruitId===selected.id?state.registrationError.message:null,
      bonuses:{...current,afterHP:after.hp,afterStrength:after.strength},
      milestoneCount:registered.size+Object.values(A.registeredTiers(game)).reduce((sum,tier)=>sum+tier-1,0),
      milestoneTotal:catalog.length+catalog.filter(f=>root.MareAwakening.supported(f.id)).length*4,
      ranks:[...A.ranks].reverse().map(rank=>{const fruits=catalog.filter(f=>f.rank===rank);return {rank,total:fruits.length,count:fruits.filter(f=>registered.has(f.id)).length,...classification(rank)};}),
      awakeningTier:selected&&root.MareAwakening?.supported(selected.id)?root.MareAwakening.tier(game,selected.id):null,
      status};
  }
  const visual=(fruit,registered,large=false)=>`<span class="comp-fruit-art ${large?'is-large':''} ${registered?'':'is-silhouette'}"><canvas width="${large?320:224}" height="${large?320:224}" data-compendium-art="${E(fruit.id)}" data-colored="${registered}" role="img" aria-label="${registered?E(fruit.name):'Silhueta da fruta '+E(fruit.name)}"></canvas>${registered?'':'<span class="comp-question" aria-hidden="true">?</span>'}</span>`;
  const badge=f=>`<span class="comp-rank-letter" style="--fruit-rarity:${classification(f).color}">${f.rank}</span>`;
  function card(f,m){
    const c=classification(f),registered=m.registered.has(f.id),selected=m.selected?.id===f.id;
    const ready=m.awakeningReadyIds.has(f.id),s=m.registrations.get(f.id),count=s.milestones.filter(row=>row.registered).length;
    return `<button type="button" class="comp-fruit-card rarity-${c.id} ${registered?'is-registered':'is-unregistered'} ${selected?'is-selected':''} ${ready?'is-awakening-ready':''}" style="--fruit-rarity:${c.color}" data-compendium-fruit="${E(f.id)}" aria-pressed="${selected}" aria-label="${E(f.name)} · Rank ${f.rank}, ${c.name} · ${types[root.MareAkuma.familyFor(f)]} · ${registered?'Registrada':'Não registrada'} · ${count} de ${s.milestones.length} marcos do Códice${s.eligible?' · Registro disponível até Tier '+s.targetTier:''}${ready?' · Disponível para despertar':''}">${badge(f)}${visual(f,registered)}${ready?'<span class="comp-awakening-mark"><span aria-hidden="true">✓</span> Disponível</span>':''}<span class="comp-card-copy"><strong>${E(f.name)}</strong><small>${typeGlyph(root.MareAkuma.familyFor(f))}<span class="comp-card-family">${types[root.MareAkuma.familyFor(f)]}</span><span class="comp-registered-mark ${s.eligible?'has-record-ready':''}" title="${E(s.eligible?'Registro disponível até Tier '+s.targetTier:count+' marcos registrados no Códice')}">${count}/${s.milestones.length}${s.eligible?'<span aria-hidden="true"> +</span>':''}</span></small><span class="comp-codex-bars" aria-hidden="true">${s.milestones.map(row=>`<i class="${row.registered?'is-recorded':row.ready?'is-ready':''}"></i>`).join('')}</span></span></button>`;
  }
  const percentage=n=>'+'+n.toLocaleString('pt-BR',{maximumFractionDigits:1,minimumFractionDigits:1})+'%';
  const detailIcons={heart:'assets/ui/inventory-reference/heart.webp',strength:'assets/ui/character-studio/attributes/strength.webp',attack:'assets/ui/inventory-reference/attack.webp',shield:'assets/ui/inventory-reference/shield.webp'};
  const detailImage=src=>`<img class="comp-detail-icon" src="${E(src)}" alt="" draggable="false">`;
  const passiveArtwork=(key,f)=>{const path={max_hp:detailIcons.heart,bonus_hp:detailIcons.heart,bonus_max_hp:detailIcons.heart,max_hp_percent:detailIcons.heart,physical_attack:detailIcons.attack,bonus_attack:detailIcons.attack,physical_defense:detailIcons.shield,bonus_defense:detailIcons.shield,physical_defense_percent:detailIcons.shield,healing_received_percent:'healing',impact_resistance_percent:'mitigation',movement_speed:'move-speed',move_speed_percent:'move-speed',evasion_percent:'evasion',special_attack:'special-attack',crit_chance:'crit',crit_damage:'crit-damage',armor_penetration:'penetration',attack_speed:'attack-speed',lifesteal:'lifesteal'}[key]||artwork(f);return path.includes('/')?path:'assets/ui/awakening/attributes/'+path+'.webp';};
  const textPages=(text,limit=190)=>{const pages=[];let page='';for(const word of String(text).split(/\s+/)){if(page&&page.length+word.length+1>limit){pages.push(page);page='';}page+=(page?' ':'')+word;}if(page)pages.push(page);return pages.length?pages:[''];};
  const detailPager=(tab,page,total)=>`<nav class="comp-detail-pagination" aria-label="Páginas de ${E(tab)}" data-compendium-detail-total="${total}"><button type="button" data-compendium-detail-step="-1" aria-label="Página anterior" ${page===0?'disabled':''}>‹</button><span aria-live="polite">${page+1} / ${total}</span><button type="button" data-compendium-detail-step="1" aria-label="Próxima página" ${page+1>=total?'disabled':''}>›</button></nav>`;
  function codexMilestones(s){
    const count=s.milestones.filter(row=>row.registered).length;
    return `<section class="comp-codex" aria-label="Marcos permanentes desta fruta"><div class="comp-codex-heading"><h3>Marcos</h3><span>${count} / ${s.milestones.length}</span></div><ol class="comp-codex-milestones">${s.milestones.map(row=>{
      const status=row.registered?'Registrado':row.ready?'Pronto para registrar':'Ainda não registrado';
      return `<li data-compendium-milestone="${row.tier}" class="${row.registered?'is-recorded':row.ready?'is-ready':''}" aria-label="${row.tier===1?'Base':'Tier '+row.tier}: ${percentage(row.hp)} de Vida base${row.strength?' e '+percentage(row.strength)+' de Força base':''}. ${status}."><span class="comp-codex-tier">${row.tier===1?'Base':'T'+row.tier}<b aria-hidden="true">${row.registered?'✓':row.ready?'+':'·'}</b></span><span class="comp-milestone-icons">${detailImage(detailIcons.heart)}${row.strength?detailImage(detailIcons.strength):''}</span><strong>${percentage(row.hp)}</strong></li>`;
    }).join('')}</ol>${s.supported?'':'<p>Despertar dos ranks A e S em breve.</p>'}</section>`;
  }
  function bonusPreview(m){
    const b=m.bonuses,hasGain=b.afterHP>b.hp||b.afterStrength>b.strength;
    const value=(current,after,key)=>`<span>${percentage(current)}</span>${after>current?`<span class="comp-bonus-arrow" aria-hidden="true">→</span><strong data-compendium-${key}-after>${percentage(after)}</strong>`:''}`;
    return `<section class="comp-bonus"><div class="comp-codex-heading"><h3>Sua coleção</h3>${hasGain?'<span>Atual → após</span>':''}</div><dl><div class="comp-bonus-life"><dt>${detailImage(detailIcons.heart)}<span>Vida base</span></dt><dd data-compendium-bonus data-compendium-hp>${value(b.hp,b.afterHP,'hp')}</dd></div><div><dt>${detailImage(detailIcons.strength)}<span>Força base</span></dt><dd data-compendium-strength>${value(b.strength,b.afterStrength,'strength')}</dd></div></dl></section>`;
  }
  function detail(m,state){
    const f=m.selected;if(!f)return '<div class="comp-empty-details"><h3>Nenhuma fruta selecionada</h3><p>Limpe os filtros para explorar o catálogo.</p></div>';
    const c=classification(f),s=m.status,tab=['codex','skills','passives','about'].includes(state.detailTab)?state.detailTab:'codex';
    const skills=root.MareAkuma.activeSkills(f.id),skillPages=skills.flatMap(skill=>textPages(describe(skill.description||f.description||'Consulte esta habilidade no combate.')).map(text=>({skill,text})));
    const stats=root.MareAkuma.bonusStats({type:'akuma_no_mi',fruitId:f.id},undefined,undefined,m.awakeningTier??1);
    const labels={...root.MareAkumaPassives.labels,healing_received_percent:'Cura recebida',max_hp_percent:'Vida máxima',impact_resistance_percent:'Resistência a impacto',move_speed_percent:'Velocidade de movimento',evasion_percent:'Esquiva',physical_defense_percent:'Defesa física'};
    const effectRows=Object.entries(stats).filter(([,n])=>Number.isFinite(n)&&n!==0).map(([k,v])=>`<div><dt>${detailImage(passiveArtwork(k,f))}<span>${E(labels[k]||k.replace('bonus_','').replaceAll('_',' '))}</span></dt><dd>${E((v>0?'+':'')+((k.endsWith('_percent')||root.MareAkumaPassives.percent(k))?(v*100).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':v.toLocaleString('pt-BR',{maximumFractionDigits:2})))}</dd></div>`);
    const facts=[['Rank / raridade',f.rank+' · '+c.name],['Tipo',types[root.MareAkuma.familyFor(f)]],['Despertar',m.awakeningTier?'Tier '+m.awakeningTier+' / 5':'Em breve'],['Registro',s.registered?'Permanente':'Não registrada'],['Cópia possuída',s.possessed?'Sim':'Não'],['Equipada',s.equipped?'Sim':'Não']];
    const aboutPages=textPages(describe(f.description||'Descrição não cadastrada.')).map(text=>`<h3>${m.awakeningTier>1?'Descrição base':'A fruta'}</h3><p>${E(text)}</p>`);
    for(let i=0;i<facts.length;i+=2)aboutPages.push('<h3>Na sua coleção</h3><dl>'+facts.slice(i,i+2).map(([name,value])=>'<div><dt>'+E(name)+'</dt><dd>'+E(value)+'</dd></div>').join('')+'</dl>');
    aboutPages.push('<h3>Registro permanente</h3><p>Base: +0,1% de Vida e Força por fruta. Tiers 2–5 acrescentam somente Vida base. Os ganhos de cada marco se somam.</p><p>Registrar não consome a fruta, Berry ou Essências.</p>');
    const counts={skills:Math.max(1,skillPages.length),passives:Math.max(1,Math.ceil(effectRows.length/2)),about:aboutPages.length},pages=Object.fromEntries(Object.entries(counts).map(([key,total])=>[key,Math.max(0,Math.min(total-1,Number(state.detailPages?.[key])||0))]));
    const skill=skillPages[pages.skills],skillHTML=skill?`<div class="comp-skill-heading">${detailImage(skill.skill.icon_path||f.skill_icon_path||artwork(f))}<h3>${E(skill.skill.name)}</h3></div><p>${E(skill.text)}</p>`:'<p>Sem habilidade cadastrada.</p>';
    const tabs=[['codex','Códice',detailIcons.heart],['skills','Habilidades',skills[0]?.icon_path||f.skill_icon_path||artwork(f)],['passives','Passivas',detailIcons.shield],['about','Fruta',artwork(f)]];
    const panel=(key,content,css='')=>`<section id="comp-panel-${key}" class="comp-detail-panel ${css}" data-compendium-tab-panel="${key}" role="tabpanel" aria-labelledby="comp-tab-${key}" ${tab===key?'':'hidden'}>${content}</section>`;
    return `<header class="comp-detail-heading" style="--fruit-rarity:${c.color}"><button type="button" class="comp-detail-back" data-compendium-back aria-label="Voltar à coleção">‹</button>${visual(f,s.registered)}<div><h2>${E(f.name)}</h2><small>${badge(f)}${m.awakeningTier?'Tier '+m.awakeningTier+' / 5':'Despertar em breve'}</small></div></header>
      <nav class="comp-detail-tabs" role="tablist" aria-label="Detalhes da fruta">${tabs.map(([key,label,src])=>`<button id="comp-tab-${key}" type="button" role="tab" data-compendium-tab="${key}" aria-selected="${tab===key}" aria-controls="comp-panel-${key}">${detailImage(src)}<span>${label}</span></button>`).join('')}</nav>
      <div class="comp-detail-panels">${panel('codex',codexMilestones(s)+bonusPreview(m),'comp-codex-primary')}${panel('skills','<small class="comp-panel-note">Habilidades · descrição base</small>'+skillHTML+detailPager('habilidades',pages.skills,counts.skills))}${panel('passives','<small class="comp-panel-note">Ao equipar'+(m.awakeningTier?' · Tier '+m.awakeningTier:'')+'</small><dl>'+effectRows.slice(pages.passives*2,pages.passives*2+2).join('')+'</dl>'+detailPager('passivas',pages.passives,counts.passives),'comp-own-effects')}${panel('about',aboutPages[pages.about]+detailPager('fruta',pages.about,counts.about),'comp-information')}</div>
      <footer class="comp-register-action"><button type="button" data-fruit-register="${E(f.id)}" ${s.eligible&&!m.registering?'':'disabled'}>${m.registering?(m.registering===f.id?'REGISTRANDO…':'AGUARDE O REGISTRO'):s.label}</button><small role="status" ${m.registrationError?'class="is-error"':''}>${E(m.registrationError||(s.eligible&&(s.registered||s.possessed)?'Permanente · sem consumir itens':s.reason))}</small></footer>`;
  }
  function shell(state,m){
    return `<section class="compendium-hd" data-compendium-view="${state.mobileView||'collection'}" aria-label="Compêndio de Akuma no Mi"><div class="comp-top-row"><nav class="comp-type-tabs" aria-label="Tipo de fruta">${Object.entries(types).map(([id,name])=>`<button type="button" data-compendium-type="${id}" aria-pressed="${id===state.type}">${typeGlyph(id)}${name}</button>`).join('')}</nav><button type="button" class="comp-availability comp-awakening-entry" data-compendium-awaken aria-label="Despertar"><img class="comp-awakening-symbol" src="assets/ui/awakening/awakening-tab.webp" alt="" draggable="false"><span class="comp-entry-label">Despertar</span><span class="comp-awakening-badge" data-awakening-badge ${m.awakeningReadyCount?'':'hidden'}>${m.awakeningReadyCount}</span></button></div>
      <div class="comp-workspace"><aside class="comp-ranks" aria-label="Ranks, registradas em relação ao total"><h3>RANKS</h3><button type="button" data-compendium-rank="all" class="comp-all-ranks" aria-pressed="${state.rank==='all'}">Todos os ranks</button><div data-compendium-ranks></div><small>Registradas / total<br>de cada rank</small></aside>
      <section class="comp-gallery"><div class="comp-filters"><label class="comp-search"><span aria-hidden="true">⌕</span><input type="search" data-compendium-query value="${E(state.query)}" aria-label="Pesquisar fruta" placeholder="Pesquisar fruta..." autocomplete="off"></label><select data-compendium-type-select aria-label="Tipo de fruta">${Object.entries(types).map(([id,name])=>`<option value="${id}" ${state.type===id?'selected':''}>${id==='all'?'Todos os tipos':name}</option>`).join('')}</select><select data-compendium-rank-select aria-label="Rank da fruta"><option value="all">Todos os ranks</option>${m.ranks.map(r=>`<option value="${r.rank}">Rank ${r.rank} · ${r.name} (${r.count}/${r.total})</option>`).join('')}</select><select data-compendium-rarity aria-label="Raridade"><option value="all">Todas as raridades</option>${['supreme','legendary','epic','rare'].map(id=>`<option value="${id}" ${state.rarity===id?'selected':''}>${root.MareForge.rarity[id].name}</option>`).join('')}</select><select data-compendium-sort aria-label="Ordenação"><option value="rank">Rank ↓</option><option value="name">Nome A–Z</option><option value="registered">Registradas</option></select></div>
      <div class="comp-result-line"><span data-compendium-results role="status" aria-live="polite"></span><button type="button" data-compendium-clear>Limpar filtros</button></div><div class="comp-fruit-grid" data-compendium-grid aria-label="Frutas do catálogo"></div><nav class="comp-pagination" aria-label="Páginas da coleção"><button type="button" data-compendium-prev aria-label="Página anterior da coleção">‹</button><span data-compendium-page role="status"></span><button type="button" data-compendium-next aria-label="Próxima página da coleção">›</button></nav></section><aside class="comp-details" data-compendium-details aria-label="Detalhes da fruta selecionada"></aside></div></section>`;
  }
  function tooltip(game,id){
    const f=root.MareAkuma.byId(id);if(!f)return null;
    const c=classification(f),s=registration(game,f);
    return {name:f.name,rank:f.rank,rarity:c.id,rarityName:c.name,type:types[root.MareAkuma.familyFor(f)],description:f.description||'Descrição não cadastrada.',state:s.registered?'Registrada permanentemente':'Não registrada'};
  }
  // One bounded entry per official UI icon; masks are prepared once, never in the game loop.
  const images=new Map(),MAX_IMAGES=64;
  function loadArt(f){
    const src=artwork(f);if(images.has(src))return images.get(src);
    if(images.size>=MAX_IMAGES)images.delete(images.keys().next().value);
    const promise=new Promise(resolve=>{
      const image=new Image();image.decoding='async';
      image.onload=()=>{
        try{
          const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
          const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
          const data=ctx.getImageData(0,0,c.width,c.height).data;
          let x0=c.width,y0=c.height,x1=-1,y1=-1;
          for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(data[(y*c.width+x)*4+3]>8){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
          if(x1<0)throw Error('Arte sem desenho');
          const cut=document.createElement('canvas');cut.width=x1-x0+1;cut.height=y1-y0+1;cut.getContext('2d').drawImage(c,x0,y0,cut.width,cut.height,0,0,cut.width,cut.height);
          const mask=document.createElement('canvas');mask.width=cut.width;mask.height=cut.height;const mc=mask.getContext('2d');mc.drawImage(cut,0,0);mc.globalCompositeOperation='source-in';mc.fillStyle='#020407';mc.fillRect(0,0,mask.width,mask.height);
          resolve({cut,mask,src});
        }catch(e){resolve({error:true,src});}
      };
      image.onerror=()=>resolve({error:true,src});image.src=src;
    });images.set(src,promise);return promise;
  }
  let dispose=()=>{},refreshMounted=()=>{};
  function mount(body,options){
    const {getGame,state,register,hideTooltip=()=>{},capacity=250,defs=[],awaken,canAwaken=()=>true}=options;
    dispose();root.MareAwakeningUI?.unmount();
    if(state.view==='awakening'&&root.MareAwakeningUI){
      state.awakening??=root.MareAwakeningUI.createState();
      root.MareAwakeningUI.mount(body,{getGame,defs,state:state.awakening,awaken,canAwaken,onBack:()=>{state.view='collection';mount(body,options);body.querySelector('[data-compendium-awaken]')?.focus({preventScroll:true});}});
      refreshMounted=()=>root.MareAwakeningUI.refresh();dispose=()=>{root.MareAwakeningUI.unmount();refreshMounted=()=>{};};return;
    }
    const viewportPageSize=()=>innerHeight<=600?2:innerWidth<=760?4:innerWidth<=1100?6:8;
    state.pageSize=viewportPageSize();state.detailPages??={};
    let alive=true;const initial=model(getGame(),state,capacity,defs);state.selected=initial.selected?.id||null;body.innerHTML=shell(state,initial);
    const grid=body.querySelector('[data-compendium-grid]'),details=body.querySelector('[data-compendium-details]');
    const showArt=scope=>{
      for(const target of scope.querySelectorAll('[data-compendium-art]')){
        const f=root.MareAkuma.byId(target.dataset.compendiumArt);loadArt(f).then(asset=>{
          if(!alive||!target.isConnected||target.dataset.compendiumArt!==f.id)return;
          target.dataset.artSource=asset.src;
          if(asset.error){target.dataset.artError='true';target.setAttribute('aria-label','Arte indisponível: '+f.name);const note=document.createElement('small');note.className='comp-art-error';note.textContent='Arte indisponível';target.parentElement.append(note);return;}
          const source=target.dataset.colored==='true'?asset.cut:asset.mask,ctx=target.getContext('2d'),fit=target.width*.86,scale=fit/Math.max(source.width,source.height),w=source.width*scale,h=source.height*scale;
          ctx.clearRect(0,0,target.width,target.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(source,(target.width-w)/2,(target.height-h)/2,w,h);target.dataset.artReady='true';
        });
      }
    };
    const refreshDetails=m=>{details.innerHTML=detail(m,state);showArt(details);};
    const refresh=({preservePosition=false}={})=>{
      const prior=preservePosition?{selected:state.selected,focusedFruit:document.activeElement?.dataset.compendiumFruit,focusedTab:document.activeElement?.dataset.compendiumTab,focusedStep:document.activeElement?.dataset.compendiumDetailStep,focusedRegister:document.activeElement?.matches('[data-fruit-register]')}:null;
      hideTooltip();const m=model(getGame(),state,capacity,defs);state.selected=m.selected?.id||null;state.page=m.page;
      body.querySelector('.compendium-hd').dataset.compendiumView=state.mobileView||'collection';
      const notice=body.querySelector('[data-awakening-badge]'),entry=body.querySelector('[data-compendium-awaken]');
      notice.textContent=m.awakeningReadyCount;notice.hidden=m.awakeningReadyCount===0;
      entry.classList.toggle('has-ready',m.awakeningReadyCount>0);entry.setAttribute('aria-label','Despertar'+(m.awakeningReadyCount?', '+m.awakeningReadyCount+' '+(m.awakeningReadyCount===1?'fruta disponível':'frutas disponíveis'):''));
      body.querySelector('[data-compendium-results]').textContent=m.rows.length+' frutas · '+m.count+' registradas · Códice '+m.milestoneCount+' / '+m.milestoneTotal;
      body.querySelector('[data-compendium-ranks]').innerHTML=m.ranks.map(r=>`<button type="button" data-compendium-rank="${r.rank}" aria-pressed="${state.rank===r.rank}" style="--fruit-rarity:${r.color}"><span class="comp-rank-letter">${r.rank}</span><strong>${r.name}</strong><small>${r.count}/${r.total}</small></button>`).join('');
      body.querySelector('[data-compendium-rank=all]').setAttribute('aria-pressed',state.rank==='all');
      body.querySelector('[data-compendium-rank-select]').innerHTML='<option value="all">Todos os ranks</option>'+m.ranks.map(r=>`<option value="${r.rank}">Rank ${r.rank} · ${r.name} (${r.count}/${r.total})</option>`).join('');
      body.querySelectorAll('[data-compendium-type]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.compendiumType===state.type));
      body.querySelector('[data-compendium-type-select]').value=state.type;body.querySelector('[data-compendium-rank-select]').value=state.rank;body.querySelector('[data-compendium-rarity]').value=state.rarity;body.querySelector('[data-compendium-sort]').value=state.sort;
      grid.innerHTML=m.pageRows.map(f=>card(f,m)).join('')||'<div class="comp-no-results"><h3>Nenhuma fruta encontrada</h3><p>Altere a busca ou limpe os filtros.</p><button type="button" data-compendium-clear>Limpar filtros</button></div>';
      body.querySelector('[data-compendium-page]').textContent=(m.page+1)+' / '+m.pageCount;
      body.querySelector('[data-compendium-prev]').disabled=m.page===0;body.querySelector('[data-compendium-next]').disabled=m.page+1>=m.pageCount;
      refreshDetails(m);showArt(grid);
      if(prior&&prior.selected===state.selected){
        if(prior.focusedFruit)grid.querySelector('[data-compendium-fruit="'+prior.focusedFruit+'"]')?.focus({preventScroll:true});
        else if(prior.focusedTab)details.querySelector('[data-compendium-tab="'+prior.focusedTab+'"]')?.focus({preventScroll:true});
        else if(prior.focusedStep)details.querySelector('[data-compendium-tab-panel]:not([hidden]) [data-compendium-detail-step="'+prior.focusedStep+'"]')?.focus({preventScroll:true});
        else if(prior.focusedRegister)details.querySelector('[data-fruit-register]')?.focus({preventScroll:true});
      }
    };
    const click=async e=>{
      const b=e.target.closest('button');if(!b||!body.contains(b))return;
      if(b.hasAttribute('data-compendium-fruit')){
        state.selected=b.dataset.compendiumFruit;state.detailPages={};state.mobileView='detail';refresh();const focus=matchMedia('(max-width:760px),(max-height:600px)').matches?details.querySelector('[data-compendium-back]'):grid.querySelector('[data-compendium-fruit="'+state.selected+'"]');focus?.focus({preventScroll:true});
      }else if(b.hasAttribute('data-compendium-tab')){state.detailTab=b.dataset.compendiumTab;refreshDetails(model(getGame(),state,capacity,defs));details.querySelector('[data-compendium-tab="'+state.detailTab+'"]')?.focus({preventScroll:true});}
      else if(b.hasAttribute('data-compendium-detail-step')){if(b.disabled)return;const total=Number(b.closest('[data-compendium-detail-total]').dataset.compendiumDetailTotal),tab=state.detailTab;state.detailPages[tab]=Math.max(0,Math.min(total-1,(state.detailPages[tab]||0)+Number(b.dataset.compendiumDetailStep)));refreshDetails(model(getGame(),state,capacity,defs));details.querySelector('[data-compendium-tab="'+tab+'"]')?.focus({preventScroll:true});}
      else if(b.hasAttribute('data-compendium-back')){state.mobileView='collection';refresh();(grid.querySelector('[data-compendium-fruit="'+state.selected+'"]')||grid.querySelector('button'))?.focus({preventScroll:true});}
      else if(b.hasAttribute('data-compendium-prev')||b.hasAttribute('data-compendium-next')){if(b.disabled)return;state.page+=(b.hasAttribute('data-compendium-next')?1:-1);const m=model(getGame(),state,capacity,defs);state.selected=m.pageRows[0]?.id||null;state.detailPages={};refresh();}
      else if(b.hasAttribute('data-compendium-type')){state.type=b.dataset.compendiumType;state.page=0;refresh();}
      else if(b.hasAttribute('data-compendium-rank')){state.rank=b.dataset.compendiumRank;state.page=0;refresh();body.querySelector('[data-compendium-rank="'+state.rank+'"]').focus({preventScroll:true});}
      else if(b.hasAttribute('data-compendium-clear')){Object.assign(state,{type:'all',rank:'all',rarity:'all',query:'',page:0});body.querySelector('[data-compendium-query]').value='';refresh();}
      else if(b.hasAttribute('data-compendium-awaken')){state.view='awakening';state.awakening??=root.MareAwakeningUI.createState();state.awakening.selected=state.selected;state.awakening.targetTier=null;mount(body,options);}
      else if(b.hasAttribute('data-fruit-register')){
        e.stopPropagation();if(b.disabled||state.registering)return;const fruit=root.MareAkuma.byId(b.dataset.fruitRegister);if(!fruit||!registration(getGame(),fruit,capacity).eligible)return;
        state.registering=fruit.id;state.registrationError=null;b.disabled=true;b.textContent='REGISTRANDO…';
        try{await register(fruit.id);}
        catch(error){state.registrationError={fruitId:fruit.id,message:'Não foi possível registrar. Tente novamente.'};}
        finally{state.registering=null;if(alive&&body.isConnected)refresh({preservePosition:true});else refreshMounted();}
      }
    };
    const change=e=>{const t=e.target;if(t.matches('[data-compendium-type-select]'))state.type=t.value;else if(t.matches('[data-compendium-rank-select]'))state.rank=t.value;else if(t.matches('[data-compendium-rarity]'))state.rarity=t.value;else if(t.matches('[data-compendium-sort]'))state.sort=t.value;else return;state.page=0;refresh();};
    const input=e=>{if(e.target.matches('[data-compendium-query]')){state.query=e.target.value;state.page=0;refresh();}};
    const resize=()=>{const size=viewportPageSize();if(state.pageSize!==size){state.page=Math.floor(state.page*state.pageSize/size);state.pageSize=size;refresh({preservePosition:true});}};
    window.addEventListener('resize',resize);
    body.addEventListener('click',click);body.addEventListener('change',change);body.addEventListener('input',input);refresh();
    const collectionSignature=()=>{const game=getGame();return JSON.stringify([root.MareAwakeningUI?.signature(game,defs),root.MareAkuma.registered(game),root.MareAkuma.registeredTiers(game),game.akumaCompendiumTiersAvailable,state.registering,state.registrationError]);};
    let stamp=collectionSignature();
    refreshMounted=()=>{const next=collectionSignature();if(next!==stamp){stamp=next;refresh({preservePosition:true});}};
    dispose=()=>{alive=false;hideTooltip();window.removeEventListener('resize',resize);body.removeEventListener('click',click);body.removeEventListener('change',change);body.removeEventListener('input',input);refreshMounted=()=>{};};
  }
  const api={types,createState,classification,artwork,registration,model,tooltip,mount,refresh:()=>refreshMounted(),unmount:()=>dispose(),cacheSize:()=>images.size};
  root.MareCompendium=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
