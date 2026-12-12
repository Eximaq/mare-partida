'use strict';
// Presentation only. Requirements and comparisons come from the shared rules;
// the supplied command callback owns every inventory and progression mutation.
((root)=>{
 if(typeof module!=='undefined'){
  require('./awakening-system.js');require('./akuma-system.js');require('./forge-system.js');require('./item-art.js');
 }
 const W=()=>root.MareAwakening;
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fold=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
 const number=(value,precision=0)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:precision}).format(typeof value==='string'&&/^\d+$/.test(value)?BigInt(value):value??0);
 const families={paramecia:'Paramecia',zoan:'Zoan',logia:'Logia'};
 const paths={
  awaken:'M12 2l2.2 5.4 5.8-.5-3.3 4.7 2.3 5.3-5.6-1.3L9 20l-.5-5.8L3 12l5-3 .5-5.8L12 2Z',
  copies:'M8 8h12v13H8zM16 8V3H3v13h5M11 12h6M11 16h6',
  berry:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM9 6v12M7 8h7a3 3 0 0 1 0 6H9m5 0a2 2 0 0 1 0 4H7M12 5v3',
  essence:'m12 2 7 5v10l-7 5-7-5V7l7-5Zm0 0v20M5 7l14 10M19 7 5 17M5 7l7 5 7-5M5 17l7-5 7 5',
  check:'m5 12 4 4L19 6',arrow:'M19 12H5m6-6-6 6 6 6',info:'M12 8h.01M12 11v6M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z',
 };
 const icon=name=>'<svg class="awakening-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name]||paths.awaken)+'"></path></svg>';
 const createState=()=>({selected:null,rank:'all',query:'',targetTier:null,pickerOpen:false,fruitPage:0,gainTab:'skills',gainPage:0,helpTopic:null,helpPage:0,busy:false,message:'',messageKind:'status'});
 function signature(game,defs=[]){
  const relevant=(game?.inventory||[]).filter(i=>defs[i.def]?.type==='akuma_no_mi'||defs[i.def]?.id===W().essenceId);
  return JSON.stringify([game?.fruitAwakeningBerry,game?.gold?.toString(),game?.fruitAwakening,game?.onlineFruits,game?.reservedItemIds,relevant,game?.equipment?.akuma_no_mi]);
 }
 function model(game,state,defs=[],{compact=false}={}){
  const requirements=new Map(root.MareAkuma.catalog.map(f=>[f.id,W().requirements(game,f.id,defs)]));
  const owned=root.MareAkuma.catalog.filter(f=>requirements.get(f.id).owned);
  const readyCount=owned.filter(f=>requirements.get(f.id).ready).length;
  const rows=owned.filter(f=>(state.rank==='all'||f.rank===state.rank)&&fold(f.name).includes(fold(state.query)));
  rows.sort((a,b)=>Number(requirements.get(b.id).ready)-Number(requirements.get(a.id).ready)||root.MareAkuma.ranks.indexOf(b.rank)-root.MareAkuma.ranks.indexOf(a.rank));
  const selected=rows.find(f=>f.id===state.selected)||rows[0]||null;
  const q=selected?requirements.get(selected.id):null;
  const targetTier=q?Math.max(q.nextTier??q.tier,Math.min(5,state.targetTier??q.nextTier??q.tier)):1;
  const fruitSize=compact?4:5,fruitPages=Math.max(1,Math.ceil(rows.length/fruitSize)),fruitPage=Math.min(fruitPages-1,Math.max(0,Number(state.fruitPage)||0));
  const comparisons=selected?W().comparison(selected.id,q.tier,targetTier):[],groups={skills:[],passives:[]};
  for(const row of comparisons.filter(r=>r.scale!=='fixed')){
   const kind=row.group==='Habilidades'?'skills':'passives',label=row.label.split(' · ')[0];
   let group=groups[kind].find(g=>g.label===label);if(!group){group={label,rows:[]};groups[kind].push(group);}group.rows.push(row);
  }
  const requested=state.gainTab==='passives'?'passives':'skills',gainTab=groups[requested].length?requested:groups.skills.length?'skills':'passives';
  const gainSize=compact?1:gainTab==='skills'?2:4,gainPages=Math.max(1,Math.ceil(groups[gainTab].length/gainSize)),gainPage=Math.min(gainPages-1,Math.max(0,Number(state.gainPage)||0));
  return {owned,rows,requirements,readyCount,selected,q,targetTier,compact,fruitPage,fruitPages,pageRows:rows.slice(fruitPage*fruitSize,(fruitPage+1)*fruitSize),gainTab,gainPage,gainPages,gainGroups:groups[gainTab].slice(gainPage*gainSize,(gainPage+1)*gainSize),groups,fixed:comparisons.filter(r=>r.scale==='fixed')};
 }
 function moneyDeficit(required,available){
  const balance=typeof available==='string'&&/^\d+$/.test(available)?BigInt(available):BigInt(Number.isSafeInteger(available)?available:0);
  return Number(BigInt(required)>balance?BigInt(required)-balance:0n);
 }
 function viewedRequirements(m){
  const cost=W().cost(m.selected.id,m.targetTier)||m.q.cost;
  if(!cost)return {...m.q,cost:null};
  return {...m.q,cost,missing:{copies:Math.max(0,cost.copies-m.q.available.copies),berry:moneyDeficit(cost.berry,m.q.available.berry),essence:Math.max(0,cost.essence-m.q.available.essence)}};
 }
 function missingMessages(f,q){
  const missing=q?.missing||{};
  return [
   missing.copies>0?(missing.copies===1?'Falta 1 cópia extra':'Faltam '+number(missing.copies)+' cópias extras')+' de '+f.name+'.':null,
   missing.berry>0?'Faltam '+number(missing.berry)+' Berry.':null,
   missing.essence>0?(missing.essence===1?'Falta 1 Essência do Despertar.':'Faltam '+number(missing.essence)+' Essências do Despertar.'):null,
  ].filter(Boolean);
 }
 const rarity=f=>root.MareForge.rarity[root.MareAkuma.rarityFor(f)];
 const artwork=f=>root.MareItemArt.path(null,{fruitId:f.id})||f.icon_path;
 const art=f=>'<img class="awakening-fruit-art" src="'+escape(artwork(f))+'" alt="" width="72" height="72" decoding="async">';
 const supported=f=>W().supported(f.id);
 function card(f,q,selected){
  const label=!supported(f)?'Em breve':q.ready?'Disponível':q.tier===5?'Tier máximo':'Tier '+q.tier;
  return '<button type="button" class="awakening-fruit '+(selected?'is-selected ':'')+(q.ready?'is-ready':'')+'" data-awakening-fruit="'+escape(f.id)+'" aria-pressed="'+selected+'" aria-label="'+escape(f.name)+', Rank '+f.rank+(q.ready?', disponível para despertar':', '+label)+'" style="--awakening-rank:'+rarity(f).color+'">'+art(f)+'<span class="awakening-fruit-copy"><strong>'+escape(f.name)+'</strong><small>Rank '+f.rank+' · '+escape(families[root.MareAkuma.familyFor(f)])+'</small><span class="awakening-card-status '+(q.ready?'is-ready':'')+'">'+(q.ready?icon('check'):'')+label+'</span></span></button>';
 }
 function formatted(value,row){return number(value,row.precision??2)+(row.unit==='pontos'?' pontos':row.unit==='%'?'%':' '+row.unit);}
 const realImage=(src,kind='',size=32)=>'<img class="awakening-real-icon '+kind+'" src="'+escape(src)+'" alt="" width="'+size+'" height="'+size+'" decoding="async">';
 const resourceArt={berry:'assets/ui/awakening/berry.webp',essence:'assets/ui/awakening/essence.webp',upgrade:'assets/ui/awakening/awakening-tab.webp'};
 function gainArt(f,group,kind){
  if(kind==='skills'){
   const skills=root.MareAkuma.activeSkills(f.id);
   if(f.id==='akuma_hoya_hoya')return skills.map(skill=>skill.icon_path||f.skill_icon_path).filter(Boolean);
   const skill=skills.find(skill=>fold(skill.name).startsWith(fold(group.label))||fold(group.label).startsWith(fold(skill.name)));
   return [skill?.icon_path||f.skill_icon_path||artwork(f)];
  }
  const name=fold(group.label),base='assets/ui/awakening/attributes/';
  const attributes=[[/roubo de vida/,base+'lifesteal.webp'],[/vida|hp/,'assets/ui/inventory-reference/heart.png'],[/ataque fisico/,'assets/ui/inventory-reference/attack.png'],[/defesa fisica/,'assets/ui/inventory-reference/shield.png'],[/cura/,base+'healing.webp'],[/esquiva/,base+'evasion.webp'],[/resistencia|reducao (de dano|fisica)/,base+'mitigation.webp'],[/dano critico/,base+'crit-damage.webp'],[/critico/,base+'crit.webp'],[/penetracao/,base+'penetration.webp'],[/velocidade de ataque/,base+'attack-speed.webp'],[/movimento/,base+'move-speed.webp'],[/ataque especial/,base+'special-attack.webp']];
  return [attributes.find(([pattern])=>pattern.test(name))?.[1]||artwork(f)];
 }
 function pager(kind,page,total,label){
  if(total<=1)return '';
  return '<nav class="awakening-pagination" aria-label="'+label+'"><button type="button" data-awakening-page="'+kind+':prev" aria-label="Página anterior · '+label+'" '+(page===0?'disabled':'')+'>‹</button><span aria-live="polite">'+(page+1)+' / '+total+'</span><button type="button" data-awakening-page="'+kind+':next" aria-label="Próxima página · '+label+'" '+(page>=total-1?'disabled':'')+'>›</button></nav>';
 }
 const metricLabel=row=>{
  const detail=row.label.split(' · ').slice(1).join(' · ');
  return ({'coeficiente de dano':'Dano','coeficiente mínimo':'Dano mínimo','coeficiente máximo':'Dano máximo','fator adicional do Tier no dano':'Multiplicador do despertar','cura do HP máximo':'Cura da Vida máxima','movimento adicional':'Movimento','velocidade de ataque adicional':'Velocidade de ataque','chance de crítico adicional':'Chance de crítico'})[detail]||detail;
 };
 function gainsHTML(m){
  const tabs=[['skills','Habilidades'],['passives','Passivas']];
  return '<section class="awakening-comparison-section" data-awakening-comparison aria-label="Ganhos da evolução"><div class="awakening-gain-heading"><nav class="awakening-gain-tabs" aria-label="Tipo de ganho">'+tabs.map(([key,label])=>'<button type="button" data-awakening-gain-tab="'+key+'" aria-pressed="'+(m.gainTab===key)+'" '+(!m.groups[key].length?'disabled':'')+'>'+label+' <small>'+m.groups[key].length+'</small></button>').join('')+'</nav><span class="awakening-comparison-legend">T'+m.q.tier+' <b aria-hidden="true">→</b> T'+m.targetTier+'</span></div><div class="awakening-gain-cards" data-awakening-gains>'+m.gainGroups.map(group=>'<article class="awakening-gain-card"><header><span class="awakening-gain-art">'+gainArt(m.selected,group,m.gainTab).map(src=>realImage(src,'',40)).join('')+'</span><h4>'+escape(group.label)+'</h4></header><dl>'+group.rows.map(row=>'<div><dt'+(m.gainTab==='passives'?' class="awakening-sr-only"':'')+'>'+escape(metricLabel(row)||group.label)+'</dt><dd><span>'+formatted(row.from,row)+'</span><span aria-hidden="true">→</span><strong class="'+(row.to!==row.from?'is-improved':'')+'">'+formatted(row.to,row)+'</strong></dd></div>').join('')+'</dl></article>').join('')+'</div>'+pager('gain',m.gainPage,m.gainPages,'Ganhos')+'</section>';
 }
 function resourceCards(f,q){
  const descriptors=[['copies','Cópias',artwork(f)],['berry','Berry',resourceArt.berry],['essence','Essência',resourceArt.essence]],messages=missingMessages(f,q);
  return '<div class="awakening-resources">'+descriptors.map(([key,label,src])=>{
   const missing=q.missing[key],short=missing?(missing===1?'Falta ':'Faltam ')+number(missing):'Suficiente';
   const name=key==='essence'?'Essência do Despertar':key==='copies'?'Cópias extras de '+f.name:label;
   return '<button type="button" class="awakening-resource resource-'+key+(missing?' is-missing':'')+'" data-awakening-help="'+key+'" aria-label="'+escape(name+': precisa de '+number(q.cost[key])+', você tem '+number(q.available[key])+'. '+short+'. Ver detalhes.')+'">'+realImage(src,'awakening-resource-art',40)+'<span class="awakening-resource-copy"><span class="awakening-resource-label">'+label+'</span><strong>'+number(q.cost[key])+'</strong><small class="awakening-resource-state">'+(missing?'':icon('check'))+escape(short)+'</small></span></button>';
  }).join('')+'</div>'+(messages.length?'<p class="awakening-missing awakening-sr-only" data-awakening-missing role="status" aria-live="polite">'+escape(messages.join(' '))+'</p>':'');
 }
 function helpHTML(m,state){
  const topic=state.helpTopic||'rules',f=m.selected,q=f&&viewedRequirements(m),resource=['copies','berry','essence'].includes(topic);
  let title='Como despertar',content='',rows=[];
  if(resource&&q?.cost){
   const labels={copies:'Cópias extras',berry:'Berry',essence:'Essência do Despertar'};title=labels[topic];
   content=realImage(topic==='copies'?artwork(f):resourceArt[topic],'awakening-help-art',56)+'<dl class="awakening-help-values"><div><dt>Necessário</dt><dd>'+number(q.cost[topic])+'</dd></div><div><dt>Você tem</dt><dd>'+number(q.available[topic])+'</dd></div><div><dt>Falta</dt><dd>'+number(q.missing[topic])+'</dd></div></dl>';
   if(topic==='copies')content+='<p>Sua fruta base é preservada. Só cópias extras livres na mochila entram no custo.</p>';
   if(topic==='essence')content+='<p>Poneglyph: '+number((W().dropChance??.05)*100)+'% de chance de drop. A recompensa não é garantida.</p><button type="button" data-awakening-help="drop">Ver os guardiões</button>';
  }else if(topic==='fixed'){
   title='Parâmetros sem alteração';rows=m.fixed.map(row=>'<li><strong>'+escape(row.label)+'</strong><span>'+formatted(row.from,row)+'</span></li>');
  }else if(topic==='drop'){
   title='Essência no Poneglyph';content='<p>'+number((W().dropChance??.05)*100)+'% de chance por vitória elegível e participante. O drop não é garantido.</p>';rows=(W().essenceDrops||[]).map(d=>'<li><strong>'+escape(d.guardian)+'</strong><span>×'+number(d.quantity)+'</span></li>');
  }else if(topic==='feedback'){
   title=state.messageKind==='success'?'Evolução confirmada':'Confira os requisitos';content='<p>'+escape(state.message)+'</p>';
  }else{
   content='<p>Evolua uma etapa por vez, até o Tier 5. A evolução tem 100% de sucesso e preserva sua fruta base.</p><p>Os ganhos pertencem à fruta. O dano final também depende dos seus atributos e do alvo.</p><nav class="awakening-help-links"><button type="button" data-awakening-help="drop">Onde obter Essência</button><button type="button" data-awakening-help="fixed" '+(!m.fixed.length?'disabled':'')+'>Parâmetros fixos</button></nav>';
  }
  if(rows.length){const pages=Math.ceil(rows.length/3),page=Math.min(pages-1,Math.max(0,state.helpPage||0));content+='<ul class="awakening-help-list">'+rows.slice(page*3,page*3+3).join('')+'</ul>'+pager('help',page,pages,title);}
  return '<header><h3 id="awakening-help-title">'+title+'</h3><button type="button" data-awakening-help-close aria-label="Fechar ajuda">×</button></header>'+content;
 }
 function detailHTML(m,state,writable){
  const f=m.selected,q=m.q;
  if(!f)return '<div class="awakening-empty"><h3>Nenhuma fruta encontrada</h3><p>'+(m.owned.length?'Altere a busca ou o rank.':'Obtenha uma Akuma no Mi para consultar sua evolução.')+'</p></div>';
  const header='<header class="awakening-detail-heading" style="--awakening-rank:'+rarity(f).color+'">'+art(f)+'<div><small>Rank '+f.rank+' · '+escape(families[root.MareAkuma.familyFor(f)])+'</small><h3 tabindex="-1" data-awakening-title>'+escape(f.name)+'</h3></div>'+(supported(f)?'<strong class="awakening-current-tier">T'+q.tier+' / 5</strong>':'')+'</header>';
  if(!supported(f))return header+'<section class="awakening-standby">'+realImage(resourceArt.upgrade,'',64)+'<h4>Em breve</h4><p>Em breve: despertar das Akuma no Mi de Rank A e S.</p></section>';
  const target=m.targetTier,tierTrack='<nav class="awakening-tiers" aria-label="Tier da prévia">'+Array.from({length:5},(_,i)=>{const tier=i+1;return '<button type="button" data-awakening-tier="'+tier+'" aria-pressed="'+(target===tier)+'" '+(tier<=q.tier?'disabled ':'')+'class="'+(tier===q.tier?'is-current ':'')+(tier===q.nextTier?'is-next':'')+'"><strong>T'+tier+'</strong>'+(tier===q.tier?'<small>Atual</small>':'')+'</button>';}).join('')+'</nav>';
  if(q.tier>=5)return header+tierTrack+gainsHTML(m)+'<footer class="awakening-action"><strong class="awakening-maximum">'+icon('check')+'Tier máximo atingido</strong><button type="button" data-awakening-help="fixed">Parâmetros fixos</button></footer>';
  const viewed=viewedRequirements(m),isNext=target===q.nextTier,unavailable=q.reason==='fruit_awakening_unavailable'||!writable,canEvolve=q.ready&&isNext&&writable&&!state.busy;
  const actionText=state.busy?'Evoluindo…':!isNext?'Prévia do Tier '+target:unavailable?'Despertar indisponível':!q.ready?'Recursos insuficientes':'Evoluir para Tier '+q.nextTier;
  const note=state.message?(state.messageKind==='success'?'Evolução confirmada':'Confira os requisitos'):!isNext?'Evolua primeiro para o Tier '+q.nextTier:unavailable?'Tente novamente em instantes':q.ready?'Sua fruta base será preservada':'Faltas indicadas nos recursos';
  return header+tierTrack+'<section class="awakening-cost" aria-label="Requisitos de evolução">'+resourceCards(f,viewed)+'</section>'+gainsHTML(m)+'<footer class="awakening-action"><button class="awakening-primary" data-awakening-evolve type="button" '+(canEvolve?'':'disabled')+'>'+realImage(resourceArt.upgrade,'',26)+actionText+'</button><div class="awakening-action-note">'+escape(note)+(state.message?' <button type="button" data-awakening-help="feedback">Ver aviso</button>':'')+'</div></footer>';
 }
 function panelHTML(m,state,writable){
  return '<section class="awakening-panel '+(state.pickerOpen?'is-picker-open':'')+'" data-awakening-panel aria-label="Despertar das Akuma no Mi"><header class="awakening-top"><h2>'+realImage(resourceArt.upgrade,'',26)+'Despertar</h2><div><button type="button" data-awakening-help="rules" aria-label="Ajuda sobre o despertar">?</button><button type="button" data-awakening-back>'+icon('arrow')+'<span>Voltar</span></button></div></header><div class="awakening-workspace"><aside class="awakening-collection"><div class="awakening-collection-heading"><h3>Suas frutas <span>'+m.owned.length+'</span></h3><button type="button" class="awakening-picker-toggle" data-awakening-picker aria-expanded="'+state.pickerOpen+'">'+(state.pickerOpen?'Fechar':'Trocar fruta')+'</button></div><div class="awakening-picker" data-awakening-picker-body '+(state.pickerOpen?'data-open':'')+'><p class="awakening-ready-count" role="status">'+(m.readyCount?m.readyCount+' '+(m.readyCount===1?'fruta disponível':'frutas disponíveis'):'Nenhuma fruta pronta')+'</p><label class="awakening-search"><span class="awakening-sr-only">Buscar fruta</span><input type="search" name="awakening-query" autocomplete="off" spellcheck="false" placeholder="Buscar fruta…" data-awakening-query value="'+escape(state.query)+'"></label><div class="awakening-ranks" aria-label="Filtrar por rank">'+['all','E','D','C','B','A','S'].map(rank=>'<button type="button" data-awakening-rank="'+rank+'" aria-pressed="'+(state.rank===rank)+'">'+(rank==='all'?'Todos':rank)+'</button>').join('')+'</div><div class="awakening-fruit-list" data-awakening-list>'+m.pageRows.map(f=>card(f,m.requirements.get(f.id),f.id===m.selected?.id)).join('')+(m.rows.length?'':'<p class="awakening-empty-list">Nenhuma fruta neste filtro.</p>')+'</div>'+pager('fruit',m.fruitPage,m.fruitPages,'Frutas')+'</div></aside><div class="awakening-detail" data-awakening-detail>'+detailHTML(m,state,writable)+'</div></div><p class="awakening-feedback awakening-sr-only" data-awakening-feedback data-kind="'+escape(state.messageKind||'status')+'" role="status" aria-live="polite" '+(state.message?'':'hidden')+'>'+escape(state.message)+'</p><dialog class="awakening-confirm" data-awakening-confirm aria-labelledby="awakening-confirm-title"><h3 id="awakening-confirm-title">Confirmar evolução</h3><div data-awakening-confirm-body></div><div class="awakening-confirm-actions"><button type="button" data-awakening-confirm-cancel>Cancelar</button><button type="button" class="awakening-primary" data-awakening-confirm-submit>Confirmar evolução</button></div></dialog><dialog class="awakening-help" data-awakening-help-dialog aria-labelledby="awakening-help-title">'+helpHTML(m,state)+'</dialog></section>';
 }
 let active=null;
 function unmount(){active?.dispose();active=null;}
 function mount(body,{getGame,defs=[],state=createState(),awaken,canAwaken=()=>true,onBack=()=>{}}){
  unmount();let alive=true,stamp='',pending=null,layoutDeferred=false;
  const writable=()=>typeof awaken==='function'&&canAwaken()!==false;
  const compactMedia=root.matchMedia?.('(max-width:760px), (max-height:620px)');
  const getModel=()=>model(getGame(),state,defs,{compact:!!compactMedia?.matches});
  const focusPage=key=>{
   const kind=key.split(':')[0],fallback=kind==='help'?'[data-awakening-help-close]':kind==='gain'?'[data-awakening-gain-tab][aria-pressed="true"]':'[data-awakening-query]';
   const next=body.querySelector('[data-awakening-page="'+key+'"]:not(:disabled)')||body.querySelector('[data-awakening-page^="'+kind+':"]:not(:disabled)')||body.querySelector(fallback);
   next?.focus({preventScroll:true});
  };
  const render=({keepFocus=false}={})=>{
   const previous=keepFocus&&body.contains(document.activeElement)?document.activeElement:null;
   const selector=previous?.matches('[data-awakening-query]')?'[data-awakening-query]':previous?.dataset.awakeningRank?'[data-awakening-rank="'+previous.dataset.awakeningRank+'"]':previous?.dataset.awakeningTier?'[data-awakening-tier="'+previous.dataset.awakeningTier+'"]':previous?.dataset.awakeningPage?'[data-awakening-page="'+previous.dataset.awakeningPage+'"]':previous?.dataset.awakeningGainTab?'[data-awakening-gain-tab="'+previous.dataset.awakeningGainTab+'"]':null;
   const cursor=previous?.matches('[data-awakening-query]')?previous.selectionStart:null;
   const helpOpen=body.querySelector('[data-awakening-help-dialog]')?.open;
   const m=getModel();state.selected=m.selected?.id??null;state.targetTier=m.targetTier;state.fruitPage=m.fruitPage;state.gainPage=m.gainPage;state.gainTab=m.gainTab;
   body.innerHTML=panelHTML(m,state,writable());stamp=signature(getGame(),defs)+'|'+writable();layoutDeferred=false;
   if(helpOpen)body.querySelector('[data-awakening-help-dialog]')?.showModal();
   if(previous?.dataset.awakeningPage)focusPage(previous.dataset.awakeningPage);
   else if(selector){const next=body.querySelector(selector);next?.focus({preventScroll:true});if(cursor!==null&&next?.type==='search'){try{next.setSelectionRange(cursor,cursor);}catch{}}}
   return m;
  };
  const feedback=(message,kind='error')=>{state.message=message;state.messageKind=kind;render({keepFocus:true});};
  const openConfirmation=()=>{
   const m=getModel();if(state.busy||!m.q?.ready||m.targetTier!==m.q.nextTier||!writable())return;
   pending={fruitId:m.selected.id,expectedTier:m.q.tier,targetTier:m.q.nextTier,cost:{...m.q.cost}};
   const dialog=body.querySelector('[data-awakening-confirm]');
   body.querySelector('[data-awakening-confirm-body]').innerHTML='<p>Evoluir <strong>'+escape(m.selected.name)+'</strong> para o <strong>Tier '+m.q.nextTier+'</strong>?</p><ul><li>'+number(m.q.cost.copies)+' cópias extras da mesma fruta</li><li>'+number(m.q.cost.berry)+' Berry</li><li>'+number(m.q.cost.essence)+' '+(m.q.cost.essence===1?'Essência':'Essências')+' do Despertar</li></ul><p>Sua fruta base será preservada.</p>';
   dialog.showModal();body.querySelector('[data-awakening-confirm-cancel]')?.focus();
  };
  const cancelConfirmation=()=>{if(state.busy)return;pending=null;body.querySelector('[data-awakening-confirm]')?.close();if(layoutDeferred)render();body.querySelector('[data-awakening-evolve]')?.focus({preventScroll:true});};
  const matchesIntent=(q,intent)=>q.ready&&q.tier===intent.expectedTier&&JSON.stringify(q.cost)===JSON.stringify(intent.cost);
  const confirm=async()=>{
   if(!pending||state.busy)return;
   const intent=pending,q=W().requirements(getGame(),intent.fruitId,defs),fruit=root.MareAkuma.byId(intent.fruitId);
   if(!writable()||!matchesIntent(q,intent)){
    pending=null;body.querySelector('[data-awakening-confirm]')?.close();render();feedback(missingMessages(fruit,q).join(' ')||'Os requisitos mudaram. Confira a etapa novamente.');return;
   }
   pending=null;state.busy=true;state.message='';state.messageKind='status';
   const submit=body.querySelector('[data-awakening-confirm-submit]');submit.disabled=true;submit.textContent='Evoluindo…';body.querySelector('[data-awakening-confirm-cancel]').disabled=true;
   try{
    const result=await awaken(intent.fruitId,intent.expectedTier);
    if(result===false||result?.ok===false){state.messageKind='error';const now=W().requirements(getGame(),intent.fruitId,defs);state.message=missingMessages(fruit,now).join(' ')||'Não foi possível evoluir. Confira seus recursos e tente novamente.';}
    else {state.messageKind='success';state.message=fruit.name+' · evolução confirmada.';}
   }catch(error){
    state.messageKind='error';const now=W().requirements(getGame(),intent.fruitId,defs);
    state.message=missingMessages(fruit,now).join(' ')||(now.reason==='fruit_awakening_unavailable'?'O despertar está indisponível no momento. Tente novamente em instantes.':'Não foi possível confirmar a evolução. Confira a etapa e tente novamente.');
   }finally{
    state.busy=false;state.targetTier=null;
    if(alive){body.querySelector('[data-awakening-confirm]')?.close();render();body.querySelector('[data-awakening-title]')?.focus({preventScroll:true});}
    else active?.refresh(true);
   }
  };
  const click=event=>{
   const button=event.target.closest('button');if(!button||!body.contains(button)||button.disabled)return;
   if(button.hasAttribute('data-awakening-back')){if(!state.busy)onBack();return;}
   if(button.hasAttribute('data-awakening-confirm-submit')){void confirm();return;}
   if(button.hasAttribute('data-awakening-confirm-cancel')){cancelConfirmation();return;}
   if(button.hasAttribute('data-awakening-help-close')){state.helpTopic=null;body.querySelector('[data-awakening-help-dialog]')?.close();return;}
   if(state.busy)return;
   if(button.dataset.awakeningHelp){state.helpTopic=button.dataset.awakeningHelp;state.helpPage=0;const dialog=body.querySelector('[data-awakening-help-dialog]');dialog.innerHTML=helpHTML(getModel(),state);if(!dialog.open)dialog.showModal();else body.querySelector('[data-awakening-help-close]')?.focus({preventScroll:true});return;}
   if(button.dataset.awakeningPage){const pageKey=button.dataset.awakeningPage,[kind,direction]=pageKey.split(':'),key=kind==='fruit'?'fruitPage':kind==='gain'?'gainPage':'helpPage';state[key]=Math.max(0,(state[key]||0)+(direction==='next'?1:-1));if(kind==='help'){body.querySelector('[data-awakening-help-dialog]').innerHTML=helpHTML(getModel(),state);focusPage(pageKey);}else render({keepFocus:true});return;}
   if(button.dataset.awakeningGainTab){state.gainTab=button.dataset.awakeningGainTab;state.gainPage=0;render({keepFocus:true});return;}
   if(button.hasAttribute('data-awakening-picker')){state.pickerOpen=!state.pickerOpen;render();body.querySelector(state.pickerOpen?'[data-awakening-query]':'[data-awakening-title]')?.focus({preventScroll:true});return;}
   if(button.dataset.awakeningFruit){state.selected=button.dataset.awakeningFruit;state.targetTier=null;state.pickerOpen=false;state.gainTab='skills';state.gainPage=0;state.message='';render();body.querySelector('[data-awakening-title]')?.focus({preventScroll:true});return;}
   if(button.dataset.awakeningRank){state.rank=button.dataset.awakeningRank;state.targetTier=null;state.fruitPage=0;state.gainPage=0;render({keepFocus:true});return;}
   if(button.dataset.awakeningTier){state.targetTier=Number(button.dataset.awakeningTier);render({keepFocus:true});return;}
   if(button.hasAttribute('data-awakening-evolve'))openConfirmation();
  };
  const input=event=>{if(event.target.matches('[data-awakening-query]')){state.query=event.target.value;state.targetTier=null;state.fruitPage=0;state.gainPage=0;render({keepFocus:true});}};
  const cancel=event=>{if(event.target.matches('[data-awakening-help-dialog]')){state.helpTopic=null;return;}if(!event.target.matches('[data-awakening-confirm]'))return;event.preventDefault();if(!state.busy)cancelConfirmation();};
  const resize=()=>{if(state.busy||pending){layoutDeferred=true;return;}render({keepFocus:true});};
  const imageError=event=>{if(event.target.matches?.('.awakening-fruit-art')){event.target.hidden=true;const note=document.createElement('span');note.className='awakening-art-missing';note.textContent='Arte indisponível';event.target.after(note);}};
  body.addEventListener('click',click);body.addEventListener('input',input);body.addEventListener('cancel',cancel,true);body.addEventListener('error',imageError,true);
  compactMedia?.addEventListener('change',resize);
  active={refresh(force=false){
   const next=signature(getGame(),defs)+'|'+writable();if(!force&&next===stamp)return;
   // Idle income may refresh the snapshot while a confirmation is being read.
   // Keep that valid intent intact; the submit path still validates it again.
   if(state.busy){stamp=next;return;}
   if(pending){
    const q=W().requirements(getGame(),pending.fruitId,defs);
    if(writable()&&matchesIntent(q,pending)){stamp=next;return;}
    const fruit=root.MareAkuma.byId(pending.fruitId);pending=null;
    body.querySelector('[data-awakening-confirm]')?.close();render({keepFocus:true});
    feedback(missingMessages(fruit,q).join(' ')||'Os requisitos mudaram. Confira a etapa novamente.');return;
   }
   render({keepFocus:true});
  },dispose(){alive=false;body.querySelector('[data-awakening-confirm]')?.close();body.querySelector('[data-awakening-help-dialog]')?.close();body.removeEventListener('click',click);body.removeEventListener('input',input);body.removeEventListener('cancel',cancel,true);body.removeEventListener('error',imageError,true);compactMedia?.removeEventListener('change',resize);}};
  render();
 }
 const api={createState,signature,model,missingMessages,formatted,mount,refresh:()=>active?.refresh(),unmount};
 root.MareAwakeningUI=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
