(function(root){
  'use strict';
  const doc=root.document,W=root.MareKingdomWar;
  if(!doc||!W)return;
  // Order follows the map from left to right, with Loguetown at the center.
  const regions=[[0,15,14,89,-2],[1,49,13,91,-2],[2,84,14,87,-2],
    [3,15,43,94,0],[8,50,43,95,0],[4,84,43,97,-7],
    [5,15,75,102,0],[6,49,75,106,0],[7,84,75,103,-5]];
  const coastBoxes=[[0,0,463,248],[475,0,1005,245],[1024,0,1536,249],[0,280,459,558],[458,257,1076,566],[1070,280,1536,556],[0,580,478,872],[477,580,1020,880],[1025,585,1536,885]];
  const resultTime=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function coastMask(id){
    const n=regions.findIndex(([idx])=>W.islands[idx].id===id);
    if(n<0)return '';
    const [x,y,r,b]=coastBoxes[n];
    return '<span class="war-coast" aria-hidden="true" style="left:'+x/1536*100+'%;top:'+y/1024*100+'%;width:'+(r-x)/1536*100+'%;height:'+(b-y)/1024*100+'%;--coast:url(assets/ui/war-v4/coast-'+n+'.png)"></span>';
  }
  const shortNames={conomi:'Arlong Park','rare-animals':'Ilha dos Animais Raros'};
  const perkNames={defense:'defesa',hp:'vida máx.',drop:'mult. drop',attack:'ataque',energy:'energia máx.',combatXp:'XP de combate',skillDamage:'dano de habilidades'};
  const mapBenefit=i=>i.value>=1?i.value.toLocaleString('pt-BR')+' '+(i.benefit==='berry'?'Berry':'XP')+'/h':
    '+'+Math.round(i.value*100)+'% '+perkNames[i.benefit];
  const factions={pirate:'Pirata',marine:'Marinha',revolution:'Revolucionário',revolutionary:'Revolucionário',government:'Governo Mundial'};
  const classes={sword:'Espadachim',brawler:'Lutador',gunner:'Atirador',rogue:'Gatuno',cyborg:'Ciborgue',strategist:'Estrategista',healer:'Curandeiro'};
  const phases={prepare:'Inscrições e preparação',open:'Guerra em andamento',closing:'Últimas resoluções',finished:'Resultado da edição',waiting:'Próxima edição'};
  const assignments={available:'Disponível',reserved:'Reservado',travel:'A caminho',garrison:'Guarnecendo',returning:'Retornando',loading:'Preparando arena',fighting:'Em combate',disconnected:'Desconectado',unregistered:'Sem inscrição',withdrawn:'Fora do elenco'};
  const labels={register:'Inscrever tripulação',presence:'Entrar na preparação',roster:'Salvar elenco',attack:'Atacar ilha',occupy:'Ocupar ilha livre',garrison:'Guarnecer ilha',withdraw:'Retirar guarnição',confirm:'Confirmar guarnição',cancel:'Cancelar ataque','ally-offer':'Propor aliança','ally-accept':'Aceitar aliança','ally-break':'Encerrar aliança','support-accept':'Autorizar apoio'};
  const notices={'island-limit':'Limite de ilhas atingido','provisional':'Ocupação provisória','confirmed':'Domínio confirmado','neutralized':'Território neutralizado','invalid-order':'Ordem perdeu a validade','technical':'Combate anulado','no-attackers':'Atacantes indisponíveis','attack':'Vitória do ataque','defend':'Vitória da defesa'};
  const errors={war_island_limit:'Sua tripulação atingiu o limite de '+W.rules.territoryLimit+' ilhas.',war_presence_forbidden:'A preparação terminou ou o personagem está indisponível.',war_leave_activity:'Encerre a atividade atual antes de entrar na preparação.',war_member_unavailable:'Um dos membros selecionados mudou de atribuição ou perdeu a conexão.',war_leader_required:'Apenas o líder conectado pode emitir essa ordem.',war_crew_required:'Entre em uma tripulação para participar.',war_order_forbidden:'A fase, a ilha ou a fila mudou. Confira o mapa.',war_garrison_invalid:'É necessário um defensor próprio, conectado e já instalado.',war_garrison_locked:'Guarnição bloqueada nesta etapa.',war_ally_forbidden:'A aliança só pode ser formada durante a preparação com um líder da mesma facção.',war_invalid_members:'Selecione entre 1 e 12 membros válidos para a formação.',war_activity_locked:'Este personagem está inscrito na Guerra dos Reinos.',war_territory_locked:'Este território foi congelado.',war_support_forbidden:'A reserva de apoio expirou ou as condições mudaram.',war_registration_closed:'Inscrições encerradas.',war_unavailable:'O modo ainda está indisponível neste servidor.'};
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
    entry.dataset.notification='kingdomWar';
    entry.innerHTML='<img class="war-menu-icon" src="assets/ui/crew/command-2.png" alt=""><span>Guerra dos Reinos</span>';
    menu.append(entry);
    const dialog=doc.createElement('dialog');dialog.className='event-dialog kingdom-war';dialog.setAttribute('aria-labelledby','kingdomWarTitle');
    dialog.innerHTML='<header class="war-header"><div class="war-title"><p>Guerra dos Reinos</p><h2 id="kingdomWarTitle">East Blue</h2></div><div class="war-header-tools">'+
      '<p class="war-clock"><strong data-war-phase>Carregando…</strong><time></time></p><nav aria-label="Seções da Guerra dos Reinos" class="war-tabs">'+
      '<button type="button" data-war-view="map" aria-controls="kingdomWarMap" aria-pressed="true">Mapa</button>'+
      '<button type="button" data-war-view="ranking" aria-controls="kingdomWarRanking" aria-pressed="false">Classificação</button></nav>'+
      '<form method="dialog"><button class="war-close" aria-label="Fechar Guerra dos Reinos">×</button></form></div></header>'+
      '<p class="war-message" role="status"></p><div id="kingdomWarMap"><section class="war-arena" hidden aria-label="Arena da Guerra dos Reinos"><header class="war-arena-heading"><div><strong data-war-arena-name>Arena da Guerra dos Reinos</strong><span data-war-arena-phase></span></div><div class="war-arena-controls" aria-label="Visualização da arena"><button type="button" data-war-arena-camera aria-pressed="false">Seguir personagem</button><button type="button" data-war-arena-motion aria-pressed="false">Pausar ambiente</button></div></header><p class="war-arena-status" data-war-arena-status role="status"></p><canvas width="1088" height="726" aria-label="Combate da sua equipe">Combate automático entre ataque e defesa. As equipes estão listadas abaixo.</canvas><div class="war-arena-teams"></div></section>'+
      '<div class="war-body"><div class="war-map" aria-label="Mapa estratégico de East Blue"></div><aside class="war-orders"></aside></div></div>'+
      '<section id="kingdomWarRanking" class="war-result" aria-label="Classificação e tripulações" hidden></section>';
    doc.body.append(dialog);
    const map=dialog.querySelector('.war-map'),orders=dialog.querySelector('.war-orders'),message=dialog.querySelector('.war-message'),result=dialog.querySelector('#kingdomWarRanking'),strategy=dialog.querySelector('#kingdomWarMap');
    const arena=dialog.querySelector('.war-arena'),canvas=arena.querySelector('canvas'),ctx=canvas.getContext('2d');
    const presentation=root.MareKingdomWarPresentation?.create();
    const resultTracker=root.MarePvpResultEvents?.createKingdomWarTracker();
    let data=null,session=null,selected='loguetown',mode='',selectedIds=new Set(),sending=false,flight=null,received=0,refreshAfter=0,readyFor=null,openedArena=null,view='map',drawerExpanded=false;
    let priorMap='',priorOrders='',priorRank='',priorTeams='',doll=null,raf=0,portraitPainter=null,portraitRenderer=null,portraitFrame=0,actorPresentation=null;
    let preparingFor=null,cameraMode=root.matchMedia('(max-width: 600px)').matches?'follow':'overview',environmentPaused=false;
    const warmedForms=new Set();
    const reducedMotion=root.matchMedia('(prefers-reduced-motion: reduce)');
    const elapsed=()=>data?data.now+Math.max(0,performance.now()-received):0;
    const seconds=until=>Math.max(0,Math.ceil((until-elapsed())/1000));
    const tempo=until=>{const s=seconds(until);return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');};
    const crew=id=>data?.crews?.find(c=>c.id===id);
    const owned=t=>t?.owner&&t.owner===data?.me?.crew;
    function paintClock(){
      if(!data)return;
      if(dialog.dataset.warPhase!==data.phase)dialog.dataset.warPhase=data.phase;
      dialog.querySelector('[data-war-phase]').textContent=phases[data.phase]??'Aguardando atualização';
      const times=data.times??{},until={waiting:times.nextPrepare,prepare:times.start,open:times.cutoff,closing:times.finish,finished:times.nextPrepare}[data.phase];
      dialog.querySelector('time').textContent=Number.isFinite(until)&&Number.isFinite(elapsed())?tempo(until):'—';
      for(const node of dialog.querySelectorAll('[data-war-until]'))node.textContent=tempo(+node.dataset.warUntil);
      if(data.arena)arena.querySelector('[data-war-arena-phase]').textContent=({loading:'Preparação',countdown:'Início em',fighting:'Em combate'}[data.arena.phase]??'')+' · '+tempo(data.arena.until);
    }
    function render(){
      if(!data||!dialog.open)return;
      const list=data.islands??[],me=data.me??{},t=list.find(t=>t.id===selected);
      const hash=JSON.stringify([selected,list.map(t=>[t.id,t.owner,t.confirmed,t.window,t.battle?.phase,t.frozen]),data.crews]);
      if(hash!==priorMap){
        priorMap=hash;
        map.innerHTML=coastMask(selected)+regions.map(([idx,x,y,pinY,ownerY])=>{
          const i=W.islands[idx],state=list.find(t=>t.id===i.id),owner=crew(state?.owner);
          const stage=state?.battle?'contestada':state?.window?'garrison':owner?'dominated':'free';
          const phase={contestada:'Em disputa',garrison:'Guarnição',dominated:'Dominada',free:'Ilha livre'}[stage];
          const faction=String(owner?.faction??'neutral').replace(/[^a-z_-]/g,'');
          const perk=mapBenefit(i),name=shortNames[i.id]??i.name;
          const crewName=owner?(owner.tag?'['+owner.tag+'] ':'')+owner.name:'';
          const description=[i.name,perk,phase,crewName,factions[owner?.faction]].filter(Boolean).join(' · ');
          return '<button type="button" class="war-island" data-faction="'+faction+'" data-stage="'+stage+'" data-war-island="'+i.id+'" aria-pressed="'+(selected===i.id)+'" aria-label="'+esc(description)+'" style="--island-x:'+x+'%;--island-y:'+y+'%;--pin-y:'+pinY+'%;--owner-y:'+ownerY+'%">'+
            (owner?'<span class="war-owner" title="'+esc(crewName)+'"><img class="war-flag" src="assets/ui/faction-emblems/'+faction+'.png" alt="">'+flag(owner.flag)+(owner.tag?'<b class="war-owner-tag">'+esc(owner.tag)+'</b>':'')+'<b class="war-owner-name">'+esc(owner.name)+'</b></span>':'')+
            '<span class="war-pin" aria-hidden="true"><span class="war-island-name">'+esc(name)+'</span><span class="war-island-perk"><img alt="" src="assets/ui/war-v4/perk-'+i.benefit+'.webp">'+esc(perk)+'</span>'+
            (stage==='contestada'||stage==='garrison'?'<span class="war-island-state">'+esc(phase)+'</span>':'')+'</span></button>';
        }).join('');
      }
      const item=W.islands.find(i=>i.id===selected),owners=crew(t?.owner),ally=crew(me.crew)?.ally;
      const held=list.filter(owned).length;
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
        if(data.phase==='open'&&!owned(t)&&(!ally||t.owner!==ally)&&!ownOrder&&t.battle?.crew!==me.crew){
          actions+=held<W.rules.territoryLimit?btn('select-attack',t.owner?labels.attack:labels.occupy):
            '<small class="war-limit">Sua tripulação já ocupa '+W.rules.territoryLimit+' ilhas.</small>';
        }
        if(ownOrder)actions+=btn('cancel');
        for(const s of data.support??[])if(s.crew===ally&&s.territory===selected)actions+=btn('select-support-accept',labels['support-accept'],attr('target',s.id));
      }
      const territoryStatus=t?.battle?['contested','Em disputa']:t?.window?['garrison','Guarnição']:owners?['controlled','Sob domínio']:['free','Ilha livre'];
      orders.dataset.drawerOpen=String(drawerExpanded);
      const drawerControl='<button type="button" class="war-drawer-toggle" data-war-op="drawer" aria-expanded="'+drawerExpanded+
        '" aria-controls="kingdomWarOrders" aria-label="'+(drawerExpanded?'Recolher detalhes':'Abrir detalhes')+'"></button>';
      const info='<div class="war-territory-heading"><div class="war-territory-title"><h3>'+esc(item.name)+'</h3>'+drawerControl+'</div><p class="war-territory-meta">'+
        '<span class="war-territory-status" data-status="'+territoryStatus[0]+'">'+territoryStatus[1]+'</span>'+
        (owners?'<span class="war-dominant" data-faction="'+esc(owners.faction ?? '')+'">'+flag(owners.flag)+esc(owners.name)+'</span>':'')+
        '<b class="war-perk">'+esc(mapBenefit(item))+'</b></p>'+(t?.window?'<p>Prazo da guarnição <time data-war-until="'+t.window.until+'"></time></p>':'')+'</div>';
      const chosenMode=mode.split(':')[0], target=mode.split(':')[1];
      const states=data.roster?.filter(p=>data.phase==='prepare'?p.present:me.roster?.includes(p.id))??[];
      for(const id of selectedIds)if(!states.some(p=>p.id===id&&p.online&&(chosenMode==='withdraw'?(p.at===selected&&['garrison','travel'].includes(p.state)):p.state==='available')))selectedIds.delete(id);
      const canSelect=p=>p.online&&(chosenMode==='withdraw'?(p.at===selected&&['garrison','travel'].includes(p.state)):p.state==='available');
      const roster=states.map(p=>{
        const where=p.at?label(p.at)||'ordem confirmada':'',status=!p.online?'Desconectado':assignments[p.state]??p.state;
        return '<li><label>'+(chosenMode?'<input type="checkbox" name="war-member" value="'+esc(p.id)+'" '+(canSelect(p)?'':'disabled')+(selectedIds.has(p.id)?' checked':'')+'>':'')+
          avatar(p)+'<span><strong>'+esc(p.name)+'</strong><small>'+esc(classes[p.classId]??p.classId)+' · Nv. '+esc(p.level)+'</small></span></label><small class="war-player-state'+(p.online&&p.state==='available'?' is-available':'')+'">'+esc(status+(where?' · '+where:''))+(p.until?' <time data-war-until="'+p.until+'"></time>':'')+'</small></li>';
      }).join('');
      const queue=t?.queue?.map((o,i)=>'<li>'+esc((i+1)+'. '+(crew(o.crew)?.name??'Tripulação')+' · '+o.count+' aguardando')+'</li>').join('');
      const battle=t?.battle?'<p>'+esc(crew(t.battle.crew)?.name)+' · '+t.battle.attackers+' × '+t.battle.defenders+' <time data-war-until="'+t.battle.until+'"></time></p>':'';
      const knownTarget=(chosenMode==='support-accept'?attr('target',target):'');
      const optSupport=ally&&['garrison','attack'].includes(chosenMode)?'<label><input type="checkbox" name="war-support"> Solicitar apoio aliado</label>':'';
      const readyCount=states.filter(p=>p.online&&p.state==='available').length;
      const orderHtml=info+'<div id="kingdomWarOrders" class="war-drawer-content"><div class="war-actions">'+actions+'</div>'+
        '<div class="war-roster-heading"><h4>Elenco</h4>'+(states.length?'<span class="war-count">'+readyCount+'/'+states.length+' disponíveis</span>':'')+'</div>'+(roster?'<ul class="war-roster">'+roster+'</ul>':'<p>Sem participantes registrados.</p>')+
        (chosenMode?'<div class="war-actions">'+optSupport+btn('apply',labels[chosenMode]??'Confirmar',knownTarget)+btn('dismiss','Voltar')+'</div>':'')+
        '<details '+(queue||battle?'open':'')+'><summary>Ordens de ataque <span class="war-count">'+(t?.queue?.length??0)+'</span></summary>'+battle+(queue?'<ol>'+queue+'</ol>':'<p>Fila vazia.</p>')+'</details></div>';
      if(orderHtml!==priorOrders){const opts=orders.querySelector('[data-war-ally]')?.value,oldSupport=orders.querySelector('[name=war-support]')?.checked;priorOrders=orderHtml;orders.innerHTML=orderHtml;
        if(opts&&orders.querySelector('[data-war-ally] option[value="'+CSS.escape(opts)+'"]'))orders.querySelector('[data-war-ally]').value=opts;
        if(oldSupport&&orders.querySelector('[name=war-support]'))orders.querySelector('[name=war-support]').checked=true;
      }
      if(view==='ranking'){
        const final=data.phase==='finished',rank=data.ranking??[];
        const crews=(data.crews??[]).filter(c=>data.phase==='prepare'||c.valid);
        const standings=final?rank:crews.map(c=>({...c,islands:list.filter(i=>i.confirmed===c.id).map(i=>i.id)}))
          .sort((a,b)=>b.islands.length-a.islands.length||a.name.localeCompare(b.name,'pt-BR'));
        const status=final?'Resultado definitivo':'Domínio atual';
        const rankRows=standings.map(c=>{
          const ally=crew(crew(c.id)?.ally),faction=factions[c.faction]??'';
          return '<li data-faction="'+esc(c.faction ?? '')+'">'+(final?'<span class="war-placement">'+c.rank+'º</span>':'')+flag(c.flag)+
            '<span class="war-crew-name"><b>'+esc((c.tag?'['+c.tag+'] ':'')+c.name)+'</b><small>'+esc(faction+(ally?' · Aliada: '+ally.name:''))+'</small></span>'+
            '<span class="war-held"><b>'+c.islands.length+'</b> '+(c.islands.length===1?'ilha':'ilhas')+
            '<small>'+esc(c.islands.map(label).join(', ')||'Sem domínio')+'</small></span></li>';
        }).join('');
        const news=(data.notes??[]).slice(-5).reverse().map(n=>'<li>'+esc(label(n.island)+' · '+(notices[n.reason]??n.reason))+'</li>').join('');
        const coin=root.MareHierarchy?.coin,reward=data.participationReward;
        const rewardLine=reward?.delivered?'Enviada ao Correio':reward?.eligible?'Participação confirmada':'Por participação efetiva';
        const participation=coin?'<section class="war-reward-panel"><h3>Recompensa de participação</h3><div class="war-coin"><img src="'+esc(coin.icon_path)+'" alt="" width="34" height="34"><span><b>'+W.rules.participationCoins+' × '+esc(coin.name)+'</b><small>'+rewardLine+'</small></span></div></section>':'';
        const rankHtml='<div class="war-rank-layout"><section class="war-rank-table"><header><div><h3>Tripulações</h3><p>'+esc(status)+'</p></div>'+
          '<span>'+standings.length+(standings.length===1?' inscrita · ':' inscritas · ')+list.filter(i=>i.confirmed).length+'/9 ilhas em domínio</span></header>'+
          (rankRows?'<ol>'+rankRows+'</ol>':'<p>Nenhuma tripulação inscrita nesta edição.</p>')+
          (final||!Number.isFinite(data.times?.finish)?'':'<p class="war-rank-note">Resultado definitivo às '+resultTime.format(data.times.finish).replace(':','h')+', horário de Brasília.</p>')+'</section>'+
          '<aside class="war-rank-side"><section class="war-benefit-panel"><h3>Benefícios territoriais</h3><ul class="war-benefits">'+W.islands.map(i=>'<li><b>'+esc(shortNames[i.id]??i.name)+'</b><span>'+esc(mapBenefit(i))+'</span></li>').join('')+'</ul></section>'+
          participation+(news?'<section class="war-recent-panel"><h3>Últimas ordens</h3><ul class="war-recent">'+news+'</ul></section>':'')+'</aside></div>';
        if(rankHtml!==priorRank){priorRank=rankHtml;result.innerHTML=rankHtml;}
      }
      arena.hidden=!data.arena;
      prepareArena();
      paintArenaStatus();
      renderArenaTeams();
      refreshPortraits();
      requestArenaFrame();
      paintClock();
    }
    function avatar(p){
      const initial=Array.from(p.name??'')[0]??'';
      return '<span class="war-avatar" aria-hidden="true"><span>'+esc(initial)+'</span>'+
        '<canvas width="48" height="52" data-war-portrait="'+esc(p.id)+'"></canvas></span>';
    }
    function refreshPortraits(){
      if(!dialog.open||view!=='map'||!root.MareSocialUI||!root.MarePaperDoll96Lobby)return;
      portraitPainter??=root.MareSocialUI.createPortraits((ctx,p,{x,y})=>{
        portraitRenderer??=root.MarePaperDoll96Lobby.create({sharedLobby:true,onChange:()=>{
          if(!portraitFrame)portraitFrame=requestAnimationFrame(()=>{portraitFrame=0;refreshPortraits();});
        }});
        const actor=root.MarePaperDoll96Lobby.portraitPlayer({...p,preferences:{hideHeadgear:p.hideHeadgear}});
        return portraitRenderer.draw(ctx,actor,{scene:'lobby',action:'idle',direction:'south',time:0,x,y,scale:.77,consumer:'social-portrait'});
      });
      const people=new Map([...(data?.roster??[]),...(data?.arena?.preview??[]),...(data?.arena?.actors??[])].map(p=>[p.id,p]));
      for(const surface of dialog.querySelectorAll('canvas[data-war-portrait]')){
        const player=people.get(surface.dataset.warPortrait);
        if(player?.appearance96)portraitPainter(surface,player);
      }
    }
    function renderArenaTeams(){
      const target=arena.querySelector('.war-arena-teams');
      const actors=data?.arena?.actors?.length?data.arena.actors:data?.arena?.preview??[];
      const html=['attack','defend'].map(side=>{
        const members=actors.filter(a=>a.side===side);
        if(!members.length)return '';
        return '<section data-side="'+side+'"><b>'+(side==='attack'?'Ataque':'Defesa')+'</b><div>'+
          members.map(p=>'<span title="'+esc(p.name)+'" class="war-fighter'+(p.hp===0?' defeated':'')+'">'+avatar(p)+'</span>').join('')+'</div></section>';
      }).join('');
      if(html!==priorTeams){priorTeams=html;target.innerHTML=html;}
    }
    function showView(next){
      view=next;
      if(view!=='map')pauseArena();
      strategy.hidden=view!=='map';result.hidden=view!=='ranking';
      for(const tab of dialog.querySelectorAll('[data-war-view]'))tab.setAttribute('aria-pressed',String(tab.dataset.warView===view));
      render();
    }
    function requestArenaFrame(){
      if(!raf&&dialog.open&&view==='map'&&data?.arena&&!doc.hidden)raf=requestAnimationFrame(drawArena);
    }
    function pauseArena(){
      presentation?.pause(elapsed()/1000);
      if(raf){cancelAnimationFrame(raf);raf=0;}
    }
    function paintArenaStatus(){
      const active=data?.arena;if(!active)return;
      const name=presentation?.name(active.mapId)??'Arena indisponível';
      arena.querySelector('[data-war-arena-name]').textContent=name;
      arena.setAttribute('aria-label','Arena de '+name);
      canvas.setAttribute('aria-label',name+' · Combate automático da sua equipe');
      const state=presentation?.state(active.mapId)??'unsupported';
      const text=state==='ready'?'':state==='loading'?'Carregando o cenário da arena…':state==='failed'?'O cenário não carregou. Reabra o jogo para tentar novamente.':'Esta arena precisa de uma versão atualizada do jogo.';
      const status=arena.querySelector('[data-war-arena-status]');
      if(status.textContent!==text)status.textContent=text;
      status.hidden=!text;
      const camera=arena.querySelector('[data-war-arena-camera]'),motion=arena.querySelector('[data-war-arena-motion]');
      camera.setAttribute('aria-pressed',String(cameraMode==='follow'));
      motion.setAttribute('aria-pressed',String(environmentPaused));
      camera.disabled=motion.disabled=state!=='ready';
    }
    function prepareArena(){
      const active=data?.arena,s=session,id=s?.data?.character?.id;
      if(!presentation)return;
      if(!active){
        // Start the art download while teams prepare, before the server's
        // twenty-second arena loading window begins.
        if(data?.phase==='prepare'||data?.phase==='open')void presentation.prepare(W.rules.arena);
        return;
      }
      const target=active.id,mapId=active.mapId,key=target+':'+mapId;
      if(preparingFor===key)return;
      preparingFor=key;
      void presentation.prepare(mapId).then(ready=>{
        if(s!==session||s!==root.MareGameSession||id!==s.data?.character?.id||data?.arena?.id!==target||data.arena.mapId!==mapId)return;
        paintArenaStatus();requestArenaFrame();
        if(ready)void acknowledgeReady();
      });
    }
    async function acknowledgeReady(){
      const active=data?.arena;
      if(!dialog.open||doc.hidden||!session?.controlled||session!==root.MareGameSession||active?.phase!=='loading'||active.ready||readyFor===active.id||sending||presentation?.state(active.mapId)!=='ready')return;
      const target=active.id;readyFor=target;
      if(!await send({op:'ready',target})&&readyFor===target)readyFor=null;
    }
    function drawArenaFruitEffects(ctx,layer,actors){
      if(!actors.some(a=>a.sampledFruit))return;
      const targets=actors.map(a=>({...a,...a.hero,alive:a.hp>0}));
      for(const actor of targets){
        const visual=actor.sampledFruit;
        if(visual&&actor.hp>0){
          if(visual.advanced)root.MareRankA?.draw(ctx,visual.advanced,visual.now,targets,layer,actor);
          root.MarePeerFruitArt?.draw(ctx,visual,actor,targets,layer);
        }
      }
    }
    function drawArena(){
      raf=0;
      const active=data?.arena;
      if(!dialog.open||view!=='map'||!active||doc.hidden)return;
      const now=performance.now(),seconds=elapsed()/1000;
      doll??=root.MarePaperDoll96Lobby?.create({sharedLobby:true,onChange:()=>{}});
      actorPresentation??=root.MareKingdomWarPresentation?.createActors?.();
      actorPresentation?.update(active,received,data.now);
      const shown=actorPresentation?{...active,actors:actorPresentation.sample(now)}:active;
      const visible=new Set((active.actors??[]).filter(a=>a.hp>0).map(a=>active.id+':'+a.id));
      presentation?.draw(ctx,shown,seconds,{width:canvas.width,height:canvas.height,
        cssWidth:canvas.clientWidth||canvas.getBoundingClientRect().width||canvas.width,
        mode:cameraMode,selfId:data.me?.id,paused:environmentPaused,drawEffects:(c,layer,actors)=>{
          drawArenaFruitEffects(c,layer,actors);
          const art=root.MareCombatVfx,ui=root.MareOnlineGameUI;
          if(layer!=='front'||!art||!ui||!shown.actors.some(a=>a.impacts?.some(e=>e.type==='projectile')))return;
          const targets=new Map(shown.actors.map(a=>[a.id,a]));
          for(const a of shown.actors)if(a.combatTime!=null)
            for(const p of ui.recordedProjectiles(a.impacts,targets,a.combatTime,{sourceId:a.id}))art.drawProjectile(c,p);
        },drawActor:(ctx,a)=>{
        const {x,y,direction,moving}=a.hero,age=a.pose?.elapsed??(seconds-(a.pose?.startedAt??0)/1000);
        const pose=a.pose&&age>=0&&age<a.pose.duration?a.pose:null,progress=pose?Math.min(.999,age/pose.duration):null;
        const action=pose?(pose.weaponless?'attack-unarmed':pose.skillIndex!=null?'skill':'attack'):moving?'walk':'idle';
        const facing=({left:'west',right:'east',back:'north',front:'south'})[pose?.direction??direction]??(pose?.direction??direction);
        const peer={...a,id:active.id+':'+a.id,preferences:{hideHeadgear:a.hideHeadgear}};
        const formKey=root.MareSpriteCombatV2?.fruits[a.fruitId],formEntry=root.MareSpriteCombatV2Data?.[formKey];
        const formScale=formKey==='tori'?104/64:['uma','inu'].includes(formKey)?74/48:formKey==='neko'?root.MareNeko.visuals.worldScale:formKey==='ushi'?root.MareUshi.visuals.worldScale:formKey==='wolf'?root.MareWolf.visuals.worldScale:formKey==='bison'?root.MareRankCExpansion.rules.bison.visuals.worldSize/64:1;
        const baseBody=(c,bx,by)=>{
          if(a.transformed&&formEntry&&root.MareZoanArt){
            const visual={action:pose?(pose.action||(formKey==='uma'&&pose.special?'special':'attack')):moving?'walk':'idle',direction:pose?.direction??direction,time:pose?age:seconds,progress,scale:formScale*(formEntry.world_scale??1)};
            return root.MareZoanArt.draw(c,a.fruitId,bx,by,visual)||visual.action!=='idle'&&
              root.MareZoanArt.draw(c,a.fruitId,bx,by,{...visual,action:'idle',progress:null});
          }
          return doll?.drawPeer(c,peer,{scene:'hunt',action,direction:facing,time:pose?age:seconds,progress,weaponless:pose?.weaponless,freeHandPower:pose?.weaponless,skillIndex:pose?.skillIndex,classId:a.classId,upcoming:a.nextAttack,clipStartedAt:pose?.startedAt,x:bx,y:by});
        };
        const body=(c,bx,by)=>root.MarePeerFruitArt?root.MarePeerFruitArt.drawBody(c,a.sampledFruit,{...a,x,y},baseBody,bx,by):baseBody(c,bx,by);
        const auraScale=a.transformed&&formEntry?Math.max(.65,Math.min(2.5,(formEntry.world_header_height||formEntry.worldHeight*(formEntry.world_scale||1)||96)/96)):1;
        if(body(ctx,x,y)!==false)root.MareFruitBodyAura?.draw(ctx,a.fruitId,x,y,seconds,auraScale,body,{reduced:reducedMotion.matches});
        ctx.fillStyle='#0b1014';ctx.fillRect(x-34,y-124,68,7);
        ctx.fillStyle=a.side==='attack'?'#ef8272':'#8dc1ff';ctx.fillRect(x-34,y-124,68*Math.min(1,a.hp/a.maxHP),7);
        ctx.font='bold 20px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#111';ctx.lineWidth=4;
        ctx.strokeText(a.name,x,y-132);ctx.fillText(a.name,x,y-132);
      }});
      if(active.phase==='loading')for(const a of active.preview??[]){
        const id=active.id+':'+a.id;visible.add(id);
        doll?.drawPeer(ctx,{...a,id,preferences:{hideHeadgear:a.hideHeadgear}},{scene:'hunt',action:'idle',direction:a.side==='attack'?'east':'west',time:0,x:-1000,y:-1000});
      }
      doll?.retainPeers?.(visible);
      requestArenaFrame();
    }
    async function read(){
      const s=root.MareGameSession,id=s?.data?.character?.id;
      if(!id||flight)return;
      if(session!==s){session=s;data=null;readyFor=null;preparingFor=null;actorPresentation=null;}
      flight=s.api('/v1/characters/'+id+'/kingdom-war');
      try{
        const state=await flight;
        if(s!==root.MareGameSession||id!==s.data?.character?.id)return;
        data=state;received=performance.now();
        for(const actor of [...(state.arena?.actors??[]),...(state.arena?.preview??[])]){
          const key=root.MareSpriteCombatV2?.fruits[actor.fruitId];
          if(key&&!warmedForms.has(key)){warmedForms.add(key);root.MareSpriteCombatV2.preload(key);}
          const effectKey='effects:'+actor.fruitId;
          if(actor.fruitId&&!warmedForms.has(effectKey)){
            warmedForms.add(effectKey);
            if(root.MareRankA?.has(actor.fruitId))void root.MareRankA.preload(actor.fruitId);
            void root.MarePeerFruitArt?.preload(actor.fruitId);
          }
        }
        render();
        const outcome=resultTracker?.update(data,id);
        if(outcome)root.MarePvpResult?.show({...outcome,host:dialog});
        await acknowledgeReady();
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
      selected=id;mode='';selectedIds.clear();drawerExpanded=true;render();
      if(root.matchMedia('(max-width: 860px)').matches)orders.scrollIntoView({block:'nearest'});
    }
    function tick(){
      paintClock();
      if(!dialog.open&&!data?.me?.player?.present&&!(data?.me?.leader&&data.me.registered))return;
      if(data?.arena&&openedArena!==data.arena.id){openedArena=data.arena.id;if(!dialog.open)dialog.showModal();showView('map');}
      if(data?.phase==='finished'&&!dialog.open)return;
      if(performance.now()<refreshAfter)return;
      refreshAfter=performance.now()+(data?.arena?325:1600);
      void read();
    }
    let observed=null;
    function observeSession(){
      const s=root.MareGameSession,id=s?.data?.character?.id;
      if(!id){if(observed)root.MarePvpResult?.dismiss({host:dialog});observed=null;resultTracker?.update(null,null);return;}
      if(id===observed)return;
      root.MarePvpResult?.dismiss({host:dialog});pauseArena();observed=id;data=null;readyFor=null;openedArena=null;preparingFor=null;refreshAfter=0;
      void read();
    }
    root.setInterval(observeSession,1000);
    root.setInterval(tick,250);
    dialog.querySelector('.war-tabs').addEventListener('click',e=>{const tab=e.target.closest('[data-war-view]');if(tab)showView(tab.dataset.warView);});
    const open=()=>{
      menu.classList.add('hidden');trigger?.setAttribute('aria-expanded','false');
      message.textContent='';if(!dialog.open)dialog.showModal();showView('map');refreshAfter=0;

      tick();render();
    };
    root.MareKingdomWarUI={open};
    entry.addEventListener('click',open);
    dialog.addEventListener('close',()=>{root.MarePvpResult?.dismiss({host:dialog});pauseArena();entry.focus();doll?.retainPeers?.(new Set());});
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)pauseArena();else{requestArenaFrame();void acknowledgeReady();}});
    arena.querySelector('[data-war-arena-camera]').addEventListener('click',()=>{cameraMode=cameraMode==='follow'?'overview':'follow';paintArenaStatus();requestArenaFrame();});
    arena.querySelector('[data-war-arena-motion]').addEventListener('click',()=>{environmentPaused=!environmentPaused;if(environmentPaused)presentation?.pause(elapsed()/1000);paintArenaStatus();requestArenaFrame();});
    map.addEventListener('contextmenu',e=>{const item=e.target.closest('[data-war-island]');if(item){e.preventDefault();selectIsland(item.dataset.warIsland);}});
    map.addEventListener('click',e=>{const item=e.target.closest('[data-war-island]');if(item)selectIsland(item.dataset.warIsland);});
    orders.addEventListener('change',e=>{
      if(e.target.name!=='war-member')return;
      if(e.target.checked){if(selectedIds.size>=W.rules.team){e.target.checked=false;return;}selectedIds.add(e.target.value);}else selectedIds.delete(e.target.value);
    });
    orders.addEventListener('click',e=>{
      const button=e.target.closest('[data-war-op]');if(!button)return;
      const op=button.dataset.warOp;
      if(op==='drawer'){drawerExpanded=!drawerExpanded;render();orders.querySelector('[data-war-op=drawer]')?.focus();return;}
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
