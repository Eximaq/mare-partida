(() => {
  'use strict';
  const ranks = ['DEV','ADM','MOD'];
  const actionGroups = [
    ['Progressão',['set_level','unlock_haki']],
    ['Itens e VIP',['give_item','remove_item','grant_vip','remove_vip']],
    ['Kairoseki',['grant_kairoseki']],
    ['Cargos',['rank']],
    ['Moderação',['disconnect','kick','ban','unban']],
  ];
  const playerStatus = {online:'Online',offline:'Offline',suspended:'Suspenso',banned:'Banido'};
  const hakiStatus = {unlocked:'Liberado',locked:'Bloqueado',not_ready:'Aguardando primeira entrada'};
  const labels = {
    set_level:'Alterar nível', unlock_haki:'Liberar Haki', grant_kairoseki:'Enviar Kairoseki',
    give_item:'Enviar item ao Correio', remove_item:'Remover item', grant_vip:'Enviar VIP ao Correio',
    remove_vip:'Remover VIP', rank:'Alterar cargo', disconnect:'Expulsar agora', kick:'Suspender por tempo',
    ban:'Banir conta', unban:'Liberar conta',
  };
  const rarity = {common:'Comum',uncommon:'Incomum',rare:'Raro',epic:'Épico',legendary:'Lendário',supreme:'Supremo'};
  const errors = {
    character_not_found:'Jogador não encontrado. Confira o nick ou ID.',
    staff_ambiguous_target:'Mais de um resultado encontrado. Use o ID do personagem.',
    staff_forbidden:'Seu cargo não pode executar esta ação nessa conta.',
    staff_inventory_not_initialized:'O jogador precisa entrar no jogo uma vez para criar o inventário.',
    staff_item_not_in_bag:'O item saiu da mochila. Atualize a busca.',
    staff_item_protected:'Este item está bloqueado, reservado ou associado ao passe pago.',
    staff_level_attributes_assigned:'O nível escolhido não comporta os pontos de atributo já aplicados.',
    staff_battle_not_started:'O jogador precisa entrar no lobby e iniciar o personagem antes de liberar Haki.',
    staff_invalid_quantity:'A quantidade excede o saldo desse item.',
    authentication_required:'Sua sessão expirou. Entre novamente.',
    invalid_request:'Confira os campos e a quantidade informada.',
    staff_wallet_busy:'A carteira está em uso. Confirme novamente em alguns segundos.',
    staff_wallet_limit:'A carteira do jogador atingiria o limite. Revise a quantidade.',
    event_window_unavailable:'Já existe uma edição extra hoje ou o horário está reservado ao cronograma automático.',
    staff_boss_scheduled_window:'A arena está no horário reservado à abertura automática.',
    weekly_boss_already_active:'Já há um boss ativo nessa arena. Aguarde o fim do encontro.',
    weekly_boss_config_required:'A configuração desse Almirante precisa estar aprovada.',
    weekly_boss_map_unavailable:'Marineford está indisponível para esse boss.',
    weekly_boss_spawn_blocked:'O ponto de nascimento desse boss está bloqueado.',
  };
  const formatDate = value => new Date(value).toLocaleString('pt-BR');

  function mount(client, launcher, onOpen){
    const dialog = document.createElement('dialog');
    dialog.className = 'staff-panel';
    dialog.setAttribute('aria-labelledby','staffTitle');
    dialog.innerHTML = `

      <header class="staff-header">
        <div class="staff-heading"><span class="staff-mark" aria-hidden="true">⚓</span><div><span class="hub-brand">KAIZOKU IDLE</span><h2 id="staffTitle">Central da equipe</h2></div></div>
        <div class="staff-header-tools"><span data-staff-role></span><button type="button" data-close aria-label="Fechar painel">×</button></div>
      </header>
      <div class="hub-layout">
        <nav class="hub-nav" aria-label="Seções da central">
          <button data-hub="players" aria-pressed="true"><svg viewBox="0 0 24 24"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2q0-5 7-5t7 5v2M16 4q6 3 0 7M18 14q5 1 4 7"/></svg>Jogadores</button>
          <button data-hub="items" hidden><svg viewBox="0 0 24 24"><path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5"/></svg>Itens</button>
          <button data-hub="invites" hidden><svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2"/></svg>Convites</button>
          <button data-hub="payments" hidden><svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="15" rx="3"/><path d="M2 10h20M6 15h4"/></svg>Pagamentos</button>
          <button data-hub="events" hidden><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4M7 15h3m4 0h3"/></svg>Eventos</button>
        </nav>
        <div class="hub-main">
          <section data-hub-view="players">
            <div class="hub-cards" data-counts aria-label="Resumo dos personagens"></div>
                  <div class="staff-workspace">
        <section class="staff-directory" data-directory aria-labelledby="staffPlayers">
          <div class="staff-section-heading"><h3 id="staffPlayers" tabindex="-1">Jogadores</h3><button type="button" data-refresh>Atualizar</button></div>
          <form data-search>
            <label><span class="staff-sr-only">Buscar jogador por nick ou ID</span><input type="search" name="target" placeholder="Buscar por nick ou ID" maxlength="80" autocomplete="off"></label>
            <button type="submit">Buscar</button>
          </form>
          <div class="staff-filters" role="group" aria-label="Filtrar por presença">
            <button type="button" data-presence="all" aria-pressed="true">Todos</button>
            <button type="button" data-presence="online" aria-pressed="false">Online</button>
            <button type="button" data-presence="offline" aria-pressed="false">Offline</button>
            <button type="button" data-presence="restricted" aria-pressed="false">Restrições</button>
          </div>
          <div class="staff-roster-heading" aria-hidden="true"><span>Jogador</span><span>Nível</span><span>Status</span></div>
          <ul data-players aria-label="Jogadores encontrados"></ul>
          <p class="staff-empty" data-empty hidden></p>
          <nav class="staff-page" aria-label="Páginas de jogadores">
            <span data-page-label></span>
            <button type="button" data-prev-page disabled>Anterior</button>
            <button type="button" data-next-page disabled>Próxima</button>
          </nav>
        </section>
        <div class="staff-placeholder" data-placeholder>
          <h3>Acesso rápido</h3>
          <p>Abra a ficha de um jogador ou consulte uma das áreas da equipe.</p>
          <div data-overview></div>
        </div>
        <section class="staff-profile" data-result hidden aria-label="Jogador selecionado">
          <button type="button" data-back-list>← Jogadores</button>
          <div class="staff-profile-heading">
            <div><h3 data-name tabindex="-1"></h3><p data-details></p></div>
            <span class="staff-status" data-profile-status></span>
          </div>
          <dl class="staff-profile-facts">
            <div><dt>Nível</dt><dd data-level></dd></div>
            <div><dt>Haki</dt><dd data-haki></dd></div>
          </dl>
          <div class="hub-profile-links"><button data-bag type="button">Ver mochila</button><button data-send-item type="button">Catálogo e envio</button></div>
          <div class="staff-category-list" data-categories role="group" aria-label="Ações da equipe"></div>
          <div data-actions></div>
          <form data-action hidden>
            <h4 data-action-title></h4>
            <fieldset data-fields></fieldset>
            <label>Motivo <input name="reason" minlength="3" maxlength="240" required></label>
            <div class="staff-page"><button type="submit">Revisar ação</button><button type="button" data-cancel-action>Cancelar</button></div>
          </form>
          <div data-review hidden>
            <p data-summary></p><p class="staff-review-reason" data-review-reason></p>
            <button type="button" data-confirm>Confirmar</button>
            <button type="button" data-return>Voltar</button>
          </div>
        </section>
      </div>

          </section>
          <section data-hub-view="items" class="hub-section" hidden>
            <div class="staff-section-heading"><h3>Itens</h3><button data-recipient>Escolher jogador</button></div>
            <div class="hub-tabs" role="group" aria-label="Local dos itens">
              <button data-stock="catalog">Catálogo</button><button data-stock="inventory">Mochila</button>
              <button data-stock="equipment">Equipados</button><button data-stock="warehouse">Armazém</button>
            </div>
            <p data-stock-note></p>
            <div class="hub-item-controls">
              <input data-item-search type="search" placeholder="Nome ou nº do item" aria-label="Procurar item" maxlength="80">
              <select data-item-filter aria-label="Categoria do item">
                <option value="all">Todas as categorias</option><option value="equipment">Equipamentos</option>
                <option value="consumable">Consumíveis</option><option value="fruit">Akumas</option>
                <option value="material">Materiais</option><option value="visual">Visuais</option><option value="other">Outros</option>
              </select>
              <select data-rarity aria-label="Raridade"><option value="all">Todas as raridades</option></select>
            </div>
            <p data-item-count></p><div class="hub-stock" data-stock-list></div>
            <div class="staff-page"><button data-stock-prev>Anterior</button><button data-stock-next>Próxima</button></div>
          </section>
          <section data-hub-view="reports" class="hub-section" hidden>
            <div class="staff-section-heading"><h3 data-report-title tabindex="-1"></h3><button data-refresh-report>Atualizar</button></div>
            <form class="hub-filters" data-report-filter>
              <label>Busca<input name="query" type="search" maxlength="80" autocomplete="off"></label>
              <label>De<input name="from" type="date"></label><label>Até<input name="to" type="date"></label>
              <label data-product>Produto<select name="product"><option value="">Todos</option><option value="pack">Apoiador</option><option value="topup">Kairoseki</option></select></label>
              <label>Status<select name="status"></select></label>
              <button type="submit">Filtrar</button><button type="button" data-reset-report>Limpar</button>
            </form>
            <div class="hub-cards" data-totals></div>
            <p data-report-notes></p>
            <div data-records class="hub-records"></div>
            <div class="staff-page"><span data-report-info></span><button data-report-prev>Anterior</button><button data-report-next>Próxima</button></div>
          </section>
          <section data-hub-view="events" hidden>      <details class="staff-events" data-dev-events hidden>
        <summary>Eventos do servidor</summary>
        <form data-open-boss>
          <p>Abra uma edição extra para os jogadores. A agenda automática continua valendo.</p>
          <label>Evento
            <select name="bossId" required>
              <option value="">Selecione um evento</option>
              <optgroup label="Guerras">
                <option value="god-valley">God Valley</option>
                <option value="kingdom-war">Guerra dos Reinos</option>
              </optgroup>
              <optgroup label="Marineford">
                <option value="akainu">Akainu</option><option value="aokiji">Aokiji</option><option value="kizaru">Kizaru</option>
              </optgroup>
              <optgroup label="Desafio das Sete Lâminas">
                <option value="daily-mihawk">Mihawk</option><option value="daily-shanks">Shanks</option>
                <option value="daily-ryuma-alive">Ryuma em vida</option><option value="daily-oden">Oden</option>
                <option value="daily-rayleigh">Rayleigh</option><option value="daily-zoro">Zoro</option>
                <option value="daily-shiki">Shiki</option>
              </optgroup>
            </select>
          </label>
          <label>Motivo <input name="reason" minlength="3" maxlength="240" required></label>
          <div class="staff-page"><button type="submit">Revisar abertura</button></div>
          <div data-event-review hidden>
            <p data-event-summary></p>
            <div class="staff-page"><button type="button" data-confirm-event>Abrir evento agora</button><button type="button" data-edit-event>Voltar</button></div>
          </div>
          <p role="status" data-event-feedback></p>
        </form>
      </details>
</section>
          <p class="staff-feedback" data-status role="status" aria-live="polite"></p>
        </div>
      </div>`;
    for(const icon of dialog.querySelectorAll('svg'))icon.setAttribute('aria-hidden','true');
    for(const b of dialog.querySelectorAll('button:not([type])'))b.type='button';
    document.body.append(dialog);
    const q = selector => dialog.querySelector(selector);
    const search = q('[data-search]'), action = q('[data-action]'), inputs = q('[data-fields]');
    const result = q('[data-result]'), status = q('[data-status]'), review = q('[data-review]');
    const directory=q('[data-directory]'), playerList=q('[data-players]'), actions=q('[data-actions]');
    const previous=q('[data-prev-page]'), next=q('[data-next-page]');
    const workspace=q('.staff-workspace'),placeholder=q('[data-placeholder]'),categories=q('[data-categories]');
    let data=null, kind='', pending=null, busy=false, retry=null;
    let filter='', presenceFilter='all', page=0, cursors=[null];
    let selectedId=null, activeCategory='';
    const eventDetails=q('[data-dev-events]'), eventForm=q('[data-open-boss]');
    const eventReview=q('[data-event-review]'), eventConfirm=q('[data-confirm-event]');
    const eventFeedback=q('[data-event-feedback]');
    let eventRetry=null;
    function report(message,error=false){status.textContent=message;status.classList.toggle('staff-error',error);}
    function handle(error){report(errors[error.code]||'Não foi possível confirmar a operação. Consulte o jogador ou tente novamente.',true);}
    let generation=0, rankSeen='', view='players', overview=null, stock='catalog', stockPage=0, pageReport=0, criteria={};
    const all=selector=>dialog.querySelectorAll(selector);
    const dates=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
    const reais=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
    const money=cents=>reais.format(Number(cents)/100);
    const itemGroups={equipment:'Equipamento',consumable:'Consumível',fruit:'Akuma',visual:'Visual',material:'Material',other:'Outro'};
    const orderNames={paid:'Pago',pending:'Pendente',review:'Em análise',expired:'Expirado',closed:'Encerrado sem crédito',creating:'Em criação'};
    const terms=q('[data-report-filter]'),stockList=q('[data-stock-list]');
    const nav=name=>q('[data-hub="'+name+'"]');
    const fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const node=(tag,text,cls)=>{
      const el=document.createElement(tag);
      if(cls)el.className=cls;
      if(text!=null)el.textContent=text;
      return el;
    };
    const button=(text,fn,cls)=>{
      const el=node('button',text,cls);el.type='button';el.onclick=fn;return el;
    };
    function cards(target,values){
      target.replaceChildren(...values.map(([label,value,accent])=>{
        const tile=node('div',null,'hub-stat');
        if(accent)tile.dataset.accent=accent;
        tile.append(node('span',label),node('strong',value));
        return tile;
      }));
    }
    function clearData(){
      ++generation;
      data=null;pending=null;retry=null;eventRetry=null;overview=null;
      view='players';selectedId=null;kind='';stock='catalog';stockPage=0;
      terms.reset();eventForm.reset();editEvent();eventFeedback.textContent='';
      for(const el of all('[data-records],[data-totals],[data-counts],[data-stock-list],[data-players],[data-fields],[data-categories],[data-actions],[data-overview]'))el.replaceChildren();
      for(const el of all('[data-name],[data-details],[data-summary],[data-review-reason],[data-report-info],[data-stock-note],[data-status]'))el.textContent='';
      q('[data-item-search]').value='';q('[data-item-filter]').value='all';q('[data-rarity]').value='all';
      q('[data-recipient]').textContent='Escolher jogador';
      action.reset();review.hidden=true;action.hidden=true;
      for(const el of all('[data-hub]'))el.hidden=el.dataset.hub!=='players';
      switchView('players');
    }
    function switchView(to){
      if(nav(to)?.hidden)return;
      view=to;report('');
      const panel=['payments','invites'].includes(to)?'reports':to;
      for(const s of all('[data-hub-view]'))s.hidden=s.dataset.hubView!==panel;
      for(const el of all('[data-hub]'))el.setAttribute('aria-pressed',String(el.dataset.hub===to));
      q('.hub-main').scrollTop=0;
      dialog.scrollTop=0;
    }
    function go(to){
      if(busy||nav(to).hidden)return;
      if(to!==view){
        pending=null;action.hidden=true;review.hidden=true;actions.hidden=false;
        editEvent();eventRetry=null;eventFeedback.textContent='';
      }
      switchView(to);
      if(to==='items'){stockPage=0;renderStock();}
      if(to==='events')eventDetails.open=true;
      if(to==='payments'||to==='invites'){
        terms.reset();const pay=to==='payments';
        q('[data-report-title]').textContent=pay?'Pagamentos':'Convites';
        terms.elements.query.placeholder=pay?'Nick ou ID do pedido':'Convidado ou indicador';
        q('[data-product]').hidden=!pay;
        const options=pay?orderNames:{qualified:'Qualificado',waiting:'Em progresso'};
        terms.elements.status.replaceChildren(new Option('Todos',''),...Object.entries(options).map(([k,v])=>new Option(v,k)));
        q('[data-report-notes]').textContent=pay?
          'Valores em reais. O total inclui apenas pagamentos confirmados. Datas de pagamento ou criação em Brasília.':
          'Cadastros atribuídos a um convite, por data de registro em Brasília. Compras contam pedidos pagos desde o cadastro.';
        criteria={};void loadReport(0);
      }
    }
    for(const el of all('[data-hub]'))el.onclick=()=>go(el.dataset.hub);
    function showOverview(info){
      overview=info;
      nav('events').hidden=rankSeen!=='DEV';
      nav('items').hidden=!info.items?.length||rankSeen==='MOD';
      nav('invites').hidden=nav('payments').hidden=!info.reports||rankSeen!=='DEV';
      cards(q('[data-counts]'),[
        ['Personagens',info.total.toLocaleString('pt-BR')],['Online agora',info.online,'green'],
        ['Offline',info.total-info.online-info.restricted],['Com restrição',info.restricted,'red']]);
      const box=q('[data-overview]');box.replaceChildren();
      for(const [name,label,note] of [
        ['items','Catálogo de itens',info.items.length+' itens · busca por categoria e raridade'],
        ['invites','Convites','Indicações, nível e qualificação'],
        ['payments','Pagamentos','Apoiadores e recargas de Kairoseki'],
        ['events','Eventos do servidor','Aberturas extras e guerras']
      ]){
        if(nav(name).hidden)continue;
        const link=button(null,()=>go(name),'hub-quick');
        link.append(nav(name).querySelector('svg').cloneNode(true),node('strong',label),node('small',note),node('span','›'));
        box.append(link);
      }
      if(rankSeen==='DEV'&&!info.reports)box.append(node('p','Os relatórios exigem a permissão de economia.'));
      if(!box.children.length)box.append(node('p','Selecione um jogador para consultar a ficha e as ações de moderação.'));
    }
    function showItems(location){
      stock=location;stockPage=0;
      q('[data-item-filter]').value='all';q('[data-rarity]').value='all';q('[data-item-search]').value='';
      go('items');
    }
    function chooseRecipient(){
      if(busy)return;
      switchView('players');showDirectory();search.elements.target.focus();
      report('Abra a ficha do jogador para administrar os itens dele.');
    }
    q('[data-recipient]').onclick=chooseRecipient;
    for(const [id,label] of Object.entries(rarity))q('[data-rarity]').add(new Option(label,id));
    for(const el of all('[data-stock]'))el.onclick=()=>showItems(el.dataset.stock);
    for(const el of all('[data-item-search],[data-item-filter],[data-rarity]'))el.oninput=()=>{stockPage=0;renderStock()};
    q('[data-stock-prev]').onclick=()=>{stockPage--;renderStock()};
    q('[data-stock-next]').onclick=()=>{stockPage++;renderStock()};
    function renderStock(){
      const p=data?.player, catalog=stock==='catalog', inventory=stock==='inventory';
      const items=catalog?overview.items:inventory?p?.inventory:p?.stock?.[stock];
      const source=items??[];
      const term=fold(q('[data-item-search]').value.trim()).replace(/^#/,'');
      const group=q('[data-item-filter]').value,grade=q('[data-rarity]').value;
      q('[data-recipient]').textContent=p?'Trocar jogador · '+p.name:'Escolher jogador';
      for(const el of all('[data-stock]')){
        el.setAttribute('aria-pressed',String(el.dataset.stock===stock));
        el.disabled=el.dataset.stock!=='catalog'&&!p?.stock;
      }
      q('[data-stock-note]').textContent=!p?'Para consultar a mochila ou enviar um item, escolha um jogador.':
        catalog?'Destino do correio · '+p.name:
        inventory?'Vida ×'+p.stock.potions+'   ·   Energia ×'+p.stock.mana+'   ·   Materiais ×'+p.stock.materials:
        'Somente consulta · '+p.name;
      const filtered=source.filter(i=>(grade==='all'||grade===i.rarity)&&(group==='all'||i.group===group)&&
        (!term||fold(i.name).includes(term)||String(i.def??i.id)===term||(!catalog&&String(i.id).toLowerCase().includes(term))));
      const n=12,start=n*stockPage;
      q('[data-item-count]').textContent=filtered.length+' de '+source.length+' itens · Página '+(stockPage+1)+' de '+Math.max(1,Math.ceil(filtered.length/n));
      q('[data-stock-prev]').disabled=stockPage===0;q('[data-stock-next]').disabled=start+n>=filtered.length;
      stockList.replaceChildren();
      for(const i of filtered.slice(start,start+n)){
        const card=node('article',null,'hub-item'),id=i.def??i.id;
        const icon=node('div','#'+id,'hub-icon'),url=window.MareItemArt?.path?.(id);
        if(url){
          const img=node('img');img.alt='';img.loading='lazy';img.src=url;img.onerror=()=>icon.textContent='#'+id;
          icon.replaceChildren(img);
        }
        card.dataset.grade=i.rarity;
        const meta=node('div');meta.append(node('strong',i.name+(i.plus?' +'+i.plus:'')));
        meta.append(node('small',[itemGroups[i.group],rarity[i.rarity]??i.rarity,i.level?'Nv. '+i.level:null,
          i.quantity?'×'+i.quantity:null,'#'+id].filter(Boolean).join(' · ')));
        card.append(icon,meta);
        if(catalog||inventory){
          const eligible=catalog?i.sendable&&(!p||data.actions.includes('give_item')):!i.protected&&data.actions.includes('remove_item');
          const pick=button(!eligible?(inventory?'Protegido':'Consulta'):catalog?(p?'Enviar':'Escolher jogador'):'Remover',()=>{
            if(!p){chooseRecipient();return;}
            if(busy||p!==data?.player)return;
            switchView('players');activeCategory='Itens e VIP';show(data);
            openAction(catalog?'give_item':'remove_item');
            const field=action.elements.namedItem(catalog?'item':'instance');
            field.value=String(i.id);field.onchange();
            action.elements.quantity.focus();
          });
          pick.dataset.pick=i.id;pick.disabled=!eligible;
          card.append(pick);
        }
        stockList.append(card);
      }
      if(!filtered.length)stockList.append(node('p','Nenhum item para exibir com esses filtros.','staff-empty'));
    }
    function profileLink(id,name){
      if(!id)return node('span','Sem personagem');
      const el=button(name,async()=>{
        if(busy)return;
        await selectPlayer(id);
        if(data?.player.id===id&&dialog.open){switchView('players');q('[data-name]').focus();}
      },'hub-link');
      el.dataset.profile=id;return el;
    }
    function renderReport(response){
      pageReport=response.page;
      const pay=view==='payments', host=q('[data-records]');
      cards(q('[data-totals]'),pay?
        [['Pedidos',response.total],['Pagos',response.paid],['Pagadores',response.buyers],['Total pago',money(response.cents),'green']]:
        [['Cadastros',response.total],['Qualificados',response.qualified,'green'],['Em progresso',response.total-response.qualified],['Compradores',response.buyers]]);
      const table=node('table'),head=table.createTHead().insertRow(),body=table.createTBody();
      const columns=pay?['Jogador','Pedido','Valor','Situação','Data']:['Convidado','Indicado por','Nível','Situação','Compras','Cadastro'];
      for(const text of columns){const th=node('th',text);th.scope='col';head.append(th)}
      for(const row of response.rows){
        const tr=body.insertRow();
        function cell(content){const td=tr.insertCell();td.dataset.label=columns[td.cellIndex];td.append(content);return td}
        const person=cell(profileLink(row.id,row.name));
        if(pay){
          if(row.inviter)person.append(node('small','Por '+row.inviter));
          const order=cell(row.product==='pack'?'Apoiador':row.units+' Kairoseki');
          const ref=node('small',row.order,'hub-order');order.append(ref);
          cell(money(row.cents));
        }else{
          cell(profileLink(row.inviterId,row.inviter));cell(String(row.level??'—'));
        }
        const state=pay?row.status:row.qualified?'qualified':'waiting';
        const badge=node('span',pay?orderNames[state]??state:row.qualified?'Qualificado':'Em progresso','hub-badge');
        badge.dataset.state=state;cell(badge);
        if(!pay)cell(String(row.orders));
        cell(dates.format(new Date(row.moment)));
      }
      host.replaceChildren(response.rows.length?table:node('p','Nenhum registro com esses filtros.','staff-empty'));
      q('[data-report-info]').textContent='Página '+(pageReport+1)+' de '+Math.max(1,Math.ceil(response.total/20));
      q('[data-report-prev]').disabled=pageReport===0;
      q('[data-report-next]').disabled=(pageReport+1)*20>=response.total;
    }
    async function loadReport(index){
      if(busy||!overview?.reports||!['payments','invites'].includes(view))return;
      const request=generation;
      busy=true;report('Consultando registros…');
      q('[data-totals]').replaceChildren();q('[data-records]').replaceChildren();
      q('[data-report-info]').textContent='';
      q('[data-report-next]').disabled=q('[data-report-prev]').disabled=true;
      try{
        const response=await client.api('/v1/staff/players',{report:view,page:index,...criteria});
        if(request!==generation||!dialog.open)return;
        renderReport(response);report('');
      }catch(error){
        if(request===generation)report(error.code==='economy_developer_required'?'Sem permissão para consultar a economia.':'Relatório indisponível. Tente atualizar.',true);
      }finally{busy=false}
    }
    terms.onsubmit=e=>{
      e.preventDefault();if(busy)return;
      if(terms.elements.from.value&&terms.elements.to.value&&terms.elements.from.value>terms.elements.to.value){
        report('A data final deve ser igual ou posterior à inicial.',true);return;
      }
      criteria=Object.fromEntries([...new FormData(terms)].filter(([,v])=>v));
      void loadReport(0);
    };
    q('[data-reset-report]').onclick=()=>{if(!busy){terms.reset();criteria={};void loadReport(0)}};
    q('[data-refresh-report]').onclick=()=>void loadReport(pageReport);
    q('[data-report-prev]').onclick=()=>void loadReport(pageReport-1);
    q('[data-report-next]').onclick=()=>void loadReport(pageReport+1);
    dialog.addEventListener('close',clearData);
    q('[data-bag]').onclick=()=>showItems('inventory');
    q('[data-send-item]').onclick=()=>showItems('catalog');


    function update(){
      const role=client.available && client.data?.online?.profile?.titles?.staffRole;
      if(rankSeen!==role&&dialog.open)dialog.close();
      rankSeen=role;
      if(launcher.hidden!==(!ranks.includes(role)))launcher.hidden=!ranks.includes(role);
      if(eventDetails.hidden!==(role!=='DEV'))eventDetails.hidden=role!=='DEV';
      if (!launcher.hidden) q('[data-staff-role]').textContent=role;
      if(launcher.hidden&&dialog.open)dialog.close();
    }
    client.subscribe(update);
    update();
    launcher.addEventListener('click',()=>{
      if(busy)return;
      onOpen();
      clearData();resetDirectory();
      dialog.showModal();
      q('#staffPlayers').focus();
      void loadPage(0);
    });
    q('[data-close]').onclick=()=>dialog.close();
    function editEvent(){
      eventReview.hidden=true;
      eventForm.elements.bossId.disabled=false;
      eventForm.elements.reason.disabled=false;
      eventForm.querySelector('[type="submit"]').hidden=false;
    }
    eventForm.addEventListener('submit',event=>{
      event.preventDefault();
      if(busy||eventDetails.hidden||!eventReview.hidden)return;
      const choice=eventForm.elements.bossId, reason=eventForm.elements.reason.value.trim();
      if(!choice.value||reason.length<3){eventFeedback.textContent='Escolha um evento e informe o motivo.';return;}
      const registrationEvent=['god-valley','kingdom-war'].includes(choice.value);
      const payload=registrationEvent
        ? {kind:'open_event',eventId:choice.value,reason}
        : {kind:'open_boss',bossId:choice.value,reason};
      const key=JSON.stringify(payload);
      if(eventRetry?.key!==key)eventRetry={key,value:{...payload,requestId:crypto.randomUUID()}};
      q('[data-event-summary]').textContent='Abrir '+choice.selectedOptions[0].text+' para todos os jogadores?';
      eventFeedback.textContent='';
      choice.disabled=true;
      eventForm.elements.reason.disabled=true;
      eventForm.querySelector('[type="submit"]').hidden=true;
      eventReview.hidden=false;
      eventConfirm.focus();
    });
    q('[data-edit-event]').onclick=()=>{if(!busy){editEvent();eventForm.elements.bossId.focus();}};
    eventConfirm.onclick=async()=>{
      if(busy||eventDetails.hidden||!eventRetry||eventReview.hidden)return;
      busy=true;
      eventConfirm.disabled=true;
      try{
        await client.api('/v1/staff/action',eventRetry.value);
        eventRetry=null;
        eventForm.reset();
        editEvent();
        eventFeedback.textContent='Evento aberto para os jogadores.';
        eventForm.elements.bossId.focus();
        void client.read?.().catch(()=>{});
      }catch(error){
        eventFeedback.textContent=errors[error.code]||'A abertura ainda não foi confirmada. Tente novamente.';
      }finally{busy=false;eventConfirm.disabled=false;}
    };

    function list(name,label,choices){
      const row=document.createElement('label');
      row.textContent=label;
      const select=document.createElement('select');
      select.name=name;
      select.required=name!=='rank';
      for(const [value,text] of choices)select.add(new Option(text,value));
      row.append(select);
      inputs.append(row);
      return select;
    }
    function number(name,label,min,max,value){
      const row=document.createElement('label');
      row.textContent=label;
      const input=document.createElement('input');
      Object.assign(input,{type:'number',name,min,max,value,required:true,inputMode:'numeric'});
      row.append(input);
      inputs.append(row);
    }
    function fields(){
      inputs.replaceChildren();
      const p=data.player;
      switch(kind){
        case 'give_item': {
          const items=list('item','Item',data.catalog.map(item=>[item.id,'#'+item.id+' · '+item.name]));
          const choice=list('rarity','Raridade',Object.entries(rarity));
          const chooseRarity=()=>{choice.value=data.catalog.find(item=>item.id===Number(items.value))?.rarity||'common';};
          items.onchange=chooseRarity;
          chooseRarity();
          number('quantity','Quantidade',1,120,1);
          break;
        }
        case 'remove_item': {
          const items=list('instance','Item na mochila',[['','Selecione um item'],...p.inventory.filter(item=>!item.protected).map(item=>[item.id,item.name+' · '+(rarity[item.rarity]||item.rarity)+' ×'+item.quantity+' · '+item.id.slice(0,8)])]);
          number('quantity','Quantidade',1,120,1);
          items.onchange=()=>{action.elements.quantity.max=Math.min(120,p.inventory.find(item=>item.id===items.value)?.quantity||120);};
          break;
        }
        case 'set_level': number('level','Novo nível',1,1000,p.level);break;
        case 'grant_kairoseki': number('quantity','Quantidade de Kairoseki',1,100000,1);break;
        case 'grant_vip': number('days','Dias de VIP',1,365,7);break;
        case 'kick': number('minutes','Minutos de suspensão',1,10080,15);break;
        case 'rank': list('rank','Novo cargo',[['','Jogador'],...data.assignableRanks.map(rank=>[rank,rank])]);break;
      }
    }
    function showDirectory(){
      selectedId=null;data=null;pending=null;
      workspace.classList.remove('has-selection');
      result.hidden=true;
      placeholder.hidden=false;
    }

    function resetDirectory(){
      filter='';presenceFilter='all';page=0;cursors=[null];selectedId=null;activeCategory='';
      search.reset();
      for(const button of dialog.querySelectorAll('[data-presence]')) button.setAttribute('aria-pressed',String(button.dataset.presence==='all'));
      playerList.replaceChildren();
      q('[data-empty]').hidden=true;
      q('[data-page-label]').textContent='';
      previous.disabled=true;next.disabled=true;
      showDirectory();
    }

    function renderRows(players){
      const rows=players.map(p=>{
        const row=document.createElement('li'),button=document.createElement('button');
        const identity=document.createElement('span'),nick=document.createElement('strong'),role=document.createElement('small');
        const level=document.createElement('span'),state=document.createElement('span');
        button.type='button';
        button.dataset.staffPlayer=p.id;
        button.setAttribute('aria-pressed',String(p.id===selectedId));
        identity.className='staff-identity';
        nick.textContent=p.name;
        role.textContent=[p.rank||'Jogador',p.self?'Você':null].filter(Boolean).join(' · ');
        role.dataset.playerRole=p.rank||'';
        identity.append(nick,role);
        level.className='staff-row-level';
        level.textContent=String(p.level??'—');
        state.className='staff-status';
        state.textContent=playerStatus[p.status]||'—';
        state.dataset.playerStatus=p.status;
        button.append(identity,level,state);
        button.addEventListener('click',()=>void selectPlayer(p.id));
        row.append(button);
        return row;
      });
      playerList.replaceChildren(...rows);
      const empty=q('[data-empty]');
      empty.hidden=rows.length>0;
      empty.textContent=presenceFilter==='online'?'Nenhum jogador online com esse filtro.':'Nenhum jogador encontrado.';
    }

    async function loadPage(index,refresh=false){
      const request=generation;
      if(busy)return;
      busy=true;
      report('Carregando jogadores…');
      try{
        const after=cursors[index];
        const response=await client.api('/v1/staff/players',{...(filter?{query:filter}:{}),...(presenceFilter!=='all'?{status:presenceFilter}:{}),...(!overview||refresh?{overview:true}:{}),...(after?{after}:{})});
        if(request!==generation||!dialog.open)return;
        if(response.viewer!==rankSeen){dialog.close();return;}
        if(response.overview)showOverview(response.overview);
        page=index;
        cursors.splice(page+1,cursors.length,response.next);
        previous.disabled=page===0;next.disabled=!response.next;
        q('[data-page-label]').textContent='Página '+(page+1);
        q('[data-staff-role]').textContent=response.viewer;
        report('');
        renderRows(response.players);
      }catch(error){handle(error);}
      finally{busy=false;}
    }
    q('[data-refresh]').onclick=()=>void loadPage(page,true);
    for(const button of dialog.querySelectorAll('[data-presence]')) button.onclick=()=>{
      if(busy)return;
      presenceFilter=button.dataset.presence;
      for(const choice of dialog.querySelectorAll('[data-presence]')) choice.setAttribute('aria-pressed',String(choice===button));
      cursors=[null];
      void loadPage(0);
    };
    previous.onclick=()=>void loadPage(page-1);
    next.onclick=()=>void loadPage(page+1);
    search.addEventListener('submit',event=>{
      event.preventDefault();
      if(busy)return;
      filter=search.elements.target.value.trim();
      playerList.replaceChildren();
      cursors=[null];
      void loadPage(0);
    });

    async function selectPlayer(id){
      const request=generation;
      if(busy)return;
      busy=true;
      report('Carregando jogador…');
      try{
        const response=await client.api('/v1/staff/lookup',{target:id});
        if(request!==generation||!dialog.open)return;
        if(selectedId!==id)activeCategory='';
        selectedId=id;
        report('');
        show(response);
        q('[data-name]').focus();
      }catch(error){handle(error);}
      finally{busy=false;}
    }
    q('[data-back-list]').onclick=()=>{
      if(busy)return;
      showDirectory();
      playerList.querySelector('[aria-pressed=true]')?.focus();
    };

    function show(playerData){
      data=playerData;
      pending=null;
      q('[data-bag]').hidden=!data.player.stock;
      q('[data-send-item]').hidden=!data.actions.includes('give_item')||!overview?.items.length;
      const p=data.player;
      q('[data-name]').textContent=p.name;
      const details=[p.rank||'Jogador'];
      if(p.vipUntil&&Date.parse(p.vipUntil)>Date.now())details.push('VIP até '+formatDate(p.vipUntil));
      if(p.banUntil)details.push(p.banUntil==='infinity'?'Conta banida':'Suspenso até '+formatDate(p.banUntil));
      q('[data-details]').textContent=details.join(' · ');
      q('[data-level]').textContent=String(p.level??'—');
      q('[data-haki]').textContent=hakiStatus[p.haki]||'—';
      const presence=q('[data-profile-status]');
      presence.textContent=playerStatus[p.status]||'';
      presence.dataset.playerStatus=p.status||'';
      for(const button of playerList.querySelectorAll('[data-staff-player]')){
        button.setAttribute('aria-pressed',String(button.dataset.staffPlayer===selectedId));
      }
      workspace.classList.add('has-selection');
      placeholder.hidden=true;result.hidden=false;
      review.hidden=true;action.hidden=true;actions.hidden=false;
      const available=actionGroups.filter(([,names])=>names.some(name=>data.actions.includes(name)));
      if(!available.some(([group])=>group===activeCategory))activeCategory=available[0]?.[0]||'';
      categories.replaceChildren(...available.map(([group])=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=group;
        button.setAttribute('aria-pressed',String(group===activeCategory));
        button.onclick=()=>{
          if(busy)return;
          activeCategory=group;
          review.hidden=true;action.hidden=true;actions.hidden=false;
          for(const sibling of categories.children)sibling.setAttribute('aria-pressed',String(sibling===button));
          renderActions();
        };
        return button;
      }));
      renderActions();
    }

    function renderActions(){
      actions.replaceChildren();
      if(!activeCategory){
        const message=document.createElement('p');
        message.className='staff-empty';
        message.textContent='Seu cargo permite consultar este jogador.';
        actions.append(message);
        return;
      }
      const allowed=actionGroups.find(([group])=>group===activeCategory)[1].filter(name=>data.actions.includes(name));
      const buttons=document.createElement('div');
      buttons.className='staff-actions';
      for(const name of allowed){
        const button=document.createElement('button');
        button.type='button';button.textContent=labels[name];button.dataset.staffAction=name;
        if(name==='ban'||name==='kick'||name==='disconnect')button.className='staff-danger';
        if(name==='remove_item'&&!data.player.inventory.some(i=>!i.protected))button.disabled=true;
        if(name==='unlock_haki'&&data.player.haki!=='locked')button.disabled=true;
        button.onclick=()=>openAction(name);
        buttons.append(button);
      }
      actions.append(buttons);
    }
    function openAction(name){
      if(busy)return;
      kind=name;
      actions.hidden=true;review.hidden=true;action.hidden=false;
      action.reset();
      q('[data-action-title]').textContent=labels[name];
      fields();
      action.elements.reason.focus();
    }
    q('[data-cancel-action]').onclick=()=>{
      if(busy)return;
      action.hidden=true;actions.hidden=false;
      actions.querySelector('[data-staff-action="'+kind+'"]')?.focus();
    };
    action.addEventListener('submit',event=>{
      event.preventDefault();
      if(busy||!data?.actions.includes(kind))return;
      const payload={target:data.player.id,reason:action.elements.reason.value.trim(),kind};
      if(payload.reason.length<3){report('Informe um motivo com pelo menos três caracteres.',true);return;}
      const selected=[];
      for(const field of inputs.querySelectorAll('input,select')){
        payload[field.name]=field.type==='number'||field.name==='item'?Number(field.value):field.value||null;
        selected.push(field instanceof HTMLSelectElement?field.selectedOptions[0]?.text:field.value);
      }
      const key=JSON.stringify(payload);
      if(retry?.key!==key)retry={key,value:{...payload,requestId:crypto.randomUUID()}};
      pending=retry.value;
      report('');
      const summary=pending.kind==='set_level'?`Alterar o nível de ${data.player.name} de ${data.player.level} para ${pending.level}`:
        [labels[pending.kind],data.player.name,...selected].join(' · ');
      q('[data-summary]').textContent=summary;
      q('[data-review] [data-review-reason]').textContent=pending.reason;
      action.hidden=true;
      review.hidden=false;
      q('[data-confirm]').focus();
    });
    q('[data-return]').onclick=()=>{if(!busy){review.hidden=true;action.hidden=false;action.elements.reason.focus();}};
    q('[data-confirm]').onclick=async ()=>{
      if(!pending||busy||review.hidden||pending.target!==data?.player.id)return;
      const request=generation;
      busy=true;
      q('[data-confirm]').disabled=true;
      try{
        await client.api('/v1/staff/action',pending);
        if(request!==generation)return;
        const target=pending.target;
        const confirmation=pending.kind==='grant_kairoseki'?'Kairoseki creditado na carteira do jogador.':pending.kind==='give_item'||pending.kind==='grant_vip'?'Recompensa enviada ao Correio do jogador.':
          pending.kind==='set_level'?'Nível atualizado.':pending.kind==='unlock_haki'?'Haki liberado.':'Ação registrada.';
        pending=null;
        retry=null;
        review.hidden=true;
        result.hidden=true;
        report(confirmation);
        try{
          const updated=await client.api('/v1/staff/lookup',{target});
          if(request!==generation)return;
          show(updated);
          const row=playerList.querySelector('[aria-pressed=true]');
          if(row&&updated.player.level)row.querySelector('.staff-row-level').textContent=String(updated.player.level);
          q('[data-name]').focus();
        }
        catch{showDirectory();report(confirmation+' Selecione o jogador novamente para atualizar os dados.');}
      }catch(error){handle(error);}
      finally{busy=false;q('[data-confirm]').disabled=false;}
    };
  }
  window.MareStaffPanel={mount};
})();
