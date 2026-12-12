'use strict';
((root)=>{
  const periodConfig={
    daily:{label:'Diários',heading:'DIÁRIAS',ids:['daily-combat','daily-berry','daily-prison','daily-reinforcement'],recurrence:'daily',resetPolicy:null,finalReward:{itemId:null,quantity:null},icon:'daily'},
    weekly:{label:'Semanais',heading:'SEMANAIS',ids:['weekly-combat','weekly-berry'],recurrence:'weekly',resetPolicy:null,finalReward:{itemId:null,quantity:null},icon:'weekly'},
    journey:{label:'da Jornada',heading:'JORNADA',ids:['crab','bandit','boss','dawn-patrol','dawn-clear','conchas-patrol','conchas-clear','orange-patrol','orange-clear','rare-patrol'],recurrence:'once',resetPolicy:null,finalReward:{itemId:null,quantity:null},icon:'patrol'},
    monthly:{label:'Mensais',heading:'MENSAIS',ids:[],recurrence:null,resetPolicy:null,finalReward:{itemId:null,quantity:null},icon:'monthly'}
  };
  const missionIcons={boss:'boss','dawn-clear':'boss','daily-berry':'daily','daily-prison':'boss'};
  const artPath='assets/ui/contracts-hd/';
  const E=value=>root.MareUI.escape(value),number=value=>Number(value).toLocaleString('pt-BR');
  const image=(key,cls='')=>'<img class="contract-icon '+cls+'" src="'+(key==='xp-boost'?(root.MareItemArt?.path({id:186})||'assets/ui/items-approved/item-186.webp'):artPath+key+'.webp')+'" alt="" draggable="false">';
  const pendingDot='<span class="reward-pending-dot" role="img" aria-label="Recompensa disponível" title="Recompensa disponível"></span>';
  const completedRow=row=>row.status==='ready'&&!row.gated;
  const canClaimRow=row=>completedRow(row)&&(row.activity||!/^(daily|weekly)-/.test(row.id));
  const rowNotification=row=>canClaimRow(row)?pendingDot:'';
  const cycleReady=cycle=>!!cycle&&!cycle.claimed&&cycle.objectives?.length>0&&cycle.objectives.every(q=>q.target>0&&q.current>=q.target);
  let claiming=false;
  function snapshot({quests=[],period='daily',progress=()=>0,claimed=[],daily=null,weekly=null},config=periodConfig){
    const key=config[period]?period:'daily',category=config[key],ids=new Set(category.ids),received=new Set(claimed);
    const seen=new Set();
    const rows=quests.filter(q=>{if((!ids.has(q.id)&&!q.id.startsWith(key+'-mission-'))||seen.has(q.id))return false;seen.add(q.id);return true;}).map(q=>{
      const target=Number.isFinite(q.target)&&q.target>0?q.target:0,raw=Number(progress(q)),current=Number.isFinite(raw)?Math.max(0,Math.min(target,raw)):0;
      const activity=q.id.startsWith(key+'-mission-');
      const taken=activity?q.claimed:received.has(q.id)||q.id.startsWith('daily-')&&daily?.claimed||q.id.startsWith('weekly-')&&weekly?.claimed;
      const complete=taken||(target>0&&current>=target);
      return {...q,activity,target,current:taken?target:current,ratio:target?(taken?1:current/target):0,claimed:taken,complete,status:taken?'claimed':q.gated?'locked':complete?'ready':'ongoing',icon:q.icon||missionIcons[q.id]||'patrol'};
    });
    const objectives=key==='daily'&&daily?rows.filter(q=>q.id.startsWith('daily-')):rows;
    const total=objectives.length,completed=objectives.filter(q=>q.complete).length;
    return {period:key,category,rows,total,completed,ratio:total?completed/total:0,complete:total>0&&completed===total};
  }
  function claimable(data,period){
    const periods=period?[period]:Object.keys(periodConfig),ids=[],rewards=[];
    for(const key of periods){
      if(!periodConfig[key])continue;
      for(const row of snapshot({...data,period:key}).rows)if(canClaimRow(row))ids.push(row.id);
      if((key==='daily'||key==='weekly')&&cycleReady(data[key]))rewards.push(key+'-reward');
    }
    return [...new Set([...ids,...rewards])];
  }
  // Badges signal an actionable reward; partial cycle progress stays on its own card.
  const notificationIds=(data,period)=>claimable(data,period);
  function periodNotification(data,period){return notificationIds(data,period).length?pendingDot:'';}
  function refreshNotification(parent,html){
    const dot=parent.querySelector('.reward-pending-dot');
    if(html){if(!dot)parent.insertAdjacentHTML('beforeend',html);else if(dot.outerHTML!==html)dot.outerHTML=html;}
    else if(dot)dot.remove();
  }
  async function claimAll({getData,claim}){
    if(claiming)return {busy:true,claimed:[],failed:null};
    claiming=true;const result={claimed:[],failed:null};
    try{
      const ids=claimable(getData());
      for(const id of ids){
        if(!claimable(getData()).includes(id))continue;
        try{
          if(await claim(id)!==true||claimable(getData()).includes(id)){result.failed=id;break;}
          result.claimed.push(id);
        }catch{result.failed=id;break;}
      }
      return result;
    }finally{claiming=false;}
  }
  function stateLabel(status){return {claimed:'Resgatado',ready:'Concluído',ongoing:'Em andamento',locked:'Bloqueado'}[status];}
  function card(row){
    return '<article class="contract-card" data-contract-id="'+E(row.id)+'" data-state="'+row.status+'"><div class="contract-card-head"><div class="contract-emblem">'+image(row.icon)+'</div><div><h3>'+E(row.title)+rowNotification(row)+'</h3><p>'+E(row.desc)+'</p></div></div><div class="contract-progress-row"><div class="contract-progress" role="progressbar" aria-label="Progresso de '+E(row.title)+'" aria-valuemin="0" aria-valuemax="'+row.target+'" aria-valuenow="'+row.current+'"><i style="width:'+(row.ratio*100)+'%"></i></div><b data-contract-count>'+number(row.current)+' / '+number(row.target)+'</b></div><div class="contract-card-foot"><div class="contract-rewards" aria-label="Recompensas">'+(Number.isFinite(row.gold)?'<span><img src="assets/ui/inventory-final/berry.webp" alt="" draggable="false"><b>'+number(row.gold)+'</b> Berry</span>':'')+(Number.isFinite(row.xp)?'<span>'+image('xp')+'<b>'+number(row.xp)+'</b> XP</span>':'')+'</div><div class="contract-action">'+action(row)+'</div></div></article>';
  }
  function action(row){if(!row.activity&&/^(daily|weekly)-/.test(row.id))return '<span class="contract-state">'+stateLabel(row.status)+'</span>';return canClaimRow(row)?'<button type="button" class="contract-claim ui-button" data-claim="'+E(row.id)+'"'+(claiming?' disabled':'')+' aria-label="Resgatar recompensa de '+E(row.title)+'" title="Objetivo concluído · recompensa disponível">'+image('ready')+'<span>RESGATAR</span></button>':'<span class="contract-state">'+(row.claimed?image('received'):'')+stateLabel(row.status)+'</span>';}
  function claimAllLabel(count){return claiming?'Resgatando…':'Resgatar tudo'+(count?' ('+count+')':'');}
  function help(){
    return '<button type="button" class="hud-help-trigger" data-hud-help="contracts-help" aria-label="Sobre os contratos" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="contracts-help" data-hud-help-title="Contratos"><p>Resgatar tudo recolhe as recompensas disponíveis de todas as abas. O progresso e as recompensas de cada objetivo aparecem no cartão.</p><p>Os contratos diários reiniciam às 00h UTC; os semanais, na segunda-feira às 00h UTC. A recompensa final aparece apenas nas categorias que a oferecem.</p></template>';
  }
  function listHeading(view,data){const count=claimable(data).length;return '<div class="adv-contract-heading"><div><h3>Contratos '+E(view.category.label.toLowerCase())+help()+'</h3><small>'+view.rows.length+(view.rows.length===1?' contrato':' contratos')+'</small></div><button type="button" class="contract-claim ui-button" data-contract-claim-all title="Resgatar recompensas disponíveis em todas as abas" aria-busy="'+claiming+'"'+(claiming||data.blocked||!count?' disabled':'')+'>'+claimAllLabel(count)+'</button></div>';}
  function listHTML(view,data){return listHeading(view,data)+(view.rows.length?view.rows.map(card).join(''):'<div class="contracts-empty">'+(view.period==='monthly'?'<img class="contract-icon calendar-illustration" src="assets/ui/rebrand-adventure/contracts-calendar.png" alt="">':image(view.category.icon))+'<h3>Nenhum contrato '+(view.period==='weekly'?'semanal':view.period==='monthly'?'mensal':view.period==='journey'?'da jornada':'diário')+' disponível</h3><p>Volte mais tarde para consultar novos contratos.</p></div>');}
  function finalReward(view,data){
    const weekly=view.period==='weekly',daily=weekly?data.weekly:view.period==='daily'?data.daily:null;
    if(!daily)return '';
    const complete=cycleReady(daily);
    return '<div class="contracts-final-slot">'+image('xp-boost')+'</div><div><h3>'+(weekly?root.MareContracts.dailyRules.weeklyBoosts+'× ':'')+'BOOST DE XP (1h)'+(complete?pendingDot:'')+'</h3>'+
      (daily.claimed?'<strong>RECOMPENSA RECEBIDA</strong>':complete?'<button class="contract-claim ui-button" type="button" data-claim="'+view.period+'-reward"'+(claiming||data.blocked?' disabled':'')+'>RESGATAR</button>':'<strong>Conclua os objetivos</strong>')+'</div>';
  }
  function render(data){
    const view=snapshot(data);
    return '<section class="contracts-board ui-hd" data-contract-board data-contract-period-view="'+view.period+'"><div class="contracts-main"><nav class="contracts-tabs" aria-label="Período dos contratos">'+Object.entries(periodConfig).map(([key,c])=>'<button type="button" class="contract-tab ui-button" data-contract-period="'+key+'" aria-pressed="'+(key===view.period)+'">'+image(c.icon)+'<span>'+c.heading+'</span>'+periodNotification(data,key)+'</button>').join('')+'</nav><div class="contracts-list" aria-label="Contratos '+E(view.category.label.toLowerCase())+'">'+listHTML(view,data)+'</div><footer class="contracts-footer"><div class="contracts-total"><div class="contracts-total-heading">'+image('progress')+'<h3 data-contract-summary-title>'+ (view.total?'Contratos concluídos':'Sem contratos disponíveis') +'</h3></div><div class="contract-progress-row"><div class="contract-progress" data-contract-total-bar role="progressbar" aria-label="Contratos concluídos na categoria" aria-valuemin="0" aria-valuemax="'+view.total+'" aria-valuenow="'+view.completed+'"><i style="width:'+(view.ratio*100)+'%"></i></div><b data-contract-total>'+view.completed+' / '+view.total+'</b></div></div><div class="contracts-final" aria-label="Recompensa final">'+finalReward(view,data)+'</div></footer></div><aside class="contracts-art" aria-hidden="true"><img src="assets/ui/rebrand-adventure/contracts-navigator.webp" alt="" draggable="false"></aside></section>';
  }
  const cached=new WeakMap();
  function refresh(body,data){
    const board=body.querySelector('[data-contract-board]');if(!board)return;
    const view=snapshot(data),list=board.querySelector('.contracts-list');
    const reward=finalReward(view,data),footer=board.querySelector('.contracts-final');
    if(footer.innerHTML!==reward)footer.innerHTML=reward;
    if(footer.hidden!==!reward)footer.hidden=!reward;
    const layoutKey=JSON.stringify([view.period,view.rows.map(q=>[q.id,q.title,q.desc,q.target,q.gold,q.xp,q.icon])]);
    let state=cached.get(board);
    if(!state||state.key!==layoutKey){const sameInitial=!state&&board.dataset.contractPeriodView===view.period;
      if(!sameInitial)list.innerHTML=listHTML(view,data);
      state={key:layoutKey,rows:new Map([...list.querySelectorAll('[data-contract-id]')].map(el=>[el.dataset.contractId,el]))};cached.set(board,state);
      board.dataset.contractPeriodView=view.period;list.setAttribute('aria-label','Contratos '+view.category.label.toLowerCase());
    }
    for(const row of view.rows){
      const el=state.rows.get(row.id);if(!el)continue;
      const count=number(row.current)+' / '+number(row.target),counter=el.querySelector('[data-contract-count]'),bar=el.querySelector('[role=progressbar]');
      if(counter.textContent!==count)counter.textContent=count;
      if(bar.getAttribute('aria-valuenow')!==String(row.current)){bar.setAttribute('aria-valuenow',row.current);bar.firstElementChild.style.width=(row.ratio*100)+'%';}
      if(el.dataset.state!==row.status){el.dataset.state=row.status;el.querySelector('.contract-action').innerHTML=action(row);}
      refreshNotification(el.querySelector('h3'),rowNotification(row));
      const button=el.querySelector('[data-claim]');if(button&&button.disabled!==(claiming||!!data.blocked))button.disabled=claiming||!!data.blocked;
    }
    for(const tab of board.querySelectorAll('[data-contract-period]')){const pressed=String(tab.dataset.contractPeriod===view.period);if(tab.getAttribute('aria-pressed')!==pressed)tab.setAttribute('aria-pressed',pressed);refreshNotification(tab,periodNotification(data,tab.dataset.contractPeriod));}
    const all=board.querySelector('[data-contract-claim-all]');if(all){const count=claimable(data).length,label=claimAllLabel(count),disabled=claiming||!!data.blocked||!count;if(all.textContent!==label)all.textContent=label;if(all.disabled!==disabled)all.disabled=disabled;if(all.getAttribute('aria-busy')!==String(claiming))all.setAttribute('aria-busy',String(claiming));}
    for(const button of footer.querySelectorAll('[data-claim]'))if(button.disabled!==(claiming||!!data.blocked))button.disabled=claiming||!!data.blocked;
    const title=board.querySelector('[data-contract-summary-title]'),heading=view.total?'Contratos concluídos':'Sem contratos disponíveis';
    if(title.textContent!==heading)title.textContent=heading;
    const total=board.querySelector('[data-contract-total]'),count=view.completed+' / '+view.total;
    if(total.textContent!==count)total.textContent=count;
    root.MareHudHelp?.refresh(board);
    const bar=board.querySelector('[data-contract-total-bar]');if(bar.getAttribute('aria-valuenow')!==String(view.completed)||bar.getAttribute('aria-valuemax')!==String(view.total)){bar.setAttribute('aria-valuenow',view.completed);bar.setAttribute('aria-valuemax',view.total);bar.firstElementChild.style.width=(view.ratio*100)+'%';}
  }
  root.MareContractsBoard={periodConfig,snapshot,claimable,notificationIds,claimAll,render,refresh,get claiming(){return claiming;}};
  if(typeof module!=='undefined')module.exports=root.MareContractsBoard;
})(globalThis);
