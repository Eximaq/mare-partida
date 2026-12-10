(function(root){
  'use strict';

  const flags=root.MareCrewFlag|| (typeof module==='object'?require('./crew-flag.js'):null);
  const expeditionUI=root.MareCrewExpeditionUI||(typeof module==='object'?require('./crew-expedition-ui.js'):null)||{
    render:()=>'<p class="crew-muted" role="status">Atualize o jogo para abrir a Expedição da Tripulação.</p>',
    materialsReady:rows=>rows.length===0,requirements:()=>'',supplies:()=>'',
  };
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const number=value=>{try{return BigInt(value??0).toLocaleString('pt-BR');}catch{return '0';}};
  const date=value=>value&&Number.isFinite(new Date(value).getTime())?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value)):'—';
  const icon='<img src="assets/ui/inventory-final/icons/anchor.png" alt="" draggable="false">';
  const rewardDot='<span class="reward-pending-dot" role="img" aria-label="Recompensa disponível" title="Recompensa disponível"></span>';
  const roles={captain:'Capitão',officer:'Oficial',member:'Membro'};
  const classes=globalThis.MareCharacterCatalog?.classNames||(typeof module!=='undefined'?require('./character-catalog.js').classNames:{});
  const professions={doctor:'Médico',command:'Oficial de Comando',commander:'Oficial de Comando',cook:'Cozinheiro',carpenter:'Carpinteiro',navigator:'Navegador'};
  const iconArt=id=>'<img class="crew-glyph" src="assets/ui/icon-refresh-20261205/'+id+'.png" width="96" height="96" alt="" draggable="false">';
  const facilities={
    hull:['Casco e alojamentos','Capacidade de membros',iconArt('facility-hull')],
    infirmary:['Enfermaria','Potência das poções de cura',iconArt('facility-infirmary'),'doctor'],
    galley:['Cozinha','Vitalidade da tripulação',iconArt('facility-galley'),'cook'],
    command:['Cabine de comando','Experiência de combate',iconArt('facility-command'),'command'],
    workshop:['Oficina','Desconto em obras',iconArt('facility-workshop'),'carpenter'],
    navigation:['Sala de navegação','Berry de monstros',iconArt('facility-navigation'),'navigator'],
    warehouse:['Armazém comercial','Estrutura da loja',iconArt('facility-warehouse')],
  };
  const facilityLabels={hull:'Casco',infirmary:'Enfermaria',galley:'Cozinha',command:'Comando',workshop:'Oficina',navigation:'Navegação',warehouse:'Armazém'};
  const professionIcon=id=>{const key=id==='commander'?'command':id;return Object.hasOwn(professions,key)?emblem(iconArt('profession-'+key),key):'';};
  const emblem=(content,tone='nav')=>'<span class="crew-emblem" data-tone="'+escape(tone)+'" aria-hidden="true">'+content+'</span>';
  const tabs=[
    ['overview','Visão geral'],['members','Membros'],['profession','Profissão'],
    ['missions','Missões coletivas','Missões'],['expedition','Expedição da Tripulação','Expedição'],['ship','Navio e instalações','Navio'],
    ['treasury','Tesouraria'],['store','Loja'],['recruitment','Recrutamento'],
  ];
  const policyText=policy=>policy==='open'?'Entrada livre':'Por aprovação';
  const selected=(value,test)=>value===test?' selected':'';
  const disabled=blocked=>blocked?' disabled':'';
  const button=(action,label,value,blocked=false,style='')=>'<button type="button" class="crew-button '+style+'" data-crew-action="'+action+'"'+(value==null?'':' data-value="'+escape(value)+'"')+disabled(blocked)+'>'+escape(label)+'</button>';
  const section=(title,body,kind='')=>'<section class="crew-card '+kind+'"><h3>'+escape(title)+'</h3>'+body+'</section>';
  const empty=label=>'<p class="crew-muted">'+escape(label)+'</p>';
  const row=(title,sub,right='')=>'<div class="crew-row"><div><strong>'+escape(title)+'</strong><small>'+escape(sub)+'</small></div>'+right+'</div>';
  const asset=(path,alt='')=>'<img src="'+escape(path)+'" alt="'+escape(alt)+'" draggable="false">';
  const berryAmount=(value,sign='')=>'<span class="crew-berry-amount">'+asset('assets/ui/inventory-final/berry.png')+'<span>'+sign+number(value)+' Berry</span></span>';

  function flag(value,name=''){
    const url=flags?.dataUrl(value);
    return url?'<img class="crew-flag" width="32" height="32" src="'+url+'" alt="'+escape(name)+'" draggable="false">':'<span class="crew-flag crew-flag-empty" aria-hidden="true">⚓</span>';
  }
  function identity(group,name){
    if(!group?.tag)return escape(name);
    return '<span class="crew-identity">'+flag(group.flag)+'<span class="crew-tag">['+escape(group.tag)+']</span><span>'+escape(name)+'</span></span>';
  }
  const eloNames={bronze:'Bronze',prata:'Prata',ouro:'Ouro',platina:'Platina',diamante:'Diamante',mestre:'Mestre dos Mares',lenda:'Lenda dos Mares'};
  const initialElo={id:'bronze',points:0,minPoints:0,next:{id:'prata',minPoints:1000},currentPoints:0,pointsToNext:1000};
  const eloValue=value=>Number.isSafeInteger(Number(value))&&Number(value)>=0?Number(value):0;
  function crewElo(group){
    return group?.elo&&Object.hasOwn(eloNames,group.elo.id)?group.elo:initialElo;
  }
  function eloBadge(group){
    const elo=crewElo(group);
    return '<span class="crew-elo" data-elo="'+elo.id+'"><img src="assets/ui/crew/elos/'+elo.id+'.png" width="28" height="28" alt="" draggable="false">'+
      '<span class="crew-visually-hidden">Elo da tripulação: </span><span class="crew-elo-name">'+eloNames[elo.id]+'</span><span class="crew-elo-points">'+number(eloValue(elo.points))+' pontos</span></span>';
  }
  function eloDetail(group){
    const elo=crewElo(group);
    if(elo.id==='lenda')return '<p class="crew-elo-maximum">Elo máximo</p>';
    if(!elo.next||!Object.hasOwn(eloNames,elo.next.id))return '';
    const next=eloNames[elo.next.id],range=Math.max(0,eloValue(elo.next.minPoints)-eloValue(elo.minPoints));
    return '<details class="crew-elo-detail" data-crew-elo-details><summary data-crew-elo-toggle>Progresso do elo</summary>'+
      progress(eloValue(elo.currentPoints),range,0,'Progresso para '+next)+'<p>Faltam '+number(eloValue(elo.pointsToNext))+' pontos para '+next+'.</p>'+
      '<small>Pontue na Guerra dos Reinos e nas missões coletivas da tripulação.</small>'+
      '<small>Missões coletivas concedem até 500 pontos de elo por semana. O limite renova aos sábados, às 14h (Brasília).</small></details>';
  }
  function progress(value,total,start=0,label='Progresso'){
    const current=Math.max(0,Number(value)-Number(start)),max=Math.max(0,Number(total)-Number(start));
    if(!max)return '';
    return '<div class="crew-progress"><progress aria-label="'+escape(label)+' · '+number(current)+' de '+number(max)+'" value="'+Math.min(current,max)+'" max="'+max+'"></progress><small>'+number(current)+' / '+number(max)+(label.startsWith('XP')?' XP':'')+'</small></div>';
  }
  function professionFacility(id,choice){
    return choice?.facility||Object.keys(facilities).find(key=>facilities[key][3]===id);
  }
  function professionSource(group,id){
    const members=(group?.members||[]).filter(member=>(member.profession?.id==='commander'?'command':member.profession?.id)===id);
    const level=Math.max(0,...members.map(member=>Number(member.profession.level)||0));
    return {level,members:members.filter(member=>Number(member.profession.level)===level)};
  }
  function benefitSummary(group,id,choice={},compact=false){
    const facility=professionFacility(id,choice),source=professionSource(group,id);
    const roomLevel=Number(group?.facilities?.[facility])||1,cap=Math.min(10,roomLevel*2);
    const amount=Number(group?.benefits?.[id])||0;
    const names=source.members.map(member=>member.name),leader=names.slice(0,2).join(', ')+(names.length>2?' +'+(names.length-2):'');
    const sourceText=source.level?'Maior nível: '+leader+' · Nv. '+source.level:'Nenhum membro com esta profissão';
    const effect=choice.benefitEffect||facilities[facility]?.[1]||'';
    const value=(id==='carpenter'?'':'+')+benefitPercent.format(amount);
    const details=compact?'<small>'+escape(source.level?leader+' · Nv. '+source.level:'Sem profissional')+' · '+escape(facilityLabels[facility]||'Instalação')+' '+roomLevel+'</small>':'<small>'+escape(sourceText)+'</small><small>'+escape(facilities[facility]?.[0]||'Instalação')+' Nv. '+roomLevel+' · Nível aproveitado: '+Math.min(cap,source.level)+' de '+source.level+'</small>';
    return '<section class="crew-benefit-summary" data-profession-benefit="'+escape(id)+'">'+professionIcon(id)+'<div><strong>'+escape(compact?professions[id]+' · '+value:value+' '+effect)+'</strong>'+details+'</div>'+
      (source.level>cap?'<span class="crew-benefit-limit" title="Limitado pelo nível da instalação">'+(compact?'Limite Nv. '+cap:'Limitado pela instalação')+'</span>':'')+'</section>';
  }
  const professionPersonalNote='A profissão e seu progresso acompanham o personagem ao sair da tripulação.';
  const professionBenefitNote='Vale para todos os membros. O maior nível da profissão é aproveitado até o limite da instalação.';
  function professionProfile(data,{showExplanations=true}={}){
    const choice=data.choices?.find(row=>row.id===data.profession),title=choice?.name||professions[data.profession]||data.profession;
    const portrait=portraitProfessions.has(data.profession)?asset('assets/ui/crew/portraits/'+data.profession+'.webp'):'';
    return '<section class="crew-card crew-profession-summary"><h3>Sua profissão</h3><div class="crew-profession-portrait">'+portrait+'</div><div class="crew-profession-label">'+professionIcon(data.profession)+'<div><strong>'+escape(title)+'</strong><small>Nv. '+number(data.level)+'</small></div></div>'+
      progress(data.experience,data.nextLevelXp,data.levelStartXp,'XP profissional')+'<small class="crew-profession-next">'+(data.nextLevelXp===null?'Nível máximo alcançado':'<b>'+number(Math.max(0,data.nextLevelXp-data.experience))+' XP</b> para o próximo nível')+'</small>'+
      (showExplanations?(choice?.benefit?'<p class="crew-profession-potential">'+escape(choice.benefit)+'</p>':'')+'<small class="crew-profession-personal">'+professionPersonalNote+'</small>':'')+'</section>';
  }
  const objectiveArt={donation:'assets/ui/inventory-final/berry.png',hunt:'assets/ui/icon-refresh-20261205/objective-hunt.png',prison:'assets/ui/modes/impel-down.svg',boss:'assets/ui/icon-refresh-20261205/objective-boss.png',war:'assets/ui/icon-refresh-20261205/objective-war.png','kingdom-war':'assets/ui/icon-refresh-20261205/objective-war.png'};
  function contracts(data,{showSummary=true,selectedId,group=null,selection=null,canWrite=true,panel='contracts',benefitHelp=false}={}){
    if(!data)return empty('Profissão indisponível.');
    if(!data.profession)return renderProfessionSelection(data,canWrite,selection);
    const week=data.week,choice=data.choices?.find(row=>row.id===data.profession),objectives=week?.objectives||[];
    const current=objectives.find(row=>row.id===selectedId)||objectives.find(row=>row.status!=='complete')||objectives[0];
    const index=Math.max(0,objectives.indexOf(current));
    const cards=objectives.map((objective,i)=>{
      const completed=objective.status==='complete',material=objective.material||choice?.material;
      const path=objective.id==='collection'&&material?.icon?.startsWith('assets/')?material.icon:objectiveArt[objective.id]||'assets/ui/crew/tabs/contracts.svg';
      return '<article class="crew-objective" data-completed="'+completed+'" data-selected="'+(objective===current)+'" data-page-active="'+(Math.floor(i/4)===Math.floor(index/4))+'"><button type="button" class="crew-contract-select" data-professional-contract="'+escape(objective.id)+'" aria-pressed="'+(objective===current)+'"><span class="crew-objective-icon">'+asset(path)+'</span><strong>'+escape(objective.title)+'</strong><span class="crew-objective-xp">'+(completed?'Concluído · Creditado':(objective.optional?'Até ':'+')+number(objective.xp)+' XP')+'</span><span class="crew-visually-hidden">Ver detalhes</span></button>'+progress(objective.progress,objective.target)+'</article>';
    }).join('');
    const detail=current?'<section class="crew-contract-detail" data-professional-contract-detail="'+escape(current.id)+'" aria-live="polite"><strong>'+escape(current.title)+'</strong><p>'+escape(current.description)+'</p>'+
      (current.optional?'<small>Opcional · Conta dentro do mesmo limite semanal de XP.</small>':'')+
      (current.material?.quantity!=null?'<small>Na coleta: '+number(current.material.quantity)+' '+escape(current.material.name)+'</small>':'')+
      (current.available===false&&current.status!=='complete'?'<small class="crew-note">Requer tripulação.</small>':'')+
      (current.id==='donation'&&current.dailyRemaining!=null?'<small>Cota disponível hoje: '+number(current.dailyRemaining)+' Berry</small>':'')+'</section>':'';
    const pager=objectives.length>1?'<nav class="crew-contract-pager" aria-label="Navegar pelos contratos">'+button('contract-prev','Anterior',null,index===0)+'<span>'+number(index+1)+' / '+number(objectives.length)+'</span>'+button('contract-next','Próximo',null,index===objectives.length-1)+'</nav>':'';
    const workspace='<section class="crew-card crew-profession-contracts"><header class="crew-workspace-heading"><h3>'+asset('assets/ui/crew/tabs/contracts.svg')+'Contratos da semana</h3>'+(week?'<span class="crew-week-xp">'+number(week.earnedXp)+' / '+number(week.limit)+' XP</span>':'')+'</header><div class="crew-contract-grid">'+(cards||empty('O próximo contrato aparecerá quando o ciclo for aberto.'))+'</div>'+detail+'<footer class="crew-contract-footer">'+(week?'<small>Renova em '+escape(date(week.endAt))+' · Limite de '+number(week.limit)+' XP por semana</small>':'')+pager+'</footer></section>';
    if(!showSummary)return '<div class="crew-contracts">'+workspace+'</div>';
    const contextualHelp=benefitHelp&&!!group;
    const helpTrigger='<button type="button" class="hud-help-trigger" data-hud-help="crew-profession-help" data-hud-help-skin="crew" aria-label="Entender o benefício da tripulação e o progresso da profissão" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true">?</span></button>';
    const helpContent='<template id="crew-profession-help" data-hud-help-title="Como funciona o benefício"><section><h4>Benefício coletivo</h4><p>'+professionBenefitNote+'</p></section>'+(choice?.benefit?'<section><h4>Potencial da profissão</h4><p>'+escape(choice.benefit)+'</p></section>':'')+'<section><h4>Progresso pessoal</h4><p>'+professionPersonalNote+'</p></section></template>';
    const benefit=group?'<section class="crew-card crew-profession-collective"><h3>Benefício da tripulação'+(contextualHelp?helpTrigger:'')+'</h3>'+benefitSummary(group,data.profession,choice)+(contextualHelp?helpContent:'<small>'+professionBenefitNote+'</small>')+'</section>':'<p class="crew-profession-solo">Entre em uma tripulação para compartilhar o benefício. Seus contratos e sua profissão continuam pessoais.</p>';
    const mobileNav='<nav class="crew-profession-mobile-nav crew-segmented" aria-label="Profissão e contratos">'+[['profile','Minha profissão'],['contracts','Contratos']].map(([id,label])=>'<button type="button" class="crew-button" data-crew-action="profession-panel" data-value="'+id+'" aria-pressed="'+(panel===id)+'">'+label+'</button>').join('')+'</nav>';
    return '<div class="crew-contracts crew-professional-layout" data-profession-panel="'+panel+'">'+mobileNav+professionProfile(data,{showExplanations:!contextualHelp})+'<div class="crew-professional-main">'+benefit+workspace+'</div></div>';
  }
  const contractBindings=new WeakMap();
  function bindContracts(host,options){
    let state=contractBindings.get(host);
    if(state){state.options=options;state.paint();return state.api;}
    state={options,selection:null,selectedId:null,panel:'contracts'};
    const writable=()=>typeof state.options.canWrite==='function'?state.options.canWrite():state.options.canWrite!==false;
    state.paint=()=>{
      const focused=host.contains(document.activeElement)?document.activeElement:null;
      const key=focused?.dataset.professionalContract,action=focused?.dataset.crewAction,value=focused?.dataset.value;
      host.innerHTML=contracts(state.options.data,{group:state.options.group,selection:state.selection,selectedId:state.selectedId,canWrite:writable(),panel:state.panel});
      if(key)Array.from(host.querySelectorAll('[data-professional-contract]')).find(node=>node.dataset.professionalContract===key)?.focus({preventScroll:true});
      else if(action)Array.from(host.querySelectorAll('[data-crew-action]')).find(node=>node.dataset.crewAction===action&&node.dataset.value===value)?.focus({preventScroll:true});
    };
    const click=event=>{
      const node=event.target.closest('[data-professional-contract],[data-crew-action]');
      if(!node||!host.contains(node)||node.disabled)return;
      const data=state.options.data,{crewAction:action,value,professionalContract}=node.dataset;
      if(professionalContract){state.selectedId=professionalContract;state.paint();return;}
      if(action==='profession-panel'){state.panel=value==='profile'?'profile':'contracts';state.paint();return;}
      if(action==='profession-preview'){state.selection=value;state.paint();return;}
      if(action==='profession-prev'||action==='profession-next'){const choices=data?.choices||[],at=Math.max(0,choices.findIndex(row=>row.id===state.selection));state.selection=choices[Math.max(0,Math.min(choices.length-1,at+(action==='profession-next'?1:-1)))]?.id;state.paint();return;}
      if(action==='profession-confirm'){
        const id=state.selection||data?.choices?.[0]?.id;
        if(!data?.profession&&writable()&&data?.choices?.some(row=>row.id===id))state.options.onChoose?.(id);
      }
      if(action==='contract-prev'||action==='contract-next'){
        const rows=data?.week?.objectives||[],selected=host.querySelector('[data-professional-contract][aria-pressed="true"]')?.dataset.professionalContract;
        const index=Math.max(0,rows.findIndex(row=>row.id===selected));
        state.selectedId=rows[Math.max(0,Math.min(rows.length-1,index+(action==='contract-next'?1:-1)))]?.id;state.paint();
      }
    };
    host.addEventListener('click',click);
    state.api={update:(data,group=state.options.group)=>{state.options={...state.options,data,group};state.paint();},close:()=>{host.removeEventListener('click',click);contractBindings.delete(host);}};
    contractBindings.set(host,state);state.paint();return state.api;
  }
  function ranking(list){
    if(!Array.isArray(list))return empty('Ranking de tripulações indisponível.');
    if(!list.length)return empty('Nenhuma tripulação classificada.');
    return '<p class="crew-rank-caption">Classificação por pontos de elo</p><ol class="crew-rank-list">'+list.map(group=>'<li class="crew-row"><b class="crew-rank-place">'+number(group.rank)+'º</b>'+flag(group.flag)+'<div><div class="crew-name-line"><strong>['+escape(group.tag)+'] '+escape(group.name)+'</strong>'+eloBadge(group)+'</div><small>Capitão '+escape(group.captain)+' · Nv. '+number(group.level)+' · Casco '+number(group.shipStage)+' · '+number(group.memberCount)+'/'+number(group.capacity)+' membros</small></div><b class="crew-rank-power">'+number(group.power)+' poder</b></li>').join('')+'</ol>';
  }

  function vessel(group,art={},options={}){
    const renderer=root.MareCrewVessel||(typeof module==='object'?require('./crew-vessel.js'):null);
    if(renderer)return '<div class="crew-vessel" data-stage="'+(group.facilities?.hull||1)+'">'+renderer.render(group,{...options,flagUrl:flags?.dataUrl(group.flag)})+'</div>';
    const stage=Math.max(1,Math.min(5,Number(group.facilities?.hull)||1)),src=art.hull?.[stage]?.src||'assets/ui/crew/hull-'+stage+'.png';
    return '<figure class="crew-vessel">'+asset(src,'Navio da tripulação · Casco Nv. '+stage)+'</figure>';
  }
  const missionDescriptions={
    kills:'Derrote monstros (abates em caçadas solo ou Party; cada monstro conta uma vez por tripulação).',
    bosses:'Vença chefes (chefes de caçadas e vitórias na Masmorra de Chefes; cada chefe conta uma vez por tripulação).',
    donations:'Contribua com Berry (doações dos membros à tesouraria da tripulação).',
    'kingdom-war':'Participe da Guerra dos Reinos (cause dano, apoie aliados ou dispute e defenda território; cada edição conta uma vez por tripulação).',
  };
  const missionArt={kills:'assets/ui/icon-refresh-20261205/objective-hunt.png',bosses:'assets/ui/icon-refresh-20261205/objective-boss.png',donations:'assets/ui/inventory-final/berry.png','kingdom-war':'assets/ui/icon-refresh-20261205/objective-war.png'};
  function missionList(group,filter='active'){
    return (group.missions||[]).filter(mission=>filter==='all'||(filter==='completed'?!!mission.completedAt:!mission.completedAt));
  }
  function renderMissions(group,{compact=false,filter='active',index=0,coins,canWrite=true}={}){
    const missions=missionList(group,compact?'active':filter);
    if(compact){const mission=missions[0];return mission?'<div class="crew-overview-mission">'+asset(missionArt[mission.type]||missionArt.kills)+'<div><strong>'+escape(mission.title)+'</strong>'+progress(mission.progress,mission.target)+'</div>'+button('missions-view','Ver missões')+'</div>':empty('Todas as missões do ciclo foram concluídas.');}
    const at=Math.max(0,Math.min(missions.length-1,index)),current=missions[at],page=Math.floor(at/3),pages=Math.ceil(missions.length/3);
    const claims=new Set((coins?.claims||[]).map(row=>row.id));
    const cards=missions.map((mission,i)=>'<article class="crew-mission" data-page-active="'+(Math.floor(i/3)===page)+'" data-selected="'+(i===at)+'" data-completed="'+!!mission.completedAt+'"><button class="crew-mission-select" type="button" data-crew-mission="'+escape(mission.id||mission.type)+'" aria-pressed="'+(i===at)+'">'+asset(missionArt[mission.type]||missionArt.kills)+'<strong>'+escape(mission.title)+(claims.has(mission.id)?rewardDot:'')+'</strong><span class="crew-visually-hidden">Ver detalhes</span></button>'+progress(mission.progress,mission.target)+(filter==='all'?'<span class="crew-mission-status">'+(mission.completedAt?'Concluída':'Em andamento')+'</span>':'')+'</article>').join('');
    const details=current?'<section class="crew-mission-detail" tabindex="0" aria-label="Detalhes da missão selecionada" data-crew-mission-detail="'+escape(current.id||current.type)+'" aria-live="polite"><div><strong>'+escape(current.title)+'</strong><p>'+escape(missionDescriptions[current.type]||current.description||'')+'</p>'+
      (current.eloPoints!=null?'<small>'+(current.completedAt?number(eloValue(current.eloAwarded))+' pontos de elo creditados':'Até '+number(eloValue(current.eloPoints))+' pontos de elo ao concluir')+'</small>':'')+
      '<div class="crew-mission-rewards"><b>'+number(current.xp)+' XP da tripulação</b>'+contributionAmount(current.coins||0)+'</div><details class="crew-mission-rules" data-crew-mission-rules="'+escape(current.id||current.type)+'"><summary data-crew-mission-help>Regras de participação</summary><small>'+(current.type==='kills'?'Compartilhar XP sem realizar o abate não gera outro crédito. ':current.type==='bosses'?'Na Masmorra em Party, a vitória dos sobreviventes conta. Impel Down, Boss Semanal e Sete Lâminas não contam nesta missão. ':'')+'Só ações após entrar na tripulação contam.</small></details></div>'+
      (claims.has(current.id)?button('claim-coins','Resgatar moedas',current.id,!canWrite,'crew-primary'):current.completedAt?'<small>Moedas disponíveis para quem contribuiu para esta missão e ainda não resgatou neste ciclo.</small>':'<small>Até '+escape(date(current.endsAt))+'</small>')+'</section>':'';
    const pager=pages>1?'<nav class="crew-mission-pager" aria-label="Páginas de missões">'+button('mission-prev','Anterior',null,page===0)+'<span>'+(page+1)+' / '+pages+'</span>'+button('mission-next','Próxima',null,page>=pages-1)+'</nav>':'';
    return '<section class="crew-card crew-missions-workspace"><header class="crew-workspace-heading"><h3>Missões coletivas</h3><div class="crew-segmented" role="group" aria-label="Filtrar missões">'+['active','completed','all'].map(value=>'<button type="button" class="crew-button" data-crew-action="mission-filter" data-value="'+value+'" aria-pressed="'+(filter===value)+'">'+({active:'Em andamento',completed:'Concluídas',all:'Todas'})[value]+(claims.size&&value!=='active'?rewardDot:'')+'</button>').join('')+'</div>'+(claims.size?button('claim-all-coins','Resgatar tudo ('+claims.size+')',null,!canWrite,'crew-primary'):'<small>Ciclo semanal</small>')+'</header><div class="crew-mission-grid">'+(cards||empty('Nenhuma missão nesta categoria.'))+'</div>'+details+'<footer class="crew-workspace-footer"><small>Moedas para participantes (membros que contribuíram para o objetivo da missão).</small>'+pager+'</footer></section>';
  }
  const benefitPercent=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1});
  function renderProjectBenefit(nextBenefit){
    if(!nextBenefit)return '';
    let result,detail='';
    switch(nextBenefit.kind){
      case 'capacity':result=number(nextBenefit.current)+' → '+number(nextBenefit.next)+' vagas';break;
      case 'profession':
        result=benefitPercent.format(nextBenefit.current)+' → '+benefitPercent.format(nextBenefit.next);
        detail='<small>Limite da profissão: Nv. '+number(nextBenefit.currentLevelCap)+' → '+number(nextBenefit.nextLevelCap)+'</small>';
        break;
      case 'shop':result=nextBenefit.next?'Fragmento de Akuma Rank C liberado':'Fragmento Rank C libera no Nv. '+number(nextBenefit.requiredWarehouseLevel||nextBenefit.requiredLevel||3);break;
      case 'none':result='Sem bônus adicional configurado';break;
      default:return '';
    }
    return '<p class="crew-next-benefit"><span>Após a obra</span><b>'+escape(result)+'</b>'+detail+'</p>';
  }
  function renderShip(group,activeFacility,art,tools){
    const level=id=>group.facilities[id]??1;
    const controls='<nav class="crew-facilities" aria-label="Instalações do navio">'+Object.entries(facilities).map(([id,[name,,symbol]])=>'<button class="crew-facility" type="button" data-crew-facility="'+id+'" aria-label="'+escape(name)+' Nv. '+number(level(id))+'" aria-pressed="'+(id===activeFacility)+'"><span aria-hidden="true">'+symbol+'</span><strong>'+escape(facilityLabels[id])+'</strong><small>Nv. '+number(level(id))+'</small></button>').join('')+'</nav>';
    const [name,benefit,symbol,bonus]=facilities[activeFacility],project=(group.projects||[]).find(entry=>entry.facility===activeFacility&&entry.nextLevel);
    const preview=tools.shipPreview==='next'&&!!project,appearance=tools.shipAppearance||group.shipAppearance||'classic';
    const allowed=tools.canWrite&&group.role==='captain'&&project&&group.level>=project.requiredCrewLevel&&Number(group.treasury)>=Number(project.cost)&&expeditionUI.materialsReady(project.materials||[]);
    const requirement=project?'<dl class="crew-upgrade-requirements"><div><dt>Tripulação</dt><dd data-ready="'+(group.level>=project.requiredCrewLevel)+'">Nv. '+number(project.requiredCrewLevel)+' ou superior</dd></div><div><dt>Custo da obra</dt><dd>'+berryAmount(project.cost)+'</dd></div><div><dt>Tesouraria</dt><dd>'+berryAmount(group.treasury)+'</dd></div></dl>':'';
    const detail='<section class="crew-card crew-ship-detail"><h3>'+symbol+' '+escape(name)+'</h3><strong class="crew-upgrade-level">Nv. '+number(level(activeFacility))+(project?' → Nv. '+number(project.nextLevel):' · Máximo')+'</strong><p>'+escape(benefit)+'</p>'+renderProjectBenefit(project?.nextBenefit)+requirement+expeditionUI.requirements(project?.materials||[])+
      (group.role==='captain'&&project?button('upgrade','Aprimorar',activeFacility,!allowed,'crew-primary'):group.role!=='captain'?'<small>O capitão pode iniciar melhorias.</small>':'')+'</section>';
    const previewButtons='<div class="crew-segmented" role="group" aria-label="Prévia da melhoria">'+[['current','Atual'],['next','Após a melhoria']].map(([id,label])=>'<button type="button" class="crew-button" data-crew-action="ship-preview" data-value="'+id+'" aria-pressed="'+(preview===(id==='next'))+'"'+disabled(id==='next'&&!project)+'>'+label+'</button>').join('')+'</div>';
    const appearances='<details class="crew-ship-appearances"><summary>Aparência: '+({classic:'Clássico',corsair:'Corsário',naval:'Naval'})[appearance]+'</summary><div class="crew-appearance-options" role="group" aria-label="Aparência do navio">'+Object.entries({classic:'Clássico',corsair:'Corsário',naval:'Naval'}).map(([id,label])=>'<button class="crew-button" type="button" data-crew-action="ship-appearance-preview" data-value="'+id+'" aria-pressed="'+(appearance===id)+'">'+label+'</button>').join('')+'<small>Visual cosmético. Mantém níveis, capacidade e benefícios.</small>'+(group.role==='captain'?button('ship-appearance-apply','Aplicar aparência',null,!tools.canWrite||appearance===(group.shipAppearance||'classic'),'crew-primary'):'<small>Somente o capitão pode aplicar.</small>')+'</div></details>';
    const mobileNav='<nav class="crew-ship-mobile-nav crew-segmented" aria-label="Navio e melhoria">'+[['ship','Visual do navio'],['details','Melhoria']].map(([id,label])=>'<button type="button" class="crew-button" data-crew-action="ship-panel" data-value="'+id+'" aria-pressed="'+(tools.shipPanel===id)+'">'+label+'</button>').join('')+'</nav>';
    return '<div class="crew-ship-workspace" data-ship-panel="'+tools.shipPanel+'">'+mobileNav+'<section class="crew-card crew-ship-stage"><header class="crew-ship-toolbar">'+previewButtons+appearances+'</header>'+vessel(group,art,{activeFacility,preview,appearance})+'<small class="crew-ship-caption">'+(preview?'Prévia · '+name+' Nv. '+project.nextLevel:'Casco Nv. '+number(level('hull'))+' · '+number(group.capacity)+' vagas')+'</small></section>'+detail+controls+'</div>';
  }
  const portraitProfessions=new Set(['doctor','command','cook','carpenter','navigator']);
  function renderProfessionSelection(data,canWrite,selection){
    const current=data.choices?.find(choice=>choice.id===selection)||data.choices?.[0];
    const choices=(data.choices||[]).map(choice=>'<button type="button" class="crew-profession-card" data-crew-action="profession-preview" data-value="'+escape(choice.id)+'" aria-pressed="'+(choice===current)+'">'+(portraitProfessions.has(choice.id)?'<img src="assets/ui/crew/portraits/'+choice.id+'.webp" width="480" height="600" alt="" loading="lazy" decoding="async" draggable="false">':'')+'<span class="crew-profession-card-copy"><strong>'+professionIcon(choice.id)+escape(choice.name)+'</strong><span>'+escape(choice.benefit)+'</span></span></button>').join('');
    const detail=current?'<footer class="crew-profession-confirm"><div>'+professionIcon(current.id)+'<strong>'+escape(current.name)+'</strong><small>Instalação: '+escape(facilities[professionFacility(current.id,current)]?.[0]||'')+'</small></div><p>Escolha permanente deste personagem.<small>O benefício vale para toda a tripulação, conforme o maior nível profissional e o limite da instalação.</small></p>'+button('profession-confirm','Confirmar profissão',current.id,!canWrite,'crew-primary')+'</footer>':'';
    const at=(data.choices||[]).indexOf(current);
    const pager='<nav class="crew-profession-pager" aria-label="Escolher profissão">'+button('profession-prev','Anterior',null,at<=0)+'<span>'+number(at+1)+' / '+number(data.choices?.length||0)+'</span>'+button('profession-next','Próxima',null,at>=(data.choices?.length||0)-1)+'</nav>';
    return section('Escolha sua profissão','<p class="crew-choice-caption">Benefícios máximos para toda a tripulação</p><div class="crew-choices">'+choices+'</div>'+pager+detail,'crew-profession-selection');
  }
  function renderProfession(data,benefits,canWrite,tools={}){
    return contracts(data,{group:tools.group,canWrite,selection:tools.professionSelection,selectedId:tools.contractId,panel:tools.professionPanel,benefitHelp:true});
  }
  function renderOverview(crew,profession,art,tools){
    const group=crew.group,benefits=Object.keys(professions).filter(id=>id!=='commander').map(id=>benefitSummary(group,id,profession?.choices?.find(row=>row.id===id),true)).join('');
    const warehouse=group.facilities?.warehouse||1;
    return '<nav class="crew-overview-mobile-nav crew-segmented" aria-label="Resumo da tripulação">'+[['ship','Navio'],['benefits','Benefícios']].map(([id,label])=>'<button type="button" class="crew-button" data-crew-action="overview-panel" data-value="'+id+'" aria-pressed="'+(tools.overviewPanel===id)+'">'+label+'</button>').join('')+'</nav><div class="crew-overview-grid" data-overview-panel="'+tools.overviewPanel+'">'+section('Navio da tripulação',vessel(group,art,{compact:true})+'<div class="crew-overview-ship-meta"><span>Casco Nv. '+number(group.facilities?.hull||1)+' · '+number(group.capacity)+' vagas</span>'+button('ship-view','Ver navio')+'</div>'+renderMissions(group,{compact:true}),'crew-overview-vessel')+
      section('Benefícios da tripulação','<div class="crew-benefits-list">'+benefits+'</div><footer class="crew-overview-resources"><div><strong>Tesouraria</strong>'+berryAmount(group.treasury)+button('treasury-view','Ver tesouraria')+'</div><div><strong>Armazém Nv. '+number(warehouse)+'</strong><small>'+(warehouse>=3?'Fragmento Rank C disponível':'Fragmento Rank C libera no Nv. 3')+'</small>'+button('store-view','Ver loja')+'</div></footer>','crew-overview-benefits')+'</div>';
  }
  const memberOrders={rank:'Cargo',level:'Nível',contribution:'Contribuição',online:'Presença',name:'Nome'};
  const memberSearch=name=>name.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim();
  function rosterRows(group,selfId,{filter,sort,classIcon,canWrite}){
    const term=memberSearch(filter),members=(group.members||[]).filter(member=>memberSearch(member.name).includes(term));
    const byName=(a,b)=>a.name.localeCompare(b.name,'pt-BR');
    const order={
      level:(a,b)=>b.level-a.level||byName(a,b),
      contribution:(a,b)=>b.contribution-a.contribution||byName(a,b),
      online:(a,b)=>Number(b.online===true)-Number(a.online===true)||byName(a,b),
      name:byName,
    }[sort];
    if(order)members.sort(order);
    return members.map(member=>{
      const own=member.id===selfId,known=typeof member.online==='boolean',profession=member.profession;
      const classArt=classIcon(member.classId);
      const presence=known?'<small class="crew-presence" data-online="'+member.online+'">'+(member.online?'Online':'Offline')+'</small>':'';
      const professionLabel=profession?'<span class="crew-profession-label">'+professionIcon(profession.id)+'<span>'+escape(professions[profession.id]||profession.id)+'<small>Nv. '+number(profession.level)+'</small></span></span>':'<small>Sem profissão</small>';
      const contact=known&&!own?button('profile','Ver perfil',member.id)+
        (member.actions?.message===null?button('message','Conversar',member.id,!canWrite):'')+
        (member.actions?.party===null?button('party','Convidar para grupo',member.id,!canWrite):''):'';
      const manage=group.role==='captain'&&!own&&member.role!=='captain'?button('role',member.role==='officer'?'Remover cargo':'Nomear oficial',member.id)+
        button('transfer','Transferir liderança',member.id)+button('kick','Expulsar',member.id,false,'crew-danger'):'';
      const actions=contact||manage?'<div class="crew-member-actions"><button type="button" class="crew-button crew-member-action-trigger" data-crew-action="member-menu" data-value="'+escape(member.id)+
        '" aria-haspopup="dialog" aria-label="Ações de '+escape(member.name)+'"><span aria-hidden="true">⋯</span>Ações</button>'+
        '<template><div class="crew-member-dialog-actions">'+contact+manage+'</div></template></div>':'';
      return '<article class="crew-member" data-crew-member="'+escape(member.id)+'"><div class="crew-member-identity">'+
        (root.MareSocialUI?.portrait(member,'crew')||'')+
        '<div><strong>'+escape(member.name)+'</strong><span class="crew-member-level">Nv. '+number(member.level)+'</span>'+presence+'</div></div>'+
        '<span class="crew-member-class">'+(classArt?emblem(asset(classArt),'class'):'')+'<span>'+escape(classes[member.classId]||member.classId)+'</span></span>'+
        '<small class="crew-role" data-role="'+escape(member.role)+'">'+escape(roles[member.role])+'</small>'+
        '<div class="crew-member-profession">'+professionLabel+'</div>'+
        '<div class="crew-member-totals"><small><b>'+number(member.power)+'</b> poder</small><small><b>'+number(member.contribution)+'</b> Berry doados</small></div>'+actions+'</article>';
    }).join('')||empty('Nenhum membro corresponde à busca.');
  }
  function roster(group,selfId,tools){
    const orders=Object.entries(memberOrders).map(([id,name])=>'<option value="'+id+'"'+selected(id,tools.sort)+'>'+name+'</option>').join('');
    return '<section class="crew-card crew-roster" aria-label="Membros"><div class="crew-form crew-roster-tools"><label>Buscar membro <input type="search" data-crew-member-search maxlength="40" value="'+escape(tools.filter)+'" autocomplete="off" spellcheck="false"></label><label>Ordenar por <select data-crew-member-sort>'+orders+'</select></label></div>'+
      '<div class="crew-member-list" data-crew-roster-results>'+rosterRows(group,selfId,tools)+'</div></section>';
  }
  function requests(items,kind,locked=false){
    return (items||[]).map(item=>{
      const actions=kind==='outgoing'?'<small>Aguardando resposta</small>':'<div class="crew-row-actions">'+button('accept','Aceitar',item.id,locked&&kind==='invites','crew-primary')+button('decline','Recusar',item.id)+'</div>';
      const name=kind==='applications'?item.characterName:'['+item.crewTag+'] '+item.crewName;
      return row(name,'Expira em '+date(item.expiresAt),actions);
    }).join('')||empty(kind==='invites'?'Nenhum convite pendente.':'Nenhuma candidatura pendente.');
  }
  function recruitment(crew,group){
    const canRecruit=group.role==='captain'||group.role==='officer';
    const form=group.role==='captain'?'<form class="crew-form crew-inline-form" data-crew-form="recruitment"><label>Entrada<select name="policy"><option value="open"'+selected('open',group.policy)+'>Entrada livre</option><option value="approval"'+selected('approval',group.policy)+'>Por aprovação</option></select></label><label>Nível mínimo<input type="number" name="minLevel" min="1" max="1000" value="'+Number(group.minLevel)+'" required></label><button class="crew-button crew-primary" type="submit">Salvar política</button></form>':'';
    const invite=canRecruit?'<form class="crew-form crew-inline-form" data-crew-form="invite"><label>Convidar personagem<input name="name" required maxlength="40" placeholder="Nome do personagem" autocomplete="off"></label><button class="crew-button" type="submit">Enviar convite</button></form>':'';
    const manage=group.role==='captain'?button('dissolve','Dissolver tripulação',null,false,'crew-danger'):button('leave','Sair da tripulação',null,false,'crew-danger');
    return section('Recrutamento','<p>'+policyText(group.policy)+' · Nível '+number(group.minLevel)+'+</p>'+form+invite+(canRecruit?'<h4>Candidaturas recebidas</h4>'+requests(crew.applications?.filter(request=>request.direction==='incoming'),'applications'):'')+manage);
  }
  function treasury(crew,group){
    const remaining=Math.max(0,Number(crew.donation?.limit||0)-Number(crew.donation?.used||0));
    const facts='<dl class="crew-treasury-facts"><div><dt>Doado por você</dt><dd>'+berryAmount(crew.contribution)+'</dd></div>'+
      '<div><dt>Cota disponível hoje</dt><dd>'+berryAmount(remaining)+'</dd></div><div><dt>Renovação</dt><dd>'+escape(date(crew.donation?.resetsAt))+'</dd></div></dl>';
    const history=(group.history||[]).map(event=>row(event.kind==='upgrade'?'Obra · '+(facilities[event.facility]?.[0]||'Instalação'):'Doação',
      event.characterName+' · '+date(event.createdAt),'<b>'+berryAmount(String(event.amount??0).replace(/^-/,''),event.kind==='upgrade'?'−':'+')+'</b>')).join('');
    const donation='<form class="crew-form crew-inline-form" data-crew-form="donate"><label>Quantidade de Berry<input name="amount" type="number" min="1" max="'+remaining+'" required '+disabled(!remaining)+'></label><button type="submit" class="crew-button crew-primary"'+disabled(!remaining)+'>Doar Berry</button></form>';
    return section('Tesouraria','<div class="crew-treasury-balance"><b>'+berryAmount(group.treasury)+'</b></div>'+
      facts+donation+'<details class="crew-secondary"><summary>Movimentações</summary>'+(history||empty('Nenhuma movimentação.'))+'</details>');
  }
  function contributionAmount(value,label='Moedas de Contribuição'){
    return '<span class="crew-contribution-amount">'+asset('assets/ui/crew/contribution-coin.svg',label)+'<b>'+number(value)+'</b></span>';
  }
  function contributionShop(crew,canBuy,canWrite=true,index=0){
    const coins=crew.coins;
    if(!coins)return '';
    const claims=coins.claims.map(m=>'<div class="crew-row crew-store-reward"><div><strong>'+escape(m.title)+rewardDot+'</strong>'+
      contributionAmount(m.coins)+'</div>'+button('claim-coins','Resgatar',m.id,!canWrite)+'</div>').join('');
    const rewards=claims?'<section class="crew-store-rewards"><h4>Recompensas para resgatar</h4>'+button('claim-all-coins','Resgatar tudo ('+coins.claims.length+')',null,!canWrite,'crew-primary')+claims+'</section>':'';
    if(!canBuy)return rewards;

    const fragment=root.MareBossDungeons?.fragments.find(item=>item.rank==='C');
    const recipe=root.MareBossDungeons?.recipes.C;
    const gate=crew.group?.shop?.rankC,warehouse=Number(gate?.warehouseLevel??crew.group?.facilities?.warehouse??1),required=Number(gate?.requiredWarehouseLevel)||3;
    const unlocked=gate?gate.unlocked===true:warehouse>=required;
    const offer=fragment&&recipe?'<article class="crew-store-offer" data-store-offer="0"><div class="crew-store-item-art">'+asset(root.MareItemArt?.path({id:105})||fragment.icon_path)+'</div>'+
      '<strong class="crew-store-item-name">'+escape(fragment.name)+'</strong>'+
      '<p>1 unidade negociável. Junte '+number(recipe.quantity)+' para fabricar uma Akuma no Mi de Rank C.</p>'+
      '<div class="crew-store-price">'+contributionAmount(coins.price)+'</div>'+
      button('buy-fragment',unlocked?'Comprar':'Armazém Nv. '+required,null,!unlocked||coins.balance<coins.price,'crew-primary')+
      (!unlocked?'<small class="crew-shop-locked">Disponível no Armazém Comercial Nv. '+required+' (atual: Nv. '+warehouse+').</small>'+button('warehouse-view','Ver melhoria do Armazém'):coins.balance<coins.price?'<small>Saldo insuficiente</small>':'')+'</article>':empty('Oferta indisponível.');
    const firstIndex=fragment&&recipe?1:0,count=firstIndex+(crew.group?.supplies?.length||0),at=Math.max(0,Math.min(count-1,index));
    const pager=count>1?'<nav class="crew-store-pager" aria-label="Itens da loja">'+button('store-prev','Anterior',null,at===0)+'<span>'+number(at+1)+' / '+number(count)+'</span>'+button('store-next','Próximo',null,at>=count-1)+'</nav>':'';
    return '<section class="crew-card crew-store" data-store-index="'+at+'"><header class="crew-store-header"><h3>Loja da Tripulação</h3>'+
      '</header>'+pager+'<div class="crew-store-layout">'+offer+expeditionUI.supplies(crew.group?.supplies||[],{balance:coins.balance,canWrite,startIndex:firstIndex})+rewards+'</div></section>';
  }
  function creationRequirements(gate){
    if(!gate.cost)return empty('Criação de tripulação temporariamente indisponível.');
    const row=(name,status,icon,ready)=>'<li data-ready="'+ready+'">'+asset(icon)+'<div><strong>'+escape(name)+'</strong><small>'+escape(status)+'</small></div></li>';
    return '<ul class="crew-create-requirements" data-crew-requirements tabindex="-1" aria-label="Requisitos de fundação">'+
      row('VIP ativo',gate.vipActive?'Confirmado':'Obrigatório','assets/ui/character-hud/hd/vip-crown.webp',gate.vipActive)+
      row(number(gate.cost)+' Kairoseki','Saldo: '+gate.balance,'assets/ui/character-hud/hd/kairoseki.webp',gate.affordable)+'</ul>';
  }
  const entryMinutes=crew=>crew.blockedUntil?Math.max(0,Math.ceil((new Date(crew.blockedUntil)-new Date(crew.serverNow))/60000)):0;
  function crewShortcuts(crew,view){
    if(!crew.group&&['create','profession'].includes(view))return '<nav class="crew-shortcuts crew-return" aria-label="Retorno"><button type="button" data-crew-view="directory" aria-label="Listagem de tripulações · Voltar ao recrutamento">← Voltar ao recrutamento</button></nav>';
    const choices=crew.group?[['directory','Listagem de tripulações']]:[['directory','Listagem de tripulações'],['create','Criar tripulação'],['profession','Minha profissão']];
    const current=view==='overview'&&!crew.group?'directory':view;
    return '<nav class="crew-shortcuts" aria-label="Acesso à tripulação">'+choices.map(([id,label])=>
      '<button type="button" data-crew-view="'+id+'" aria-pressed="'+(current===id)+'"'+disabled(id==='create'&&(!!crew.group||entryMinutes(crew)>0))+'>'+label+'</button>').join('')+'</nav>';
  }
  function crewDirectory(crew,query,outgoing,locked){
    const directory=(crew.listing||[]).map(group=>{
      const atCap=group.memberCount>=group.capacity;
      const description=policyText(group.policy)+' · '+group.memberCount+'/'+group.capacity+' vagas · Nv. '+group.minLevel+'+';
      const applied=outgoing.some(request=>request.crewId===group.id);
      const action=crew.group?'':button(group.policy==='open'?'join':'apply',applied?'Pendente':atCap?'Lotada':group.policy==='open'?'Entrar':'Candidatar-se',group.id,applied||atCap||locked&&group.policy==='open','crew-primary');
      return '<article class="crew-directory-card">'+flag(group.flag)+'<div><div class="crew-name-line"><strong>['+escape(group.tag)+'] '+escape(group.name)+'</strong>'+eloBadge(group)+'</div><small>'+escape(description)+'</small></div>'+action+'</article>';
    }).join('');
    return section('Listagem de tripulações','<form class="crew-form crew-inline-form" data-crew-form="search"><label>Buscar por nome ou sigla<input name="query" maxlength="32" value="'+escape(query)+'" autocomplete="off"></label><button type="submit" class="crew-button">Buscar</button></form><div class="crew-directory">'+(directory||empty('Nenhuma tripulação encontrada.'))+'</div>');
  }
  function unbound(crew,profession,editor,view,draft,query,gate,canWrite,tools){
    if(view==='profession')return '<div class="crew-panel-inner">'+renderProfession(profession,null,canWrite,tools)+'</div>';
    const remainingMinutes=entryMinutes(crew);
    const locked=remainingMinutes>0;
    if(view==='create'&&!locked){
      const form=gate.allowed?'<form data-crew-form="create" class="crew-form"><div class="crew-create-fields"><label>Nome<input name="name" maxlength="32" minlength="3" required value="'+escape(draft.name)+'" autocomplete="off"></label><label>Sigla<input name="tag" maxlength="6" minlength="2" required pattern="[A-Za-z0-9]{2,6}" value="'+escape(draft.tag)+'" autocomplete="off"></label><label>Recrutamento<select name="policy"><option value="open"'+selected('open',draft.policy)+'>Entrada livre</option><option value="approval"'+selected('approval',draft.policy)+'>Por aprovação</option></select></label><label>Nível mínimo<input name="minLevel" type="number" min="1" max="1000" value="'+Number(draft.minLevel)+'" required></label></div>'+editor.markup+'<button class="crew-button crew-primary" type="submit">Revisar criação</button></form>':!gate.vipActive&&gate.cost?button('vip-store','Ver opções de VIP',null,false,'crew-primary'):'';
      return '<div class="crew-panel-inner">'+section('Criar tripulação',creationRequirements(gate)+(!gate.allowed&&gate.cost?empty('Atenda aos dois requisitos para continuar.'):'')+form,'crew-creation')+'</div>';
    }
    const block=locked?'<p class="crew-note" role="status">Novo vínculo disponível em '+Math.floor(remainingMinutes/60)+'h '+remainingMinutes%60+'min · '+escape(date(crew.blockedUntil))+'.</p>':'';
    const outgoing=(crew.applications||[]).filter(request=>request.direction==='own');
    const journey='<nav class="crew-journey-actions" aria-label="Sua jornada"><button class="crew-button crew-primary" type="button" data-crew-view="create"'+disabled(locked)+'>Criar tripulação</button><button class="crew-button" type="button" data-crew-view="profession">Minha profissão</button></nav>';
    return '<div class="crew-panel-inner crew-directory-layout"><h3 class="crew-directory-status">Sem tripulação</h3>'+crewDirectory(crew,query,outgoing,locked)+section('Sua jornada',(block||empty('Busque uma tripulação ou funde a sua.'))+journey,'crew-directory-intro')+
      contributionShop(crew,false,canWrite)+section('Convites recebidos',requests(crew.invites,'invites',locked))+(outgoing.length?section('Minhas candidaturas',requests(outgoing,'outgoing')):'')+'</div>';
  }
  function identityCost(crew,kind){
    const cost=Number(crew.identityCosts?.[kind]);
    return Number.isSafeInteger(cost)&&cost>0?cost:5;
  }
  const normalizeCrewName=name=>String(name).normalize('NFC').trim().replace(/\s+/g,' ');
  function identityEdit(crew,canWrite,kind,content='',saved=false){
    if(crew.group.role!=='captain')return content;
    const label=(kind==='rename'?'Mudar nome':'Mudar bandeira')+' · '+identityCost(crew,kind)+' Kairoseki';
    const pencil='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+(saved?'m5 12 4 4L19 6':'m16 3 5 5M4 15 16 3l5 5L9 20l-6 1z')+'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    return '<button type="button" class="crew-identity-edit '+(kind==='flag'?'crew-flag crew-identity-flag-edit':'crew-identity-name-edit')+'" data-crew-action="identity-edit" data-value="'+kind+'" data-identity-saved="'+saved+'" title="'+label+'" aria-label="'+label+'"'+disabled(!canWrite)+'>'+content+pencil+'</button>';
  }
  function bound(crew,profession,view,activeFacility,selfId,art,tools,query){
    const group=crew.group;
    const members=group.members||[];
    const onlineCount=members.filter(member=>member.online===true).length;
    const online=members.some(member=>typeof member.online==='boolean')?'<small class="crew-presence" data-online="'+(onlineCount>0)+'">'+number(onlineCount)+' online</small>':'';
    const header='<header class="crew-banner">'+identityEdit(crew,tools.canWrite,'flag',flag(group.flag,'Bandeira da tripulação'),tools.identitySaved==='flag')+'<div class="crew-banner-identity"><h2><span>['+escape(group.tag)+']</span> '+escape(group.name)+identityEdit(crew,tools.canWrite,'rename','',tools.identitySaved==='rename')+'</h2><small>Tripulação Nv. '+number(group.level)+'</small><button type="button" class="crew-banner-directory" data-crew-view="directory">Buscar tripulações</button></div><div class="crew-banner-elo">'+eloBadge(group)+eloDetail(group)+'</div><div class="crew-banner-count"><b>'+number(group.memberCount)+' / '+number(group.capacity)+'</b><small>Membros</small>'+online+'</div>'+progress(group.xp,group.nextLevelXp,group.levelStartXp,'XP da tripulação')+'</header>';
    let content;
    switch(view){
      case 'members':content=roster(group,selfId,tools);break;
      case 'profession':content=renderProfession(profession,group.benefits,tools.canWrite,tools);break;
      case 'directory':content=crewDirectory(crew,query,[],false);break;
      case 'missions':content=renderMissions(group,{filter:tools.missionFilter,index:tools.missionIndex,coins:crew.coins,canWrite:tools.canWrite});break;
      case 'expedition':content=expeditionUI.render({expedition:crew.expedition,materials:group.materials,profession:profession?.profession,canWrite:tools.canWrite,panel:tools.expeditionPanel});break;
      case 'ship':content=renderShip(group,activeFacility,art,tools);break;
      case 'treasury':content=treasury(crew,group);break;
      case 'store':content=contributionShop(crew,true,tools.canWrite,tools.storeIndex);break;
      case 'recruitment':content=recruitment(crew,group);break;
      default:content=renderOverview(crew,profession,art,tools);
    }
    return header+'<div class="crew-layout" data-overview="'+(view==='overview')+'"><nav class="crew-nav" aria-label="Áreas da tripulação">'+tabs.map(([id,label,short])=>'<button type="button" data-crew-view="'+id+'" aria-label="'+escape(label+(['missions','store'].includes(id)&&crew.coins?.claims?.length?' · recompensas disponíveis':''))+'" aria-pressed="'+(view===id)+'">'+'<img class="crew-tab-art" src="assets/ui/crew/tabs/'+(id==='expedition'?'missions':id)+'.svg" width="26" height="26" alt="">'+escape(short||label)+(['missions','store'].includes(id)&&crew.coins?.claims?.length?rewardDot:'')+'</button>').join('')+'</nav><div class="crew-panel-inner">'+content+'</div></div>';
  }

  function create({body,headerBalance,read,command,confirm,onData,onError,selfId=()=>null,available=()=>true,art={},classIcon=()=>null,drawPortrait,contact,canWrite=available,creation=()=>({allowed:false}),openPremium,premiumBalance=()=>null,prepareExpedition,onExpedition}){
    let active=false,phase='loading',data=null,query='',view='overview',facility='hull',busy=false;
    let timer=null,revision=0,pending=null,lastPaint='',error='',draft,editor;
    let filter='',sort='rank',memberWindow=null;
    let identityDraft=null,identityEditor=null,identityReturn='overview',identityPanel='edit',notice=null;
    let professionSelection=null,contractId=null,missionFilter='active',missionIndex=0,shipPreview='current',shipAppearance=null,overviewPanel='ship',professionPanel='contracts',shipPanel='ship',expeditionPanel='challenge',storeIndex=0;
    const resetDraft=()=>{draft={name:'',tag:'',policy:'open',minLevel:1};editor=flags.create();};
    resetDraft();
    const block=()=>body.querySelector('.crew-window');
    const memberTools=()=>({filter,sort,classIcon,canWrite:canWrite()&&!busy,group:data?.crew.group,professionSelection,contractId,missionFilter,missionIndex,shipPreview,shipAppearance,overviewPanel,professionPanel,shipPanel,expeditionPanel,storeIndex,identitySaved:notice?.kind});
    function identityBalance(){
      const value=premiumBalance();
      const balance=typeof value==='bigint'?value:
        typeof value==='number'&&Number.isSafeInteger(value)?BigInt(value):
        typeof value==='string'&&/^\d+$/.test(value)?BigInt(value):null;
      return balance===null?null:balance<0n?0n:balance;
    }
    function identityProblem(){
      const group=data?.crew.group;
      if(!identityDraft||group?.id!==identityDraft.crewId||group.role!=='captain')return 'Somente o capitão pode alterar a tripulação.';
      if(!available()||!canWrite())return 'Assuma o controle do personagem para alterar a tripulação.';
      const balance=identityBalance(),cost=BigInt(identityCost(data.crew,identityDraft.kind));
      if(balance!==null&&balance<cost)return 'Faltam '+number(cost-balance)+' Kairoseki para esta alteração.';
      if(identityDraft.kind==='rename'){
        const name=normalizeCrewName(identityDraft.name);
        if([...name].length<3||[...name].length>32||!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’\-]*$/u.test(name))return 'Use de 3 a 32 caracteres: letras, números, espaços, apóstrofo ou hífen.';
        if(name.toLocaleLowerCase('pt-BR')===normalizeCrewName(group.name).toLocaleLowerCase('pt-BR'))return 'Escolha um nome diferente do atual.';
      }else{
        if(identityEditor.value===flags.empty)return 'Desenhe pelo menos um pixel na bandeira.';
        if(identityEditor.value===group.flag)return 'Altere o desenho para salvar uma nova bandeira.';
      }
      return '';
    }
    function identityPreview(){
      const group=data.crew.group;
      return vessel({...group,flag:identityEditor?.value||group.flag},art,{compact:true});
    }
    function renderIdentityEditor(){
      const group=data.crew.group,rename=identityDraft.kind==='rename',cost=identityCost(data.crew,identityDraft.kind),balance=identityBalance();
      const title=rename?'Mudar nome':'Mudar bandeira';
      const previewName='['+group.tag+'] '+normalizeCrewName(identityDraft.name);
      const field=rename?'<div class="crew-identity-name-fields"><label>Novo nome<input name="name" value="'+escape(identityDraft.name)+'" maxlength="96" required autocomplete="off" spellcheck="false" aria-describedby="crew-identity-status" data-crew-identity-name></label><small>A sigla ['+escape(group.tag)+'] permanece.</small><div class="crew-identity-name-preview">'+flag(group.flag)+'<div><small>Prévia</small><strong data-crew-identity-preview-name>'+escape(previewName)+'</strong></div></div></div>':identityEditor.markup;
      return '<section class="crew-card crew-identity-workspace" data-identity-kind="'+identityDraft.kind+'" data-identity-panel="'+identityPanel+'" aria-labelledby="crew-identity-title"><header class="crew-workspace-heading"><h3 id="crew-identity-title">'+title+'</h3><div class="crew-identity-wallet"><strong>'+asset('assets/ui/character-hud/hd/kairoseki.webp')+number(cost)+' Kairoseki</strong><small data-crew-identity-balance>Seu saldo: '+(balance===null?'—':number(balance))+'</small></div></header><form class="crew-form" data-crew-form="identity">'+
        (!rename?'<nav class="crew-segmented crew-identity-mobile-nav" aria-label="Editor e prévia da bandeira">'+[['edit','Desenho'],['ship','No navio']].map(([value,label])=>'<button type="button" class="crew-button" data-crew-action="identity-panel" data-value="'+value+'" aria-pressed="'+(identityPanel===value)+'">'+label+'</button>').join('')+'</nav>':'')+
        '<div class="crew-identity-layout"><fieldset class="crew-identity-fields"'+disabled(busy)+'>'+field+'</fieldset>'+(!rename?'<figure class="crew-identity-ship"><div data-crew-identity-ship>'+identityPreview()+'</div><figcaption>Prévia da bandeira no seu navio</figcaption></figure>':'')+'</div><footer class="crew-identity-footer"><p id="crew-identity-status" data-crew-identity-status role="status">'+escape(identityProblem()||'O custo será cobrado após confirmar.')+'</p><div>'+button('identity-cancel','Cancelar',null,busy)+'<button type="submit" class="crew-button crew-primary" data-crew-identity-submit'+disabled(busy||!!identityProblem())+'>'+(busy?'Salvando…':'Revisar · '+number(cost)+' Kairoseki')+'</button></div></footer></form></section>';
    }
    function updateIdentityEditor({preview=false}={}){
      if(view!=='identity'||!identityDraft||!body.querySelector('.crew-identity-workspace'))return;
      const issue=identityProblem(),submit=body.querySelector('[data-crew-identity-submit]'),status=body.querySelector('[data-crew-identity-status]'),balance=identityBalance();
      submit.disabled=busy||!!issue;
      submit.textContent=busy?'Salvando…':'Revisar · '+number(identityCost(data.crew,identityDraft.kind))+' Kairoseki';
      status.textContent=busy?'Salvando alteração…':issue||'O custo será cobrado após confirmar.';
      body.querySelector('[data-crew-identity-balance]').textContent='Seu saldo: '+(balance===null?'—':number(balance));
      const fields=body.querySelector('.crew-identity-fields');
      fields.disabled=busy||!canWrite();
      fields.inert=busy||!canWrite();
      body.querySelector('[data-crew-action="identity-cancel"]').disabled=busy;
      const name=body.querySelector('[data-crew-identity-preview-name]');
      if(name)name.textContent='['+data.crew.group.tag+'] '+normalizeCrewName(identityDraft.name);
      if(preview&&identityDraft.kind==='flag')body.querySelector('[data-crew-identity-ship]').innerHTML=identityPreview();
    }
    function closeIdentityEditor(){
      const kind=identityDraft?.kind;
      identityDraft=null;identityEditor=null;view=identityReturn;error='';
      paint(true);
      body.querySelector('[data-crew-action="identity-edit"][data-value="'+kind+'"]')?.focus({preventScroll:true});
    }
    function reviewIdentity(){
      if(!identityDraft||identityProblem()){updateIdentityEditor();return;}
      const current=identityDraft,kind=current.kind,cost=identityCost(data.crew,kind);
      const payload=kind==='rename'?{name:normalizeCrewName(current.name)}:{flag:identityEditor.value};
      const detail=kind==='rename'?'O novo nome será “'+payload.name+'”.':'A bandeira desenhada substituirá a atual.';
      confirm(kind==='rename'?'Confirmar novo nome?':'Confirmar nova bandeira?',detail+' Serão descontados '+number(cost)+' Kairoseki do seu saldo.',()=>{
        // A confirmation belongs to this draft and this crew, even across polling.
        if(!active||busy||identityDraft!==current||identityProblem()||identityCost(data.crew,kind)!==cost)return false;
        if(kind==='rename'?normalizeCrewName(current.name)!==payload.name:identityEditor.value!==payload.flag)return false;
        return send(kind,payload);
      },'Confirmar · '+number(cost)+' Kairoseki',false,null,'crew-confirm-'+kind);
    }
    function refreshPortraits(){
      if(!active||view!=='members'||!drawPortrait)return;
      const members=new Map((data?.crew.group?.members||[]).map(row=>[row.id,row]));
      for(const canvas of body.querySelectorAll('[data-crew-portrait]')){
        const member=members.get(canvas.dataset.crewPortrait);
        if(member&&typeof member.online==='boolean')drawPortrait(canvas,member);
      }
    }
    function filterMembers(){
      const results=body.querySelector('[data-crew-roster-results]');
      if(!results||!data?.crew.group)return;
      results.innerHTML=rosterRows(data.crew.group,selfId(),memberTools());
      refreshPortraits();
    }
    function paintBalance(){
      if(!headerBalance)return;
      const balance=active&&available()?data?.crew.coins?.balance:null;
      headerBalance.hidden=balance==null;
      const markup=balance==null?'':contributionAmount(balance);
      if(headerBalance.innerHTML!==markup)headerBalance.innerHTML=markup;
    }
    function paint(force=false){
      if(!active)return;
      paintBalance();
      if(!force&&view==='identity'&&identityDraft&&phase==='ready'&&body.querySelector('.crew-identity-workspace')){updateIdentityEditor();return;}
      if(!force&&(view==='create'||memberWindow||body.contains(document.activeElement)&&document.activeElement.matches('input,select,canvas')))return;
      const isOnline=available();
      const markup=!isOnline?section('Tripulações online',empty('Conecte seu personagem ao servidor para consultar a tripulação.')):
        phase==='loading'?section('Consultando o servidor','<p role="status">Verificando seu vínculo…</p>'):
        phase==='error'?section('Tripulações indisponíveis',empty('Não foi possível consultar o vínculo.')+button('retry','Tentar novamente')):
        '<div class="crew-window-layout">'+(data.crew.group||['overview','directory'].includes(view)?'':crewShortcuts(data.crew,view))+'<div class="crew-main">'+
        (view==='identity'&&identityDraft&&data.crew.group?renderIdentityEditor():data.crew.group?bound(data.crew,data.profession,view,facility,selfId(),art,memberTools(),query):unbound(data.crew,data.profession,editor,view,draft,query,creation(),canWrite()&&!busy,memberTools()))+'</div></div>';
      const html='<div class="crew-window" data-crew-page="'+escape(view)+'" aria-busy="'+busy+'">'+(error?'<p class="crew-note" role="alert">'+escape(error)+'</p>':notice?'<span class="crew-visually-hidden" role="status">'+escape(notice.message)+'</span>':'')+markup+'</div>';
      if(!force&&html===lastPaint&&block())return;
      lastPaint=html;
      const previous=body.querySelector('.crew-window'),scroll=previous?.scrollTop||0,bodyScroll=body.scrollTop||0;
      const eloOpen=previous?.querySelector('[data-crew-elo-details]')?.open,appearanceOpen=previous?.querySelector('.crew-ship-appearances')?.open;
      const missionRulesOpen=previous?.querySelector('.crew-mission-rules[open]')?.dataset.crewMissionRules;
      const focused=previous?.contains(document.activeElement)?document.activeElement:null;
      const key=focused?.dataset.crewView||focused?.dataset.crewFacility,contractFocus=focused?.dataset.professionalContract,missionFocus=focused?.dataset.crewMission;
      body.innerHTML=html;
      refreshPortraits();
      for(const artwork of body.querySelectorAll('[data-crew-art]')){
        if(artwork.complete&&artwork.naturalWidth)artwork.hidden=false;
        else artwork.addEventListener('load',()=>{artwork.hidden=false;},{once:true});
      }
      block().scrollTop=scroll;
      body.scrollTop=bodyScroll;
      const eloDetails=body.querySelector('[data-crew-elo-details]');
      if(eloDetails&&eloOpen)eloDetails.open=true;
      if(appearanceOpen&&body.querySelector('.crew-ship-appearances'))body.querySelector('.crew-ship-appearances').open=true;
      const missionRules=body.querySelector('.crew-mission-rules');
      if(missionRules&&missionRules.dataset.crewMissionRules===missionRulesOpen)missionRules.open=true;
      if(focused?.hasAttribute('data-crew-mission-help'))missionRules?.querySelector('summary')?.focus({preventScroll:true});
      if(focused?.hasAttribute('data-crew-elo-toggle'))body.querySelector('[data-crew-elo-toggle]')?.focus({preventScroll:true});
      if(key)Array.from(body.querySelectorAll('[data-crew-view],[data-crew-facility]')).find(node=>(node.dataset.crewView||node.dataset.crewFacility)===key)?.focus({preventScroll:true});
      if(focused?.dataset.crewAction)Array.from(body.querySelectorAll('[data-crew-action]')).find(el=>el.dataset.crewAction===focused.dataset.crewAction&&el.dataset.value===focused.dataset.value)?.focus({preventScroll:true});
      if(contractFocus)Array.from(body.querySelectorAll('[data-professional-contract]')).find(node=>node.dataset.professionalContract===contractFocus)?.focus({preventScroll:true});
      if(missionFocus)Array.from(body.querySelectorAll('[data-crew-mission]')).find(node=>node.dataset.crewMission===missionFocus)?.focus({preventScroll:true});
      for(const nav of body.querySelectorAll('.crew-nav,.crew-facilities')){
        const item=nav.querySelector('[aria-pressed="true"]');if(!item)continue;
        const box=nav.getBoundingClientRect(),rect=item.getBoundingClientRect();
        if(rect.left<box.left)nav.scrollLeft-=box.left-rect.left;else if(rect.right>box.right)nav.scrollLeft+=rect.right-box.right;
      }
      if(view==='create'&&body.querySelector('[data-crew-form="create"]'))editor.mount(body);
      if(view==='identity'&&identityDraft?.kind==='flag')identityEditor.mount(body,()=>updateIdentityEditor({preview:true}));
      updateIdentityEditor();
      root.MareHudHelp?.refresh?.(body);
    }
    async function refresh({showLoading=false}={}){
      if(!active||!available()){if(active)paint(true);return;}
      if(pending&&!showLoading)return pending;
      const request=++revision;
      if(showLoading){phase='loading';paint(true);}
      const operation=(async()=>{
        try{
          const fresh=await read(query,view==='directory');
          if(!active||request!==revision)return;
          if(!fresh?.crew||!Object.hasOwn(fresh.crew,'group'))throw new Error('crew_missing');
          if(fresh.crewExpedition)fresh.crew.expedition=fresh.crewExpedition;
          if(data?.crew?.group?.id!==fresh.crew.group?.id){view='overview';facility='hull';shipPreview='current';shipAppearance=null;missionIndex=0;identityDraft=null;identityEditor=null;}
          data=fresh;
          phase='ready';
          onData?.(data);
          paint();
        }catch(cause){
          if(!active||request!==revision)return;
          phase='error';
          paint(true);
          if(showLoading)onError?.(cause);
        }finally{
          if(request===revision)pending=null;
        }
      })();
      pending=operation;
      return operation;
    }
    async function send(action,payload){
      if(busy||!active||!available())return false;
      const frame=block();
      busy=true;
      error='';
      frame?.setAttribute('aria-busy','true');
      updateIdentityEditor();
      try{
        await command('crew.'+action,payload);
        if(active){
          if(action==='create'){resetDraft();view='overview';}
          if(action==='appearance')shipAppearance=null;
          if(action==='upgrade')shipPreview='current';
          if(action==='rename'||action==='flag'){
            identityDraft=null;identityEditor=null;view=identityReturn;
            notice={kind:action,message:action==='rename'?'Nome da tripulação atualizado.':'Bandeira da tripulação atualizada.'};
          }
          await refresh({showLoading:true});
        }
        return true;
      }catch(cause){
        error=onError?.(cause)||'Não foi possível concluir a ação. Tente novamente.';
        if(active)paint(true);
        return false;
      }finally{
        busy=false;
        block()?.setAttribute('aria-busy','false');
        if(active)paint(true);
      }
    }
    async function enterExpedition(){
      const expedition=data?.crew.expedition;
      if(busy||!active||!available()||!canWrite()||!expedition?.available||!(expedition.canEnter||expedition.status==='active'))return false;
      const characterId=selfId(),crewId=data.crew.group?.id;
      busy=true;error='';paint(true);
      try{
        if(typeof prepareExpedition!=='function'||typeof onExpedition!=='function')throw Error('A arena ainda não está disponível. Atualize o jogo.');
        await prepareExpedition(expedition);
        if(!active||characterId!==selfId()||crewId!==data?.crew.group?.id||!available()||!canWrite())return false;
        const next=expedition.status==='active'?expedition:(await command('crew.expedition',{op:'begin'}))?.crewExpedition;
        if(!next?.run?.snapshot)throw Error('Não foi possível abrir a tentativa. Atualize a tripulação para retomar.');
        if(!active||characterId!==selfId())return false;
        data.crew.expedition=next;
        await onExpedition(next);
        return true;
      }catch(cause){
        error=onError?.(cause)||cause.message||'Não foi possível preparar a arena. Tente novamente.';
        if(active)paint(true);
        return false;
      }finally{busy=false;if(active)paint(true);}
    }
    async function claimAllCoins(){
      if(busy||!active||!available()||!canWrite())return;
      const ids=[...new Set((data?.crew.coins?.claims||[]).map(row=>row.id))];
      if(!ids.length)return;
      const owner=selfId(),groupId=data?.crew.group?.id;
      busy=true;error='';paint(true);
      try{
        for(const missionId of ids){
          if(!active||!available()||!canWrite()||owner!==selfId()||groupId!==data?.crew.group?.id)break;
          if(!data.crew.coins?.claims.some(row=>row.id===missionId))continue;
          await command('crew.claim-coins',{missionId});
          if(!active||owner!==selfId())break;
          await refresh({showLoading:true});
          if(phase!=='ready')break;
        }
      }catch(cause){
        error=onError?.(cause)||'Não foi possível resgatar tudo. As recompensas restantes continuam disponíveis.';
      }finally{
        busy=false;
        if(active)paint(true);
      }
    }
    function review(title,message,action,payload,label,risky=false){
      confirm(title,message,()=>send(action,payload),label,risky,null,'crew-confirm-'+action);
    }
    function updateDraft(form){
      const fields=new FormData(form);
      draft={name:String(fields.get('name')||''),tag:String(fields.get('tag')||''),policy:String(fields.get('policy')||'open'),minLevel:Number(fields.get('minLevel')||1)};
    }
    body.addEventListener('input',event=>{
      if(!active)return;
      if(event.target.closest('[data-crew-form="create"]'))updateDraft(event.target.form);
      if(event.target.matches('[data-crew-identity-name]')&&identityDraft){identityDraft.name=event.target.value;updateIdentityEditor();}
      if(event.target.matches('[data-crew-member-search]')){filter=event.target.value;filterMembers();}
    });
    body.addEventListener('change',event=>{
      if(active&&event.target.matches('[data-crew-member-sort]')){sort=event.target.value;filterMembers();}
    });
    body.addEventListener('submit',event=>{
      const form=event.target,action=form.dataset.crewForm;
      if(!active||!action)return;
      event.preventDefault();
      if(busy||!form.reportValidity())return;
      error='';
      const fields=new FormData(form);
      if(action==='identity'){reviewIdentity();return;}
      if(action==='search'){query=String(fields.get('query')||'').trim();void refresh({showLoading:true});return;}
      if(action==='create'){
        const gate=creation();
        if(!data||data.crew.group||entryMinutes(data.crew)>0||!gate.allowed){paint(true);block()?.querySelector('[data-crew-requirements]')?.focus({preventScroll:true});return;}
        updateDraft(form);
        if(editor.value===flags.empty){
          error='Desenhe pelo menos um pixel para criar a bandeira.';
          paint(true);
          body.querySelector('[data-crew-draw]')?.focus();
          return;
        }
        const name=draft.name.trim().replace(/\s+/g,' '),tag=draft.tag.toUpperCase();
        review('Fundar ['+tag+'] '+name+'?','Serão descontados '+gate.cost+' Kairoseki. A sigla é permanente. O capitão pode mudar o nome ('+identityCost(data.crew,'rename')+' Kairoseki) e a bandeira ('+identityCost(data.crew,'flag')+' Kairoseki).','create',{...draft,name,tag,flag:editor.value},'Criar tripulação');
        return;
      }
      if(action==='donate'){
        const amount=Number(fields.get('amount'));
        review('Confirmar doação?','Sua carteira enviará '+number(amount)+' Berry para a tesouraria.','donate',{amount},'Doar Berry');
      }else if(action==='recruitment')void send(action,{policy:fields.get('policy'),minLevel:Number(fields.get('minLevel'))});
      else if(action==='invite')void send(action,{name:String(fields.get('name')).trim()});
    });
    function closeMemberWindow(){
      if(!memberWindow)return;
      const window=memberWindow;
      memberWindow=null;
      root.MareUI.destroy(window);
    }
    function onCrewClick(event){
      const node=event.target.closest('[data-crew-action],[data-crew-view],[data-crew-facility],[data-professional-contract],[data-crew-mission]');
      if(!active||!node||busy||node.disabled)return;
      const {crewAction:action,value,crewView,crewFacility,professionalContract,crewMission}=node.dataset;
      if(action==='identity-edit'){
        const group=data?.crew.group;
        if(!canWrite()||group?.role!=='captain'||!['rename','flag'].includes(value))return;
        identityReturn=view==='identity'?identityReturn:view;
        identityDraft={kind:value,crewId:group.id,name:group.name};
        identityEditor=value==='flag'?flags.create(group.flag):null;
        identityPanel='edit';view='identity';error='';notice=null;
        paint(true);block().scrollTop=0;body.scrollTop=0;
        body.querySelector(value==='rename'?'[data-crew-identity-name]':'[data-crew-draw]')?.focus({preventScroll:true});
        return;
      }
      if(action==='identity-cancel'){closeIdentityEditor();return;}
      if(action==='expedition-enter'||action==='expedition-resume'){void enterExpedition();return;}
      if(action==='expedition-panel'){expeditionPanel=value==='materials'?'materials':'challenge';paint(true);return;}
      if(action==='store-prev'||action==='store-next'){const count=(root.MareBossDungeons?.fragments?.some(item=>item.rank==='C')?1:0)+(data?.crew.group?.supplies?.length||0);storeIndex=Math.max(0,Math.min(count-1,storeIndex+(action==='store-next'?1:-1)));paint(true);return;}
      if(action==='material-facility'&&facilities[value]){facility=value;view='ship';shipPanel='details';shipPreview='current';paint(true);return;}
      if(action==='identity-panel'&&identityDraft){
        identityPanel=value==='ship'?'ship':'edit';
        body.querySelector('.crew-identity-workspace').dataset.identityPanel=identityPanel;
        for(const control of body.querySelectorAll('[data-crew-action="identity-panel"]'))control.setAttribute('aria-pressed',String(control.dataset.value===identityPanel));
        return;
      }
      if(professionalContract){contractId=professionalContract;paint(true);return;}
      if(crewMission){missionIndex=Math.max(0,missionList(data?.crew.group,missionFilter).findIndex(row=>(row.id||row.type)===crewMission));paint(true);return;}
      if(action==='profession-panel'){professionPanel=value==='profile'?'profile':'contracts';paint(true);return;}
      if(action==='ship-panel'){shipPanel=value==='details'?'details':'ship';paint(true);return;}
      if(action==='overview-panel'){overviewPanel=value==='benefits'?'benefits':'ship';paint(true);return;}
      if(action==='profession-preview'){professionSelection=value;paint(true);return;}
      if(action==='profession-prev'||action==='profession-next'){const choices=data?.profession?.choices||[],at=Math.max(0,choices.findIndex(row=>row.id===professionSelection));professionSelection=choices[Math.max(0,Math.min(choices.length-1,at+(action==='profession-next'?1:-1)))]?.id;paint(true);return;}
      if(action==='contract-prev'||action==='contract-next'){
        const rows=data?.profession?.week?.objectives||[],current=body.querySelector('[data-professional-contract][aria-pressed="true"]')?.dataset.professionalContract;
        const index=Math.max(0,rows.findIndex(row=>row.id===current));contractId=rows[Math.max(0,Math.min(rows.length-1,index+(action==='contract-next'?1:-1)))]?.id;paint(true);return;
      }
      if(action==='mission-filter'){missionFilter=['active','completed','all'].includes(value)?value:'active';missionIndex=0;paint(true);return;}
      if(action==='mission-next'||action==='mission-prev'){const page=Math.floor(missionIndex/3);missionIndex=Math.max(0,Math.min(missionList(data.crew.group,missionFilter).length-1,(page+(action==='mission-next'?1:-1))*3));paint(true);return;}
      if(action==='ship-preview'){shipPreview=value==='next'?'next':'current';paint(true);return;}
      if(action==='ship-appearance-preview'){if(['classic','corsair','naval'].includes(value)){shipAppearance=value;paint(true);}return;}
      if(action==='ship-appearance-apply'){if(canWrite()&&data?.crew.group?.role==='captain'&&shipAppearance&&shipAppearance!==(data.crew.group.shipAppearance||'classic'))void send('appearance',{appearance:shipAppearance});return;}
      if(action==='profession-confirm'){const id=professionSelection||data?.profession?.choices?.[0]?.id;if(canWrite()&&!data?.profession?.profession&&data?.profession?.choices?.some(row=>row.id===id))review('Escolher profissão permanente?',professions[id]+' será a profissão deste personagem.','profession',{profession:id},'Confirmar profissão');return;}
      if(action==='member-menu'){
        const member=data?.crew.group?.members.find(person=>person.id===value);
        if(!member)return;
        node.focus({preventScroll:true});
        memberWindow=root.MareUI.createWindow({
          id:'crewMemberActionsDialog',title:'Ações de '+member.name,
          body:node.nextElementSibling.innerHTML,onClose:closeMemberWindow,
        });
        memberWindow.querySelector('.ui-window-body').addEventListener('click',onCrewClick);
        root.MareUI.open(memberWindow);
        return;
      }
      closeMemberWindow();
      if(crewView||crewFacility){
        if(crewView){view=crewView;node.focus({preventScroll:true});}
        if(crewFacility&&facilities[crewFacility]){facility=crewFacility;shipPreview='current';if(view==='overview')view='ship';}
        error='';
        paint(true);
        if(crewView)block().scrollTop=0;
        if(crewView==='directory'&&data?.crew.group)void refresh({showLoading:true});
        return;
      }
      if(action==='claim-all-coins'){void claimAllCoins();return;}
      if(action==='claim-coins'){if(canWrite())void send(action,{missionId:value});return;}
      if(action==='vip-store'){openPremium?.();return;}
      if(action==='buy-fragment'){if(!canWrite()||data?.crew.group?.shop?.rankC?.unlocked===false||Number(data?.crew.group?.facilities?.warehouse||1)<3)return;review('Comprar Fragmento de Akuma Rank C?',number(data.crew.coins.price)+' Moedas de Contribuição por 1 fragmento negociável.',action,{},'Comprar fragmento');return;}
      if(action==='buy-supply'){const offer=data?.crew.group?.supplies?.find(row=>row.itemId===value);if(!canWrite()||!offer||offer.remaining<1||data.crew.coins.balance<offer.price)return;review('Comprar '+offer.name+'?',number(offer.price)+' Moedas de Contribuição. O item fica vinculado ao personagem.','buy-supply',{itemId:value},'Comprar');return;}
      if(action==='retry'){void refresh({showLoading:true});return;}
      if(['treasury-view','ship-view','missions-view','store-view','warehouse-view'].includes(action)){
        view={'treasury-view':'treasury','ship-view':'ship','missions-view':'missions','store-view':'store','warehouse-view':'ship'}[action];
        if(action==='warehouse-view'){facility='warehouse';shipPreview='current';}
        error='';
        paint(true);
        block().scrollTop=0;
        return;
      }
      const group=data?.crew.group,member=group?.members.find(person=>person.id===value);
      const project=group?.projects?.find(entry=>entry.facility===value);
      switch(action){
        case 'profile':case 'message':case 'party':if(member&&member.id!==selfId())contact?.(member,action==='message'?'private':action);break;
        case 'join':case 'apply':void send(action,{crewId:value});break;
        case 'accept':case 'decline':void send('respond',{requestId:value,accept:action==='accept'});break;
        case 'role':if(member)void send('role',{memberId:value,role:member.role==='officer'?'member':'officer'});break;
        case 'transfer':if(member)review('Transferir liderança?','O novo capitão será '+member.name+'.','transfer',{memberId:value},'Transferir liderança',true);break;
        case 'kick':if(member)review('Expulsar membro?','Remover '+member.name+' da tripulação?','kick',{memberId:value},'Expulsar',true);break;
        case 'leave':review('Sair da tripulação?','Novos vínculos ficarão bloqueados por 12 horas.','leave',{},'Sair da tripulação',true);break;
        case 'dissolve':review('Dissolver tripulação?','Os membros perderão o vínculo. A tesouraria será encerrada e você só poderá entrar ou criar outra tripulação após 24 horas.','dissolve',{confirmed:true},'Dissolver tripulação',true);break;
        case 'upgrade':if(project&&expeditionUI.materialsReady(project.materials||[]))review('Confirmar obra?','Melhore '+facilities[value][0]+' para o nível '+project.nextLevel+' por '+number(project.cost)+' Berry da tesouraria.'+(project.materials?.length?' Os materiais indicados serão usados do estoque da tripulação.':''),'upgrade',{facility:value,expectedLevel:project.level},'Iniciar obra');break;
      }
    }
    body.addEventListener('click',onCrewClick);
    function open(){
      if(active){if(!block())paint(true);return;}
      active=true;
      error='';
      notice=null;identityDraft=null;identityEditor=null;
      view='overview';
      facility='hull';
      void refresh({showLoading:true});
      timer=setInterval(()=>{if(!busy&&document.visibilityState!=='hidden')void refresh();},12000);
    }
    function close(){
      if(!active)return;
      root.MareHudHelp?.close?.(body);
      closeMemberWindow();
      active=false;
      paintBalance();
      ++revision;
      pending=null;
      data=null;
      query='';
      filter='';sort='rank';professionSelection=null;contractId=null;missionFilter='active';missionIndex=0;shipPreview='current';shipAppearance=null;overviewPanel='ship';professionPanel='contracts';shipPanel='ship';expeditionPanel='challenge';storeIndex=0;
      lastPaint='';
      identityDraft=null;identityEditor=null;identityReturn='overview';identityPanel='edit';notice=null;
      clearInterval(timer);
      timer=null;
      resetDraft();
    }
    return {open,close,refresh,refreshPortraits};
  }

  root.MareCrewUI={create,icon,identity,flag,contracts,bindContracts,professionProfile,benefitSummary,ranking};
  if(typeof module==='object')module.exports=root.MareCrewUI;
})(globalThis);
