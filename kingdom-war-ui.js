(function(root){
  'use strict';
  const doc=root.document,W=root.MareKingdomWar;
  if(!doc||!W)return;
  const regions=[0,1,2,3,8,4,5,6,7];
  const factions={pirate:'Pirata',marine:'Marinha',revolution:'Revolucionário',revolutionary:'Revolucionário',government:'Governo Mundial'};
  const classes={sword:'Espadachim',brawler:'Lutador',gunner:'Atirador',rogue:'Gatuno',cyborg:'Ciborgue',strategist:'Estrategista',healer:'Curandeiro'};
  const phases={prepare:'Inscrições e preparação',open:'Guerra em andamento',closing:'Últimas resoluções',finished:'Resultado da edição',waiting:'Próxima edição'};
  const assignments={available:'Disponível',reserved:'Reservado',travel:'A caminho',garrison:'Guarnecendo',returning:'Retornando',loading:'Preparando arena',fighting:'Em combate',disconnected:'Desconectado',unregistered:'Sem inscrição',withdrawn:'Fora do elenco'};
  const labels={register:'Inscrever tripulação',presence:'Entrar na preparação',roster:'Salvar elenco',attack:'Atacar ilha',occupy:'Ocupar ilha livre',garrison:'Guarnecer ilha',withdraw:'Retirar guarnição',confirm:'Confirmar guarnição',cancel:'Cancelar ataque','ally-offer':'Propor aliança','ally-accept':'Aceitar aliança','ally-break':'Encerrar aliança','support-accept':'Autorizar apoio'};
  const notices={'provisional':'Ocupação provisória','confirmed':'Domínio confirmado','neutralized':'Território neutralizado','invalid-order':'Ordem perdeu a validade','technical':'Combate anulado','no-attackers':'Atacantes indisponíveis','attack':'Vitória do ataque','defend':'Vitória da defesa'};
  const errors={war_presence_forbidden:'A preparação terminou ou o personagem está indisponível.',war_leave_activity:'Encerre a atividade atual antes de entrar na preparação.',war_member_unavailable:'Um dos membros selecionados mudou de atribuição ou perdeu a conexão.',war_leader_required:'Apenas o líder conectado pode emitir essa ordem.',war_crew_required:'Entre em uma tripulação para participar.',war_order_forbidden:'A fase, a ilha ou a fila mudou. Confira o mapa.',war_garrison_invalid:'É necessário um defensor próprio, conectado e já instalado.',war_garrison_locked:'Guarnição bloqueada nesta etapa.',war_ally_forbidden:'A aliança só pode ser formada durante a preparação com um líder da mesma facção.',war_invalid_members:'Selecione entre 1 e 12 membros válidos para a formação.',war_activity_locked:'Este personagem está inscrito na Guerra dos Reinos.',war_territory_locked:'Este território foi congelado.',war_support_forbidden:'A reserva de apoio expirou ou as condições mudaram.',war_registration_closed:'Inscrições encerradas.',war_unavailable:'O modo ainda está indisponível neste servidor.'};
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const label=id=>W.islands.find(t=>t.id===id)?.name??'';
  const attr=(name,value)=>' data-'+name+'="'+esc(value)+'"';
  const icons={'select-attack':'modes/seven-blades.svg','select-garrison':'crew/command-1.png','select-withdraw':'crew/tabs/members.svg','confirm':'crew/command-2.png',
    'ally-accept':'crew/tabs/recruitment.svg','request-ally':'crew/tabs/recruitment.svg','select-support-accept':'crew/tabs/recruitment.svg'};
  const icon=path=>'<img class="war-action-icon" src="assets/ui/'+path+'" alt="" aria-hidden="true">';
  const btn=(op,caption=labels[op],params='')=>'<button type="button" data-war-op="'+esc(op)+'"'+params+'>'+(icons[op]?icon(icons[op]):'')+esc(caption)+'</button>';
  function flag(hex){
    if(!/^[0-9a-f]{1024}$/.test(hex??''))return '';
    const colors=new Map();
    for(let p=0;p<256;p++){
      const fill=hex.slice(p*4,p*4+4);
      if(fill==='0000')continue;
      colors.set(fill,(colors.get(fill)??'')+'M'+(p%16)+' '+Math.floor(p/16)+'h1v1h-1z');
    }
    return '<svg class="war-flag" aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges">'+[...colors].map(([fill,path])=>'<path fill="#'+fill+'" d="'+path+'"/>').join('')+'</svg>';
  }
  function boot(){
    const menu=doc.getElementById('modesQuickMenu'),trigger=doc.getElementById('modesMenuTrigger');
    if(!menu)return;
    const entry=doc.createElement('button');entry.type='button';entry.setAttribute('role','menuitem');entry.className='war-entry';
    entry.innerHTML='<img class="war-menu-icon" src="assets/ui/crew/command-2.png" alt=""><span>Guerra dos Reinos <small>East Blue</small></span>';
    menu.append(entry);
    const dialog=doc.createElement('dialog');dialog.className='event-dialog kingdom-war';dialog.setAttribute('aria-labelledby','kingdomWarTitle');
    dialog.innerHTML='<header><div><p>Guerra dos Reinos</p><h2 id="kingdomWarTitle">East Blue</h2></div><p class="war-clock"><strong data-war-phase>Carregando…</strong><time></time></p><form method="dialog"><button class="war-close" aria-label="Fechar Guerra dos Reinos">×</button></form></header>'+
      '<p class="war-message" role="status"></p><div class="war-body"><div class="war-map" aria-label="Mapa estratégico de East Blue"></div><aside class="war-orders"></aside></div>'+
      '<section class="war-arena" hidden aria-label="Arena de Impel Down"><header><strong>Impel Down</strong><span data-war-arena-phase></span></header><canvas width="1088" height="672" aria-label="Combate da sua equipe"></canvas></section>'+
      '<details class="war-result"><summary>Classificação e benefícios</summary><div></div></details>';
    dialog.querySelector('.war-body').before(dialog.querySelector('.war-arena'));
    doc.body.append(dialog);
    const map=dialog.querySelector('.war-map'),orders=dialog.querySelector('.war-orders'),message=dialog.querySelector('.war-message'),result=dialog.querySelector('.war-result div');
    const arena=dialog.querySelector('.war-arena'),canvas=arena.querySelector('canvas'),ctx=canvas.getContext('2d');
    let data=null,session=null,selected='loguetown',mode='',selectedIds=new Set(),sending=false,flight=null,received=0,refreshAfter=0,readyFor=null,openedArena=null;
    let priorMap='',priorOrders='',priorRank='',doll=null,raf=0;
    const elapsed=()=>data?data.now+Math.max(0,performance.now()-received):0;
    const seconds=until=>Math.max(0,Math.ceil((until-elapsed())/1000));
    const tempo=until=>{const s=seconds(until);return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');};
    const crew=id=>data?.crews?.find(c=>c.id===id);
    const owned=t=>t?.owner&&t.owner===data?.me?.crew;
    function paintClock(){
      if(!data)return;
      dialog.querySelector('[data-war-phase]').textContent=phases[data.phase];
      const {times}=data,until={waiting:times.nextPrepare,prepare:times.start,open:times.cutoff,closing:times.finish,finished:times.nextPrepare}[data.phase];
      dialog.querySelector('time').textContent=tempo(until);
      for(const node of dialog.querySelectorAll('[data-war-until]'))node.textContent=tempo(+node.dataset.warUntil);
      if(data.arena)arena.querySelector('[data-war-arena-phase]').textContent=({loading:'Preparação',countdown:'Início em',fighting:'Em combate'}[data.arena.phase]??'')+' · '+tempo(data.arena.until);
    }
    function render(){
      if(!data||!dialog.open)return;
      const list=data.islands??[],me=data.me??{},t=list.find(t=>t.id===selected);
      const hash=JSON.stringify([selected,list.map(t=>[t.id,t.owner,t.confirmed,t.window,t.battle?.phase,t.frozen]),data.crews]);
      if(hash!==priorMap){
        priorMap=hash;
        map.innerHTML=regions.map(idx=>{
          const i=W.islands[idx],state=list.find(t=>t.id===i.id),owner=crew(state?.owner),phase=state?.battle?'contestada':state?.window?'Guarnição':owner?'Dominada':'Livre';
          const faction=String(owner?.faction??'neutral').replace(/[^a-z_-]/g,'');
          return '<button type="button" class="war-island" data-faction="'+faction+'" data-stage="'+esc(phase)+'" data-war-island="'+i.id+'" aria-pressed="'+(selected===i.id)+'">'+
            '<span class="war-owner">'+(owner?'<img class="war-flag" src="assets/ui/faction-emblems/'+faction+'.png" alt="">'+flag(owner.flag)+'<b>'+esc(owner.tag?'['+owner.tag+'] '+owner.name:owner.name)+'</b>':'<b>Ilha livre</b>')+'</span>'+
            '<span class="war-island-image" aria-hidden="true" style="--column:'+(idx%3)+';--row:'+Math.floor(idx/3)+'"></span>'+
            '<span class="war-island-name">'+esc(i.name)+'</span><small>'+esc(phase)+(owner&&factions[owner.faction]?' · '+factions[owner.faction]:'')+'</small></button>';
        }).join('');
      }
      const item=W.islands.find(i=>i.id===selected),owners=crew(t?.owner),ally=crew(me.crew)?.ally;
      let actions='';
      if(data.phase==='prepare'){
        if(!me.crew)actions='<p>Entre em uma tripulação para participar.</p>';
        else{
          if(!me.player?.present)actions+=btn('presence');
          if(me.leader&&!me.registered)actions+=btn('register');
          if(me.leader&&me.registered){
            actions+=btn('select-roster','Selecionar elenco');
            if(ally)actions+='<p>Aliada · '+esc(crew(ally)?.name)+'</p>'+btn('ally-break');
            else{
              for(const from of data.offers??[])actions+=btn('ally-accept','Aceitar '+(crew(from)?.name??''),attr('target',from));
              const choices=(data.crews??[]).filter(c=>c.id!==me.crew&&c.faction===crew(me.crew)?.faction&&!c.ally);
              if(choices.length)actions+='<label>Aliança <select data-war-ally>'+choices.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></label>'+btn('request-ally',labels['ally-offer']);
            }
          }
        }
      }
      if(me.leader&&me.registered&&t&&!t.frozen){
        const ownOrder=t.queue?.some(o=>o.crew===me.crew);
        if(owned(t)&&!t.battle){
          actions+=btn('select-garrison',labels.garrison)+btn('select-withdraw',labels.withdraw);
          if(t.window)actions+=btn('confirm');
        }
        if(data.phase==='open'&&!owned(t)&&(!ally||t.owner!==ally)&&!ownOrder&&t.battle?.crew!==me.crew)actions+=btn('select-attack',t.owner?labels.attack:labels.occupy);
        if(ownOrder)actions+=btn('cancel');
        for(const s of data.support??[])if(s.crew===ally&&s.territory===selected)actions+=btn('select-support-accept',labels['support-accept'],attr('target',s.id));
      }
      const info='<h3>'+esc(item.name)+'</h3><p class="war-perk">'+esc(item.label)+' <b>'+esc(formatBenefit(item))+'</b></p>'+
        (owners?'<p>'+flag(owners.flag)+esc(owners.name)+'</p>':'')+(t?.window?'<p>Prazo da guarnição <time data-war-until="'+t.window.until+'"></time></p>':'');
      const chosenMode=mode.split(':')[0], target=mode.split(':')[1];
      const states=data.roster?.filter(p=>data.phase==='prepare'?p.present:me.roster?.includes(p.id))??[];
      for(const id of selectedIds)if(!states.some(p=>p.id===id&&p.online&&(chosenMode==='withdraw'?(p.at===selected&&['garrison','travel'].includes(p.state)):p.state==='available')))selectedIds.delete(id);
      const canSelect=p=>p.online&&(chosenMode==='withdraw'?(p.at===selected&&['garrison','travel'].includes(p.state)):p.state==='available');
      const roster=states.map(p=>{
        const where=p.at?label(p.at)||'ordem confirmada':'',status=!p.online?'Desconectado':assignments[p.state]??p.state;
        return '<li><label>'+(chosenMode?'<input type="checkbox" name="war-member" value="'+esc(p.id)+'" '+(canSelect(p)?'':'disabled')+(selectedIds.has(p.id)?' checked':'')+'>':'')+
          '<span><strong>'+esc(p.name)+'</strong><small>'+esc(classes[p.classId]??p.classId)+' · Nv. '+esc(p.level)+'</small></span></label><small>'+esc(status+(where?' · '+where:''))+(p.until?' <time data-war-until="'+p.until+'"></time>':'')+'</small></li>';
      }).join('');
      const queue=t?.queue?.map((o,i)=>'<li>'+esc((i+1)+'. '+(crew(o.crew)?.name??'Tripulação')+' · '+o.count+' aguardando')+'</li>').join('');
      const battle=t?.battle?'<p>'+esc(crew(t.battle.crew)?.name)+' · '+t.battle.attackers+' × '+t.battle.defenders+' <time data-war-until="'+t.battle.until+'"></time></p>':'';
      const knownTarget=(chosenMode==='support-accept'?attr('target',target):'');
      const optSupport=ally&&['garrison','attack'].includes(chosenMode)?'<label><input type="checkbox" name="war-support"> Solicitar apoio aliado</label>':'';
      const orderHtml=info+'<div class="war-actions">'+actions+'</div><details '+(queue||battle?'open':'')+'><summary>Ordens de ataque</summary>'+battle+(queue?'<ol>'+queue+'</ol>':'<p>Fila vazia.</p>')+'</details>'+
        '<h4>Elenco</h4>'+(roster?'<ul class="war-roster">'+roster+'</ul>':'<p>Sem participantes registrados.</p>')+
        (chosenMode?'<div class="war-actions">'+optSupport+btn('apply',labels[chosenMode]??'Confirmar',knownTarget)+btn('dismiss','Voltar')+'</div>':'');
      if(orderHtml!==priorOrders){const opts=orders.querySelector('[data-war-ally]')?.value,oldSupport=orders.querySelector('[name=war-support]')?.checked;priorOrders=orderHtml;orders.innerHTML=orderHtml;
        if(opts&&orders.querySelector('[data-war-ally] option[value="'+CSS.escape(opts)+'"]'))orders.querySelector('[data-war-ally]').value=opts;
        if(oldSupport&&orders.querySelector('[name=war-support]'))orders.querySelector('[name=war-support]').checked=true;
      }
      const rank=(data.ranking??[]).map(c=>'<li><b>'+c.rank+'º</b> '+flag(c.flag)+esc((c.tag?'['+c.tag+'] ':'')+c.name)+' <small>'+esc(factions[c.faction]??c.faction)+' · '+esc(c.islands.map(label).join(', ')||'Sem ilhas')+'</small></li>').join('');
      const news=(data.notes??[]).slice(-4).reverse().map(n=>'<li>'+esc(label(n.island)+' · '+(notices[n.reason]??n.reason))+'</li>').join('');
      const rankHtml=(rank?'<ol>'+rank+'</ol>':'<p>Resultado definitivo sábado às 14h34, horário de Brasília.</p>')+'<ul class="war-benefits">'+W.islands.map(i=>'<li><b>'+esc(i.name)+'</b><span>'+esc(i.label)+' '+esc(formatBenefit(i))+'</span></li>').join('')+'</ul>'+(news?'<ul>'+news+'</ul>':'');
      if(rankHtml!==priorRank){priorRank=rankHtml;result.innerHTML=rankHtml;}
      arena.hidden=!data.arena;
      if(!raf&&data.arena)raf=requestAnimationFrame(drawArena);
      paintClock();
    }
    function formatBenefit(i){return i.value>=1?i.value.toLocaleString('pt-BR'):'+'+Math.round(i.value*100)+'%';}
    function drawArena(){
      raf=0;
      const active=data?.arena,stage=root.MareImpel;
      if(!dialog.open||!active||!stage)return;
      const scale=canvas.width/stage.map.width;
      ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,stage.map.width,stage.map.height);
      if(stage.image?.complete&&stage.image.naturalWidth)ctx.drawImage(stage.image,0,0,stage.map.width,stage.map.height);
      doll??=root.MarePaperDoll96Lobby?.create({onChange:()=>{}});
      const visible=new Set();
      for(const a of [...active.actors].sort((a,b)=>a.hero.y-b.hero.y)){
        if(a.hp<=0)continue;
        visible.add(active.id+':'+a.id);
        const {x,y,direction,moving}=a.hero,pose=a.pose,progress=pose?Math.max(0,Math.min(.99,(elapsed()-pose.startedAt)/(pose.duration*1000))):0;
        const action=pose?(pose.weaponless?'attack-unarmed':pose.skillIndex!=null?'skill':'attack'):moving?'walk':'idle';
        const facing=({left:'west',right:'east',back:'north',front:'south'})[pose?.direction??direction];
        const peer={...a,id:active.id+':'+a.id,preferences:{hideHeadgear:a.hideHeadgear}};
        const form=a.transformed&&root.MareZoanArt?.draw(ctx,a.fruitId,x,y,{action:pose?'attack':moving?'walk':'idle',direction:pose?.direction??direction,time:elapsed()/1000,progress:pose?progress:null});
        if(!form)doll?.drawPeer(ctx,peer,{scene:'hunt',action,direction:facing,time:elapsed()/1000,progress,weaponless:pose?.weaponless,freeHandPower:pose?.weaponless,skillIndex:pose?.skillIndex,classId:a.classId,x,y});
        ctx.fillStyle='#0b1014';ctx.fillRect(x-34,y-124,68,7);
        ctx.fillStyle=a.side==='attack'?'#ef8272':'#8dc1ff';ctx.fillRect(x-34,y-124,68*Math.min(1,a.hp/a.maxHP),7);
        ctx.font='bold 20px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#111';ctx.lineWidth=4;
        ctx.strokeText(a.name,x,y-132);ctx.fillText(a.name,x,y-132);
      }
      if(active.phase==='loading')for(const a of active.preview??[]){
        const id=active.id+':'+a.id;visible.add(id);
        doll?.drawPeer(ctx,{...a,id,preferences:{hideHeadgear:a.hideHeadgear}},{scene:'hunt',action:'idle',direction:'south',time:0,x:-1000,y:-1000});
      }
      doll?.retainPeers?.(visible);
      raf=requestAnimationFrame(drawArena);
    }
    async function read(){
      const s=root.MareGameSession,id=s?.data?.character?.id;
      if(!id||flight)return;
      if(session!==s){session=s;data=null;readyFor=null;}
      flight=s.api('/v1/characters/'+id+'/kingdom-war');
      try{
        const state=await flight;
        if(s!==root.MareGameSession||id!==s.data?.character?.id)return;
        data=state;received=performance.now();render();
        if(dialog.open&&state.arena?.phase==='loading'&&!state.arena.ready&&readyFor!==state.arena.id&&!sending){
          const image=root.MareImpel?.image;
          if(image?.complete&&image.naturalWidth){
            readyFor=state.arena.id;
            if(!await send({op:'ready',target:readyFor}))readyFor=null;
          }
        }
      }catch(error){if(dialog.open&&!data)message.textContent=errors[error.code]||'Entre no modo online para acompanhar a guerra.';}
      finally{flight=null;}
    }
    async function send(payload){
      const s=root.MareGameSession;if(sending||!s?.controlled)return false;
      sending=true;message.textContent='';
      try{await s.command('war.execute',payload);mode='';selectedIds.clear();return true;}
      catch(error){message.textContent=errors[error.code]||'Não foi possível confirmar a ordem. Atualize o mapa e tente novamente.';return false;}
      finally{sending=false;refreshAfter=0;render();}
    }
    function selectIsland(id){
      selected=id;mode='';selectedIds.clear();render();orders.querySelector('h3')?.scrollIntoView({block:'nearest'});
    }
    function tick(){
      paintClock();
      if(!dialog.open&&!data?.me?.player?.present&&!(data?.me?.leader&&data.me.registered))return;
      if(data?.arena&&openedArena!==data.arena.id){openedArena=data.arena.id;if(!dialog.open){dialog.showModal();render();}}
      if(data?.phase==='finished'&&!dialog.open)return;
      if(performance.now()<refreshAfter)return;
      refreshAfter=performance.now()+(data?.arena?325:1600);
      void read();
    }
    let observed=null;
    function observeSession(){
      const s=root.MareGameSession,id=s?.data?.character?.id;
      if(!id){observed=null;return;}
      if(id===observed)return;
      observed=id;data=null;readyFor=null;openedArena=null;refreshAfter=0;
      void read();
    }
    root.setInterval(observeSession,1000);
    root.setInterval(tick,250);
    entry.addEventListener('click',()=>{
      menu.classList.add('hidden');trigger?.setAttribute('aria-expanded','false');
      message.textContent='';dialog.showModal();refreshAfter=0;

      tick();render();
    });
    dialog.addEventListener('close',()=>{entry.focus();doll?.retainPeers?.(new Set());});
    map.addEventListener('contextmenu',e=>{const item=e.target.closest('[data-war-island]');if(item){e.preventDefault();selectIsland(item.dataset.warIsland);}});
    map.addEventListener('click',e=>{const item=e.target.closest('[data-war-island]');if(item)selectIsland(item.dataset.warIsland);});
    orders.addEventListener('change',e=>{
      if(e.target.name!=='war-member')return;
      if(e.target.checked){if(selectedIds.size>=W.rules.team){e.target.checked=false;return;}selectedIds.add(e.target.value);}else selectedIds.delete(e.target.value);
    });
    orders.addEventListener('click',e=>{
      const button=e.target.closest('[data-war-op]');if(!button)return;
      const op=button.dataset.warOp;
      if(op.startsWith('select-')){
        mode=op.slice(7)+(button.dataset.target?':'+button.dataset.target:'');
        selectedIds=new Set(op==='select-roster'?data.me.selected??[]:[]);render();return;
      }
      if(op==='dismiss'){mode='';selectedIds.clear();render();return;}
      if(op==='apply'){
        const [kind,target]=mode.split(':'),members=[...selectedIds];
        if(!members.length){message.textContent='Selecione os membros da formação.';return;}
        void send({op:kind,members,...(['withdraw','garrison','attack'].includes(kind)?{territory:selected}:{}),...(target?{target}:{}),...(orders.querySelector('[name=war-support]')?.checked?{support:true}:{})});
      }else if(op==='request-ally'){void send({op:'ally-offer',target:orders.querySelector('[data-war-ally]')?.value});}
      else void send({op,...(['confirm','cancel'].includes(op)?{territory:selected}:{}),...(button.dataset.target?{target:button.dataset.target}:{})});
    });
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(globalThis);
