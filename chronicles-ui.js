'use strict';
/* Online encounter presentation. Only the server consumes relics and grants rewards. */
(function(root){
  const E=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=new Intl.NumberFormat('pt-BR');
  const percent=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:3});
  const rules=()=>root.MareChroniclesRules||{};
  const terminal=new Set(['won','lost','abandoned']);
  const errors={
    chronicles_party_size:'O desafio aceita de 1 a 4 participantes.',
    chronicles_poneglyph_required:'Cada participante precisa de 1 Poneglyph desbloqueado desta região.',
    chronicles_member_unavailable:'Todos os participantes devem estar conectados, vivos e disponíveis para o desafio.',
    chronicles_leader_required:'O líder da Party deve preparar e iniciar o desafio.',
    chronicles_members_not_ready:'Aguardando a prontidão de todos os participantes.',
    chronicles_preparation_changed:'A Party mudou. Confira os participantes e confirme novamente.',
    chronicles_preparation_expired:'A preparação expirou. Abra um novo desafio pelo Poneglyph.',
    chronicles_preparation_missing:'Não há uma preparação ativa. Abra o desafio pelo Poneglyph.',
    chronicles_leave_required:'Saia do encontro atual antes de preparar outro.',
    chronicles_encounter_active:'O desafio já começou. Retome a mesma instância.',
    chronicles_encounter_finished:'O encontro foi encerrado. Confira o resultado e retorne ao porto.',
    chronicles_catalog_unavailable:'O evento ainda não está disponível neste servidor.',
    chronicles_art_unavailable:'A arena não carregou. Tente iniciar novamente. Nenhum Poneglyph foi consumido.'
  };
  const errorMessage=error=>errors[error?.code]||error?.message||'Não foi possível confirmar. Tente novamente.';
  const milliseconds=value=>Number.isFinite(value)?value:Date.parse(value)||0;
  function duration(ms){const seconds=Math.max(0,Math.floor(Number(ms||0)/1000));return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}
  function context(client){
    const online=client?.data?.online||{},character=client?.data?.character||{};
    return {id:character.id,name:character.name,level:online.state?.level??character.level??1,
      hp:online.state?.hp??online.battle?.hp??character.hp,mapId:online.world?.mapId,
      available:client?.available===true,controlled:client?.controlled===true,busy:!!client?.busy,pending:!!client?.pending};
  }
  function model(snapshot,state={},selected){
    const encounter=snapshot?.encounter||null,guardianId=encounter?.guardianId||selected;
    const canonical=rules().getGuardian?.(guardianId)||null;
    const listed=snapshot?.catalog?.find(g=>g.id===guardianId)||null;
    const guardian=canonical||listed?{...canonical,...listed}:null;
    const members=Array.isArray(encounter?.members)?encounter.members:[],self=members.find(m=>m.id===state.id);
    const policy=snapshot?.policy||rules().policy||{},status=encounter?.status||'preview';
    const connected=state.available&&state.controlled&&!state.busy&&!state.pending;
    let reason='';
    if(!state.available)reason='Reconectando ao servidor…';
    else if(!state.controlled)reason='Assuma o controle deste personagem para confirmar.';
    else if(state.busy||state.pending)reason='Aguardando confirmação do servidor…';
    else if(!guardian)reason='Guardião indisponível.';
    else if(status==='preparing'){
      if(members.length>policy.maxPlayers)reason='A Party pode ter até '+policy.maxPlayers+' participantes.';
      else if(members.some(m=>!m.connected))reason='Aguardando a conexão de todos os participantes.';
      else if(members.some(m=>!m.hasPoneglyph))reason='Sem Poneglyph desta região: '+members.filter(m=>!m.hasPoneglyph).map(m=>m.name).join(', ')+'.';
      else if(!members.length)reason='Aguardando os participantes.';
      else if(members.some(m=>!m.ready))reason=members.length===1?'Confirme sua prontidão para iniciar.':'Aguardando a prontidão da Party.';
    }
    const canStart=!!(connected&&status==='preparing'&&!reason&&encounter?.leaderId===state.id&&encounter?.nonce);
    const canReady=!!(connected&&status==='preparing'&&self&&self.connected&&(self.hasPoneglyph||self.ready)&&encounter?.nonce);
    const rewards=encounter?.rewards||null;
    const elapsed=encounter?.durationMs??encounter?.timeMs??(encounter?.endedAt?milliseconds(encounter.endedAt)-milliseconds(encounter.startedAt):0);
    return {snapshot,encounter,guardian,members,self,status,state,policy,reason,canStart,canReady,rewards,elapsed,
      isLeader:encounter?.leaderId===state.id,canReturn:!!(connected&&terminal.has(status)),canLeave:!!(connected&&['preparing','active'].includes(status))};
  }
  function icon(def,name,size=32){const path=root.MareItemArt?.path(def);return path?`<img src="${E(path)}" alt="" width="${size}" height="${size}" decoding="async">`:`<span class="chronicles-item-placeholder" aria-hidden="true"></span>`;}
  function help(id='chroniclesHelp'){
    return `<button type="button" class="hud-help-trigger" data-hud-help="${id}" aria-label="Regras das Crônicas" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="${id}" data-hud-help-title="Crônicas do Século Perdido"><p>Entre solo ou em uma Party de até 4 participantes. O nível do guardião indica a dificuldade do desafio.</p><p>1 Poneglyph por participante é consumido quando a arena começa. Abrir o desafio e confirmar prontidão não consome itens.</p><p>Derrota ou abandono após o início não devolve o Poneglyph. Reconectar retoma a mesma instância.</p><p>Poções têm recarga de 15s neste evento. Recompensas individuais exigem participação em combate; cura e suporte também contam.</p><p>Com o tempo, o guardião intensifica os ataques; acompanhe o aviso na arena.</p></template>`;
  }
  function partyList(m){
    const preparing=m.status==='preparing';
    return `<ul class="chronicles-party" data-phase="${preparing?'preparing':terminal.has(m.status)?'finished':'active'}" aria-label="Participantes">${m.members.map(p=>`<li data-ready="${preparing&&!!p.ready}">${preparing?`<span class="chronicles-ready" aria-hidden="true">${p.ready?'✓':'·'}</span>`:''}<span><b>${E(p.name)}</b><small>Nv. ${Number(p.level)||1}${p.id===m.encounter.leaderId?' · Líder':''}</small></span>${preparing?`<em>${!p.connected?'Reconectando':!p.hasPoneglyph?'Sem Poneglyph':p.ready?'Pronto':'Aguardando'}</em>`:p.left?'<em>Saiu</em>':''}</li>`).join('')}</ul>`;
  }
  function rewardPreview(m){
    const g=m.guardian,p=m.policy,r=g?.rewards||g?.reward||g||{};
    return `<div class="chronicles-reward-preview" aria-label="Recompensas individuais">${r.xp!=null?`<span><b>${number.format(r.xp)}</b> XP</span>`:'<span>XP fixa do guardião</span>'}${r.berry!=null?`<span><b>${number.format(r.berry)}</b> Berry</span>`:'<span>Berry fixo do guardião</span>'}<span class="rarity-legendary">${icon(g?.materialDef,'Material exclusivo')}<span>Material <b>${percent.format(p.materialDropChance||0)}</b></span></span><span class="rarity-legendary">${icon(g?.fragmentDef,'Fragmento de Arma Lendária')}<span>Fragmento <b>${percent.format(p.weaponFragmentDropChance||0)}</b></span></span>${g.awakeningEssenceQty>0?`<span class="chronicles-awakening">${icon(g.awakeningEssenceDef,'Essência do Despertar')}<span>Essência do Despertar <b>${percent.format(p.awakeningEssenceDropChance||0)}</b><small>${number.format(g.awakeningEssenceQty)} ${g.awakeningEssenceQty===1?'unidade':'unidades'} quando houver drop · não garantido</small></span></span>`:''}</div>`;
  }
  function render(m,{message='',confirmLeave=false}={}){
    const g=m.guardian||{},won=m.status==='won',ended=terminal.has(m.status),active=m.status==='active';
    const title=ended?(won?'Guardião derrotado':m.status==='lost'?'Desafio encerrado':'Desafio abandonado'):'Crônicas do Século Perdido';
    const close='<button type="button" class="event-close" data-chronicles-close aria-label="Fechar">×</button>';
    const header=`<header class="event-header"><div><small>${ended?'CRÔNICAS DO SÉCULO PERDIDO':'SANTUÁRIO DOS PONEGLYPHS'}</small><h2 id="chroniclesTitle">${title}</h2></div><div class="event-header-tools">${help()}${close}</div></header>`;
    if(!m.guardian)return header+`<p class="chronicles-message" role="status">${E(message||m.reason||'Carregando desafio…')}</p>`;
    const face=`<canvas class="chronicles-portrait" width="144" height="164" data-chronicles-portrait="${E(g.id)}" role="img" aria-label="${E(g.name)}"></canvas>`;
    const heading=`<section class="chronicles-guardian">${face}<div><span class="chronicles-level">NV. ${Number(g.level)}${g.difficulty?' · DIFICULDADE '+E(g.difficulty.toLocaleUpperCase('pt-BR')):''}</span><h3>${E(g.name)}</h3><p>${ended?'Santuário dos Poneglyphs':active?'Encontro em andamento':m.members.length===1?'Desafio solo':'Party · '+m.members.length+' participantes'}</p></div>${ended?`<time class="chronicles-duration" aria-label="Duração">${duration(m.elapsed)}</time>`:''}</section>`;
    let content='';
    if(ended){
      const r=m.rewards||{},drops=Array.isArray(r.drops)?r.drops:[];
      content=won?`<div class="chronicles-earned" aria-label="Recompensas recebidas"><span><small>Experiência</small><b>${number.format(r.xp||0)} XP</b></span><span><small>Berry</small><b>${number.format(r.berry||0)}</b></span></div>${drops.length?`<ul class="chronicles-drops">${drops.map(d=>`<li class="rarity-legendary">${icon(d.defIndex??d.def,d.name)}<span><b>${E(d.name||'Item lendário')}</b><small>${Number(d.qty??d.quantity??1)}×${d.mailbox?' · Enviado ao correio':''}</small></span></li>`).join('')}</ul>`:''}${r.eligible===false?'<p class="chronicles-message">Sem recompensa: participação mínima não atingida.</p>':''}`:'<p class="chronicles-message">O Poneglyph consumido no início não é devolvido.</p>';
      content+=partyList(m)+`<footer class="chronicles-actions"><button type="button" class="op-action primary" data-chronicles-op="return" ${m.canReturn?'':'disabled'}>Retornar</button></footer>`;
    }else if(active){
      content=partyList(m)+`<p class="chronicles-consumption">Instância em andamento · Poções: 15s</p>${confirmLeave?'<p class="chronicles-message" role="alert">Abandonar encerra sua participação e não devolve o Poneglyph.</p>':''}<footer class="chronicles-actions"><button type="button" class="op-action secondary" data-chronicles-close>Continuar batalha</button><button type="button" class="op-action danger" ${confirmLeave?'data-chronicles-op="leave"':'data-chronicles-confirm-leave'} ${m.canLeave?'':'disabled'}>${confirmLeave?'Confirmar abandono':'Abandonar'}</button></footer>`;
    }else{
      content=rewardPreview(m)+partyList(m)+`<p class="chronicles-consumption">${icon(g.poneglyphDef,'Poneglyph',24)}<span><b>1 Poneglyph por participante</b><small>Consumido apenas ao iniciar a arena.</small></span></p><p class="chronicles-message" role="status">${E(message||m.reason||(m.isLeader?(m.members.length===1?'Tudo pronto. Você pode iniciar.':'Todos prontos. Você pode iniciar.'):'Aguardando o líder iniciar.'))}</p><footer class="chronicles-actions"><button type="button" class="op-action secondary" data-chronicles-op="ready" data-ready="${!m.self?.ready}" ${m.canReady?'':'disabled'}>${m.self?.ready?'Cancelar prontidão':'Estou pronto'}</button>${m.isLeader?`<button type="button" class="op-action primary" data-chronicles-op="start" ${m.canStart?'':'disabled'}>Iniciar desafio</button>`:''}<button type="button" class="chronicles-cancel" data-chronicles-op="leave" ${m.canLeave?'':'disabled'}>Sair da preparação</button></footer>`;
    }
    return header+heading+content+(message&&ended?`<p class="chronicles-message" role="status">${E(message)}</p>`:'');
  }
  function itemDetail({item,def,icon:providedIcon='',available=false}){
    const guardian=rules().getGuardian?.(def.guardianId),stone=def.kind==='poneglyph';
    return `<div class="op-detail-wrap chronicles-item-detail"><div class="op-detail-head"><div class="op-detail-icon rarity-legendary">${providedIcon||icon(item.def??def.id,def.name,64)}</div><div><h3>${E(def.name)}</h3><small>Lendário · ${stone?'Consumível':'Material exclusivo'} · Quantidade: ${Number(item.qty)||1}</small></div></div><div class="op-detail-box"><p>${E(def.description||(stone?'Abre um desafio no Santuário dos Poneglyphs.':'Material exclusivo do guardião regional.'))}</p>${guardian?`<p>${E(guardian.name)} · Nv. ${guardian.level}</p>${stone?`<small>Solo ou Party de até ${rules().policy.maxPlayers} participantes</small>`:''}`:''}</div><p class="chronicles-item-meta">Negociável · Empilhável até 9.999</p>${stone?`<button type="button" class="op-action primary" data-chronicles-challenge="${E(def.guardianId)}" ${available&&!item.locked?'':'disabled'}>Desafiar Guardião</button>${!available?'<small>Conecte-se ao modo online para desafiar o guardião.</small>':''}<small>1 Poneglyph por participante, consumido ao iniciar.</small>`:''}<button type="button" class="op-action secondary" data-inv-lock="${E(item.id)}">${item.locked?'Desbloquear':'Bloquear'}</button></div>`;
  }
  function dropHTML({guardian,definition,chance,inline=false}){
    if(!guardian||!definition)return '';
    const base=rules().policy?.poneglyphDropChance||0,actual=Number.isFinite(chance)?chance:base;
    const title=`${definition.name} · Lendário\nChance ${Number.isFinite(chance)?'atual':'base'}: ${percent.format(actual)}${Number.isFinite(chance)&&actual!==base?' (base '+percent.format(base)+')':''}\n${guardian.name} · Nv. ${guardian.level}\nConsumível · Negociável · 1 por participante ao iniciar`;
    const helpId='chroniclesDropHelp-'+guardian.id;
    const content=`<button type="button" class="chronicles-drop-help${inline?' chronicles-drop-compact':''} rarity-legendary" data-hud-help="${E(helpId)}" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false" aria-label="${E(title)}">${icon(guardian.poneglyphDef,definition.name,28)}${inline?'':`<span>Poneglyph<small>${percent.format(actual)} ${Number.isFinite(chance)?'atual':'base'}</small></span>`}</button><template id="${E(helpId)}" data-hud-help-title="${E(definition.name)}"><p>${E(title).replaceAll('\n','<br>')}</p><p>Benefícios ativos de caçada também se aplicam a este drop.</p></template>`;
    return inline?content:`<li class="chronicles-voyage-drop">${content}</li>`;
  }
  async function prepareAssets(id){
    try{
      if(!root.MareChroniclesWorld||!root.MareChroniclesArt)throw Error('unavailable');
      await Promise.all([root.MareChroniclesWorld.retry(),root.MareChroniclesArt.retry(id)]);
    }catch{throw Object.assign(Error(errors.chronicles_art_unavailable),{code:'chronicles_art_unavailable'});}
  }
  function createController(client,{prepare=prepareAssets}={}){
    let pending=false,phase='idle';
    async function execute(op,payload={}){
      if(pending||!client?.available||!client?.controlled||client.busy||client.pending)return false;
      const encounter=client.data?.online?.chronicles?.encounter;
      const command={op,...payload};
      if(op==='ready'||op==='start'){
        if(!encounter?.nonce)return false;
        command.nonce=encounter.nonce;
      }
      pending=true;
      try{
        if(op==='start'){phase='assets';await prepare(encounter.guardianId);}
        phase='command';await client.command('chronicles.execute',command);return true;
      }finally{pending=false;phase='idle';}
    }
    return {execute,busy:()=>pending,phase:()=>phase};
  }
  function mount(client,hooks={}){
    const doc=root.document;if(!doc||!client)return null;
    const controller=createController(client),dialog=doc.createElement('dialog'),hud=doc.createElement('button');
    dialog.id='chroniclesDialog';dialog.className='event-dialog chronicles-dialog';dialog.setAttribute('aria-labelledby','chroniclesTitle');
    hud.id='chroniclesEncounterHud';hud.type='button';hud.className='chronicles-encounter-hud';hud.hidden=true;
    doc.body.append(dialog,hud);
    let selected=null,message='',confirmLeave=false,lastKey='',lastHTML='',disposed=false,previousFocus=null;
    const read=()=>model(client.data?.online?.chronicles,{...context(client),busy:controller.busy()||client.busy},selected);
    function open(){
      if(dialog.open)return;
      hooks.releaseKeys?.();previousFocus=doc.activeElement;dialog.showModal();root.MareUI?.syncModals?.();
      dialog.querySelector('[data-chronicles-op="ready"]:not([disabled]),[data-chronicles-close]')?.focus({preventScroll:true});
    }
    function paint(){
      if(disposed)return;
      const m=read(),key=m.encounter?m.encounter.id+':'+m.status:'';
      dialog.dataset.status=m.status;
      if(m.status==='preparing'&&root.MareChroniclesWorld?.state()==='idle')void root.MareChroniclesWorld.prepare().catch(()=>{});
      if(key!==lastKey){
        if(m.status==='preparing'||terminal.has(m.status))open();
        else if(m.status==='active'&&dialog.open)dialog.close();
        lastKey=key;confirmLeave=false;
      }
      if(!m.encounter&&dialog.open&&!controller.busy()){dialog.close();selected=null;}
      hud.hidden=!m.encounter||m.status!=='active';
      if(!hud.hidden){hud.textContent=(m.guardian?.name||'Guardião')+' · Crônicas';hud.setAttribute('aria-label','Ver encontro de '+(m.guardian?.name||'guardião'));}
      if(!dialog.open)return;
      const html=render(m,{message:message||(controller.phase()==='assets'?'Preparando a arena…':''),confirmLeave});if(html===lastHTML)return;
      const focus=doc.activeElement?.closest('[data-chronicles-op]')?.dataset.chroniclesOp;
      dialog.innerHTML=html;lastHTML=html;
      const canvas=dialog.querySelector('[data-chronicles-portrait]');
      if(canvas)root.MareChroniclesArt?.portrait(canvas,canvas.dataset.chroniclesPortrait).catch(()=>{canvas.setAttribute('aria-label','Arte indisponível. '+(m.guardian?.name||''));});
      if(focus)dialog.querySelector('[data-chronicles-op="'+focus+'"]')?.focus({preventScroll:true});
    }
    async function execute(op,payload){
      message='';
      const request=controller.execute(op,payload);paint();
      try{await request;hooks.sync?.();}catch(error){
        message=errorMessage(error);
        if(['chronicles_poneglyph_required','chronicles_preparation_changed','chronicles_member_unavailable'].includes(error.code)){
          try{await client.read?.(true);hooks.sync?.();const latest=read();if(latest.reason)message=latest.reason;}catch{/* Existing connection UI owns reconnection. */}
        }
      }
      paint();
    }
    async function challenge(id){
      if(!rules().getGuardian?.(id)&&!client.data?.online?.chronicles?.catalog?.some(g=>g.id===id))return false;
      selected=id;message='';confirmLeave=false;
      const current=client.data?.online?.chronicles?.encounter;
      if(current){selected=current.guardianId;open();paint();return true;}
      // Preparing is an authenticated command. It does not debit inventory.
      await execute('prepare',{guardianId:id});
      if(client.data?.online?.chronicles?.encounter){hooks.close?.();open();paint();return true;}
      if(message)hooks.message?.(message);
      return false;
    }
    function onClick(event){
      const trigger=event.target.closest('[data-chronicles-challenge]');
      if(trigger&&!trigger.disabled){event.preventDefault();void challenge(trigger.dataset.chroniclesChallenge);return;}
      if(!dialog.contains(event.target))return;
      const button=event.target.closest('button');if(!button||button.disabled)return;
      if(button.hasAttribute('data-chronicles-close')){dialog.close();return;}
      if(button.hasAttribute('data-chronicles-confirm-leave')){confirmLeave=true;paint();return;}
      const op=button.dataset.chroniclesOp;if(op)void execute(op,op==='ready'?{ready:button.dataset.ready==='true'}:{});
    }
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    dialog.addEventListener('close',()=>{lastHTML='';root.MareHudHelp?.close?.();root.MareUI?.syncModals?.();if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});});
    hud.addEventListener('click',()=>{open();paint();});
    doc.addEventListener('click',onClick);
    const unsubscribe=client.subscribe(paint);paint();
    const api={challenge,refresh:paint,dispose(){disposed=true;unsubscribe?.();doc.removeEventListener('click',onClick);dialog.remove();hud.remove();}};
    API.active=api;return api;
  }
  const API={model,render,itemDetail,dropHTML,context,createController,mount,duration,errorMessage};
  root.MareChroniclesUI=API;if(typeof module==='object')module.exports=API;
})(globalThis);
