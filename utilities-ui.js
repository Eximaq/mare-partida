(function(root){
  'use strict';
  const pageSize=24;
  const E=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const quantity=item=>Math.max(1,Number(item.quantity??item.qty)||1);
  const rarityNames={common:'Comum',uncommon:'Incomum',rare:'Raro',epic:'Épico',legendary:'Lendário',supreme:'Supremo'};
  function renderHub(body,{game,inventoryCapacity=250,warehouseCapacity=300,potionIcon,onOpen}){
    body.innerHTML=`<div class="utilities-shell">
      <p class="utilities-intro">Prepare seus equipamentos, reponha as poções e organize seus itens.</p>
      <div class="utilities-services">
        <button type="button" class="utilities-service" data-utility-open="forge">
          <span class="utilities-service-art"><img class="utilities-strip" src="assets/ui/nav-menu/forge.png" alt="" draggable="false"></span>
          <span class="utilities-service-copy"><strong>Forja das Correntes</strong><span>Aprimore, repare e personalize seus equipamentos.</span><small>Shimotsuki Kozaburo</small></span>
          <span class="utilities-service-action" aria-hidden="true">Abrir Forja</span>
        </button>
        <button type="button" class="utilities-service" data-utility-open="shop">
          <span class="utilities-service-art"><img src="${E(potionIcon)}" alt="" draggable="false"></span>
          <span class="utilities-service-copy"><strong>Loja de Poções</strong><span>Poções de vida e energia para continuar sua jornada.</span><small>Donquixote</small></span>
          <span class="utilities-service-action" aria-hidden="true">Abrir loja</span>
        </button>
        <button type="button" class="utilities-service" data-utility-open="warehouse">
          <span class="utilities-service-art"><img src="assets/ui/icon-refresh-20261205/facility-warehouse.png" alt="" draggable="false"></span>
          <span class="utilities-service-copy"><strong>Armazém</strong><span>Guarde seus itens e retire quando precisar.</span><small>${(game.warehouse||[]).length} / ${warehouseCapacity} espaços ocupados</small></span>
          <span class="utilities-service-action" aria-hidden="true">Abrir armazém</span>
        </button>
      </div>
      <p class="utilities-inventory-note">Inventário <strong>${game.inventory.length} / ${inventoryCapacity}</strong><span>Armazém <strong>${(game.warehouse||[]).length} / ${warehouseCapacity}</strong></span></p>
    </div>`;
    for(const button of body.querySelectorAll('[data-utility-open]'))button.onclick=()=>onOpen(button.dataset.utilityOpen);
  }
  function createState(){
    return {inventory:{search:'',page:0,selected:null},warehouse:{search:'',page:0,selected:null}};
  }
  function renderWarehouse(body,context){
    const {game,ui,icon,name,rarity,inventoryCapacity=250,warehouseCapacity=300,busy=false,available=true,canTransfer=true,transferNotice='Aguarde a sincronização para movimentar seus itens.',onTransfer}=context;
    const active=body.contains(document.activeElement)?document.activeElement:null;
    const focus=active?.dataset.warehouseSearch?{search:active.dataset.warehouseSearch,start:active.selectionStart,end:active.selectionEnd}:
      active?.dataset.warehouseItem?{item:active.dataset.warehouseItem,side:active.dataset.warehouseSide}:null;
    const scrollTop=body.scrollTop;
    const lists={inventory:game.inventory,warehouse:game.warehouse||[]};
    const normalize=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
    const pane=side=>{
      const state=ui[side],items=lists[side],capacity=side==='inventory'?inventoryCapacity:warehouseCapacity;
      const direction=side==='inventory'?'deposit':'withdraw',verb=side==='inventory'?'Guardar':'Retirar';
      const destination=side==='inventory'?lists.warehouse:lists.inventory,destinationCapacity=side==='inventory'?warehouseCapacity:inventoryCapacity;
      const filtered=items.filter(item=>normalize(name(item)).includes(normalize(state.search)));
      const pages=Math.max(1,Math.ceil(filtered.length/pageSize));
      state.page=Math.min(Math.max(0,state.page),pages-1);
      if(!filtered.some(item=>item.id===state.selected))state.selected=null;
      const shown=filtered.slice(state.page*pageSize,(state.page+1)*pageSize),selected=filtered.find(item=>item.id===state.selected);
      const full=destination.length>=destinationCapacity;
      const cells=shown.map(item=>{
        const quality=rarity(item),safeQuality=Object.hasOwn(rarityNames,quality)?quality:'common';
        const label=name(item)+(quantity(item)>1?' · '+quantity(item)+' unidades':'')+(item.locked?' · Bloqueado':'');
        return `<button type="button" class="warehouse-item rarity-${safeQuality}" data-warehouse-item="${E(item.id)}" data-warehouse-side="${side}" aria-pressed="${item.id===state.selected}" aria-label="${E(label)}" title="${E(label)}">${icon(item.def,name(item))}${item.plus?`<span class="warehouse-refine">+${item.plus}</span>`:''}${quantity(item)>1?`<span class="warehouse-quantity">×${quantity(item)}</span>`:''}${item.locked?'<span class="warehouse-lock" aria-hidden="true">●</span>':''}</button>`;
      }).join('')+Array.from({length:pageSize-shown.length},()=>'<span class="warehouse-item warehouse-empty" aria-hidden="true"></span>').join('');
      const quality=selected?rarityNames[rarity(selected)]||'Item':'';
      return `<section class="warehouse-pane" data-warehouse-pane="${side}" aria-labelledby="warehouse-${side}-title">
        <header class="warehouse-pane-heading"><h3 id="warehouse-${side}-title">${side==='inventory'?'Inventário':'Armazém'}</h3><span class="warehouse-capacity${items.length>=capacity?' is-full':''}"><b>${items.length}</b> / ${capacity}</span></header>
        <label class="warehouse-search"><span class="sr-only">Buscar no ${side==='inventory'?'inventário':'armazém'}</span><input type="search" data-warehouse-search="${side}" placeholder="Buscar item…" value="${E(state.search)}" autocomplete="off" maxlength="100"></label>
        <div class="warehouse-grid">${cells}</div>
        <div class="warehouse-pagination"><span>${filtered.length?filtered.length+' '+(filtered.length===1?'item':'itens'):state.search?'Nenhum item encontrado':side==='inventory'?'Nenhum item na mochila':'Seu armazém está vazio'}</span><div><button type="button" data-warehouse-page="${side}" data-step="-1" aria-label="Página anterior do ${side==='inventory'?'inventário':'armazém'}" ${state.page===0?'disabled':''}>‹</button><span>${state.page+1} / ${pages}</span><button type="button" data-warehouse-page="${side}" data-step="1" aria-label="Próxima página do ${side==='inventory'?'inventário':'armazém'}" ${state.page===pages-1?'disabled':''}>›</button></div></div>
        <div class="warehouse-selection"><div class="warehouse-selection-copy"><strong>${selected?E(name(selected)):'Selecione um item'}</strong><span>${selected?E([quality,quantity(selected)>1?quantity(selected)+' unidades':null,selected.locked?'Bloqueado':null,selected.binding==='character'?'Vinculado ao personagem':null].filter(Boolean).join(' · ')):side==='inventory'?'Escolha o que deseja guardar.':'Escolha o que deseja levar na mochila.'}</span></div><button type="button" class="dialog-button warehouse-transfer" data-warehouse-action="${direction}" ${!selected||busy||!available||!canTransfer||full?'disabled':''}>${busy?'Aguarde…':verb}</button></div>
        ${full?`<p class="warehouse-full" role="status">${side==='inventory'?'Armazém cheio. Retire um item para liberar espaço.':'Inventário cheio. Guarde um item para liberar espaço.'}</p>`:''}
      </section>`;
    };
    body.innerHTML=`<div class="warehouse-shell" aria-busy="${busy}"><p class="utilities-intro">Selecione um item para guardar ou retirar. Itens empilhados são movidos juntos.</p>${!available?'<p class="warehouse-notice" role="status">Armazém temporariamente indisponível. Tente novamente em instantes.</p>':!canTransfer&&!busy?'<p class="warehouse-notice" role="status">'+E(transferNotice)+'</p>':''}<div class="warehouse-columns">${pane('inventory')}${pane('warehouse')}</div><p class="warehouse-note">Os itens guardados mantêm seus aprimoramentos, pérolas e bloqueios. Para usar ou equipar, retire para o inventário.</p></div>`;
    for(const button of body.querySelectorAll('[data-warehouse-item]'))button.onclick=()=>{
      ui[button.dataset.warehouseSide].selected=button.dataset.warehouseItem;
      renderWarehouse(body,context);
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
      const direction=button.dataset.warehouseAction,side=direction==='deposit'?'inventory':'warehouse',id=ui[side].selected;
      if(!id)return;
      button.disabled=true;
      void onTransfer(direction,id);
    };
    if(focus?.search){const input=body.querySelector(`[data-warehouse-search="${focus.search}"]`);input?.focus({preventScroll:true});if(input&&focus.start!==null)input.setSelectionRange(focus.start,focus.end);}
    else if(focus?.item)for(const button of body.querySelectorAll('[data-warehouse-item]'))if(button.dataset.warehouseItem===focus.item&&button.dataset.warehouseSide===focus.side){button.focus({preventScroll:true});break;}
    body.scrollTop=scrollTop;
  }
  const api={renderHub,createState,renderWarehouse};
  root.MareUtilitiesUI=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
