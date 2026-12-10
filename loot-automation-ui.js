'use strict';
/* The gear edits preferences only. Loot is resolved by the authoritative reward path. */
((root)=>{
 const rules=root.MareLootAutomation||(typeof module!=='undefined'?require('./loot-automation.js'):null);
 const forge=root.MareForge||(typeof module!=='undefined'?require('./forge-system.js'):null);
 const modes={off:'Desligado',dismantle:'Desmontar',sell:'Vender'};
 let editor=null;
 // The map has its own Escape handler in document capture. Handle the smaller
 // editor first, while keeping it inside the map's existing focus context.
 root.addEventListener?.('keydown',event=>{
  if(!editor||!editor.form.isConnected||editor.form.hidden)return;
  if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();editor.close();}
  else if(event.key==='Tab'&&!root.document.getElementById('hudContextHelp')?.contains(event.target)){
   const controls=[...editor.form.querySelectorAll('button:not(:disabled),input:not(:disabled)')].filter(el=>el.getClientRects().length);
   const first=controls[0],last=controls.at(-1),current=root.document.activeElement;
   if(!controls.length)return;
   if(event.shiftKey&&(current===first||!editor.form.contains(current))){event.preventDefault();last.focus({preventScroll:true});}
   else if(!event.shiftKey&&(current===last||!editor.form.contains(current))){event.preventDefault();first.focus({preventScroll:true});}
   event.stopPropagation();
  }
 },true);
 root.addEventListener?.('pointerdown',event=>{
  if(editor&&!editor.form.contains(event.target)&&!editor.toggle.contains(event.target)&&!event.target.closest?.('#hudContextHelp'))editor.close(false);
 },true);
 function render(value){
  const settings=rules.normalize(value),active=rules.active(settings);
  return `<button type="button" class="voyage-loot-toggle${active?' is-active':''}" data-loot-settings-toggle aria-label="Desmontagem e venda automáticas${active?' ativadas':''}" title="Desmontagem / venda automática" aria-expanded="false" aria-controls="huntLootSettings"><span aria-hidden="true">⚙</span><i aria-hidden="true"></i></button>
   <form id="huntLootSettings" class="voyage-loot-settings" popover="manual" role="dialog" aria-modal="false" aria-labelledby="huntLootTitle" hidden>
    <header class="loot-settings-heading"><h3 id="huntLootTitle">Saque automático</h3><button type="button" class="hud-help-trigger" data-hud-help="huntLootHelp" aria-label="Ajuda do saque automático" aria-expanded="false"><span aria-hidden="true">?</span></button><button type="button" data-loot-close aria-label="Fechar configurações de saque">×</button></header>
    <template id="huntLootHelp" data-hud-help-title="Saque automático"><p>Aplica a ação às raridades marcadas, somente nos novos equipamentos da caçada. Itens com potencial igual ou maior que o mínimo são guardados.</p><p>Vale para todas as ilhas. Mochila, armazém e recompensas especiais não são alterados. Itens guardados precisam de espaço na mochila.</p></template>
     <fieldset class="loot-settings-fields" aria-label="Regras de saque">
      <div class="loot-action-options" role="group" aria-label="Ação automática">${Object.entries(modes).map(([key,label])=>`<label><input type="radio" name="lootAction" value="${key}" ${settings.action===key?'checked':''}><span>${label}</span></label>`).join('')}</div>
      <div class="loot-potential-field"><label for="huntLootPotential">Potencial do equipamento · guardar a partir de</label><input id="huntLootPotential" name="lootMinPotential" type="number" inputmode="numeric" min="0" max="100" step="1" required value="${settings.minPotential}" aria-label="Potencial mínimo do equipamento para guardar, em porcentagem"><span aria-hidden="true">%</span></div>
      <fieldset class="loot-rarities"><legend>Raridades</legend><div>${Object.entries(forge.rarity).map(([key,rarity])=>`<label class="loot-rarity" style="--loot-rarity-color:${rarity.color}"><input type="checkbox" name="lootRarity" value="${key}" ${settings.rarities.includes(key)?'checked':''}><span>${rarity.name}</span></label>`).join('')}</div></fieldset>
     </fieldset>
    <div class="loot-settings-feedback">
     <p class="loot-settings-summary" data-loot-summary aria-live="polite"></p>
     <p class="loot-settings-status" data-loot-status role="status"></p>
    </div>
    <button type="submit" class="expedition-primary loot-settings-save" data-loot-save>Salvar</button>
   </form>`;
 }
 function bind(container,{getSettings,canSave=()=>true,onSave}){
  const toggle=container.querySelector('[data-loot-settings-toggle]'),form=container.querySelector('#huntLootSettings');
  if(!toggle||!form)return;
  const fieldset=form.querySelector('.loot-settings-fields'),submit=form.querySelector('[data-loot-save]'),status=form.querySelector('[data-loot-status]');
  const read=()=>({action:form.querySelector('[name=lootAction]:checked').value,minPotential:form.querySelector('[name=lootMinPotential]').valueAsNumber,rarities:[...form.querySelectorAll('[name=lootRarity]:checked')].map(input=>input.value)});
  let pending=false,observer=null;
  const parent=form.parentElement,next=form.nextSibling,panel=container.closest('#panelOverlay');
  const summary=()=>{
   const value=read();
   form.querySelector('[data-loot-summary]').textContent=!rules.valid(value)?'Use um potencial de 0 a 100%.':value.action==='off'?'Tudo vai para a mochila.':!value.rarities.length?'Selecione as raridades para automatizar.':!rules.active(value)?'Potencial 0%: todos os itens serão guardados.':`${value.action==='dismantle'?'Desmontar':'Vender'} selecionados abaixo de ${value.minPotential}%.`;
  };
  const sync=()=>{
   const settings=rules.normalize(getSettings()),active=rules.active(settings);
   toggle.classList.toggle('is-active',active);
   toggle.setAttribute('aria-label','Desmontagem e venda automáticas'+(active?' ativadas':''));
   for(const input of form.querySelectorAll('[name=lootAction]'))input.checked=input.value===settings.action;
   for(const input of form.querySelectorAll('[name=lootRarity]'))input.checked=settings.rarities.includes(input.value);
   form.querySelector('[name=lootMinPotential]').value=settings.minPotential;
   summary();
  };
  const close=(focus=true)=>{
   root.MareHudHelp?.close(form);observer?.disconnect();observer=null;
   if(typeof form.hidePopover==='function'&&form.matches(':popover-open'))form.hidePopover();
   form.hidden=true;toggle.setAttribute('aria-expanded','false');
   if(form.parentElement!==parent){
    if(parent.isConnected)parent.insertBefore(form,next?.parentElement===parent?next:null);
    else form.remove();
   }
   if(editor?.form===form)editor=null;
   if(focus&&toggle.isConnected)toggle.focus({preventScroll:true});
  };
  toggle.addEventListener('click',()=>{
   if(pending)return;
   if(!form.hidden){close();return;}
   sync();const ready=canSave();submit.disabled=!ready;
   status.textContent=ready?'':'Aguarde a sincronização para salvar.';
   editor?.close(false);
   form.hidden=false;toggle.setAttribute('aria-expanded','true');
   if(typeof form.showPopover==='function')form.showPopover();
   else if(panel)panel.append(form); // Keep legacy browsers outside the clipped destination card.
   editor={form,toggle,close};
   if(panel&&typeof MutationObserver!=='undefined'){
    observer=new MutationObserver(()=>{if(!parent.isConnected||!form.isConnected||panel.hidden||panel.classList.contains('hidden')||panel.dataset.uiPanel!=='map')close(false);});
    observer.observe(panel,{attributes:true,attributeFilter:['class','hidden','data-ui-panel']});
    observer.observe(container,{childList:true});
   }
   form.querySelector('[name=lootAction]:checked').focus({preventScroll:true});
  });
  form.querySelector('[data-loot-close]').addEventListener('click',()=>close());
  form.addEventListener('keydown',event=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
  });
  form.addEventListener('input',()=>{summary();status.textContent='';});
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(pending||!form.reportValidity())return;
   if(!canSave()){status.textContent='Aguarde a sincronização para salvar.';return;}
   const value=read();if(!rules.valid(value))return;
   pending=true;fieldset.disabled=true;submit.disabled=true;form.setAttribute('aria-busy','true');status.textContent='Salvando…';
   try{
    const saved=await onSave(value);
    if(!form.isConnected)return;
    if(saved){sync();status.textContent='';close();}
    else status.textContent='Falha ao salvar. Tente novamente.';
   }catch{if(form.isConnected)status.textContent='Falha ao salvar. Tente novamente.';}
   finally{pending=false;fieldset.disabled=false;submit.disabled=!canSave();form.removeAttribute('aria-busy');}
  });
  sync();
 }
 const api={render,bind};root.MareLootAutomationUI=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
