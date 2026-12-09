'use strict';
/* The gear edits preferences only. Loot is resolved by the authoritative reward path. */
((root)=>{
 const rules=root.MareLootAutomation||(typeof module!=='undefined'?require('./loot-automation.js'):null);
 const forge=root.MareForge||(typeof module!=='undefined'?require('./forge-system.js'):null);
 const modes={off:'Desligado',dismantle:'Desmontar',sell:'Vender'};
 function render(value){
  const settings=rules.normalize(value),active=rules.active(settings);
  return `<button type="button" class="voyage-loot-toggle${active?' is-active':''}" data-loot-settings-toggle aria-label="Desmontagem e venda automáticas${active?' ativadas':''}" title="Desmontagem / venda automática" aria-expanded="false" aria-controls="huntLootSettings"><span aria-hidden="true">⚙</span><i aria-hidden="true"></i></button>
   <form id="huntLootSettings" class="voyage-loot-settings" aria-labelledby="huntLootTitle" hidden>
    <header class="loot-settings-heading"><h3 id="huntLootTitle">Desmontagem / venda automática</h3><button type="button" data-loot-close aria-label="Fechar configurações de saque">×</button></header>
    <div class="loot-settings-scroll">
     <p class="loot-settings-intro">Escolha o destino dos novos equipamentos da caçada.</p>
     <fieldset class="loot-settings-fields" aria-label="Regras de saque">
      <div class="loot-action-options" role="group" aria-label="Ação automática">${Object.entries(modes).map(([key,label])=>`<label><input type="radio" name="lootAction" value="${key}" ${settings.action===key?'checked':''}><span>${label}</span></label>`).join('')}</div>
      <label class="loot-potential-label" for="huntLootPotential">Potencial mínimo para guardar</label>
      <div class="loot-potential-field"><input id="huntLootPotential" name="lootMinPotential" type="number" inputmode="numeric" min="0" max="100" step="1" required value="${settings.minPotential}" aria-describedby="huntLootPotentialHelp"><span aria-hidden="true">%</span></div>
      <small id="huntLootPotentialHelp">Itens com este potencial ou maior serão guardados.</small>
      <fieldset class="loot-rarities"><legend>Aplicar às raridades</legend><div>${Object.entries(forge.rarity).map(([key,rarity])=>`<label class="loot-rarity" style="--loot-rarity-color:${rarity.color}"><input type="checkbox" name="lootRarity" value="${key}" ${settings.rarities.includes(key)?'checked':''}><span>${rarity.name}</span></label>`).join('')}</div></fieldset>
     </fieldset>
     <p class="loot-settings-summary" data-loot-summary aria-live="polite"></p>
     <p class="loot-settings-note">Vale para todas as ilhas. Não altera itens da mochila, do armazém ou recompensas especiais. Equipamentos fora do filtro precisam de espaço na mochila.</p>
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
  let pending=false;
  const summary=()=>{
   const value=read();
   form.querySelector('[data-loot-summary]').textContent=!rules.valid(value)?'Informe um potencial entre 0 e 100%.':value.action==='off'?'Automação desligada. Os equipamentos seguem para a mochila.':!rules.active(value)?'Nenhum equipamento será processado. Marque uma raridade e escolha um potencial maior que 0%.':`${value.action==='dismantle'?'Desmontar':'Vender'} itens das raridades ${value.rarities.map(key=>forge.rarity[key].name).join(', ')} com potencial abaixo de ${value.minPotential}%. ${value.minPotential}% ou mais: guardar.`;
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
  const close=(focus=true)=>{form.hidden=true;toggle.setAttribute('aria-expanded','false');if(focus&&toggle.isConnected)toggle.focus({preventScroll:true});};
  toggle.addEventListener('click',()=>{
   if(pending)return;
   if(!form.hidden){close();return;}
   sync();const ready=canSave();submit.disabled=!ready;
   status.textContent=ready?'':'Aguarde a sincronização para salvar estas regras.';
   form.hidden=false;toggle.setAttribute('aria-expanded','true');
   form.querySelector('[name=lootAction]:checked').focus({preventScroll:true});
  });
  form.querySelector('[data-loot-close]').addEventListener('click',()=>close());
  form.addEventListener('keydown',event=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
  });
  form.addEventListener('input',()=>{summary();status.textContent='';});
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(pending||!form.reportValidity())return;
   if(!canSave()){status.textContent='Aguarde a sincronização para salvar estas regras.';return;}
   const value=read();if(!rules.valid(value))return;
   pending=true;fieldset.disabled=true;submit.disabled=true;form.setAttribute('aria-busy','true');status.textContent='Salvando…';
   try{
    const saved=await onSave(value);
    if(!form.isConnected)return;
    if(saved){sync();status.textContent='';close();}
    else status.textContent='Não foi possível salvar. Suas regras anteriores foram mantidas. Tente novamente.';
   }catch{if(form.isConnected)status.textContent='Não foi possível salvar. Tente novamente.';}
   finally{pending=false;fieldset.disabled=false;submit.disabled=!canSave();form.removeAttribute('aria-busy');}
  });
  sync();
 }
 const api={render,bind};root.MareLootAutomationUI=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
