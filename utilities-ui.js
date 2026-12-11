(function(root){
  'use strict';
  const pageSize=24;
  const E=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const quantity=item=>Math.max(1,Number(item.quantity??item.qty)||1);
  const rarityNames={common:'Comum',uncommon:'Incomum',rare:'Raro',epic:'Épico',legendary:'Lendário',supreme:'Supremo'};
  function renderHub(body,{game,inventoryCapacity=250,warehouseCapacity=300,potionIcon,onOpen}){
    body.innerHTML=`<div class="utilities-shell">
      <div class="utilities-services" role="group" aria-label="Serviços disponíveis">
        <button type="button" class="utilities-service" data-utility-open="forge">
          <span class="utilities-service-art"><img class="utilities-strip" src="assets/ui/nav-menu/forge.webp" width="52" height="52" alt="" draggable="false"></span>
          <span class="utilities-service-copy"><strong>Forja das Correntes</strong><span>Aprimore, repare e personalize equipamentos.</span><small>Shimotsuki Kozaburo</small></span>
        </button>
        <button type="button" class="utilities-service" data-utility-open="shop">
          <span class="utilities-service-art"><img src="${E(potionIcon)}" width="52" height="52" alt="" draggable="false"></span>
          <span class="utilities-service-copy"><strong>Loja de Poções</strong><span>Reponha suas poções de vida e energia.</span><small>Donquixote</small></span>
        </button>
        <button type="button" class="utilities-service" data-utility-open="warehouse">
          <span class="utilities-service-art"><img src="assets/ui/icon-refresh-20261205/facility-warehouse.webp" width="52" height="52" alt="" draggable="false"></span>
          <span class="utilities-service-copy"><strong>Armazém</strong><span>Guarde e retire seus itens.</span><small>${(game.warehouse||[]).length} / ${warehouseCapacity} espaços ocupados</small></span>
        </button>
      </div>
      <p class="utilities-inventory-note">Inventário <strong>${game.inventory.length} / ${inventoryCapacity}</strong></p>
    </div>`;
    for(const button of body.querySelectorAll('[data-utility-open]'))button.onclick=()=>onOpen(button.dataset.utilityOpen);
  }
  function createState(){
    return {inventory:{search:'',page:0,selected:[]},warehouse:{search:'',page:0,selected:null}};
  }
  function renderWarehouse(body,context){
    const {game,ui,icon,name,rarity,defs,inventoryCapacity=250,warehouseCapacity=300,busy=false,available=true,canTransfer=true,transferNotice='Aguarde a sincronização para movimentar seus itens.',onTransfer}=context;
    const active=body.contains(document.activeElement)?document.activeElement:null;
    const focus=active?.dataset.warehouseSearch?{search:active.dataset.warehouseSearch,start:active.selectionStart,end:active.selectionEnd}:
      active?.dataset.warehouseItem?{item:active.dataset.warehouseItem,side:active.dataset.warehouseSide}:
      active?.hasAttribute('data-warehouse-help')?{help:true}:null;
    const helpOpen=body.querySelector('.warehouse-help')?.open;
    const scrollTop=body.scrollTop;
    const lists={inventory:game.inventory,warehouse:game.warehouse||[]};
    const normalize=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
    const pane=side=>{
      const state=ui[side],items=lists[side],capacity=side==='inventory'?inventoryCapacity:warehouseCapacity;
      const multiple=side==='inventory',direction=multiple?'deposit':'withdraw';
      const destination=side==='inventory'?lists.warehouse:lists.inventory,destinationCapacity=side==='inventory'?warehouseCapacity:inventoryCapacity;
      const filtered=items.filter(item=>normalize(name(item)).includes(normalize(state.search)));
      const pages=Math.max(1,Math.ceil(filtered.length/pageSize));
      state.page=Math.min(Math.max(0,state.page),pages-1);
      if(multiple)state.selected=[...new Set(Array.isArray(state.selected)?state.selected:[])].filter(id=>items.some(item=>item.id===id));
      else if(!items.some(item=>item.id===state.selected))state.selected=null;
      const selectedIds=multiple?state.selected:state.selected?[state.selected]:[],count=selectedIds.length;
      const verb=multiple?(count?'Guardar '+count+' '+(count===1?'item':'itens'):'Guardar selecionados'):'Retirar';
      const shown=filtered.slice(state.page*pageSize,(state.page+1)*pageSize),selected=count===1?items.find(item=>item.id===selectedIds[0]):null;
      const free=Math.max(0,destinationCapacity-destination.length);
      const incoming=items.filter(item=>selectedIds.includes(item.id));
      const projected=defs&&root.MareInventoryBatch?root.MareInventoryBatch.compact([...incoming,...destination],defs,new Set(game.reservedItemIds||[])).length:destination.length+count;
      const tooMany=count>0&&projected>destinationCapacity,full=free===0&&tooMany;
      const pageSelected=shown.length>0&&shown.every(item=>selectedIds.includes(item.id));
      const selectionScope=pages>1?'página':state.search?'resultados':'todos';
      const cells=shown.map(item=>{
        const quality=rarity(item),safeQuality=Object.hasOwn(rarityNames,quality)?quality:'common';
        const label=name(item)+(quantity(item)>1?' · '+quantity(item)+' unidades':'')+(item.locked?' · Bloqueado':'');
        const chosen=selectedIds.includes(item.id);
        return `<button type="button" class="warehouse-item rarity-${safeQuality}" data-warehouse-item="${E(item.id)}" data-warehouse-side="${side}" aria-pressed="${chosen}" aria-label="${E(label)}" title="${E(label)}" ${busy?'disabled':''}>${icon(item.def,name(item))}${item.plus?`<span class="warehouse-refine">+${item.plus}</span>`:''}${quantity(item)>1?`<span class="warehouse-quantity">×${quantity(item)}</span>`:''}${item.locked?'<span class="warehouse-lock" aria-hidden="true">●</span>':''}${multiple&&chosen?'<span class="warehouse-check" aria-hidden="true">✓</span>':''}</button>`;
      }).join('');
      const quality=selected?rarityNames[rarity(selected)]||'Item':'';
      return `<section class="warehouse-pane" data-warehouse-pane="${side}" aria-labelledby="warehouse-${side}-title">
        <header class="warehouse-pane-heading"><h3 id="warehouse-${side}-title">${side==='inventory'?'Inventário':'Armazém'}</h3><span class="warehouse-capacity${items.length>=capacity?' is-full':''}"><b>${items.length}</b> / ${capacity}</span></header>
        <label class="warehouse-search"><span class="sr-only">Buscar no ${side==='inventory'?'inventário':'armazém'}</span><input type="search" name="warehouse-${side}-search" data-warehouse-search="${side}" placeholder="Buscar item…" value="${E(state.search)}" autocomplete="off" maxlength="100"></label>
        ${multiple?`<div class="warehouse-select-tools"><button type="button" data-warehouse-select-page="${side}" ${!shown.length||busy?'disabled':''}>${pageSelected?'Desmarcar':'Selecionar'} ${selectionScope}</button><button type="button" data-warehouse-clear="${side}" ${!count||busy?'disabled':''}>Limpar seleção</button></div>`:''}
        <div class="warehouse-grid">${cells}</div>
        ${pages>1||!filtered.length||state.search?`<div class="warehouse-pagination"><span>${filtered.length?filtered.length+' '+(filtered.length===1?'item':'itens'):state.search?'Nenhum item encontrado':side==='inventory'?'Nenhum item na mochila':'Seu armazém está vazio'}</span>${pages>1?`<div><button type="button" data-warehouse-page="${side}" data-step="-1" aria-label="Página anterior do ${side==='inventory'?'inventário':'armazém'}" ${state.page===0?'disabled':''}>‹</button><span>${state.page+1} / ${pages}</span><button type="button" data-warehouse-page="${side}" data-step="1" aria-label="Próxima página do ${side==='inventory'?'inventário':'armazém'}" ${state.page===pages-1?'disabled':''}>›</button></div>`:''}</div>`:''}
        <div class="warehouse-selection"><div class="warehouse-selection-copy" aria-live="polite"><strong>${count>1?count+' itens selecionados':selected?E(name(selected)):multiple?'Selecione os itens':'Selecione um item'}</strong><span>${count>1?'A seleção é mantida ao buscar ou trocar de página.':selected?E([quality,quantity(selected)>1?quantity(selected)+' unidades':null,selected.locked?'Bloqueado':null,selected.binding==='character'?'Vinculado ao personagem':null].filter(Boolean).join(' · ')):multiple?'Clique nos itens que deseja guardar.':'Escolha o que deseja levar na mochila.'}</span></div><button type="button" class="dialog-button warehouse-transfer" data-warehouse-action="${direction}" ${!count||busy||!available||!canTransfer||full||tooMany?'disabled':''}>${busy?'Aguarde…':verb}</button></div>
        ${full?`<p class="warehouse-full" role="status">${multiple?'Armazém cheio. Retire um item para liberar espaço.':'Inventário cheio. Guarde um item para liberar espaço.'}</p>`:tooMany?`<p class="warehouse-full" role="status">${count} itens selecionados, mas há ${free} ${free===1?'espaço disponível':'espaços disponíveis'} no armazém. Reduza a seleção.</p>`:''}
      </section>`;
    };
    body.innerHTML=`<div class="warehouse-shell" aria-busy="${busy}"><div class="warehouse-topline"><p class="utilities-intro">Guarde vários itens de uma vez.</p><details class="warehouse-help" ${helpOpen?'open':''}><summary data-warehouse-help>Como funciona</summary><div class="warehouse-help-content"><p class="utilities-intro">Selecione vários itens para guardar de uma vez. Itens empilhados são movidos juntos.</p><p class="warehouse-note">Os itens guardados mantêm seus aprimoramentos, pérolas e bloqueios. Para usar ou equipar, retire para o inventário.</p></div></details></div>${!available?'<p class="warehouse-notice" role="status">Armazém temporariamente indisponível. Tente novamente em instantes.</p>':!canTransfer&&!busy?'<p class="warehouse-notice" role="status">'+E(transferNotice)+'</p>':''}<div class="warehouse-columns">${pane('inventory')}${pane('warehouse')}</div></div>`;
    for(const button of body.querySelectorAll('[data-warehouse-item]'))button.onclick=()=>{
      if(busy)return;
      const side=button.dataset.warehouseSide,id=button.dataset.warehouseItem,state=ui[side];
      state.selected=side==='inventory'?(state.selected.includes(id)?state.selected.filter(value=>value!==id):[...state.selected,id]):state.selected===id?null:id;
      renderWarehouse(body,context);
    };
    for(const button of body.querySelectorAll('[data-warehouse-select-page]'))button.onclick=()=>{
      if(busy)return;
      const side=button.dataset.warehouseSelectPage,state=ui[side];
      const shown=lists[side].filter(item=>normalize(name(item)).includes(normalize(state.search))).slice(state.page*pageSize,(state.page+1)*pageSize).map(item=>item.id);
      state.selected=shown.every(id=>state.selected.includes(id))?state.selected.filter(id=>!shown.includes(id)):[...new Set([...state.selected,...shown])];
      renderWarehouse(body,context);body.querySelector(`[data-warehouse-select-page="${side}"]`)?.focus({preventScroll:true});
    };
    for(const button of body.querySelectorAll('[data-warehouse-clear]'))button.onclick=()=>{
      if(busy)return;
      const side=button.dataset.warehouseClear;ui[side].selected=[];renderWarehouse(body,context);
      body.querySelector(`[data-warehouse-select-page="${side}"]`)?.focus({preventScroll:true});
    };
    for(const input of body.querySelectorAll('[data-warehouse-search]'))input.oninput=()=>{
      Object.assign(ui[input.dataset.warehouseSearch],{search:input.value,page:0});renderWarehouse(body,context);
    };
    for(const button of body.querySelectorAll('[data-warehouse-page]'))button.onclick=()=>{
      ui[button.dataset.warehousePage].page+=Number(button.dataset.step);renderWarehouse(body,context);
      body.querySelector(`[data-warehouse-search="${button.dataset.warehousePage}"]`)?.focus({preventScroll:true});
    };
    for(const button of body.querySelectorAll('[data-warehouse-action]'))button.onclick=()=>{
      if(button.disabled)return;
      const direction=button.dataset.warehouseAction,side=direction==='deposit'?'inventory':'warehouse',selection=ui[side].selected;
      if(!selection||Array.isArray(selection)&&!selection.length)return;
      button.disabled=true;
      void onTransfer(direction,Array.isArray(selection)?[...selection]:selection);
    };
    if(focus?.search){const input=body.querySelector(`[data-warehouse-search="${focus.search}"]`);input?.focus({preventScroll:true});if(input&&focus.start!==null)input.setSelectionRange(focus.start,focus.end);}
    else if(focus?.item){for(const button of body.querySelectorAll('[data-warehouse-item]'))if(button.dataset.warehouseItem===focus.item&&button.dataset.warehouseSide===focus.side){button.focus({preventScroll:true});break;}}
    else if(focus?.help)body.querySelector('[data-warehouse-help]')?.focus({preventScroll:true});
    body.scrollTop=scrollTop;
  }
  const api={renderHub,createState,renderWarehouse};
  root.MareUtilitiesUI=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
