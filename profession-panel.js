(function(root){
  'use strict';
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const number=value=>Number(value||0).toLocaleString('pt-BR');
  const errorText=error=>({
    profession_required:'Escolha sua profissão para iniciar a tarefa diária.',
    profession_daily_unavailable:'A tarefa diária ainda não está disponível neste servidor.',
    profession_daily_expired:'Um novo dia começou. Atualize para iniciar a nova tarefa.',
    profession_daily_invalid:'Não foi possível confirmar esta ação. Atualize sua profissão para continuar a mesma tentativa.',
    profession_daily_incomplete:'Continue a atividade ou encerre a tentativa com o desempenho atual.',
    profession_daily_conflict:'O progresso foi atualizado. Continue a mesma tentativa.',
    profession_daily_finished:'Esta tentativa já foi encerrada. Consulte o resultado.',
    character_version_conflict:'O personagem foi atualizado. Tente novamente.',
    state_version_conflict:'O personagem foi atualizado. Tente novamente.',
    control_required:'Assuma o controle do personagem nesta aba para continuar.',
    control_conflict:'O personagem está sob controle de outra aba.',
  })[error?.code]||error?.message||'Não foi possível consultar sua profissão. Tente novamente.';

  function create(options={}){
    const client=options.client||null;
    let services=false,host=null,data=null,group=null,status='idle',message='',working=false,disposed=false;
    let game=null,gameAttempt=null,resume=null,chooser=null,view='',stamp='';
    let clockBase=null,clockReadAt=0,nextReadAt=0,request=0,reading=null,lastCharacter=null,lastConnected=false,expiredDay=null;
    const now=()=>clockBase===null?null:clockBase+Math.max(0,performance.now()-clockReadAt);
    const expired=()=>data?.daily&&now()!==null&&now()>=data.daily.nextResetAt;
    const connected=()=>!!client?.available&&client?.data?.online?.crewAvailable===true;
    const writable=()=>connected()&&client.controlled&&!client.busy&&!client.pending&&!working;
    const read=options.read||(()=>client.api('/v1/characters/'+encodeURIComponent(client.data.character.id)+'/crew'));
    const command=(action,payload)=>(options.command||client.command.bind(client))(action,payload);

    function rememberGame(){
      const snapshot=game?.snapshot?.();
      if(snapshot&&gameAttempt)resume={id:gameAttempt.id,actions:snapshot.actions||[]};
    }
    function stopGame(remember=true){
      if(remember)rememberGame();
      const previous=game;game=null;gameAttempt=null;previous?.destroy();
    }
    function stopChooser(){chooser?.close();chooser=null;}
    function announce(){options.onData?.({crew:{group},profession:data});}
    function update(payload,receipt=false){
      if(disposed||!payload?.profession)return;
      const incoming=payload.profession,oldDay=data?.daily?.dayKey;
      const previousDaily=data?.daily,nextDaily=incoming.daily;
      if(previousDaily&&nextDaily){
        if(nextDaily.dayKey<previousDaily.dayKey)return;
        if(nextDaily.dayKey===previousDaily.dayKey){
          // A receipt establishes facts that an overlapping crew read cannot undo.
          if(previousDaily.completed&&!nextDaily.completed||previousDaily.attempt&&!nextDaily.attempt)return;
          if(previousDaily.attempt?.id===nextDaily.attempt?.id&&Number(nextDaily.attempt?.revision||0)<Number(previousDaily.attempt?.revision||0))return;
          if(!receipt&&nextDaily.serverNow<previousDaily.serverNow)return;
        }
      }
      const changedGame=game&&(incoming.profession!==data?.profession||incoming.daily?.dayKey!==oldDay||incoming.daily?.attempt?.id!==gameAttempt?.id);
      if(changedGame){stopGame(false);resume=null;message='Uma nova tarefa está disponível. Inicie o desafio de hoje.';}
      data=incoming;group=payload.crew?.group??null;status='ready';
      if(data.daily&&Number.isFinite(data.daily.serverNow)){clockBase=data.daily.serverNow;clockReadAt=performance.now();}
      if(oldDay&&oldDay!==data.daily?.dayKey)resume=null;
      announce();if(game&&incoming.daily)game.update?.(incoming.daily);paint();
    }
    async function refresh(force=false){
      if(disposed||!connected())return null;
      if(reading)return reading;
      if(!force&&performance.now()<nextReadAt)return null;
      const id=++request;nextReadAt=performance.now()+60000;
      if(!data){status='loading';paint();}
      reading=(async()=>{
        try{
          const result=await read();
          if(disposed||id!==request)return null;
          message='';update(result);return result;
        }catch(error){
          if(!disposed&&id===request){status='error';message=errorText(error);nextReadAt=performance.now()+15000;paint();}
          return null;
        }finally{reading=null;}
      })();
      return reading;
    }
    function applyReceipt(daily){
      if(!data||!daily||typeof daily.completed!=='boolean'||typeof daily.dayKey!=='string')throw Error('O servidor não confirmou a tarefa. Tente registrar novamente.');
      request++;message='';update({crew:{group},profession:{...data,daily}},true);
    }
    function failure(error){message=errorText(error);paint();return new Error(message);}
    function choose(id){
      const choice=data?.choices?.find(row=>row.id===id);
      if(!choice||data.profession||!writable())return;
      options.confirm?.('Confirmar primeira profissão?',choice.name+' será a profissão deste personagem.',async()=>{
        if(!writable()||data?.profession)return;
        working=true;message='';paint();
        try{await command('crew.profession',{profession:id});request++;if(reading)await reading;await refresh(true);}
        catch(error){failure(error);}
        finally{working=false;paint();}
      },'Confirmar profissão',false,null,'crew-confirm-profession');
    }
    async function finish(attempt,profession,actions,{voluntary=false}={}){
      if(!writable())throw Error(!client?.available?'Conexão interrompida. Reconecte para registrar sua tarefa.':'Aguarde a ação atual ou assuma o controle nesta aba para registrar.');
      if(profession!==data?.profession||attempt.id!==data?.daily?.attempt?.id||expired()){
        void refresh(true);throw Error('Esta tarefa expirou. Feche a partida e abra o desafio de hoje.');
      }
      working=true;
      try{
        const persisted=Array.isArray(attempt.actions);
        const payload=attempt.version>=2||persisted||voluntary?{attemptId:attempt.id}:{attemptId:attempt.id,actions};
        const receipt=await command('profession.daily.finish',payload);
        const daily=receipt?.professionDaily;
        if(!daily?.completed)throw Error('O servidor ainda não confirmou a conclusão. Tente registrar novamente.');
        applyReceipt(daily);resume=null;
        // The receipt is authoritative even if the subsequent profile read fails.
        void Promise.resolve(reading).then(()=>refresh(true));
        return daily;
      }catch(error){
        if(error?.code==='profession_daily_expired')void refresh(true);
        throw failure(error);
      }finally{working=false;paint();}
    }
    async function step(attempt,profession,action,sequence){
      if(!writable())throw Error(!client?.available?'Conexão interrompida. Reconecte para confirmar esta ação.':'Aguarde a ação atual ou assuma o controle nesta aba.');
      if(profession!==data?.profession||attempt.id!==data?.daily?.attempt?.id||expired()){
        void refresh(true);throw Error('A tentativa foi atualizada. Consulte sua profissão para continuar.');
      }
      working=true;
      try{
        const receipt=await command('profession.daily.step',{attemptId:attempt.id,sequence,action});
        const daily=receipt?.professionDaily;
        if(daily?.attempt?.id!==attempt.id||!Array.isArray(daily.attempt.actions)||daily.attempt.actions.length<=sequence)throw Error('O servidor ainda não confirmou esta ação. Confirme novamente a mesma ação.');
        applyReceipt(daily);
        if(daily.completed)void Promise.resolve(reading).then(()=>refresh(true));
        return daily;
      }catch(error){
        // A lost response may already have saved the action. Reconcile before
        // letting the player send another decision for the same sequence.
        request++;if(reading)await reading;await refresh(true);
        const reconciled=data?.daily,saved=reconciled?.attempt?.actions?.[sequence];
        if(reconciled?.attempt?.id===attempt.id&&saved&&Object.keys(saved).length===Object.keys(action).length&&Object.keys(action).every(key=>saved[key]===action[key])){
          message='';return reconciled;
        }
        throw failure(error);
      }finally{working=false;paint();}
    }
    function enterGame(){
      const attempt=data?.daily?.attempt,profession=data?.profession;
      if(!host||!attempt||data.daily.completed||expired())return;
      if(!root.MareProfessionDailyUI?.create){message='O desafio está carregando. Tente novamente em instantes.';paint();return;}
      stopChooser();view='game';stamp='';gameAttempt={...attempt};
      host.innerHTML='<section class="profession-panel profession-playing" data-profession-panel data-profession="'+escape(profession)+'"><div data-profession-game-host></div></section>';
      const target=host.querySelector('[data-profession-game-host]');
      game=root.MareProfessionDailyUI.create({host:target,profession,seed:attempt.seed,version:attempt.version||1,
        actions:Array.isArray(attempt.actions)?attempt.actions:resume?.id===attempt.id?resume.actions:[],
        levelMaxed:data.nextLevelXp===null,
        onAction:Array.isArray(attempt.actions)?(action,sequence)=>step(attempt,profession,action,sequence):undefined,
        onComplete:(actions,proof,context)=>finish(attempt,profession,actions,context),
        onClose:()=>{stopGame();view='';stamp='';paint();host?.querySelector('[data-profession-start],[data-profession-refresh]')?.focus();}
      });
    }
    async function start(){
      if(!writable()||!data?.profession||!data.daily?.available||data.daily.completed)return;
      if(expired()){await refresh(true);return;}
      if(data.daily.attempt){enterGame();return;}
      working=true;message='';paint();
      try{
        const receipt=await command('profession.daily.start',{});
        applyReceipt(receipt?.professionDaily);
        if(host&&!data.daily.completed)enterGame();
      }catch(error){failure(error);}
      finally{working=false;paint();}
    }
    function countdown(){
      if(host&&services)root.MareServiceUI?.tick(host,now()??Date.now(),client?.data?.online?.battle);
      const element=host?.querySelector('[data-profession-reset]');
      if(!element||!data?.daily)return;
      const seconds=Math.max(0,Math.ceil((data.daily.nextResetAt-(now()??data.daily.serverNow))/1000));
      const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),remaining=seconds%60;
      element.textContent=seconds?'Nova tarefa em '+[hours,minutes,remaining].map(n=>String(n).padStart(2,'0')).join(':'):'Consultando a tarefa do novo dia…';
    }
    function dailyScore(){
      const daily=data.daily;
      if(Number.isFinite(daily?.score))return Math.max(0,Math.min(100,daily.score));
      const attempt=daily?.attempt;
      if(Array.isArray(attempt?.actions)){
        const proof=root.MareProfessionDailyRules?.verifySolution(data.profession,attempt.seed,attempt.actions,attempt.version);
        if(proof?.valid)return Number(proof.score)||0;
      }
      return daily?.completed?100:0;
    }
    function helpButton(id,label){return '<button type="button" class="hud-help-trigger profession-help" data-hud-help="'+id+'" data-hud-help-skin="crew" aria-label="'+escape(label)+'" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true">?</span></button>';}
    function taskCard(){
      const daily=data.daily,meta=root.MareProfessionDailyRules?.getMetadata?.(data.profession,daily?.attempt?.version||2)||root.MareProfessionDailyRules?.metadata?.[data.profession];
      const complete=daily?.completed===true,available=daily?.available===true&&!expired(),score=dailyScore();
      const title=meta?.title||'Desafio da profissão',perfect=complete&&(daily.outcome==='complete'||!daily.outcome&&score===100);
      const state=complete?(perfect?'complete':'partial'):daily?.attempt?'active':'ready';
      const statusText=complete?(perfect?'Concluída':score?'Tentativa encerrada':'Sem progresso'):daily?.attempt?'Em andamento':'Disponível';
      const help='<template id="profession-overview-help" data-hud-help-title="Atividade diária"><p>'+escape(meta?.objective||'Complete a atividade da sua profissão.')+'</p><p>Uma tentativa por dia, com três etapas de dificuldade crescente. Cada decisão confirmada permanece salva. Fechar a janela permite retomar a mesma atividade.</p><p>O desempenho válido determina o XP: 60% rende 30 dos 50 XP possíveis. Erros e recursos gastos não são apagados. Uma tentativa encerrada só é renovada no próximo dia.</p><p>A profissão e o progresso acompanham o personagem ao sair da tripulação.</p></template>';
      let action;
      if(complete){
        const earned=Number(daily.earnedXp??(daily.attempt?.version===1?50:Math.floor(score/2)));
        const credit=daily.awardedXp>0?'+'+number(daily.awardedXp)+' XP profissional':earned>0?'Profissão no nível máximo':'Nenhum XP nesta tentativa';
        action='<div class="profession-completed" data-profession-completed data-outcome="'+escape(daily.outcome||'complete')+'"><div class="profession-result-values"><strong class="profession-result-score">'+score+'<small> / 100</small><span>Desempenho</span></strong><strong class="profession-result-xp">'+credit+'</strong></div><p>'+(score||perfect||earned>0||daily.awardedXp>0?'Seu desempenho foi registrado.':'A tentativa terminou sem progresso válido.')+'</p><small>Nova atividade no próximo dia.</small></div>';
      }else if(available){
        action='<div class="profession-task-facts"><span><strong>1</strong> tentativa por dia</span><span>Até <strong>'+number(daily.rewardXp||50)+' XP</strong></span>'+(daily.attempt?'<span>Desempenho: <strong>'+score+'%</strong></span>':'')+'</div><button type="button" class="crew-button crew-primary profession-task-button" data-profession-start'+(!writable()?' disabled':'')+'>'+(working?'Preparando…':daily.attempt?'Continuar atividade':'Iniciar atividade')+'</button>';
      }else action='<p class="profession-task-unavailable">'+(expired()?'Consultando a atividade do novo dia…':'A atividade ainda não está disponível neste servidor.')+'</p>';
      return '<section class="profession-daily-card" aria-labelledby="professionTaskTitle" data-state="'+state+'"><div class="profession-task-art" aria-hidden="true"><img src="assets/ui/profession-daily/scenes/'+escape(data.profession)+'.webp" alt="" width="1672" height="941"><span>'+escape(meta?.mentor||'')+'</span></div><div class="profession-task-content"><header><span>Atividade diária</span><div><span class="profession-task-status">'+statusText+'</span>'+helpButton('profession-overview-help','Regras da atividade e da tentativa única')+'</div></header><h3 id="professionTaskTitle">'+escape(title)+'</h3>'+(!complete?'<p>'+escape(meta?.objective||'Conclua a atividade da sua profissão.')+'</p>':'')+action+help+'</div></section>';
    }
    function profileSummary(){
      const choice=data.choices?.find(row=>row.id===data.profession),name=choice?.name||root.MareProfessionDailyRules?.metadata?.[data.profession]?.name||data.profession;
      const maxed=data.nextLevelXp===null,start=Number(data.levelStartXp)||0,current=Math.max(0,(Number(data.experience)||0)-start),target=maxed?Math.max(1,current):Math.max(1,Number(data.nextLevelXp)-start),percent=maxed?100:Math.max(0,Math.min(100,current/target*100));
      return '<section class="profession-identity" data-profession-summary><img src="assets/ui/icon-refresh-20261205/profession-'+escape(data.profession)+'.png" alt="" width="56" height="56"><div class="profession-name"><h3>'+escape(name)+'</h3><span>Nv. '+number(data.level)+'</span></div><div class="profession-progress"><div><span>XP profissional</span><strong>'+ (maxed?'Nível máximo':number(current)+' / '+number(target))+'</strong></div><progress aria-label="Progresso profissional" value="'+percent+'" max="100"></progress>'+(!maxed?'<small>'+number(Math.max(0,Number(data.nextLevelXp)-Number(data.experience)))+' XP para o próximo nível</small>':'')+'</div></section>';
    }
    function paint(){
      if(!host||disposed||game)return;
      const mode=!client?'demo':!data?(status==='error'?'error':'loading'):data.profession?'profile':services&&data.services?'received':'chooser';
      const connectedNow=connected(),blocked=!writable();
      const nextStamp=JSON.stringify([services,mode,data,group,blocked,message,connectedNow,!!expired()]);
      if(nextStamp===stamp){countdown();return;}
      stamp=nextStamp;
      if(mode==='chooser'&&view==='chooser'&&chooser){
        const notice=host.querySelector('[data-profession-notice]');
        notice.textContent=message||(!connectedNow?'Conexão interrompida. Reconecte para escolher sua profissão.':!client.controlled?'Assuma o controle do personagem nesta aba para escolher.':'');notice.hidden=!notice.textContent;
        chooser.update(data,group);return;
      }
      stopChooser();view=mode;
      if(mode==='demo'){
        host.innerHTML='<section class="profession-panel profession-empty" data-profession-panel><img src="assets/ui/crew/tabs/profession.svg" alt=""><h3>Uma profissão para seu personagem</h3><p>Escolha sua profissão no modo online e desenvolva sua especialidade com a tripulação.</p><p>A Tarefa Diária fica vinculada à profissão escolhida e concede até 50 XP profissional por dia.</p><strong>Disponível no modo online</strong><small>O modo demonstração não possui uma profissão salva nem concede esta recompensa.</small></section>';return;
      }
      if(mode==='loading'||mode==='error'){
        host.innerHTML='<section class="profession-panel profession-empty" data-profession-panel><h3>Minha Profissão</h3><p role="status">'+escape(message||(!connectedNow?'Conecte-se ao servidor para consultar sua profissão.':'Consultando sua profissão…'))+'</p><button type="button" class="crew-button" data-profession-refresh'+(!connectedNow?' disabled':'')+'>Tentar novamente</button></section>';return;
      }
      const notice=message||(!connectedNow?'Conexão interrompida. Sua tarefa será atualizada ao reconectar.':!client.controlled?'Assuma o controle do personagem nesta aba para jogar.':'');
      const feedback=notice?'<p class="profession-panel-notice" role="status">'+escape(notice)+(status==='error'?'<button type="button" class="crew-button" data-profession-refresh>Tentar novamente</button>':'')+'</p>':'';
      if(mode==='received'){
        host.innerHTML='<section class="profession-panel" data-profession-panel>'+feedback+'<button type="button" class="crew-button" data-ps-tab="0">Escolher profissão</button>'+root.MareServiceUI.render(data,group)+'</section>';
        countdown();return;
      }
      if(mode==='chooser'){
        host.innerHTML='<section class="profession-panel" data-profession-panel><p class="profession-panel-notice" data-profession-notice role="status"'+(!notice?' hidden':'')+'>'+escape(notice)+'</p>'+(data.services&&root.MareServiceUI?'<button type="button" class="crew-button" data-ps-tab="1">Serviços e pedidos recebidos</button>':'')+'<div data-profession-chooser></div></section>';
        chooser=root.MareCrewUI.bindContracts(host.querySelector('[data-profession-chooser]'),{data,group,canWrite:writable,onChoose:choose});return;
      }
      const tabs=data.services&&root.MareServiceUI?'<nav class="ps-tabs" aria-label="Minha profissão">'+['Tarefa diária','Serviços'].map((label,i)=>'<button type="button" class="crew-button" data-ps-tab="'+i+'" aria-pressed="'+(services===!!i)+'">'+label+'</button>').join('')+'</nav>':'';
      const choice=data.choices?.find(row=>row.id===data.profession)||{};
      const summary=group?root.MareCrewUI.benefitSummary(group,data.profession,choice):'';
      const benefit=group?'<section class="profession-collective"><h3>Benefício coletivo</h3>'+summary+helpButton('profession-benefit-help','Entender o benefício coletivo')+'<template id="profession-benefit-help" data-hud-help-title="Benefício da tripulação">'+summary+'<p>O maior nível profissional da tripulação vale até o limite da instalação.</p><p>'+escape(choice.benefit||'')+'</p></template></section>':'<p class="profession-solo">Entre em uma tripulação para compartilhar o benefício.</p>';
      host.innerHTML='<section class="profession-panel" data-profession-panel data-profession="'+escape(data.profession)+'">'+feedback+profileSummary()+tabs+(services&&tabs?root.MareServiceUI.render(data,group):taskCard())+benefit+'<footer class="profession-reset"><small data-profession-reset></small></footer></section>';
      countdown();root.MareHudHelp?.refresh(host);
    }
    async function service(payload){
      if(!writable())return;
      working=true;message='';paint();
      try{
        if(payload)await command('profession.service',payload);
        await Promise.resolve(reading);await refresh(true);
        if(payload&&status!=='error')message=payload.op==='change'?'Mudança agendada para a virada da semana.':'Serviço confirmado.';
      }catch(e){
        await refresh(true);
        message=e.code==='profile_port_only'?'Vá ao Porto para agendar a mudança.':e.code==='profession_change_pending'?'Já há uma mudança agendada.':e.code==='service_herb_required'?'Faltam Ervas Marinhas para o lote.':e.code==='service_timber_required'?'Falta Madeira Naval na mochila do Carpinteiro.':e.code==='service_provider_busy'?'O Carpinteiro está ocupado. Tente de novo.':e.code==='service_seasoning_required'?'Faltam Temperos dos Mares para o lote.':e.code==='service_quote_changed'?'A oferta mudou. Confira os valores atualizados.':'Não foi possível concluir. Confira o estoque, a arma e os pedidos.';
      }finally{working=false;paint();}
    }
    function input(event){root.MareServiceUI?.input(event,data?.services);}
    function click(event){
      if(services&&event.target.closest('[data-open-store]')){options.openStore?.();return;}
      root.MareServiceUI?.controls(event);
      const tab=event.target.closest('[data-ps-tab]');
      if(tab){
        services=tab.dataset.psTab==='1';paint();
        host.querySelector('[aria-pressed="true"][data-ps-tab]')?.focus();
        return;
      }
      if(services&&event.target.closest('[data-service]')){
        if(writable())root.MareServiceUI.click(event,data.services,options.confirm,service);return;
      }
      if(event.target.closest('[data-profession-start]'))void start();
      else if(event.target.closest('[data-profession-refresh]'))void refresh(true);
    }
    function keydown(event){if(!['Escape','Tab'].includes(event.key))event.stopPropagation();}
    function close(){
      root.MareHudHelp?.close(host);stopGame();stopChooser();
      if(host){host.removeEventListener('input',input);host.removeEventListener('click',click);host.removeEventListener('keydown',keydown);host.textContent='';}
      host=null;view='';stamp='';
    }
    function open(target){
      if(disposed||!target)return;
      if(host!==target){close();host=target;host.addEventListener('input',input);host.addEventListener('click',click);host.addEventListener('keydown',keydown);}
      paint();if(connected()&&(status==='idle'||performance.now()>=nextReadAt))void refresh(true);
    }
    function observe(){
      if(disposed)return;
      const id=client?.data?.character?.id||null,isConnected=connected();
      if(id!==lastCharacter){
        request++;services=false;stopGame(false);resume=null;data=null;group=null;status='idle';clockBase=null;nextReadAt=0;lastCharacter=id;message='';
      }
      const reconnected=isConnected&&!lastConnected;lastConnected=isConnected;
      if(reconnected)nextReadAt=0;
      if(expired()&&expiredDay!==data.daily.dayKey){expiredDay=data.daily.dayKey;nextReadAt=0;}
      if(!document.hidden&&isConnected&&(reconnected||expired()||performance.now()>=nextReadAt))void refresh();
      paint();countdown();
    }
    const unsubscribe=client?.subscribe?.(observe)||null;
    const interval=client?setInterval(observe,1000):null;
    const wake=()=>{if(!document.hidden){nextReadAt=0;observe();}};
    document.addEventListener('visibilitychange',wake);root.addEventListener('online',wake);
    async function openServices(){
      services=true;paint();await refresh(true);
      const chooser=host?.querySelector('.ps-change');
      if(chooser){chooser.open=true;chooser.scrollIntoView({block:'nearest'});}
    }
    const api={open,openServices,close,update,refresh,get daily(){return expired()?null:data?.daily||null;},
      dispose(){if(disposed)return;disposed=true;request++;close();if(interval)clearInterval(interval);unsubscribe?.();document.removeEventListener('visibilitychange',wake);root.removeEventListener('online',wake);}
    };
    if(client)observe();
    return api;
  }
  root.MareProfessionPanel={create};
})(globalThis);
