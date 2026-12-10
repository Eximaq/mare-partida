/* Crew expedition presentation. Rewards and eligibility always come from the server. */
(function(root){
  'use strict';
  const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const whole=value=>Number.isFinite(Number(value))?Math.max(0,Math.floor(Number(value))):0;
  const n=value=>whole(value).toLocaleString('pt-BR');
  const jobs={doctor:'Médico',command:'Oficial de Comando',cook:'Cozinheiro',carpenter:'Carpinteiro',navigator:'Navegador'};
  const facilities={doctor:'infirmary',command:'command',cook:'galley',carpenter:'workshop',navigator:'navigation'};
  const supplyInfo={
    'laugh-tale-star':{icon:'laugh-tale-star.png',effect:'100% de sucesso em uma tentativa.'},
    'kairoseki-anchor':{icon:'kairoseki-anchor.png',effect:'Protege o aprimoramento se a tentativa falhar.'},
  };
  const coin='<img src="assets/ui/crew/contribution-coin.svg" width="22" height="22" alt="Moedas de Contribuição">';
  const icon=job=>Object.hasOwn(jobs,job)?'<img src="assets/ui/icon-refresh-20261205/profession-'+job+'.png" width="40" height="40" alt="" draggable="false">':'';
  function help(id,title,content){
    const key='crew-expedition-help-'+id;
    return '<button type="button" class="hud-help-trigger crew-expedition-help" data-hud-help="'+key+'" data-hud-help-skin="crew" aria-label="'+e(title)+'" aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="'+key+'" data-hud-help-title="'+e(title)+'">'+content+'</template>';
  }
  function materials(rows=[]){
    if(!rows.length)return '<p class="crew-muted">O estoque será exibido após atualizar a tripulação.</p>';
    return '<ul class="crew-material-stock" aria-label="Materiais do navio">'+rows.filter(row=>Object.hasOwn(jobs,row.profession)).map(row=>
      '<li><button type="button" data-crew-action="material-facility" data-value="'+facilities[row.profession]+'" aria-label="'+e(row.name)+': '+n(row.amount)+'. Ver instalação.">'+icon(row.profession)+'<span><strong>'+e(row.name)+'</strong><small>'+jobs[row.profession]+'</small></span><span class="crew-material-stock-values"><b>'+n(row.amount)+'</b><small>'+n(row.dailyAmount)+'/'+n(row.dailyLimit||12)+' hoje</small></span></button></li>').join('')+'</ul>';
  }
  function materialsReady(rows=[]){
    return rows.every(row=>Number.isFinite(Number(row.available))&&Number.isFinite(Number(row.required))&&Number(row.required)>=0&&Number(row.available)>=Number(row.required));
  }
  function requirements(rows=[]){
    if(!rows.length)return '';
    return '<section class="crew-material-requirements" aria-label="Materiais necessários"><h4>Materiais da obra</h4><ul>'+rows.map(row=>{
      const available=whole(row.available),required=whole(row.required),ready=materialsReady([row]);
      return '<li data-ready="'+ready+'">'+icon(row.profession)+'<span><strong>'+e(row.name)+'</strong><small>'+(ready?'Disponível':'Faltam '+n(required-available))+'</small></span><b>'+n(available)+' / '+n(required)+'</b></li>';
    }).join('')+'</ul></section>';
  }
  function supplies(rows=[],{balance=0,canWrite=true,startIndex=1}={}){
    return rows.filter(row=>Object.hasOwn(supplyInfo,row.itemId)).map((row,index)=>{
      const item=supplyInfo[row.itemId],remaining=whole(row.remaining),enough=Number(balance)>=Number(row.price),blocked=!canWrite||!remaining||!enough;
      return '<article class="crew-store-offer crew-store-supply" data-store-offer="'+(startIndex+index)+'"><div class="crew-store-item-art"><img src="assets/ui/items-hd/'+item.icon+'" width="96" height="96" alt="" draggable="false"></div><strong class="crew-store-item-name">'+e(row.name)+'</strong><p>'+item.effect+'</p><small>Vinculada ao personagem</small><div class="crew-store-price">'+coin+'<b>'+n(row.price)+'</b></div><button type="button" class="crew-button crew-primary" data-crew-action="buy-supply" data-value="'+row.itemId+'"'+(blocked?' disabled':'')+'>'+(remaining?'Comprar':'Cota semanal usada')+'</button><small class="crew-store-quota">'+n(remaining)+' / '+n(row.weeklyLimit)+' '+(remaining===1?'disponível':'disponíveis')+' nesta semana</small>'+(!enough&&remaining?'<small class="crew-shop-locked">Saldo insuficiente</small>':'')+'</article>';
    }).join('');
  }
  function render({expedition,materials:stock=[],profession,canWrite=true,panel='challenge'}={}){
    if(!expedition?.available)return '<section class="crew-card crew-expedition-unavailable"><h3>Expedição da Tripulação</h3><p role="status">Expedição temporariamente indisponível. Atualize a tripulação para consultar novamente.</p><button type="button" class="crew-button" data-crew-action="retry">Atualizar</button></section>';
    const active=expedition.status==='active',finished=expedition.status==='finished'&&!expedition.canEnter,run=expedition.run;
    const duration=Math.ceil(whole(expedition.rules?.durationMs||90000)/1000),remaining=Math.ceil(whole(expedition.remainingMs)/1000),maxCoins=whole(expedition.rules?.maxCoins||8);
    const status=active?'Desafio em andamento':finished?'Desafio concluído':expedition.canEnter?'Disponível hoje':'Entrada indisponível';
    const result=finished&&run?'<div class="crew-expedition-result" role="status"><span>'+coin+n(run.coins)+' moedas</span><span>'+n(run.materials)+' materiais para a tripulação</span>'+(whole(run.crewXp)>0?'<span class="crew-expedition-xp">+'+n(run.crewXp)+' XP da Tripulação</span>':'')+'</div>':'';
    const action=active?'<button type="button" class="crew-button crew-primary" data-crew-action="expedition-resume"'+(!canWrite?' disabled':'')+'>Retomar desafio</button>':finished?'<p class="crew-expedition-reset">Nova entrada às 00h de Brasília.</p>':'<button type="button" class="crew-button crew-primary" data-crew-action="expedition-enter"'+(!canWrite||!expedition.canEnter?' disabled':'')+'>Desafiar</button>';
    const needProfession=!Object.hasOwn(jobs,profession)?'<button type="button" class="crew-button" data-crew-view="profession">Escolher profissão</button>':'';
    const navigation='<nav class="crew-expedition-panels crew-segmented" aria-label="Desafio e materiais">'+[['challenge','Desafio'],['materials','Materiais']].map(([id,label])=>'<button type="button" class="crew-button" data-crew-action="expedition-panel" data-value="'+id+'" aria-pressed="'+(panel===id)+'">'+label+'</button>').join('')+'</nav>';
    const rules=help('rules','Como funciona a expedição','<p>Você entra sozinho e tem '+duration+' segundos para causar dano. O Rei dos Mares não morre e alcança toda a arena.</p><p>As moedas crescem com o dano, com ganhos progressivamente menores, até '+maxCoins+' por desafio. O resultado e a recompensa são confirmados pelo servidor.</p><p>Uma entrada por personagem por dia. Reconectar permite retomar o mesmo desafio. A primeira contribuição válida diária de cada profissão também concede 40 XP à tripulação.</p>');
    const production=help('materials','Produção das profissões','<p>O primeiro participante válido de cada profissão produz 10 materiais e 40 XP para a tripulação. Outros membros do mesmo ofício acrescentam 1 material, até 12 por dia.</p><p>O estoque é coletivo e permanente. Cada profissão fornece um material diferente para as obras. Os cinco ofícios podem gerar até 200 XP por dia.</p>');
    return '<div class="crew-expedition-workspace" data-expedition-status="'+e(expedition.status)+'" data-expedition-panel="'+(panel==='materials'?'materials':'challenge')+'">'+navigation+
      '<article class="crew-card crew-expedition-entry"><div class="crew-expedition-seascape"><div class="crew-sea-king-portrait" role="img" aria-label="Rei dos Mares"></div><div class="crew-expedition-sea-shade"></div><header><h3>Rei dos Mares</h3><p>Expedição da Tripulação</p></header><span class="crew-expedition-duration">'+(active?n(remaining):n(duration))+' s</span></div><div class="crew-expedition-entry-body"><div class="crew-expedition-status"><strong>'+status+'</strong>'+rules+'</div><dl class="crew-expedition-records"><div><dt>Seu recorde</dt><dd>'+n(expedition.bestDamage)+'</dd></div><div><dt>Dano de hoje</dt><dd>'+n(active?run?.damage:expedition.todayDamage)+'</dd></div></dl>'+result+'<footer><span>'+(Object.hasOwn(jobs,profession)?jobs[profession]+' · contribuição profissional':'Escolha uma profissão para contribuir.')+'</span>'+needProfession+action+'</footer></div></article>'+
      '<section class="crew-card crew-expedition-materials"><header><h3>Estoque do navio</h3>'+production+'</header>'+materials(stock)+'<p>Selecione um material para ver a instalação.</p></section></div>';
  }
  const api={render,materials,requirements,materialsReady,supplies};
  root.MareCrewExpeditionUI=api;
  if(typeof module==='object')module.exports=api;
})(globalThis);
