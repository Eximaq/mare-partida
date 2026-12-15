'use strict';
((root)=>{
  function signature(g,panel='forge'){
    // Only the forge needs the live Berry balance. Combat totals belong to the HUD.
    if(panel==='status')return JSON.stringify([g.attributes,g.attributePoints,g.attributeBuild,g.level,g.equipment,g.talentSeq,g.classId,g.name,g.displayTitles]);
    const bag=panel==='inventory';
    return JSON.stringify([g.inventory,g.equipment,bag?null:g.gold,g.potions,g.manaPotions,g.services,g.materials,g.level,g.classId,
      g.attributes,g.talents,g.forgeSeq,g.pearls,g.akuma,g.haki,g.swords,g.visual,g.faction,g.profession,
      ...(bag?[g.cosmetics,g.appearance96,g.factionId,g.name,g.has_haki_unlocked]:[])]);
  }
  const selector='.op-item[data-item],[data-forge-item],[data-social-action="offer-add"],[data-social-action="offer-edit"]';
  function mount({body,bag,defs,select,multi,command,online,active}){
    if(!body)return;
    const batch=root.MareInventoryBatch;
    let menu=null,anchor=null,hold=null,blocked=null,drag=null,last=null;
    function cancel(){clearTimeout(hold?.timer);hold=null;}
    function close(focus=false){
      cancel();
      if(focus&&anchor?.isConnected)anchor.focus({preventScroll:true});
      menu?.remove();menu=anchor=null;
    }
    function open(node,x,y){
      if(!node?.isConnected||node.disabled||node.getAttribute('aria-disabled')==='true')return;
      close();anchor=node;
      const id=node.dataset.item,items=bag(),item=items.find(i=>i.id===id);
      const box=document.createElement('div');menu=box;
      box.className='kz-item-menu';box.role='group';box.setAttribute('aria-label','Opções do item');
      const title=document.createElement('strong');
      title.textContent=node.getAttribute('aria-label')||node.title||'Opções do item';
      box.append(title);
      function action(label,run,disabled=false){
        const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;
        b.onclick=()=>{const valid=node.isConnected&&body.contains(node);close(true);if(valid)run();};
        box.append(b);return b;
      }
      if(!id){
        action(node.dataset.forgeItem?'Selecionar na forja':node.dataset.socialAction==='offer-add'?'Adicionar à oferta':'Editar quantidade',()=>node.click());
      }else{
        if(!active()){
          select(id);
          for(const b of body.querySelectorAll('#inventory-detail button.op-action, #inventory-detail [data-inv-use-potion]')){
            if(b.hidden||b.closest('[hidden]')||b.matches('[data-sell]'))continue;
            const text=b.querySelector('.op-action-copy')?.textContent||b.textContent||b.title;
            if(text?.trim())action(text.trim(),()=>{if(b.isConnected&&!b.disabled)b.click();},b.disabled);
          }
          if(item&&online()&&batch.canArrange(item,defs)){
            const qty=batch.quantity(item);
            if(qty>1){
              const row=document.createElement('label');row.textContent='Separar de '+qty;
              const n=document.createElement('input');n.type='number';n.inputMode='numeric';n.min='1';n.max=String(qty-1);n.value=String(Math.floor(qty/2));n.required=true;
              row.append(n);box.append(row);
              const split=action('Dividir pilha',()=>{if(n.checkValidity())command('items.split',{itemId:id,quantity:n.valueAsNumber});});
              n.oninput=()=>{split.disabled=!n.validity.valid;};
            }
            if(batch.restack(items,defs,id,0,null,new Set()))action('Juntar pilhas',()=>command('items.merge',{itemId:id}));
          }
        }
        if(item)action(active()?'Alternar seleção':'Selecionar vários',()=>multi([id],true));
      }
      action('Fechar',()=>{});
      document.body.append(box);
      const r=node.getBoundingClientRect();
      box.style.left=Math.max(6,Math.min(x||r.left,innerWidth-box.offsetWidth-6))+'px';
      box.style.top=Math.max(6,Math.min(y||r.bottom,innerHeight-box.offsetHeight-6))+'px';
      box.querySelector('button:not(:disabled),input')?.focus({preventScroll:true});
    }
    // Close stale actions if a refreshed offer replaces the selected tile.
    new MutationObserver(()=>{if(anchor&&!anchor.isConnected)close();}).observe(body,{childList:true,subtree:true});
    body.addEventListener('contextmenu',e=>{
      const node=e.target.closest(selector);if(!node)return;
      e.preventDefault();if(anchor!==node)open(node,e.clientX,e.clientY);
    });
    root.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&menu){e.stopImmediatePropagation();e.preventDefault();close(true);return;}
      const node=e.target.closest?.(selector);
      if(node&&body.contains(node)&&((e.shiftKey&&e.key==='F10')||e.key==='ContextMenu')){
        e.preventDefault();open(node);
      }
      if(!menu)return;
      if(e.key==='Tab'||e.key==='ArrowDown'||e.key==='ArrowUp'){
        const list=[...menu.querySelectorAll('input,button:not(:disabled)')];
        const i=list.indexOf(document.activeElement),back=e.key==='ArrowUp'||e.shiftKey;
        if(e.key!=='Tab'&&document.activeElement.tagName==='INPUT')return;
        e.preventDefault();list[(i+(back?-1:1)+list.length)%list.length].focus();
      }
      e.stopImmediatePropagation();
    },true);
    document.addEventListener('pointerdown',e=>{
      blocked=null;
      if(menu&&!menu.contains(e.target))close();
      if(e.pointerType!=='touch'||!body.contains(e.target))return;
      const node=e.target.closest(selector);if(!node)return;
      const x=e.clientX,y=e.clientY;
      cancel();hold={x,y,timer:setTimeout(()=>{blocked=node;open(node,x,y);},480)};
    },true);
    body.addEventListener('pointermove',e=>{if(hold&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>10)cancel();},{passive:true});
    for(const event of ['pointerup','pointercancel'])document.addEventListener(event,cancel,true);
    root.addEventListener('resize',()=>close());root.addEventListener('blur',()=>{close();drag=null;});
    document.addEventListener('scroll',e=>{if(menu&&!menu.contains(e.target))close();},true);
    body.addEventListener('click',e=>{
      const preset=e.target.closest('[data-trade-qty]');
      if(preset){
        const n=preset.form?.querySelector('#socialTradeQuantity');if(!n)return;
        const max=Number(n.max);
        n.value=String(preset.dataset.tradeQty==='all'?max:preset.dataset.tradeQty==='half'?Math.max(1,Math.floor(max/2)):1);
        n.dispatchEvent(new Event('input',{bubbles:true}));n.focus();return;
      }
      const node=e.target.closest(selector);if(!node)return;
      if(node===blocked){e.preventDefault();e.stopImmediatePropagation();blocked=null;return;}
      const id=node.dataset.item;if(!id)return;
      const old=last;last=id;
      if(!(e.ctrlKey||e.metaKey||e.shiftKey)||!bag().some(i=>i.id===id))return;
      e.preventDefault();e.stopImmediatePropagation();
      const ids=[...body.querySelectorAll('.op-item[data-item]')].map(b=>b.dataset.item);
      const a=ids.indexOf(old),b=ids.indexOf(id);
      if(e.shiftKey&&a>=0)multi(ids.slice(Math.min(a,b),Math.max(a,b)+1),false);
      else multi([id],true);
    },true);
    body.addEventListener('dragstart',e=>{
      const node=e.target.closest('[data-bag-drag],[data-forge-item]:not([data-fusion-drag])');
      if(!node||node.getAttribute('aria-disabled')==='true')return;
      drag=node;e.dataTransfer?.setData('application/x-mare-selection',node.dataset.item||node.dataset.forgeItem);
    });
    body.addEventListener('dragend',()=>{drag=null;});
    function accepts(e){
      if(!drag?.isConnected||!body.contains(drag))return false;
      if(drag.dataset.forgeItem)return !!e.target.closest('.forge-anvil-stage,.forge2-preview,.forge2-current,.forge2-operation');
      const id=drag.dataset.item,item=bag().find(i=>i.id===id);if(!item||active())return false;
      const slot=e.target.closest('[data-inv-slot]')?.dataset.invSlot;
      if(slot)return defs[item.def]?.slot===slot;
      const targetId=e.target.closest('.op-item[data-item]')?.dataset.item;
      return online()&&!!targetId&&!!batch.restack(bag(),defs,id,0,null,new Set(),undefined,targetId);
    }
    body.addEventListener('dragover',e=>{if(accepts(e))e.preventDefault();});
    body.addEventListener('drop',e=>{
      if(!accepts(e))return;
      e.preventDefault();e.stopImmediatePropagation();const node=drag;drag=null;
      if(node.dataset.forgeItem){node.click();return;}
      const itemId=node.dataset.item,targetId=e.target.closest('.op-item[data-item]')?.dataset.item;
      if(targetId){command('items.merge',{itemId,targetId});return;}
      select(itemId);
      const b=body.querySelector('#inventory-detail [data-equip]');
      if(b?.dataset.equip===itemId&&!b.disabled)b.click();
    },true);
    return {close,reset(){close();last=blocked=drag=null;}};
  }
  const api={mount,signature};
  root.MareInventoryControls=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
