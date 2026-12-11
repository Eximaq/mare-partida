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
 const createState=()=>({selected:null,rank:'all',query:'',targetTier:null,pickerOpen:false,busy:false,message:'',messageKind:'status'});
 function signature(game,defs=[]){
  const relevant=(game?.inventory||[]).filter(i=>defs[i.def]?.type==='akuma_no_mi'||defs[i.def]?.id===W().essenceId);
  return JSON.stringify([game?.fruitAwakeningBerry,game?.gold?.toString(),game?.fruitAwakening,game?.onlineFruits,game?.reservedItemIds,relevant,game?.equipment?.akuma_no_mi]);
 }
 function model(game,state,defs=[]){
  const requirements=new Map(root.MareAkuma.catalog.map(f=>[f.id,W().requirements(game,f.id,defs)]));
  const owned=root.MareAkuma.catalog.filter(f=>requirements.get(f.id).owned);
  const readyCount=owned.filter(f=>requirements.get(f.id).ready).length;
  const rows=owned.filter(f=>(state.rank==='all'||f.rank===state.rank)&&fold(f.name).includes(fold(state.query)));
  rows.sort((a,b)=>Number(requirements.get(b.id).ready)-Number(requirements.get(a.id).ready)||root.MareAkuma.ranks.indexOf(b.rank)-root.MareAkuma.ranks.indexOf(a.rank));
  const selected=rows.find(f=>f.id===state.selected)||rows[0]||null;
  const q=selected?requirements.get(selected.id):null;
  const targetTier=q?Math.max(q.nextTier??q.tier,Math.min(5,state.targetTier??q.nextTier??q.tier)):1;
  return {owned,rows,requirements,readyCount,selected,q,targetTier};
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
 function comparisonTable(rows,current,target){
  let group='';
  return '<table class="awakening-comparison"><thead><tr><th scope="col">Habilidade / atributo</th><th scope="col">Atual<br>Tier '+current+'</th><th scope="col">'+(target===current?'Atual':'Prévia')+'<br>Tier '+target+'</th></tr></thead><tbody>'+rows.map(row=>{
   const section=row.group!==group?'<tr class="awakening-group"><th scope="rowgroup" colspan="3">'+escape(group=row.group)+'</th></tr>':'';
   const parts=row.label.split(' · '),label=parts.shift(),detail=parts.join(' · '),changed=row.to!==row.from;
   return section+'<tr><th scope="row"><span>'+escape(label)+'</span>'+(detail?'<small>'+escape(detail)+'</small>':'')+'</th><td>'+formatted(row.from,row)+'</td><td class="'+(changed?'is-improved':'')+'">'+formatted(row.to,row)+'</td></tr>';
  }).join('')+'</tbody></table>';
 }
 function resourceCards(f,q){
  const descriptors=[['copies','Cópias extras','copies'],['berry','Berry','berry'],['essence','Essência do Despertar','essence']];
  const messages=missingMessages(f,q);
  return '<div class="awakening-resources">'+descriptors.map(([key,label,symbol])=>{
   const missing=q.missing[key],message=key==='copies'&&missing?missingMessages(f,{missing:{copies:missing}})[0]:key==='berry'&&missing?'Faltam '+number(missing)+' Berry.':key==='essence'&&missing?missingMessages(f,{missing:{essence:missing}})[0]:'Suficiente';
   return '<div class="awakening-resource resource-'+key+(missing?' is-missing':'')+'"><div class="awakening-resource-title">'+icon(symbol)+'<strong>'+label+'</strong><b>'+number(q.cost[key])+'</b></div><span>Você tem '+number(q.available[key])+'</span><small class="awakening-resource-state">'+icon(missing?'info':'check')+escape(message)+'</small></div>';
  }).join('')+'</div>'+(messages.length?'<div class="awakening-missing awakening-sr-only" data-awakening-missing role="status" aria-live="polite"><h4>'+icon('info')+'Faltam requisitos para evoluir</h4><ul>'+messages.map(s=>'<li>'+escape(s)+'</li>').join('')+'</ul></div>':'');
 }
 function dropDetails(){
  const drops=W().essenceDrops||[];
  return '<details class="awakening-drop"><summary>'+icon('essence')+'Poneglyph · '+number((W().dropChance??.05)*100)+'% de chance</summary><p>Uma chance por vitória elegível e por participante. A essência não é garantida.</p>'+(drops.length?'<table><thead><tr><th>Guardião</th><th>Quando houver drop</th></tr></thead><tbody>'+drops.map(d=>'<tr><th scope="row">'+escape(d.guardian)+'</th><td>'+number(d.quantity)+'</td></tr>').join('')+'</tbody></table>':'')+'</details>';
 }
 function detailHTML(m,state,writable){
  const f=m.selected,q=m.q;
  if(!f)return '<div class="awakening-empty"><h3>Nenhuma fruta encontrada</h3><p>'+(m.owned.length?'Altere a busca ou o filtro de rank.':'Obtenha uma Akuma no Mi para consultar sua evolução.')+'</p></div>';
  const header='<header class="awakening-detail-heading" style="--awakening-rank:'+rarity(f).color+'">'+art(f)+'<div><small>Rank '+f.rank+' · '+escape(families[root.MareAkuma.familyFor(f)])+'</small><h3 tabindex="-1" data-awakening-title>'+escape(f.name)+'</h3></div>'+(supported(f)?'<span class="awakening-current-tier">Seu progresso<strong>Tier '+q.tier+' / 5</strong></span>':'')+'</header>';
  if(!supported(f))return header+'<section class="awakening-standby">'+icon('awaken')+'<h4>Em breve</h4><p>Em breve: despertar das Akuma no Mi de Rank A e S.</p></section>';
  const target=m.targetTier,rows=W().comparison(f.id,q.tier,target),changed=rows.filter(r=>r.scale!=='fixed'),fixed=rows.filter(r=>r.scale==='fixed');
  const tierTrack='<section class="awakening-progression"><h4>Evolução permanente <small>Tier 1 a 5</small></h4><div class="awakening-tiers">'+Array.from({length:5},(_,i)=>{const tier=i+1,old=tier<q.tier;return '<button type="button" data-awakening-tier="'+tier+'" aria-pressed="'+(target===tier)+'" '+(tier<=q.tier?'disabled ':'')+'class="'+(tier===q.tier?'is-current ':'')+(tier===q.nextTier?'is-next':'')+'"><strong>Tier '+tier+'</strong><span>'+(tier===q.tier?'Atual':tier===q.nextTier?'Próximo':old?'Concluído':'Prévia')+'</span></button>';}).join('')+'</div></section>';
  const table='<section class="awakening-comparison-section" data-awakening-comparison><h4>Tier '+q.tier+' <span aria-hidden="true">→</span> Tier '+target+'</h4>'+comparisonTable(changed,q.tier,target)+(fixed.length?'<details class="awakening-fixed"><summary>Parâmetros sem alteração ('+fixed.length+')</summary>'+comparisonTable(fixed,q.tier,target)+'</details>':'')+'<p class="awakening-small">Bônus próprios da fruta. O dano final varia com seus atributos e o alvo.</p></section>';
  if(q.tier>=5)return header+tierTrack+'<div class="awakening-maximum">'+icon('check')+'Tier máximo atingido</div>'+table;
  const viewed=viewedRequirements(m),isNext=target===q.nextTier,unavailable=q.reason==='fruit_awakening_unavailable'||!writable;
  const canEvolve=q.ready&&isNext&&writable&&!state.busy;
  const actionText=state.busy?'Evoluindo…':!isNext?'Prévia do Tier '+target:unavailable?'Despertar indisponível':!q.ready?'Recursos insuficientes':'Evoluir para Tier '+q.nextTier;
  const note=!isNext?'Evolua primeiro para o Tier '+q.nextTier+'.':unavailable?'O despertar está indisponível no momento. Tente novamente em instantes.':q.ready?'100% de sucesso na evolução':'Reúna os recursos indicados acima para continuar.';
  const sidebar='<aside class="awakening-cost"><h4>Para evoluir</h4><p class="awakening-step-label">Tier '+(isNext?q.tier:target-1)+' → Tier '+target+'</p>'+resourceCards(f,viewed)+'<button class="awakening-primary" data-awakening-evolve type="button" '+(canEvolve?'':'disabled')+'>'+icon('awaken')+actionText+'</button><p class="awakening-action-note">'+escape(note)+'</p><p class="awakening-small">Sua fruta base é preservada. Só entram cópias extras livres na mochila.</p>'+dropDetails()+'</aside>';
  return header+tierTrack+'<div class="awakening-detail-grid">'+sidebar+table+'</div>';
 }
 function panelHTML(m,state,writable){
  return '<section class="awakening-panel" data-awakening-panel aria-label="Despertar das Akuma no Mi"><header class="awakening-top"><div><h2>Despertar</h2><p>Evolua suas habilidades e passivas até o Tier 5.</p></div><button type="button" data-awakening-back>'+icon('arrow')+'Voltar à coleção</button></header><div class="awakening-workspace"><aside class="awakening-collection"><div class="awakening-collection-heading"><h3>Suas frutas <span>'+m.owned.length+'</span></h3><button type="button" class="awakening-picker-toggle" data-awakening-picker aria-expanded="'+state.pickerOpen+'">Trocar fruta</button></div><div class="awakening-picker" data-awakening-picker-body '+(state.pickerOpen?'data-open':'')+'><p class="awakening-ready-count" role="status">'+(m.readyCount?m.readyCount+' '+(m.readyCount===1?'fruta disponível':'frutas disponíveis')+' para despertar.':'Nenhuma fruta pronta para despertar.')+'</p><label class="awakening-search"><span class="awakening-sr-only">Buscar fruta</span><input type="search" name="awakening-query" autocomplete="off" spellcheck="false" placeholder="Buscar fruta…" data-awakening-query value="'+escape(state.query)+'"></label><div class="awakening-ranks" aria-label="Filtrar por rank">'+['all','E','D','C','B','A','S'].map(rank=>'<button type="button" data-awakening-rank="'+rank+'" aria-pressed="'+(state.rank===rank)+'">'+(rank==='all'?'Todos':rank)+'</button>').join('')+'</div><div class="awakening-fruit-list" data-awakening-list>'+m.rows.map(f=>card(f,m.requirements.get(f.id),f.id===m.selected?.id)).join('')+(m.rows.length?'':'<p class="awakening-empty-list">Nenhuma fruta neste filtro.</p>')+'</div></div></aside><div class="awakening-detail" data-awakening-detail>'+detailHTML(m,state,writable)+'</div></div><p class="awakening-feedback" data-awakening-feedback data-kind="'+escape(state.messageKind||'status')+'" role="status" aria-live="polite" '+(state.message?'':'hidden')+'>'+escape(state.message)+'</p><dialog class="awakening-confirm" data-awakening-confirm aria-labelledby="awakening-confirm-title"><h3 id="awakening-confirm-title">Confirmar evolução</h3><div data-awakening-confirm-body></div><div class="awakening-confirm-actions"><button type="button" data-awakening-confirm-cancel>Cancelar</button><button type="button" class="awakening-primary" data-awakening-confirm-submit>Confirmar evolução</button></div></dialog></section>';
 }
 let active=null;
 function unmount(){active?.dispose();active=null;}
 function mount(body,{getGame,defs=[],state=createState(),awaken,canAwaken=()=>true,onBack=()=>{}}){
  unmount();let alive=true,stamp='',pending=null;
  const writable=()=>typeof awaken==='function'&&canAwaken()!==false;
  const getModel=()=>model(getGame(),state,defs);
  const render=({keepFocus=false}={})=>{
   const previous=keepFocus&&body.contains(document.activeElement)?document.activeElement:null;
   const selector=previous?.matches('[data-awakening-query]')?'[data-awakening-query]':previous?.dataset.awakeningRank?'[data-awakening-rank="'+previous.dataset.awakeningRank+'"]':previous?.dataset.awakeningTier?'[data-awakening-tier="'+previous.dataset.awakeningTier+'"]':null;
   const cursor=previous?.matches('[data-awakening-query]')?previous.selectionStart:null;
   const m=getModel();state.selected=m.selected?.id??null;state.targetTier=m.targetTier;
   body.innerHTML=panelHTML(m,state,writable());stamp=signature(getGame(),defs)+'|'+writable();
   if(selector){const next=body.querySelector(selector);next?.focus({preventScroll:true});if(cursor!==null&&next?.type==='search'){try{next.setSelectionRange(cursor,cursor);}catch{}}}
   return m;
  };
  const feedback=(message,kind='error')=>{state.message=message;state.messageKind=kind;const note=body.querySelector('[data-awakening-feedback]');if(note){note.textContent=message;note.dataset.kind=kind;note.hidden=!message;}};
  const openConfirmation=()=>{
   const m=getModel();if(state.busy||!m.q?.ready||m.targetTier!==m.q.nextTier||!writable())return;
   pending={fruitId:m.selected.id,expectedTier:m.q.tier,targetTier:m.q.nextTier,cost:{...m.q.cost}};
   const dialog=body.querySelector('[data-awakening-confirm]');
   body.querySelector('[data-awakening-confirm-body]').innerHTML='<p>Evoluir <strong>'+escape(m.selected.name)+'</strong> para o <strong>Tier '+m.q.nextTier+'</strong>?</p><ul><li>'+number(m.q.cost.copies)+' cópias extras da mesma fruta</li><li>'+number(m.q.cost.berry)+' Berry</li><li>'+number(m.q.cost.essence)+' '+(m.q.cost.essence===1?'Essência':'Essências')+' do Despertar</li></ul><p>Sua fruta base será preservada.</p>';
   dialog.showModal();body.querySelector('[data-awakening-confirm-cancel]')?.focus();
  };
  const cancelConfirmation=()=>{if(state.busy)return;pending=null;body.querySelector('[data-awakening-confirm]')?.close();body.querySelector('[data-awakening-evolve]')?.focus({preventScroll:true});};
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
   if(state.busy)return;
   if(button.hasAttribute('data-awakening-picker')){state.pickerOpen=!state.pickerOpen;render();return;}
   if(button.dataset.awakeningFruit){state.selected=button.dataset.awakeningFruit;state.targetTier=null;state.pickerOpen=false;state.message='';render();if(root.matchMedia?.('(max-width:760px)').matches)body.querySelector('[data-awakening-detail]')?.scrollIntoView({block:'start'});return;}
   if(button.dataset.awakeningRank){state.rank=button.dataset.awakeningRank;state.targetTier=null;render({keepFocus:true});return;}
   if(button.dataset.awakeningTier){state.targetTier=Number(button.dataset.awakeningTier);render({keepFocus:true});return;}
   if(button.hasAttribute('data-awakening-evolve'))openConfirmation();
  };
  const input=event=>{if(event.target.matches('[data-awakening-query]')){state.query=event.target.value;state.targetTier=null;render({keepFocus:true});}};
  const cancel=event=>{if(!event.target.matches('[data-awakening-confirm]'))return;if(state.busy){event.preventDefault();return;}pending=null;};
  const imageError=event=>{if(event.target.matches?.('.awakening-fruit-art')){event.target.hidden=true;const note=document.createElement('span');note.className='awakening-art-missing';note.textContent='Arte indisponível';event.target.after(note);}};
  body.addEventListener('click',click);body.addEventListener('input',input);body.addEventListener('cancel',cancel,true);body.addEventListener('error',imageError,true);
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
  },dispose(){alive=false;body.querySelector('[data-awakening-confirm]')?.close();body.removeEventListener('click',click);body.removeEventListener('input',input);body.removeEventListener('cancel',cancel,true);body.removeEventListener('error',imageError,true);}};
  render();
 }
 const api={createState,signature,model,missingMessages,formatted,mount,refresh:()=>active?.refresh(),unmount};
 root.MareAwakeningUI=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
