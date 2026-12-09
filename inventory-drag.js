'use strict';
// Pointer gestures are another entrance to the existing equip/unequip commands.
// Inventory state is always read again at release, never moved optimistically.
((root)=>{
 function bind(container,{sourceFor,available,validate,onDrop,showSection,onStart=()=>{},onError=()=>{}}){
  const doc=container.ownerDocument;
  const selector='[data-item],[data-inv-slot],[data-inv-visual-kind="full"]';
  let candidate=null,active=null,holdTimer=0,sectionTimer=0,sectionHover='',busy=false,suppressClickUntil=0;
  const clearTargets=()=>container.querySelectorAll('.inventory-drop-valid,.inventory-drop-invalid').forEach(el=>el.classList.remove('inventory-drop-valid','inventory-drop-invalid'));
  function cancel(){
   clearTimeout(holdTimer);clearTimeout(sectionTimer);holdTimer=0;sectionTimer=0;sectionHover='';candidate=null;
   if(active){active.node.classList.remove('inventory-drag-source');active.node.inert=active.wasInert;active.ghost.remove();active.status.remove();active=null;}
   clearTargets();doc.body.classList.remove('inventory-is-dragging');
  }
  function source(node){
   if(!node||!container.contains(node)||!node.closest('.op-inventory-shell'))return null;
   const value=sourceFor(node);return value?{...value,node}:null;
  }
  function current(){
   if(!active||!available())return null;
   const now=source(active.node);
   return now&&now.id===active.id&&now.from===active.from&&now.slot===active.slot?now:null;
  }
  function targetAt(x,y){
   const hit=doc.elementFromPoint(x,y),node=hit?.closest('[data-inv-slot],.op-avatar-stage,.op-grid-wrap,.op-cosmetic-grid,[data-inv-section]');
   if(!node||!container.contains(node))return null;
   const from=current();if(!from)return null;
   const section=node.dataset.invSection;
   if(from.from==='bag'&&(node.hasAttribute('data-inv-slot')||node.matches('.op-avatar-stage')||section==='equipment')){
    const slot=node.dataset.invSlot||from.slot;
    return {node,action:'equip',reason:slot!==from.slot?'Solte no espaço deste equipamento.':validate(from,'equip'),section};
   }
   if(from.from==='equipment'&&(node.matches('.op-grid-wrap,.op-cosmetic-grid')||section==='bag'))return {node,action:'unequip',reason:validate(from,'unequip'),section};
   return null;
  }
  function follow(x,y){
   if(!active)return;
   active.x=x;active.y=y;active.ghost.style.transform=`translate3d(${Math.round(x-26)}px,${Math.round(y-64)}px,0)`;
   const target=targetAt(x,y);clearTargets();
   if(target){target.node.classList.add(target.reason?'inventory-drop-invalid':'inventory-drop-valid');active.status.textContent=target.reason||(target.action==='equip'?'Solte para equipar.':'Solte para guardar na mochila.');}
   else active.status.textContent='Arraste para um espaço de equipamento ou para a mochila.';
   const section=target?.section||'';
   if(sectionHover!==section){clearTimeout(sectionTimer);sectionHover=section;if(section&&!target.reason)sectionTimer=setTimeout(()=>{if(active){showSection(section);follow(active.x,active.y);}},250);}
   // Only scroll the panel under the pointer, preserving ordinary touch scrolling
   // before the hold has activated a drag.
   if(!section){
    const hit=doc.elementFromPoint(x,y);
    for(let el=hit;el&&container.contains(el);el=el.parentElement){
     if(el.scrollHeight<=el.clientHeight+1||!/(auto|scroll)/.test(getComputedStyle(el).overflowY))continue;
     const rect=el.getBoundingClientRect(),delta=y<rect.top+24?-12:y>rect.bottom-24?12:0;
     if(delta)el.scrollTop+=delta;
     break;
    }
   }
  }
  function start(){
   if(!candidate||busy||!available())return cancel();
   const value=source(candidate.node);if(!value)return cancel();
   const ghost=doc.createElement('div');ghost.className='inventory-drag-ghost';ghost.setAttribute('aria-hidden','true');ghost.inert=true;
   const icon=candidate.node.querySelector('.op-item-icon,.op-slot-icon,.item-icon');
   if(icon)ghost.append(icon.cloneNode(true));
   const status=doc.createElement('span');status.className='inventory-drag-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   doc.body.append(ghost,status);
   active={...value,pointerId:candidate.pointerId,x:candidate.x,y:candidate.y,wasInert:value.node.inert,ghost,status};
   value.node.classList.add('inventory-drag-source');value.node.inert=true;doc.body.classList.add('inventory-is-dragging');
   clearTimeout(holdTimer);holdTimer=0;onStart();follow(candidate.x,candidate.y);
  }
  container.addEventListener('pointerdown',event=>{
   if(event.button===0&&event.isPrimary!==false)suppressClickUntil=0;
   if(event.button!==0||event.isPrimary===false||busy||!available())return;
   const node=event.target.closest(selector);if(!source(node))return;
   cancel();candidate={node,pointerId:event.pointerId,type:event.pointerType,x:event.clientX,y:event.clientY};
   if(event.pointerType!=='mouse')holdTimer=setTimeout(start,350);
  });
  doc.addEventListener('pointermove',event=>{
   if(!candidate||event.pointerId!==candidate.pointerId)return;
   if(!active){
    const distance=Math.hypot(event.clientX-candidate.x,event.clientY-candidate.y);
    if(candidate.type==='mouse'){if(distance<6)return;start();}
    else if(distance>8){cancel();return;}
   }
   if(active){event.preventDefault();follow(event.clientX,event.clientY);}
  },{passive:false});
  doc.addEventListener('pointerup',async event=>{
   if(!candidate||event.pointerId!==candidate.pointerId)return;
   if(!active){cancel();return;}
   event.preventDefault();
   const value=current(),target=targetAt(event.clientX,event.clientY);suppressClickUntil=Date.now()+400;cancel();
   if(!value||!target)return;
   if(target.reason){onError(target.reason);return;}
   busy=true;
   try{await onDrop(value,target.action);}
   catch{onError('Não foi possível mover o item. Tente novamente.');}
   finally{busy=false;}
  });
  doc.addEventListener('pointercancel',event=>{if(candidate?.pointerId===event.pointerId){if(active)suppressClickUntil=Date.now()+400;cancel();}});
  doc.addEventListener('touchmove',event=>{if(active)event.preventDefault();},{passive:false,capture:true});
  doc.addEventListener('touchstart',event=>{if(event.touches.length>1)cancel();},{passive:true});
  container.addEventListener('dragstart',event=>{if(event.target.closest('[data-inventory-draggable]'))event.preventDefault();});
  container.addEventListener('contextmenu',event=>{if(candidate||active)event.preventDefault();});
  container.addEventListener('click',event=>{if(event.detail&&Date.now()<suppressClickUntil){event.preventDefault();event.stopImmediatePropagation();}},{capture:true});
  root.addEventListener('keydown',event=>{if(event.key==='Escape'&&(candidate||active)){event.preventDefault();event.stopImmediatePropagation();suppressClickUntil=Date.now()+400;cancel();}},{capture:true});
  root.addEventListener('blur',cancel);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)cancel();});
  function refresh(){
   cancel();
   for(const node of container.querySelectorAll('.op-inventory-shell '+selector.split(',').join(',.op-inventory-shell '))){
    const draggable=!!source(node);node.toggleAttribute('data-inventory-draggable',draggable);
    node.draggable=false;
    if(draggable)node.setAttribute('aria-description','Arraste para equipar ou guardar na mochila. No toque, mantenha pressionado antes de arrastar.');
    else node.removeAttribute('aria-description');
   }
  }
  return {refresh,cancel};
 }
 root.MareInventoryDrag={bind};
})(globalThis);
