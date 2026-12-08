(function(root){
  'use strict';
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const number=value=>Number(value||0).toLocaleString('pt-BR');
  const errorText=error=>({
    profession_required:'Escolha sua profissão para iniciar a tarefa diária.',
    profession_daily_unavailable:'A tarefa diária ainda não está disponível neste servidor.',
    profession_daily_expired:'Um novo dia começou. Atualize para iniciar a nova tarefa.',
    profession_daily_invalid:'Não foi possível validar esta partida. Feche a tarefa e tente novamente.',
    profession_daily_incomplete:'Termine a tarefa antes de registrar a recompensa.',
    character_version_conflict:'O personagem foi atualizado. Tente novamente.',
    state_version_conflict:'O personagem foi atualizado. Tente novamente.',
    control_required:'Assuma o controle do personagem nesta aba para continuar.',
    control_conflict:'O personagem está sob controle de outra aba.',
  })[error?.code]||error?.message||'Não foi possível consultar sua profissão. Tente novamente.';

  function create(options={}){
    const client=options.client||null;
    let host=null,data=null,group=null,status='idle',message='',working=false,disposed=false;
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
          if(!receipt&&nextDaily.serverNow<previousDaily.serverNow)return;
        }
      }
      const changedGame=game&&(incoming.profession!==data?.profession||incoming.daily?.dayKey!==oldDay||incoming.daily?.attempt?.id!==gameAttempt?.id);
      if(changedGame){stopGame(false);resume=null;message='Uma nova tarefa está disponível. Inicie o desafio de hoje.';}
      data=incoming;group=payload.crew?.group??null;status='ready';
      if(data.daily&&Number.isFinite(data.daily.serverNow)){clockBase=data.daily.serverNow;clockReadAt=performance.now();}
      if(oldDay&&oldDay!==data.daily?.dayKey)resume=null;
      announce();paint();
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
      options.confirm?.('Escolher profissão permanente?',choice.name+' será a profissão deste personagem.',async()=>{
        if(!writable()||data?.profession)return;
        working=true;message='';paint();
        try{await command('crew.profession',{profession:id});request++;if(reading)await reading;await refresh(true);}
        catch(error){failure(error);}
        finally{working=false;paint();}
      },'Confirmar profissão',false,null,'crew-confirm-profession');
    }
    async function finish(attempt,profession,actions){
      if(!writable())throw Error(!client?.available?'Conexão interrompida. Reconecte para registrar sua tarefa.':'Aguarde a ação atual ou assuma o controle nesta aba para registrar.');
      if(profession!==data?.profession||attempt.id!==data?.daily?.attempt?.id||expired()){
        void refresh(true);throw Error('Esta tarefa expirou. Feche a partida e abra o desafio de hoje.');
      }
      working=true;
      try{
        const receipt=await command('profession.daily.finish',{attemptId:attempt.id,actions});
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
    function enterGame(){
      const attempt=data?.daily?.attempt,profession=data?.profession;
      if(!host||!attempt||data.daily.completed||expired())return;
      if(!root.MareProfessionDailyUI?.create){message='O desafio está carregando. Tente novamente em instantes.';paint();return;}
      stopChooser();view='game';stamp='';gameAttempt={...attempt};
      host.innerHTML='<section class="profession-panel profession-playing" data-profession-panel><div data-profession-game-host></div></section>';
      const target=host.querySelector('[data-profession-game-host]');
      game=root.MareProfessionDailyUI.create({host:target,profession,seed:attempt.seed,
        actions:resume?.id===attempt.id?resume.actions:[],
        onComplete:actions=>finish(attempt,profession,actions),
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
      const element=host?.querySelector('[data-profession-reset]');
      if(!element||!data?.daily)return;
      const seconds=Math.max(0,Math.ceil((data.daily.nextResetAt-(now()??data.daily.serverNow))/1000));
      const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),remaining=seconds%60;
      element.textContent=seconds?'Nova tarefa em '+[hours,minutes,remaining].map(n=>String(n).padStart(2,'0')).join(':'):'Consultando a tarefa do novo dia…';
    }
    function taskCard(){
      const daily=data.daily,meta=root.MareProfessionDailyRules?.metadata?.[data.profession];
      const complete=daily?.completed===true,available=daily?.available===true&&!expired();
      const title=meta?.title||'Desafio da profissão';
      const action=complete?'<div class="profession-completed" data-profession-completed><strong>Concluída hoje</strong><span>'+(daily.awardedXp>0?'+'+number(daily.awardedXp)+' XP profissional recebidos':'Profissão no nível máximo')+'</span></div>':available?'<button type="button" class="crew-button crew-primary profession-task-button" data-profession-start'+(!writable()?' disabled':'')+'><img src="assets/ui/icon-refresh-20261205/profession-'+escape(data.profession)+'.png" alt="">'+(working?'Preparando…':daily.attempt?'Continuar tarefa':'Iniciar tarefa')+'</button>':'<p class="profession-task-unavailable">'+(expired()?'O dia renovou. Consultando a nova tarefa…':'A tarefa diária ainda não está disponível neste servidor.')+'</p>';
      return '<section class="profession-daily-card" aria-labelledby="professionTaskTitle"><div class="profession-task-art" aria-hidden="true"><img src="assets/ui/profession-daily/scenes/'+escape(data.profession)+'.webp" alt=""></div><div class="profession-task-content"><header><h3 id="professionTaskTitle">Tarefa Diária</h3><span class="profession-xp">+50 XP profissional</span></header><h4>'+escape(title)+'</h4><p>'+escape(meta?.objective||'Conclua o desafio diário da sua profissão.')+'</p>'+action+'<small data-profession-reset></small><small class="profession-daily-note">Conclua hoje e volte amanhã para um novo desafio.</small></div></section>';
    }
    function paint(){
      if(!host||disposed||game)return;
      const mode=!client?'demo':!data?(status==='error'?'error':'loading'):data.profession?'profile':'chooser';
      const connectedNow=connected(),blocked=!writable();
      const nextStamp=JSON.stringify([mode,data,group,blocked,message,connectedNow,!!expired()]);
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
      if(mode==='chooser'){
        host.innerHTML='<section class="profession-panel" data-profession-panel><p class="profession-panel-notice" data-profession-notice role="status"'+(!notice?' hidden':'')+'>'+escape(notice)+'</p><div data-profession-chooser></div></section>';
        chooser=root.MareCrewUI.bindContracts(host.querySelector('[data-profession-chooser]'),{data,group,canWrite:writable,onChoose:choose});return;
      }
      const choice=data.choices?.find(row=>row.id===data.profession)||{};
      const benefit=group?'<section class="crew-card profession-collective"><h3>Benefício da tripulação</h3>'+root.MareCrewUI.benefitSummary(group,data.profession,choice)+'<small>O maior nível profissional da tripulação vale até o limite da instalação.</small></section>':'<p class="profession-solo">Entre em uma tripulação para compartilhar o benefício. Sua profissão e seu progresso continuam com o personagem.</p>';
      host.innerHTML='<section class="profession-panel" data-profession-panel>'+feedback+'<div class="profession-overview"><div data-profession-summary>'+root.MareCrewUI.professionProfile(data)+'</div><div class="profession-main">'+taskCard()+benefit+'</div></div></section>';
      countdown();
    }
    function click(event){
      if(event.target.closest('[data-profession-start]'))void start();
      else if(event.target.closest('[data-profession-refresh]'))void refresh(true);
    }
    function keydown(event){if(!['Escape','Tab'].includes(event.key))event.stopPropagation();}
    function close(){
      stopGame();stopChooser();
      if(host){host.removeEventListener('click',click);host.removeEventListener('keydown',keydown);host.textContent='';}
      host=null;view='';stamp='';
    }
    function open(target){
      if(disposed||!target)return;
      if(host!==target){close();host=target;host.addEventListener('click',click);host.addEventListener('keydown',keydown);}
      paint();if(connected()&&(status==='idle'||performance.now()>=nextReadAt))void refresh(true);
    }
    function observe(){
      if(disposed)return;
      const id=client?.data?.character?.id||null,isConnected=connected();
      if(id!==lastCharacter){
        request++;stopGame(false);resume=null;data=null;group=null;status='idle';clockBase=null;nextReadAt=0;lastCharacter=id;message='';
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
    const api={open,close,update,refresh,get daily(){return expired()?null:data?.daily||null;},
      dispose(){if(disposed)return;disposed=true;request++;close();if(interval)clearInterval(interval);unsubscribe?.();document.removeEventListener('visibilitychange',wake);root.removeEventListener('online',wake);}
    };
    if(client)observe();
    return api;
  }
  root.MareProfessionPanel={create};
})(globalThis);
