'use strict';
/* MARÉ PARTIDA — demonstração local, sem multiplayer e sem bibliotecas externas.
   Conteúdo original. Todo o progresso é salvo exclusivamente no navegador. */
(async () => {
  const ONLINE_GAME=globalThis.MareGameSession?.enabled?globalThis.MareGameSession:null;
  if(location.pathname==='/game'&&!ONLINE_GAME){const message=document.createElement('p');message.textContent='Não foi possível carregar a sessão online. Atualize a página para tentar novamente.';message.setAttribute('role','alert');document.body.classList.remove('online-session-loading');document.body.replaceChildren(message);return;}
  const STATIC_DEMO=!ONLINE_GAME && document.documentElement.dataset.runtime==='static-demo';
  const localStorage=ONLINE_GAME?{getItem(){throw Error('Online mode cannot read demo saves');},setItem(){throw Error('Online mode cannot write demo saves');},removeItem(){throw Error('Online mode cannot delete demo saves');}}:window.localStorage;
  if(ONLINE_GAME){
    try{await ONLINE_GAME.load();}
    catch(error){if(error.code==='authentication_required'){location.replace('/online/');return;}document.body.classList.remove('online-session-loading');const message=document.createElement('p');message.textContent='Não foi possível carregar seu personagem. Atualize a página para tentar novamente.';message.setAttribute('role','alert');document.body.replaceChildren(message);return;}
  }
  const loading = window.MareGameLoading;
  if (loading?.remoteAssets) {
    if (!await loading.prepare()) {
      loading.fail('Não foi possível conectar os arquivos HD. Carregue novamente usando um navegador compatível.');
      return;
    }
  } else {
    void loading?.prepare();
  }
  let onlineWorldFrame=null,onlineMoveKeys='',onlineNextMove=0,onlineMoveWorking=null,onlinePvpMovement=null,onlinePvpInputSeq=0,onlinePvpSelection=null;
  let queuedOnlineWalk=null,onlineMoveSendAt=0;
  let onlineUI=null,onlinePanelWaiting=false,onlineAttackWorking=false,onlineEncounterId=null,onlineInventoryStamp=null,inventoryProjection=null,inventoryViewPanel=null,inventoryViewKey=null;
  const classCombat=MareCombatRegistry.create({sprites:MareFactionSprites,animation:MareCombatAnimation,loadVisuals:false});
  const DEV_ACTIVE=!ONLINE_GAME&&MareDev.active(location.search);
  let sharedLobbyFrame=null;
  const noSharedPlayers=new Set();
  let socialUI=null,socialPortraitRenderer=null,marketUI=null;
  const kairosekiIcon='assets/ui/character-hud/hd/kairoseki.webp',vipIcon='assets/ui/character-hud/hd/vip-crown.webp';
  let premiumClock=null,premiumClockAt=0,kairosekiPanelStamp=null,nicknameDraft=null,nicknameBusy=false;
  function kairosekiStatus(){
    const online=ONLINE_GAME?.data?.online,shop=online?.kairosekiShop;
    if(!shop)return null;
    if(shop!==premiumClock){premiumClock=shop;premiumClockAt=performance.now();}
    const now=shop.serverNow+performance.now()-premiumClockAt;
    return {...shop,now,active:shop.vipUntil>now,balance:BigInt(online.kairoseki)};
  }
  function appearanceAccess(){
    const online=ONLINE_GAME?.data?.online.world;
    const messages=[];
    if(!kairosekiStatus()?.active)messages.push('Requer VIP ativo.');
    if(scene!=='lobby'||ONLINE_GAME&&(online?.mapId!=='lobby'||online?.area!==null))messages.push('Volte ao Lobby para personalizar.');
    return messages.join(' ');
  }
  function crewCreation(){
    const shop=kairosekiStatus();
    if(!shop)return {allowed:false};
    const affordable=shop.balance>=BigInt(shop.crewCreationCost);
    return {cost:shop.crewCreationCost,vipActive:shop.active,affordable,
      balance:shop.balance.toLocaleString('pt-BR'),allowed:shop.active&&affordable};
  }
  function kairosekiOffers(){
    const boost=(id)=>itemDefs.find(item=>item.id===id);
    const xp=boost('kairoseki-xp-boost'),drop=boost('kairoseki-drop-boost');
    return {
      'xp-1h':{name:xp.name,hint:'+50% de XP por 1h. Ative pela mochila. Não negociável.',icon:MareItemArt.path(null,xp)},
      'drop-1h':{name:drop.name,hint:'Chance de saque em dobro nas caçadas por 1h. Ative pela mochila. Não negociável.',icon:MareItemArt.path(null,drop)},
      ...Object.fromEntries(['change-class','change-faction','change-profession','reset-talents','reset-attributes'].filter(id=>boost(id)).map(id=>{const item=boost(id);return [id,{name:item.name,hint:item.description,icon:MareItemArt.path(null,item)}];})),
      'change-name':{name:'Mudança de nick',hint:'Escolha um novo nome para seu personagem. Custo de 5 Kairoseki, cobrado apenas quando a alteração for concluída.',icon:'assets/ui/nav-menu/character.png'},
      'vip-7d':{name:'VIP · 7 dias',hint:'+20% de XP por 7 dias. Ativação imediata e pessoal.',icon:vipIcon},
      'vip-30d':{name:'VIP · 30 dias',hint:'+20% de XP por 30 dias. Ativação imediata e pessoal.',icon:vipIcon},
    };
  }
  function renderKairosekiStore(force=false){
    const overlay=$('panelOverlay'),body=$('dialogBody'),status=kairosekiStatus();
    const canBuy=ONLINE_GAME?.available&&ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending;
    if(nicknameDraft){renderNicknameChange(status,canBuy);return;}
    const stamp=[status?.balance,status?.active,status?.vipUntil,canBuy].join('|');
    if(!force&&stamp===kairosekiPanelStamp&&body.dataset.view==='kairoseki')return;
    kairosekiPanelStamp=stamp;
    overlay.dataset.uiPanel='kairoseki';body.dataset.view='kairoseki';$('dialogTitle').textContent='Loja de Kairoseki';
    if(!status){body.innerHTML='<p class="kairoseki-store-note">Loja disponível no modo online.</p>';return;}
    const focused=body.contains(document.activeElement)?document.activeElement.dataset.kairosekiBuy:null;
    const currency=value=>`<span class="kairoseki-currency"><img src="${kairosekiIcon}" alt="Kairoseki"><strong>${value.toLocaleString('pt-BR')}</strong></span>`;
    const date=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'});
    const offers=kairosekiOffers();
    const summary={'xp-1h':'+50% de XP por 1h','drop-1h':'2× chance de saque · 1h','change-class':'Troca de classe no Porto','change-faction':'Troca de facção no Porto','change-profession':'Virada semanal · mantém 75% da XP','reset-talents':'Pontos da classe atual','reset-attributes':'Todos os pontos investidos','vip-7d':'+20% de XP','vip-30d':'+20% de XP'};
    const cards=[['Boosts',['xp-1h','drop-1h']],['Consumíveis',['change-class','change-faction','change-profession','reset-talents','reset-attributes']],['VIP',['vip-7d','vip-30d']]].map(([category,ids])=>{
      const entries=ids.map(id=>{
      const offer=offers[id];
      const price=status.prices[id];if(!price||!offer)return '';
      return `<article class="kairoseki-offer">${compactHudHelp('kairoseki-help-'+id,offer.name,offer.hint)}<span class="kairoseki-offer-art"><img src="${offer.icon}" alt="" width="42" height="42"></span><h3>${offer.name}</h3><small class="kairoseki-offer-summary">${summary[id]}</small>
        ${currency(price)}<button type="button" class="dialog-button" data-kairoseki-buy="${id}" aria-label="Comprar ${offer.name}" ${!canBuy||status.balance<BigInt(price)?'disabled':''}>Comprar</button></article>`;
      }).join('');
      return entries?`<section class="kairoseki-category"><h3>${category}</h3>${entries}</section>`:'';
    }).join('');
    const walletBalance=status.balance.toLocaleString('pt-BR');
    body.innerHTML=`<section class="kairoseki-store">
      <header class="kairoseki-store-status">
        <div class="kairoseki-store-wallet"><img src="${kairosekiIcon}" alt=""><div><small>Saldo de Kairoseki</small><strong title="${walletBalance}">${walletBalance}</strong></div></div>
        <div class="kairoseki-vip-status" data-active="${status.active}"><b>VIP ${status.active?'ativo':'inativo'}</b>${status.active?`<small>Até ${date.format(status.vipUntil)}</small>`:''}</div>
      </header>
      ${status.prices['change-name']?`<article class="kairoseki-rename-offer"><img src="${offers['change-name'].icon}" alt="" width="32" height="32"><div><h3>Mudança de nick</h3><small>Escolha um novo nome</small></div>${currency(status.prices['change-name'])}<button type="button" class="dialog-button" data-kairoseki-buy="change-name" ${!canBuy||status.balance<BigInt(status.prices['change-name'])?'disabled':''}>Alterar</button></article>`:''}
      <div class="kairoseki-offers">${cards}</div>
      </section>`;
    globalThis.MareHudHelp?.refresh(body);
    if(focused)body.querySelector('[data-kairoseki-buy="'+focused+'"]')?.focus({preventScroll:true});
  }
  function renderNicknameChange(status,canBuy){
    const body=$('dialogBody');$('dialogTitle').textContent='Mudança de nick';body.dataset.view='kairoseki';
    let form=body.querySelector('[data-nickname-form]');
    if(!form){
      body.innerHTML=`<form class="kairoseki-store kairoseki-nickname" data-nickname-form><p>Nick atual: <strong>${escapeHTML(game.name)}</strong></p><label for="nicknameInput">Novo nick</label><input id="nicknameInput" name="name" type="text" autocomplete="off" spellcheck="false" maxlength="40" required aria-describedby="nicknameHint nicknameError" value="${escapeHTML(nicknameDraft.name)}"><p id="nicknameHint">Use de 1 a 12 caracteres. Letras, números, espaços, apóstrofo e hífen são aceitos.</p><p>Custo: <strong data-nickname-cost></strong> Kairoseki <span class="kairoseki-nickname-balance">· Saldo: <span data-nickname-balance></span></span></p><p id="nicknameError" role="alert"></p><footer><button type="button" class="dialog-button" data-nickname-cancel>Voltar à loja</button><button type="submit" class="dialog-button">Continuar</button></footer></form>`;
      form=body.querySelector('[data-nickname-form]');
      form.addEventListener('input',()=>{nicknameDraft.name=form.elements.name.value;nicknameDraft.error='';$('nicknameError').textContent='';});
      form.addEventListener('submit',event=>{event.preventDefault();requestNicknameChange(form.elements.name.value);});
      form.querySelector('[data-nickname-cancel]').addEventListener('click',()=>{if(nicknameBusy)return;nicknameDraft=null;renderKairosekiStore(true);$('dialogBody').querySelector('[data-kairoseki-buy="change-name"]')?.focus({preventScroll:true});});
      form.elements.name.focus({preventScroll:true});
    }
    const price=status?.prices['change-name'];
    form.querySelector('[data-nickname-cost]').textContent=price??'—';
    form.querySelector('[data-nickname-balance]').textContent=status?.balance.toLocaleString('pt-BR')??'—';
    form.querySelector('[type="submit"]').disabled=nicknameBusy||!canBuy||!price||status.balance<BigInt(price);
    form.querySelector('[data-nickname-cancel]').disabled=nicknameBusy;
    form.elements.name.disabled=nicknameBusy;
    form.setAttribute('aria-busy',String(nicknameBusy));
    $('nicknameError').textContent=nicknameDraft.error||'';
  }
  function requestNicknameChange(value){
    if(!nicknameDraft||nicknameBusy)return;
    const name=String(value??'').normalize('NFC').trim(),length=[...nameSegmenter.segment(name)].length;
    nicknameDraft.name=name;
    if(length<1||length>12||name.length>40||!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '\-]*$/u.test(name))nicknameDraft.error='Use um nick válido de 1 a 12 caracteres.';
    else if(name.toLocaleLowerCase('pt-BR')===game.name.normalize('NFC').trim().toLocaleLowerCase('pt-BR'))nicknameDraft.error='Escolha um nick diferente do atual.';
    else nicknameDraft.error='';
    if(nicknameDraft.error){renderKairosekiStore(true);return;}
    const status=kairosekiStatus(),price=status?.prices['change-name'];
    if(!price||status.balance<BigInt(price)){nicknameDraft.error='Saldo de Kairoseki insuficiente.';renderKairosekiStore(true);return;}
    showConfirmation('Confirmar mudança de nick?','Seu nick será “'+name+'”. Serão descontados '+price+' Kairoseki do seu saldo.',()=>renameCharacter(name),'Alterar nick',false);
  }
  async function renameCharacter(name){
    if(nicknameBusy||!nicknameDraft)return false;
    nicknameBusy=true;nicknameDraft.error='';renderKairosekiStore(true);
    try{
      await ONLINE_GAME.command('profile.rename',{name});
      nicknameDraft=null;syncOnlineGame();toast('Nick alterado para '+name+'.','good');
    }catch(error){
      if(nicknameDraft)nicknameDraft.error=({character_name_taken:'Este nick já está em uso. Escolha outro.',profile_identity_unchanged:'Escolha um nick diferente do atual.',kairoseki_insufficient:'Saldo de Kairoseki insuficiente.',invalid_request:'Use um nick válido de 1 a 12 caracteres.'})[error.code]||MareOnlineGameUI.message(error);
    }finally{nicknameBusy=false;if(currentPanel==='kairoseki')renderKairosekiStore(true);}
  }
  function handleKairosekiStoreClick(event){
    if(event.target.closest('[data-kairoseki-open]')){
      $('socialQuickMenu').classList.add('hidden');$('socialMenuTrigger').setAttribute('aria-expanded','false');openPanel('kairoseki');return;
    }
    if(currentPanel!=='kairoseki')return;
    const button=event.target.closest('[data-kairoseki-buy]');if(!button||button.disabled)return;
    const product=button.dataset.kairosekiBuy,offer=kairosekiOffers()[product],price=kairosekiStatus()?.prices[product];
    if(!offer||!price)return;
    if(product==='change-name'){nicknameDraft={name:'',error:''};renderKairosekiStore(true);return;}
    showConfirmation('Comprar '+offer.name+'?','Serão descontados '+price+' Kairoseki do seu saldo.',()=>buyKairoseki(product),'Comprar',false);
  }
  async function buyKairoseki(product){
    const purchase=product,wasVip=kairosekiStatus()?.active;
    try{
      await ONLINE_GAME.command('kairoseki.buy',{product});
      syncOnlineGame();
      toast(purchase.startsWith('change-')||purchase.startsWith('reset-')?'Consumível enviado à mochila.':purchase.endsWith('h')?'Boost enviado à mochila.':wasVip?'VIP renovado.':'VIP ativado.','good');
    }catch(error){
      const reason={kairoseki_insufficient:'Saldo de Kairoseki insuficiente.',inventory_full:'Libere espaço na mochila para receber o item.'};
      toast(reason[error.code]||'Não foi possível confirmar a compra.', 'danger');
    }finally{
      if(currentPanel==='kairoseki')renderKairosekiStore(true);
    }
  }
  const marketAvailable=()=>!!ONLINE_GAME?.available&&ONLINE_GAME.data?.online.marketAvailable===true;
  function renderMarketPanel(){
    const overlay=$('panelOverlay'),body=$('dialogBody');
    overlay.classList.add('market-mode');overlay.dataset.uiPanel='market';
    body.dataset.view='market';$('dialogTitle').textContent='Mercado dos Mares';marketUI.open();
  }
  let drawPortrait=null,portraitRefresh=null;
  function drawContactPortrait(canvas,player){
    drawPortrait??=MareSocialUI.createPortraits((ctx,person,{x,y})=>{
      socialPortraitRenderer??=MarePlayerVisual.create({search:location.search,sharedLobby:true,onChange:()=>{
        if(portraitRefresh!==null)return;
        portraitRefresh=requestAnimationFrame(()=>{
          portraitRefresh=null;
          socialUI?.refreshPortraits();
          crewController?.refreshPortraits();
          refreshHierarchyPortraits();
          drawPartyPortraits();
        });
      }});
      if(person.zoanTransformed&&person===game){
        const zoan=equippedZoan();if(zoan)return MareZoanArt.draw(ctx,zoan.id,x,y,{fit:100,time:0,scale:.77});
      }
      const preview=MarePlayerVisual.portraitPlayer({...person,appearance96:MareCharacterAppearance.read(person)});
      return socialPortraitRenderer.draw(ctx,preview,{scene:'lobby',action:'idle',direction:'south',time:0,x,y,scale:.77,consumer:'social-portrait'});
    });
    drawPortrait(canvas,player);
    return canvas.dataset.ready==='true';
  }
  const socialAvailable=()=>!!ONLINE_GAME?.available&&ONLINE_GAME.data?.online.socialAvailable===true;
  function renderSocialPanel(){
    const overlay=$('panelOverlay'),body=$('dialogBody');
    overlay.classList.add('social-mode');overlay.dataset.uiPanel='social-'+currentPanel;
    body.dataset.view='social-'+currentPanel;$('dialogTitle').textContent=MareSocialUI.tabs[currentPanel];
    socialUI.open(currentPanel);
  }
  let partyCollapsed=innerHeight<700,partyCompactStamp=null,partyPanelStamp=null,partyObservedPlan=null;
  let crewController=null,crewIdentity=null,crewIdentityPending=false,crewIdentityDue=0,crewIdentityRevision=0;
  let crewProfession=null,crewProfessionGroup=null,crewProfessionStatus='idle',crewProfessionRequest=0;
  let professionPanel=null,nextCrewView=null;
  function openSupplyStore(){
    nextCrewView='store';
    try{openPanel('crew');}finally{nextCrewView=null;}
  }
  function getProfessionPanel(){
    professionPanel||=MareProfessionPanel.create({client:ONLINE_GAME,openStore:openSupplyStore,
      read:()=>ONLINE_GAME.api(crewRoute()),
      command:async(action,payload)=>{const receipt=await ONLINE_GAME.command(action,payload);syncOnlineGame();return receipt;},
      confirm:showConfirmation,
      onData:({crew,profession})=>{
        crewProfession=profession;crewProfessionGroup=crew.group;crewProfessionStatus='ready';
        if(game)updateNotifications();
        if(currentPanel==='contracts'&&contractPeriod==='professional')renderProfessionalContracts($('dialogBody'));
      }
    });
    return professionPanel;
  }
  const crewAsset=(name,stage)=>'assets/ui/crew/'+name+'-'+stage+'.png';
  const crewArt=Object.fromEntries(['infirmary','galley','command','workshop','navigation','warehouse','bunks'].map(name=>[name,{1:crewAsset(name,1),2:crewAsset(name,2)}]));
  crewArt.hull=Object.fromEntries([[55,6],[39.4,2.5],[37,1],[35.7,7],[32.4,9]].map(([flagX,flagY],i)=>[i+1,{src:crewAsset('hull',i+1),flagX,flagY}]));
  function crewAvailable(){return ONLINE_GAME?.data?.online?.crewAvailable===true;}
  function crewRoute(){return '/v1/characters/'+encodeURIComponent(ONLINE_GAME.data.character.id)+'/crew';}
  function updateCrewIdentity(identity){
    if(JSON.stringify(crewIdentity)===JSON.stringify(identity))return;
    crewIdentity=identity;
    const mark=$('crewHudIdentity');
    mark.hidden=!identity;
    mark.innerHTML=identity?MareCrewUI.identity(identity,identity.name):'';
    if(currentPanel==='myprofile')renderPanel();
  }
  function observeCrewIdentity(){
    if(!ONLINE_GAME?.available||!crewAvailable()||crewIdentityPending||Date.now()<crewIdentityDue||document.hidden)return;
    crewIdentityPending=true;crewIdentityDue=Date.now()+20000;
    const revision=crewIdentityRevision;
    ONLINE_GAME.api(crewRoute()+'?view=identity').then(({identity})=>{if(revision===crewIdentityRevision)updateCrewIdentity(identity??null);}).catch(()=>{}).finally(()=>{crewIdentityPending=false;});
  }
  function renderCrewPanel(){
    const overlay=$('panelOverlay'),body=$('dialogBody');
    overlay.classList.add('crew-mode');overlay.dataset.uiPanel='crew';body.dataset.view='crew';$('dialogTitle').textContent='Tripulação';
    crewController||=MareCrewUI.create({body,headerBalance:$('crewContributionBalance'),art:crewArt,
      creation:crewCreation,premiumBalance:()=>kairosekiStatus()?.balance??null,openPremium:()=>openPanel('kairoseki'),
      canWrite:()=>!!ONLINE_GAME?.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending,
      drawPortrait:drawContactPortrait,
      classIcon:profileClassIcon,
      contact:(member,action)=>Promise.resolve(socialUI?.openContact(member,action)).then(ok=>{
        if(ok&&action==='party')toast('Convite para grupo enviado.','good');
      }),
      available:()=>!!ONLINE_GAME?.available&&crewAvailable(),
      selfId:()=>ONLINE_GAME?.data?.character?.id,
      read:(query,listing)=>{
        const params=new URLSearchParams();
        if(query)params.set('q',query);
        if(listing)params.set('view','listing');
        return ONLINE_GAME.api(crewRoute()+(params.size?'?'+params:''));
      },
      command:async(action,payload)=>{const result=await ONLINE_GAME.command(action,payload);syncOnlineGame();return result;},
      confirm:showConfirmation,
      onData:({crew,profession})=>{
        crewIdentityRevision++;
        const group=crew.group;
        updateCrewIdentity(group?{id:group.id,name:group.name,tag:group.tag,flag:group.flag}:null);
        crewProfession=profession;crewProfessionGroup=crew.group;crewProfessionStatus='ready';
        professionPanel?.update({crew,profession});
      },
      onError:error=>({
        stale_version:'Seu personagem foi atualizado. Revise os dados e tente novamente.',
        crew_unavailable:'Tripulações estão temporariamente indisponíveis.',
        crew_coin_ineligible:'A missão ainda não concede moedas a este personagem.',
        crew_coin_insufficient:'Saldo de Moedas de Contribuição insuficiente.',
        crew_shop_level_required:'Melhore o Armazém Comercial para o nível 3 para comprar este fragmento.',
        inventory_full:'Libere espaço na mochila para receber o fragmento.',
        crew_insufficient_gold:'Berry insuficiente para esta ação.',
        crew_vip_required:'Ative o VIP para criar uma tripulação.',
        kairoseki_insufficient:'Saldo de Kairoseki insuficiente.',
        kairoseki_unavailable:'Loja de Kairoseki indisponível.',
        crew_insufficient_treasury:'Tesouraria insuficiente para iniciar a obra.',
        crew_donation_limit:'Essa doação ultrapassa o limite diário.',
        crew_identity_taken:'Já existe uma tripulação com esse nome ou essa sigla.',
        crew_identity_unchanged:'Altere o nome ou a bandeira antes de confirmar. Nenhum Kairoseki foi cobrado.',
        crew_invalid_identity:'Use um nome de 3 a 32 caracteres e uma bandeira com pelo menos um pixel desenhado.',
        crew_identity_unavailable:'A edição da tripulação ainda não está disponível no servidor. Tente novamente após a atualização.',
        crew_captain_required:'Somente o capitão pode realizar esta alteração.',
        control_conflict:'Assuma o controle do personagem nesta aba para continuar.',
        control_required:'Assuma o controle do personagem nesta aba para continuar.',
        character_version_conflict:'Seu personagem foi atualizado. Revise os dados e tente novamente.',
        crew_level_required:'Nível insuficiente para entrar nesta tripulação.',
        crew_request_expired:'Este convite ou pedido expirou.',
        crew_entry_blocked:'O prazo para entrar em uma nova tripulação ainda não terminou.',
        crew_full:'Essa tripulação atingiu sua capacidade.'
      })[error.code]
    });
    crewController.open(nextCrewView);
  }
  const partyDestination={view:'members',kind:'hunt',huntId:'dawn',dungeonId:'alvida',region:'east-blue'};
  function partyContext(){return {selfId:ONLINE_GAME?.data?.character?.id,available:!!ONLINE_GAME?.available&&!!ONLINE_GAME?.data?.online.party,busy:!ONLINE_GAME?.controlled||ONLINE_GAME?.busy||!!ONLINE_GAME?.pending,islands:MareArchipelago.islands||[],dungeons:MareBossDungeons.catalog,selection:partyDestination};}
  function renderPartyPanel(){
    const plan=ONLINE_GAME?.data?.online.party?.group?.preparation;if(plan?.nonce!==partyObservedPlan){partyObservedPlan=plan?.nonce;if(plan){partyDestination.kind=plan.kind;partyDestination[plan.kind==='hunt'?'huntId':'dungeonId']=plan.destination;if(plan.kind==='hunt')partyDestination.region=MareArchipelago.get(plan.destination)?.region||'east-blue';}}
    const overlay=$('panelOverlay');overlay.classList.add('party-mode');overlay.dataset.uiPanel='party';$('dialogTitle').textContent='Grupo de Caçada';
    const draft={};for(const n of $('dialogBody').querySelectorAll('input:not([data-party-setting]),select:not([data-party-setting])'))if(n.id)draft[n.id]=n.value;
    const paneScroll=Object.fromEntries([...$('dialogBody').querySelectorAll('.party-pane,.party-members')].map(n=>[n.id||'party-members',n.scrollTop]));
    const gridScroll=$('dialogBody').querySelector('.party-destination-grid')?.scrollTop||0;
    $('dialogBody').innerHTML=MarePartyUI.render(ONLINE_GAME?.data?.online.party,partyContext());
    for(const [id,value] of Object.entries(draft)){const node=$(id);if(node&&(node.tagName!=='SELECT'||[...node.options].some(option=>option.value===value)))node.value=value;}
    for(const [id,top] of Object.entries(paneScroll)){const pane=id==='party-members'?$('dialogBody').querySelector('.party-members'):$(id);if(pane)pane.scrollTop=top;}
    MareUI.upgrade($('dialogBody'));globalThis.MareHudHelp?.refresh($('dialogBody'));const grid=$('dialogBody').querySelector('.party-destination-grid');if(grid)grid.scrollTop=gridScroll;drawPartyPortraits();
  }
  function drawPartyPortraits(){
    const members=ONLINE_GAME?.data?.online.party?.group?.members;if(!members?.length)return;
    for(const canvas of document.querySelectorAll('canvas[data-party-portrait]')){
      if(canvas.closest('[hidden],.hidden'))continue;
      const member=members.find(m=>m.id===canvas.dataset.partyPortrait);if(member)drawContactPortrait(canvas,member);
    }
  }
  function updatePartyUI(){
    const data=ONLINE_GAME?.available?ONLINE_GAME.data?.online.party:null,g=data?.group,node=$('partyCompact');if(!node)return;
    node.hidden=!g;
    const summary=g&&JSON.stringify({id:g.id,leader:g.leaderId,plan:g.preparation,targetPolicy:g.targetPolicy,lootMemberId:g.lootMemberId,members:g.members.map(m=>({id:m.id,name:m.name,crewIdentity:m.crewIdentity,level:m.level,power:m.power,maxHp:m.maxHp,classId:m.classId,factionId:m.factionId,connected:m.connected,ready:m.ready,role:m.role,autoFollow:m.autoFollow,inActivity:m.inActivity})),activity:g.activity});
    if(partyCompactStamp!==summary){partyCompactStamp=summary;node.innerHTML=MarePartyUI.compact(g,partyCollapsed);}
    if(g)for(const m of g.members){const row=node.querySelector('[data-party-member="'+m.id+'"]');if(row){row.querySelector('.party-life i').style.width=Math.max(0,Math.min(100,m.hp/m.maxHp*100))+'%';row.querySelector('[data-party-hp]').textContent=fmt(m.hp)+' / '+fmt(m.maxHp)+' HP';row.querySelector('.party-life').setAttribute('aria-valuenow',Math.max(0,Math.min(m.hp,m.maxHp)));}}
    const badge=$('socialMenuTrigger')?.querySelector('.party-invite-badge'),pending=data?.invites.filter(i=>i.target_id===ONLINE_GAME.data.character.id&&i.status==='pending').length||0;if(badge){badge.hidden=!pending;badge.textContent=pending;}
    const panelStamp=JSON.stringify([summary,data?.invites,ONLINE_GAME?.available,ONLINE_GAME?.busy,!!ONLINE_GAME?.pending,ONLINE_GAME?.controlled]);
    if(currentPanel==='party'&&partyPanelStamp!==panelStamp&&!document.activeElement?.matches('#dialogBody input,#dialogBody select')){partyPanelStamp=panelStamp;renderPartyPanel();}
    if(currentPanel==='party'&&g)for(const m of g.members){const row=$('dialogBody').querySelector('[data-party-member="'+m.id+'"]');if(row){row.querySelector('.party-life i').style.width=Math.max(0,Math.min(100,m.hp/m.maxHp*100))+'%';row.querySelector('[data-party-hp]').textContent=fmt(m.hp)+' / '+fmt(m.maxHp)+' HP';}}
    drawPartyPortraits();
  }
  async function handlePartyAction(b){
    if(!ONLINE_GAME?.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending)return;
    const action=b.dataset.partyAction;let payload={};
    if(b.dataset.partyRespond){await onlineItemCommand('party.respond',{inviteId:b.dataset.partyRespond,accept:b.dataset.accept==='true'});renderPartyPanel();return;}
    if(action==='invite')payload={name:$('partyInviteName').value.trim()};
    if(action==='kick'||action==='promote')payload={memberId:$('partyMemberSelection').value};
    if(action==='prepare'){const kind=partyDestination.kind;payload={kind,destination:kind==='hunt'?partyDestination.huntId:partyDestination.dungeonId};}
    if(action==='ready')payload={nonce:b.dataset.nonce,ready:b.dataset.ready==='true'};
    if(action==='start')payload={nonce:b.dataset.nonce};
    const send=async()=>{const ok=await onlineItemCommand('party.'+action,payload);if(ok&&['start','rejoin'].includes(action))closePanel();else if(currentPanel==='party')renderPartyPanel();return ok;};
    if(action==='leave'||action==='kick')showConfirmation(action==='leave'?'Sair do grupo?':'Remover membro?','A participação na atividade será encerrada e o personagem retornará ao porto. Recompensas pessoais pendentes serão preservadas.',send,action==='leave'?'SAIR':'REMOVER',true,null,'party-confirm-'+action);else await send();
  }
  async function handlePartySetting(control){
    const intent=MarePartyUI.changeIntent(control);if(!intent)return;
    if(!ONLINE_GAME?.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending){if(currentPanel==='party')renderPartyPanel();return;}
    const focusId=control.id;
    for(const node of $('dialogBody').querySelectorAll('[data-party-setting]'))node.disabled=true;
    const ok=await onlineItemCommand(intent.action,intent.payload);
    if(currentPanel==='party'){renderPartyPanel();const status=$('dialogBody').querySelector('.party-management-note');if(status)status.textContent=ok?'Alteração salva.':'Não foi possível alterar. Tente novamente.';$(focusId)?.focus({preventScroll:true});}
  }
  const lobby96=MarePlayerVisual.create({search:location.search,onChange:()=>{if(game){renderPortrait();const inventoryPreview=$('inventorySprite');if(currentPanel==='inventory'&&inventoryPreview)drawInventoryAvatar(inventoryPreview,{force:true});if(currentPanel==='character'&&characterTab==='appearance')renderPanel();}}});
  let paperDollDebug=DEV_ACTIVE&&new URLSearchParams(location.search).get('paperDollDebug')==='1';
  const STORAGE_KEY=MareDev.key(location.search);
  const saveWriter=ONLINE_GAME?{ready:true,owner:true,exclusive:false}:MareSaveWriter.create(STORAGE_KEY);
  window.addEventListener('mare-save-readonly',()=>{let n=document.getElementById('saveReadonlyBanner');if(!n){n=document.createElement('div');n.id='saveReadonlyBanner';n.className='save-readonly-banner';n.setAttribute('role','status');n.textContent='Este save está aberto em outra aba. Feche a outra aba e recarregue para jogar aqui.';document.body.appendChild(n);}});
  for(const type of ['click','change','keydown'])document.addEventListener(type,event=>{if(saveWriter.ready&&!saveWriter.owner&&event.target!==document.getElementById('saveReadonlyBanner')){if(type==='keydown'&&['F5','F12'].includes(event.key))return;event.preventDefault();event.stopImmediatePropagation();}},true);
  window.addEventListener('storage',event=>{if(!ONLINE_GAME&&event.key===STORAGE_KEY&&!saveWriter.owner&&game){try{const saved=JSON.parse(event.newValue);if(saved?.characterId===game.characterId){game=MareBossDungeons.migrate(saved);updateUI();if(currentPanel)renderPanel();}}catch{}}});
  let suppressSave=false,devMessage='';
  if(!ONLINE_GAME)MareDev.boot(localStorage,location.search);
  const VERSION = '1.3.0';
  const $ = (id) => document.getElementById(id);
  const canvas = $('worldCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  const portrait = $('portrait').getContext('2d');
  portrait.imageSmoothingEnabled = false;
  let W = canvas.width, H = canvas.height, viewportMapId=null,phoneMenuInset=0;
  const {Camera, Navigation} = MareWorld;
  const ambientWeather=MareAmbientWeather.create(),ambientMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const livingWorld=globalThis.MareWorldDetailLoader.createScene();
  const ambientReduced=()=>reducedFX||ambientMotion?.matches||document.documentElement.dataset.mareMotion==='reduced';
  const worldMaps={...MareWorld.maps,...(MarePixelWorldMaps?.conchas?{conchas:MarePixelWorldMaps.conchas.map}:{})};
  if(globalThis.MareDressrosaColosseumLayout)worldMaps['dressrosa-colosseum']=MareDressrosaColosseumLayout.toNavigationMap();
  const camera = new Camera();
  const worldZoom=MareHudTelemetry.createZoom(()=>resizeViewport());
  const navigators=Object.create(null);
  function navigationFor(id){
    if(!navigators[id]){const map=worldMaps[id],nav=new Navigation(map,map.navigationCell||24,id==='dressrosa-colosseum'?MareDressrosaColosseumLayout.actorRadius:10,{defer:true});MareDoru.guardNavigation(nav,()=>world?.time||0);navigators[id]=nav;}
    return navigators[id];
  }
  let travelPath = [], pursuit = new WeakMap(), conchasRouteReplans = 0;
  const keys = new Set(), rejectedTargets = new Map();
  const mapKey=()=>ONLINE_GAME?.data?.online.world?.mapId||(scene==='lobby'?'lobby':scene==='battlefield'?'good-valley':dungeonRun?'quest-dungeons':impelRun?'impel-down':MareLateArchipelago.has(game?.area)?game.area:MareEniesLobby.has(game?.area)?game.area:MareSkypiea.has(game?.area)?game.area:MareAlubarna.worlds[game?.area]?game.area:game?.area==='alabasta'&&worldMaps.alabasta?'alabasta':game?.area==='rare'&&worldMaps.rare?'rare':game?.area==='syrup'&&worldMaps.syrup?'syrup':game?.area==='baratie'&&worldMaps.baratie?'baratie':game?.area==='arlong'&&worldMaps.arlong?'arlong':game?.area==='swamp'&&worldMaps.conchas?'conchas':game?.area==='orange'&&worldMaps.orange?'orange':game?.area==='loguetown'&&worldMaps.loguetown?'loguetown':game?.area==='beach'&&worldMaps.dawn?'dawn':game?.area==='beach'&&worldMaps.embers?'embers':'hunt');
  const activeMap = () => worldMaps[mapKey()];
  const playOrangeSfx=cue=>{if(!ONLINE_GAME&&scene==='hunt')globalThis.MareAudio?.playOrange(mapKey(),cue);};
  const orangeBasicSfx=()=>MareCharacters.roles[game.classId].magic&&!game.zoanTransformed?'magia-fogo':'espada-corte';
  const navigator = () => navigationFor(mapKey());
  // Combat rays ignore floor/water and low scenery; movement retains feet collisions.
  function combatLine(a,b){return navigator().projectileClear(a,b);}
  let inventoryPaintAfter=0,inventoryYieldFrame=false,inventoryHudAfter=0;
  function resizeViewport(){
    inventoryPaintAfter=0;inventoryYieldFrame=false;inventoryHudAfter=0;
    const rect=canvas.getBoundingClientRect(), fittedZoom=game?camera.fitZoom(activeMap(),rect.width,rect.height,worldZoom.value,world.hero):worldZoom.value;
    const zoom=Math.min(fittedZoom,MareHudTelemetry.maxZoom);
    W=Math.max(1,Math.round(rect.width/zoom));H=Math.max(1,Math.round(rect.height/zoom));
    // Assigning even the same canvas dimension clears its backing store. HUD
    // ResizeObserver notifications must not erase the frame just presented.
    if(canvas.width!==W)canvas.width=W;
    if(canvas.height!==H)canvas.height=H;
    ctx.imageSmoothingEnabled=false;
    camera.width=W;camera.height=H;viewportMapId=game?mapKey():null;
    phoneMenuInset=rect.width<=640&&rect.height>rect.width?Math.max(0,$('mainMenu').getBoundingClientRect().bottom-rect.top+4)/zoom:0;
    if(game)camera.update(nameplateCameraFocus(),activeMap(),0,true,world.hero);
  }
  const viewportObserver=new ResizeObserver(resizeViewport);
  viewportObserver.observe(canvas);viewportObserver.observe($('mainMenu'));
  function nameplateCameraFocus(){
    const focus=combatFocus();
    // Reserve the title/name/level stack below the stacked portrait menu.
    // Only the camera framing moves; actor positions and zoom stay unchanged.
    const offset=phoneMenuInset?Math.max(0,phoneMenuInset+combatVisualHeight(world.hero)+60-H/2):0;
    return offset?{x:focus.x,y:focus.y-offset}:focus;
  }
  function previewOnlineWalk(point,stop=false){
    const presentation=onlineWorldFrame?.presentation;
    if(!presentation?.predict||onlineWorldFrame.special||!ONLINE_GAME.controlled||!ONLINE_GAME.available||actionLocked()||game.hp<=0||session.respawn>0)return null;
    const id=presentation.predict(point,performance.now(),{speed:getDerived().moveSpeed,stop});
    return id===null?null:{presentation,id};
  }
  function deferOnlineWalk(){
    return onlineMoveWorking==='world.move'||onlineMoveWorking==='world.stop'||
      (!onlineMoveWorking&&(ONLINE_GAME.busy||ONLINE_GAME.pending?!!queuedOnlineWalk:performance.now()<onlineMoveSendAt));
  }
  function isArchipelagoHunt(){
    const battle=ONLINE_GAME?.data?.online.battle;
    return scene==='hunt'&&!impelRun&&!dungeonRun&&!!MareHunt.get(game?.area)&&!battle?.weeklyBossInstanceId&&!battle?.godValleyInstanceId&&!battle?.chroniclesInstanceId&&!battle?.duelInstanceId&&!battle?.crewExpeditionInstanceId;
  }
  function walkTo(point,action=null,preview=null){
    if(autoPlay&&isArchipelagoHunt()){
      if(action?.kind==='return'){returnLobby();return true;}
      toast('Desative a caçada automática para caminhar.');return false;
    }
    if(ONLINE_GAME?.data?.online.world){
      if(!ONLINE_GAME.controlled||!ONLINE_GAME.available)return false;
      if(onlinePvpMovementContext()){
        onlineMoveKeys='';onlineNextMove=0;lobbyAction=action;lobbyDestination=point;
        void onlineWorldCommand('world.move',{x:point.x,y:point.y});return true;
      }
      if(deferOnlineWalk()){
        const {character,online}=ONLINE_GAME.data;
        queuedOnlineWalk={point,action,characterId:character.id,mapId:online.world.mapId,preview:preview||previewOnlineWalk(point)};
        lobbyAction=null;
        return true;
      }
      if(onlineMoveWorking||ONLINE_GAME.busy||ONLINE_GAME.pending)return false;
      lobbyAction=action;lobbyDestination=point;void onlineWorldCommand('world.move',{x:point.x,y:point.y},false,preview||previewOnlineWalk(point));return true;
    }
    const path=navigator().path(world.hero,point);
    if(!path.length){toast('Nao ha caminho livre ate esse ponto.');return false;}
    travelPath=path;lobbyDestination={...path[path.length-1]};lobbyAction=action;conchasRouteReplans=0;
    if(scene==='hunt'){autoPlay=false;world.target=null;updateUI();}
    return true;
  }
  // Keyboard intent has no click destination or NPC arrival action. It only
  // shares the bounded transport/acknowledgement queue with pointer movement.
  function moveOnlineKeyboard(dx,dy,preview=null){
    if(!ONLINE_GAME.controlled||!ONLINE_GAME.available)return false;
    const now=performance.now(),actor=onlineWorldFrame.presentation.sample(now),target={x:actor.x,y:actor.y};
    const length=Math.hypot(dx,dy);if(!length)return stopOnlineWalk(preview);
    const nav=navigator(),distance=getDerived().moveSpeed*2.5,point=n=>({x:actor.x+dx/length*n,y:actor.y+dy/length*n});
    let reach=distance;
    // A keyboard direction is a clear corridor, not a far click destination.
    // Sliding a 2.5s target around a corner invokes A* and may turn before contact.
    if(!nav.clear(actor,point(reach))){let blocked=reach;reach=0;while(blocked-reach>.5){const middle=(reach+blocked)/2;if(nav.clear(actor,point(middle)))reach=middle;else blocked=middle;}}
    Object.assign(target,point(reach));
    if(Math.hypot(target.x-actor.x,target.y-actor.y)<=1)return stopOnlineWalk();
    lobbyAction=null;lobbyDestination=null;
    if(deferOnlineWalk()){
      const {character,online}=ONLINE_GAME.data;
      queuedOnlineWalk={keyboard:{dx,dy},point:target,characterId:character.id,mapId:online.world.mapId,preview:preview||previewOnlineWalk(target)};
      return true;
    }
    if(onlineMoveWorking||ONLINE_GAME.busy||ONLINE_GAME.pending)return false;
    void onlineWorldCommand('world.move',target,false,preview||previewOnlineWalk(target));return true;
  }
  function stopOnlineWalk(preview=null){
    if(!ONLINE_GAME.controlled||!ONLINE_GAME.available)return false;
    if(deferOnlineWalk()){
      const {character,online}=ONLINE_GAME.data;
      queuedOnlineWalk={stop:true,characterId:character.id,mapId:online.world.mapId,preview:preview||previewOnlineWalk(null,true)};
    }else{
      if(onlineMoveWorking||ONLINE_GAME.busy||ONLINE_GAME.pending)return false;
      void onlineWorldCommand('world.stop',{},false,preview||previewOnlineWalk(null,true));
    }
    lobbyAction=null;lobbyDestination=null;return true;
  }
  function flushOnlineWalk(){
    if(!queuedOnlineWalk||onlineMoveWorking||ONLINE_GAME.busy||ONLINE_GAME.pending)return;
    const walk=queuedOnlineWalk,current=ONLINE_GAME.data;
    if(!ONLINE_GAME.controlled||!ONLINE_GAME.available||game?.hp<=0||session.respawn>0||actionLocked()||current?.character?.id!==walk.characterId||current.online.world?.mapId!==walk.mapId||!walk.stop&&currentPanel){
      queuedOnlineWalk=null;walk.preview?.presentation.cancel(performance.now());return;
    }
    if(performance.now()<onlineMoveSendAt)return;
    queuedOnlineWalk=null;
    if(walk.stop)stopOnlineWalk(walk.preview);
    else if(walk.keyboard)moveOnlineKeyboard(walk.keyboard.dx,walk.keyboard.dy,walk.preview);
    else walkTo(walk.point,walk.action,walk.preview);
  }
  function navigateEntity(entity,goal,speed,dt,range=0){
    if(entity===world.hero&&actionLocked())return true;
    const nav=navigator(),dist=Math.hypot(goal.x-entity.x,goal.y-entity.y);
    if(dist<=range&&nav.projectileClear(entity,goal))return true;
    let route=pursuit.get(entity);
    if(!route||world.time>=route.until||Math.hypot(route.goal.x-goal.x,route.goal.y-goal.y)>40){
      route={goal:{x:goal.x,y:goal.y},path:nav.path(entity,goal),until:world.time+1};pursuit.set(entity,route);
    }
    if(!route.path.length)return false;
    if(entity===world.hero&&betaEquipped())MareRankB.followGlide(entity,route.path,speed,Math.min(dt,Math.max(1,dist-range)/speed),nav);else nav.follow(entity,route.path,speed,Math.min(dt,Math.max(1,dist-range)/speed));return true;
  }
  function moveManually(dt){
    if(autoPlay&&isArchipelagoHunt())return false;
    if(hoyaActive())return false;
    if(ryuSkillActive()||wolfSkillActive()||bisonSkillActive())return true;
    if(world.hero.talentControl?.remaining>0||nekoSkillActive()||ushiSkillActive())return false;
    if(currentPanel||!$('startOverlay').classList.contains('hidden'))return false;
    if(actionLocked())return false;
    const dx=Number(keys.has('arrowright'))-Number(keys.has('arrowleft'));
    const dy=Number(keys.has('arrowdown'))-Number(keys.has('arrowup'));
    if(dx||dy){
      travelPath=[];lobbyDestination=null;lobbyAction=null;const length=Math.hypot(dx,dy),hero=world.hero;
      const speed=getDerived().moveSpeed;if(betaEquipped())MareRankB.glide(hero,{x:hero.x+dx/length*speed*dt,y:hero.y+dy/length*speed*dt},speed,dt,navigator());else navigator().move(hero,dx/length*speed*dt,dy/length*speed*dt);hero.walking=.2;
      hero.facing=dx<0?-1:dx>0?1:hero.facing;
      hero.direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front');return true;
    }
    if(travelPath.length){
      if(betaEquipped())MareRankB.followGlide(world.hero,travelPath,getDerived().moveSpeed,dt,navigator());else navigator().follow(world.hero,travelPath,getDerived().moveSpeed,dt);
      // Conchas has tight PixelLab collision margins: a partially blocked segment
      // can cancel the current route even though a different A* path exists.
      // Replan from the actual feet position without bypassing solid scenery.
      if(!travelPath.length&&activeMap().id==='conchas'&&lobbyDestination&&
        Math.hypot(world.hero.x-lobbyDestination.x,world.hero.y-lobbyDestination.y)>8&&conchasRouteReplans<3){
        conchasRouteReplans++;
        const recovery=navigator().path(world.hero,lobbyDestination);
        if(recovery.length){travelPath=recovery;return true;}
      }
      if(!travelPath.length){
        const action=lobbyAction,destination=lobbyDestination;lobbyAction=null;lobbyDestination=null;
        if(action&&destination&&Math.hypot(world.hero.x-destination.x,world.hero.y-destination.y)<5&&Math.hypot(world.hero.x-action.x,world.hero.y-action.y)<80)activateNPC(action);
      }
      return true;
    }
    return false;
  }
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const rand = (min, max) => min + Math.random() * (max - min);
  const fmt = (()=>{const formatter=new Intl.NumberFormat('pt-BR');return v=>formatter.format(Math.floor(v));})();
  const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (v) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[v]));
  const {classes,factions}=MareCharacterCatalog.create({characters:MareCharacters});
  // Somente artes fornecidas pelo usuário: quatro visualizações de facção.
  function drawMissingSprite(c,x,y){
    c.save();c.imageSmoothingEnabled=false;c.strokeStyle='#f07b7b';c.lineWidth=2;
    c.strokeRect(Math.round(x-7),Math.round(y-18),14,14);
    c.beginPath();c.moveTo(Math.round(x),Math.round(y-15));c.lineTo(Math.round(x),Math.round(y-10));c.stroke();
    c.fillStyle='#f07b7b';c.fillRect(Math.round(x-1),Math.round(y-7),2,2);c.restore();
  }
  function configureFactionVisual(){
    const f=factions[game?.factionId]||factions.pirate;
    const style=document.documentElement.style;
    if(style.getPropertyValue('--faction-accent')!==f.color)style.setProperty('--faction-accent',f.color);
    MareUI.setFactionLabel($('heroFaction'),game?.factionId||'pirate');
    MareUI.setFactionLabel($('factionChip'),game?.factionId||'pirate');
  }

  const zones = {
    ...Object.fromEntries(MareLateArchipelago.specs.map(s=>[s.id,{name:s.name,sub:({"thriller-bark":"Thriller Bark",sabaody:"Sabaody",marineford:"Marineford"})[s.region],min:s.min,label:'RECOMENDADO · NV. '+s.min+'–'+s.max,tint:'blue',mobs:[s.type]}])),
    ...Object.fromEntries(MareEniesLobby.specs.map(s=>[s.id,{name:s.name,sub:'Enies Lobby',min:s.min,label:'RECOMENDADO · NV. '+s.min+'–'+s.max,tint:'blue',mobs:[s.type]}])),
    ...Object.fromEntries(MareSkypiea.specs.map(s=>[s.id,{name:s.name,sub:'Skypiea',min:s.min,label:'RECOMENDADO · NV. '+s.min+'–'+s.max,tint:'blue',mobs:[s.type]}])),
    ...Object.fromEntries(MareAlubarna.specs.map(s=>[s.id,{name:s.name,sub:'Cidade de Alubarna',min:s.min,label:'RECOMENDADO · NV. '+s.min+'–'+s.max,tint:'orange',mobs:[s.type]}])),
    alabasta:{name:MareArchipelago.byArea('alabasta').name,sub:'Oásis e Santuários',min:40,label:'RECOMENDADO · NV. 40–50',tint:'orange',mobs:['bananawani']},
    beach: { name:MareArchipelago.byArea('beach').name, sub:'Costa dos Navegantes', min:1, label:'RECOMENDADO · NV. 1–5', tint:'beach', mobs:['cesar'] },
    orange:{name:MareArchipelago.byArea('orange').name,sub:'Porto das Laranjeiras',min:11,label:'RECOMENDADO · NV. 11–15',tint:'orange',mobs:['mr3','cabaji']},
    swamp: { name:MareArchipelago.byArea('swamp').name, sub:'Cidade das Conchas', min:MareArchipelago.byArea('swamp').minLevel, label:'RECOMENDADO · NV. '+MareArchipelago.byArea('swamp').recommended.join('–'), tint:'swamp', mobs:['helmeppo'] },
    rare: { name:MareArchipelago.byArea('rare').name, sub:'Bosque dos Cocox', min:16, label:'RECOMENDADO · NV. 16–20', tint:'swamp', mobs:['cocox'] },
    syrup:{name:MareArchipelago.byArea('syrup').name,sub:'Bosque da Vila',min:21,label:'RECOMENDADO · NV. 21–25',tint:'swamp',mobs:['sham','buchi']},
    baratie:{name:MareArchipelago.byArea('baratie').name,sub:'Salão do Baratie',min:26,label:'RECOMENDADO · NV. 26–30',tint:'beach',mobs:['pearl','gin']},
    arlong:{name:MareArchipelago.byArea('arlong').name,sub:'Alas do Parque Arlong',min:31,label:'RECOMENDADO · NV. 31–35',tint:'beach',mobs:['kuroobi','chew']},
    loguetown:{name:MareArchipelago.byArea('loguetown').name,sub:'Ruas de Loguetown',min:36,label:'RECOMENDADO · NV. 36–40',tint:'orange',mobs:['marinheiro']}
  };
  const monsterTypes=MareMonsterGameCatalog.create({monsters:MareMonsterCatalog,city:MareAlubarna,dungeons:MareBossDungeons});
  const {potions,potionRules,potionCooldownMs,potionRecovery,potionControls,automaticPotion}=MareItemCatalog;
  const catalog=MareItemCatalog.create({forge:MareForge,prison:MarePrison,haki:MareHaki,akuma:MareAkuma,hakiProgression:MareHakiProgression});
  const itemDefs=catalog.items,slotNames=catalog.slotNames,inventorySlotsLeft=catalog.inventorySlotsLeft,inventorySlotsRight=catalog.inventorySlotsRight,BAG_CAPACITY=catalog.capacity,healerWeaponIndex=catalog.healerWeaponIndex;
  const rarityNames = Object.fromEntries(Object.entries(MareForge.rarity).map(([id,r])=>[id,r.name]));
  const inventoryUI={query:'',category:'all',sort:'recent',rarity:'all',page:0,tab:'equipment',mobileSection:'equipment'};
  const visualInventoryUI={selection:null};
  let inventoryGridObserver=null,inventoryGridFrame=0;
  let inventoryForgeReturn=null;
  let warehouseTransferBusy=false;
  const questDefs = MareContracts.quests;

  let game = null, session = null, world = { mobs:[],fx:[],projectiles:[],decor:[],time:0,hero:{x:612,y:286,facing:1,attackAnim:0,walking:0}, target:null,spawnClock:0,bossCooldown:0,nextID:1 };
  let selectedClass = 'sword', selectedFaction = 'pirate', currentPanel = null, selectedItem = null, forgeSlot = 'weapon', lastTime = 0, renderUIClock = 0, saveClock = 0, tickClock = 0;
  let hakiSelected='coating',hakiInvesting=false;
  let autoPlay = true, archipelagoAutoPlay = true, autoSkills = true, reducedFX = false;
  let attributeDraft=MareCharacters.empty(),attributeQuantity=1,allocationMessage="";
  let hierarchyBackend=false,hierarchyMessage='',hierarchyView=null,hierarchyRequest=0,hierarchyRankingAbort=null,hierarchyRankingNextAt=0,hierarchyPromoting=false,hierarchyMutation=0,hierarchySyncing=false,hierarchySyncSeq=0;
  let dollLookMessage='',creationLookDraft=MareCharacterAppearance.legacyLook(null),creationAppearanceDraft=MareCharacterAppearance.read(null),appearanceDraft=null,creationDirection='south',profileDirection='south',creationStep=1;
  let contractPeriod='daily';
  const compendiumUI=MareCompendium.createState();
  let characterTab=null,talentDraft=null,selectedTalent=null,talentMessage='',talentDraftSeq=0,talentDraftKey=null,achievementCategory='all';
  let achievementClaimPending=false;
  let talentSelection=null,talentCommitPending=false;
  const fruitEffectImages=new Map();
  function fruitEffectImage(path){
    if(!path)return null;
    if(globalThis.MareFruitArtCache)return MareFruitArtCache.image(path);
    if(!fruitEffectImages.has(path)){
      const image=new Image();image.src=path;fruitEffectImages.set(path,image);
    }
    return fruitEffectImages.get(path);
  }
  const fruitAuraImage=fruit=>fruit?.vfx_sprite_sheet?fruitEffectImage(MareParameciaReworks.auraSource(fruit)):null;
  let current_fruit_vfx=null,akumaBackend=false,akumaInitPending=null,combatVfxBackend=false,akumaCorpseQueue=Promise.resolve();
  async function akumaRequest(route,payload){
    if(!akumaBackend)return null;
    if(route==='cast')payload={...payload,rank_c_context:{...payload.rank_c_context,silenced:MareRankS.silenced(world.hero,world.time)}};
    const response=await fetch('/api/akuma/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({player_id:game.akumaPlayerId,...payload})});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Falha na habilidade');return result;
  }
  function initAkumaBackend(){
    if(akumaInitPending)return akumaInitPending;
    const pending=initAkumaBackendNow();akumaInitPending=pending;
    const complete=()=>{if(akumaInitPending===pending)akumaInitPending=null;};pending.then(complete,complete);return pending;
  }
  async function initAkumaBackendNow(){
    if(STATIC_DEMO||!game)return;
    try{const response=await fetch('/api/akuma/catalog',{cache:'no-store'});if(!response.ok)return;backendFruitCatalog=await response.json();akumaBackend=true;game.akumaPlayerId ||= crypto.randomUUID();
      const serverState=await akumaRequest('player',{});try{const vfxResponse=await fetch('/api/akuma/vfx-catalog',{cache:'no-store'});combatVfxBackend=vfxResponse.ok&&(await vfxResponse.json()).version===1;}catch{combatVfxBackend=false;}game.fruitCooldowns ||= {};for(const [id,readyAt] of Object.entries(serverState.cooldowns||{}))game.fruitCooldowns[id]=Math.max(game.fruitCooldowns[id]||0,readyAt*1000);session.fruitInvulnerable=Math.max(0,serverState.invulnerable_until-Date.now()/1000);game.zoanAltitudeUntil=Math.max(game.zoanAltitudeUntil||0,(serverState.high_altitude_until||0)*1000);for(const id of MareAkuma.registered(game))await akumaRequest('register',{fruit_id:id});
      const equipped=MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs);if(equipped){await akumaRequest('equip',{fruit_id:equipped.id});if(MareAkuma.isZoan(equipped)&&(game.zoanTransformed||[MareUshi.rules.id,MareWolf.rules.id,MareRyu.rules.id].includes(equipped.id)))await akumaRequest('transform',{enabled:!!game.zoanTransformed});if([MareUshi.rules.id,MareWolf.rules.id,MareRankC.rules.horu.id,MareRankC.rules.mato.id,...Object.values(MareRankCExpansion.rules).map(r=>r.id),...Object.values(MareRankB.rules).map(r=>r.id),...Object.values(MareRankA.rules).map(r=>r.id),MareHoya.rules.id,MareJiki.rules.id,MareRyu.rules.id].includes(equipped.id))await akumaRequest('end-protection',{});}saveGame();
    }catch(error){akumaBackend=false;console.warn('API Akuma indisponível:',error);}
  }
  function warmCombatImpactArt(peers=sharedLobbyFrame?.players||[]){
    const fruit=MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs);
    const data=MareCombatVfx.data;
    const kinds=new Set(['heal','stun','bind','armorDown','armorUp','buff']);
    const forms=new Set();
    for(const fighter of [{classId:game?.classId,fruitId:fruit?.id,haki:session?.haki,direction:world.hero.direction},...peers]){
      const form=MareSpriteCombatV2.fruits[fighter.fruitId];
      if(form)forms.add(form);
      if(fighter.fruitId&&MareRankA.has(fighter.fruitId))void MareRankA.preload(fighter.fruitId);
      if(fighter.fruitId)void globalThis.MarePeerFruitArt?.preload(fighter.fruitId);
      const kind=data.classHits[fighter.classId];
      kinds.add(kind);kinds.add(data.beamEffects?.[kind]);
      for(const skill of data.classSkills[fighter.classId]||[]){kinds.add(skill);if(skill!=='mareRestauradora')void globalThis.MareSkillRemake?.preloadFallback('class:'+skill,()=>preloadLegacyClassSkill(skill));}
      if(fighter.classId==='healer')void globalThis.MareSkillRemake?.preloadFallback(MareCombatVfx.tideBindings(fighter.direction||fighter.hero?.direction),preloadLegacyTide);
      if(fighter.fruitId&&MareAkuma.isZoan(MareAkuma.byId(fighter.fruitId)))void MareZoanTransition.preload(fighter.fruitId);
      if(fighter.haki?.active)void MareHakiArt.preload?.(fighter.haki.active,fighter.direction||fighter.hero?.direction);
      if(fighter.fruitId)for(const skill of MareAkuma.activeSkills(fighter.fruitId)){
        kinds.add(MareCombatVfx.classify({fruitId:fighter.fruitId,skillKey:skill.key,name:skill.name}));
      }
    }
    for(const form of forms)MareSpriteCombatV2.preload(form);
    MareCombatVfx.preload(kinds,world.hero.direction);
  }
  function syncFruitVfx(){
    warmCombatImpactArt();
    const fruit=MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs);
    if(fruit&&['akuma_tori_albatroz','akuma_tori_phoenix','akuma_uma_uma','akuma_inu_dachshund'].includes(fruit.id))MareSpriteCombatV2.preload(MareSpriteCombatV2.fruits[fruit.id]);
    if(fruit?.id==='akuma_neko_leopard')MareNeko.preload();
    if(fruit?.id===MareUshi.rules.id)MareUshi.preload();
    if(fruit?.id===MareDoru.rules.id)MareDoru.preload();
    if(fruit?.id===MareRyu.rules.id)MareRyu.preload();
    if(fruit?.id===MareWolf.rules.id)MareWolf.preload();else clearWolfState();clearRyuState();
    if(session?.rankCFruitId&&session.rankCFruitId!==fruit?.id)clearRankC();
    if([MareRankC.rules.horu.id,MareRankC.rules.mato.id].includes(fruit?.id)){MareRankC.preload();session.rankCFruitId=fruit.id;}else if(session)session.rankCFruitId=null;
    if(fruit?.id!==MareUshi.rules.id)clearUshiState();
    if(fruit?.id!=='akuma_supa_supa'&&session)session.supaShieldUntil=0;
    if(session?.expansionFruitId&&session.expansionFruitId!==fruit?.id)clearExpansion();
    if(MareRankCExpansion.has(fruit?.id)){MareRankCExpansion.preload();session.expansionFruitId=fruit.id;}
    if(session?.rankBFruitId&&session.rankBFruitId!==fruit?.id)clearRankB();
    if(MareRankB.has(fruit?.id)){MareRankB.preload();session.rankBFruitId=fruit.id;}
    if(session?.rankAFruitId&&session.rankAFruitId!==fruit?.id)clearRankA();
    if(MareRankA.has(fruit?.id)){MareRankA.preload(fruit.id);session.rankAFruitId=fruit.id;}
    if(fruit?.id===MareHoya.rules.id)MareHoya.preload();else clearHoya();
    if(fruit?.id===MareJiki.rules.id)MareJiki.preload();else clearJiki();
    syncZoanTransition();
    current_fruit_vfx=fruit?.passive_aura_sheet||fruit?.vfx_sprite_sheet||null;
    fruitAuraImage(fruit);
    if(fruit?.id&&['akuma_kuku_kuku','akuma_beri_beri'].includes(fruit.id))void globalThis.MareSkillRemake?.preloadFallback('fruit:'+fruit.id,()=>fruitEffectImage(fruit.skill_sprite_sheet));
    if(fruit?.id==='akuma_supa_supa')void MareSupaArt.preload();
  }
  const vfx_aura={draw(c,x,y,time,scale=1,fruitOverride=undefined,layer='back',transformed=!!game?.zoanTransformed){
    const fruit=fruitOverride===undefined?MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs):fruitOverride;if(!fruit||(MareAkuma.isZoan(fruit)&&fruit.id!==MareRankS.rules.phoenix.id)||['akuma_supa_supa','akuma_kuku_kuku','akuma_beri_beri'].includes(fruit.id))return;
    if(MareRankS.has(fruit.id)){const auraScale=fruit.id===MareRankS.rules.phoenix.id&&!transformed?scale*.7:scale;return MareRankS.drawAura(c,fruit.id,x,y,time,auraScale,layer);}
    if(layer==='front'||MareRankB.has(fruit.id)||fruit.id===MareHoya.rules.id)return;
    const auraImage=fruitAuraImage(fruit);
    c.save();c.imageSmoothingEnabled=false;c.globalAlpha*=.85;
    if(auraImage?.complete&&auraImage.naturalWidth>=48&&auraImage.naturalHeight>=48){
      const frames=Math.max(1,Math.floor(auraImage.naturalWidth/48)),frame=Math.floor(time*10)%frames;
      c.drawImage(auraImage,frame*48,0,48,48,Math.round(x-24*scale),Math.round(y-48*scale),Math.round(48*scale),Math.round(48*scale));
    }
    c.restore();
  }};
  function clearSupaProtection(){if(!session?.supaShieldUntil)return;session.supaShieldUntil=0;if(akumaBackend)void akumaRequest('end-protection',{}).catch(error=>console.warn('Proteção não sincronizada:',error));}
  function supaShieldActive(){return game?.hp>0&&session?.respawn<=0&&MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs)?.id==='akuma_supa_supa'&&Date.now()<(session.supaShieldUntil||0);}
  const FRUIT_VFX_FPS=12;
  function drawFruitFrame(c,x,y,fruitId,frame,scale=1,presentation=null){
    const fruit=MareAkuma.byId(fruitId),frames=fruit?.skill_frames||1,durationMs=frames/(fruit?.skill_fps||12)*1000,sizeNew=(fruit?.skill_render_size||fruit?.skill_frame_size||48)*scale,binding='fruit:'+fruitId;
    const elapsedMs=presentation?.elapsedMs??durationMs,mode=presentation?'once':'hold';
    if(globalThis.MareSkillRemake?.draw(c,binding,{x,y,elapsedMs,durationMs,mode,width:sizeNew,height:sizeNew}))return true;
    if(globalThis.MareSkillRemake?.shouldFallback(binding)===false)return fruitId!=='akuma_beri_beri';
    const image=fruitEffectImage(fruit?.skill_sprite_sheet),columns=fruit?.skill_columns||1;
    // Optional per-skill layout; existing 48px sheets retain their exact layout.
    const cell=fruit?.skill_frame_size||48,size=fruit?.skill_render_size||cell;
    const anchorX=fruit?.skill_anchor_x??.5,anchorY=fruit?.skill_anchor_y??1;
    if(!image?.complete||image.naturalWidth<columns*cell||image.naturalHeight<Math.ceil(frames/columns)*cell)return false;
    const index=Math.max(0,Math.min(frames-1,frame));
    c.save();c.imageSmoothingEnabled=false;
    c.drawImage(image,(index%columns)*cell,Math.floor(index/columns)*cell,cell,cell,Math.round(x-size*anchorX*scale),Math.round(y-size*anchorY*scale),Math.round(size*scale),Math.round(size*scale));
    c.restore();return true;
  }
  function drawFruitBurst(c,x,y,fruitId,elapsed,scale=1){
    const fps=MareAkuma.byId(fruitId)?.skill_fps||FRUIT_VFX_FPS;
    return drawFruitFrame(c,x,y,fruitId,Math.floor(Math.max(0,elapsed)*fps),scale,{elapsedMs:Math.max(0,elapsed)*1000});
  }
  function captureBeriSprite(){
    const canvas=document.createElement('canvas');canvas.width=48;canvas.height=48;
    const c=canvas.getContext('2d',{willReadFrequently:true});c.imageSmoothingEnabled=false;
    if(!drawPlayerSprite(c,24,48))return null;
    const source=c.getImageData(0,0,48,48).data;
    const regions=[[11,6],[25,6],[8,18],[27,18],[11,31],[25,31]];
    return regions.map(([sx,sy],part)=>{
      const sphere=document.createElement('canvas');sphere.width=12;sphere.height=12;
      const sc=sphere.getContext('2d'),pixels=sc.createImageData(12,12);
      for(let py=0;py<12;py++)for(let px=0;px<12;px++){
        const r=Math.hypot(px-5.5,py-5.5),at=(py*12+px)*4,src=((sy+py)*48+sx+px)*4;
        if(r>5.6)continue;
        const original=source[src+3]/255,edge=r>4.6,shine=px>=2&&px<=4&&py>=2&&py<=4;
        const tint=part%2?[169,49,213]:[125,38,207];
        pixels.data[at]=edge?38:shine?246:Math.round(tint[0]*(1-original*.52)+source[src]*original*.52);
        pixels.data[at+1]=edge?12:shine?163:Math.round(tint[1]*(1-original*.52)+source[src+1]*original*.52);
        pixels.data[at+2]=edge?66:shine?255:Math.round(tint[2]*(1-original*.52)+source[src+2]*original*.52);
        pixels.data[at+3]=255;
      }
      sc.putImageData(pixels,0,0);return sphere;
    });
  }
  function drawBeriSeparation(c,x,y,progress,scale=1){
    const fruit=MareAkuma.byId('akuma_beri_beri'),size=fruit?.skill_render_size||48;
    // Keep the larger world VFX inside the existing portrait/appearance bounds.
    const compact=c!==ctx,visualScale=compact?scale*48/size:scale;
    const visualY=compact?y-(1-(fruit?.skill_anchor_y??1))*48*scale:y;
    if(drawFruitBurst(c,x,visualY,'akuma_beri_beri',progress*1.5,visualScale))return;
    const spheres=session?.beriSpheres;if(!spheres)return;
    const spread=Math.sin(Math.PI*Math.min(1,progress)),radius=3+spread*29;
    c.save();c.imageSmoothingEnabled=false;
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3+progress*Math.PI*1.25;
      const bx=x+Math.cos(angle)*radius*scale,by=y-25*scale+Math.sin(angle)*radius*.68*scale;
      c.drawImage(spheres[i],Math.round(bx-6*scale),Math.round(by-6*scale),Math.round(12*scale),Math.round(12*scale));
    }
    c.restore();
  }
  const pendingFruitRegistrations=new Set();
  async function registerFruit(id){
    if(ONLINE_GAME){const item=[...game.inventory,...Object.values(game.equipment)].find(i=>i?.fruitId===id);if(!item){toast("Obtenha esta fruta no jogo antes de registrá-la.");return;}return onlineWorldCommand("fruit.register",{itemId:item.id});}
    if(!MareAkuma.byId(id)||MareAkuma.registered(game).includes(id)||pendingFruitRegistrations.has(id))return;
    const def=itemDefs.find(d=>d.fruitId===id),needsCopy=()=>def&&!game.inventory.some(i=>i.fruitId===id)&&!Object.values(game.equipment).some(i=>i?.fruitId===id);
    if(needsCopy()&&game.inventory.length>=BAG_CAPACITY){toast('Libere um espaço na bolsa para registrar a fruta.','danger');return;}
    if([...game.inventory,...Object.values(game.equipment).filter(Boolean)].some(i=>i.fruitId===id)&&![...game.inventory,...Object.values(game.equipment).filter(Boolean)].some(i=>i.fruitId===id&&MareBossDungeons.owner(i,game))){toast('Fruta vinculada a outro personagem.','danger');return;}
    const registeringPlayerId=game.akumaPlayerId;
    pendingFruitRegistrations.add(id);
    try{
      if(akumaBackend)await akumaRequest('register',{fruit_id:id});
      if(game.akumaPlayerId!==registeringPlayerId||MareAkuma.registered(game).includes(id))return;
      if(needsCopy()&&game.inventory.length>=BAG_CAPACITY){toast('Libere um espaço na bolsa para registrar a fruta.','danger');return;}
      const result=MareAkuma.register(game,id);if(!result.ok)return;
      let next={...result.state,inventory:[...game.inventory]};
      if(needsCopy())next.inventory.unshift(newItem(def));
      next=observeAchievements(next);if(DEV_ACTIVE)next.devSandbox=true;
      localStorage.setItem(STORAGE_KEY,JSON.stringify(next));game=next;
      $('saveDot').style.background='#65c9bc';renderPanel();updateUI();toast('Fruta registrada no Compêndio.','good');
    }catch(error){toast('Não foi possível registrar a fruta: '+error.message,'danger');}
    finally{pendingFruitRegistrations.delete(id);}
  }
  function equippedZoan(player=game){const fruit=MareAkuma.itemData(player?.equipment?.akuma_no_mi,itemDefs);return MareAkuma.isZoan(fruit)?fruit:null;}
  function stepDoruProjectiles(dt){
    if(!session||!world)return;
    for(const mob of world.mobs){mob.isRooted=MareDoru.isRooted(mob,world.time)||MareRankB.rooted(mob,world.time);if(mob.isRooted)mob.moving=0;}
    for(const shot of session.doruProjectiles||[]){
      MareDoru.step(shot,dt,world.mobs,(from,to)=>combatLine(from,to),{impact:(projectile,target)=>{
        const point={x:projectile.impactX,y:projectile.impactY},enemies=livingMobs().filter(m=>combatLine(point,m)).map(m=>({id:m.id,x:m.x,y:m.y,alive:true,defense:enemyArmor(m)}));
        if(akumaBackend&&projectile.serverId){
          const activeSession=session;activeSession.doruImpactPending=(activeSession.doruImpactPending||0)+1;
          void akumaRequest('doru-impact',{projectile_id:projectile.serverId,x:point.x,y:point.y,enemies,hit_id:target?.id}).catch(error=>{activeSession.doruSyncError=error.message;console.warn('Impacto Doru não sincronizado:',error);}).finally(()=>activeSession.doruImpactPending--);
        }
        if(projectile.key==='1')for(const mob of MareDoru.targets(point,livingMobs()).filter(m=>combatLine(point,m)))outputDamage(mob,MareDoru.damage(projectile.attack,enemyArmor(mob)),false,{},projectile.wear);
      }},world.time);
    }
    session.doruProjectiles=(session.doruProjectiles||[]).filter(p=>!p.done);
  }
  function getFruitDerived(){const id=MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs)?.id;return MareAkuma.offensiveStats(getDerived(),MareAkuma.castCoefficient(id));}
  function isNekoForm(){return !!(game?.zoanTransformed&&equippedZoan()?.id==='akuma_neko_leopard');}
  function ryuSkillActive(){return !!(isRyuForm()&&session?.ryuAction);}
  function clearRyuState(){if(session?.ryuAction){session.ryuAction.cancelled=true;if(akumaBackend)void akumaRequest('end-protection',{}).catch(error=>console.warn('Ação Ryu não sincronizada:',error));}if(session)session.ryuAction=null;}
  function ryuEnemies(){return livingMobs().map(m=>({id:m.id,x:m.x,y:m.y,alive:m.alive,defense:enemyArmor(m),fruitId:m.fruitId||m.equippedFruitId,physicalDamageReduction:m.physicalDamageReduction||0,isUntargetable:!!m.isUntargetable,isInvulnerable:!!m.isInvulnerable}));}
  function ryuTargetValid(m){return m?.alive&&!m.isUntargetable&&!m.isInvulnerable&&distance(world.hero,m)<=MareRyu.rules.range&&combatLine(world.hero,m);}
  async function useRyuSkill(fruit,skill,manual,wear){
    if(scene!=='hunt'||game.hp<=0||session.respawn>0||session.fruitCastPending||ryuSkillActive())return false;
    const target=world.target,stats=getFruitDerived(),id=MareAkuma.cooldownKey(fruit.id,skill.key);
    if(!isRyuForm()||world.hero.talentControl?.remaining>0||!ryuTargetValid(target)){if(manual)toast('Transforme-se e selecione um alvo vivo a até um passo e meio.');return false;}
    if(Date.now()<(game.fruitCooldowns?.[id]||0)||game.energy<skill.cost){if(manual)toast(game.energy<skill.cost?'Energia insuficiente.':'Habilidade em recarga.');return false;}
    const active=session,area=game.area,hasHaki=!!skill.hasHaki||session.haki.active==='armament';active.fruitCastPending=true;
    try{
      const response=akumaBackend?await akumaRequest('cast',{instance:area,x:world.hero.x,y:world.hero.y,enemies:ryuEnemies(),skill_key:skill.key,energy:game.energy,physical_attack:stats.physical,target_id:target.id,rank_c_context:{penetration:stats.penetration||0,hasHaki,controlled:false}}):null;
      if(session!==active||game.area!==area||scene!=='hunt'||game.hp<=0||!isRyuForm()||world.hero.talentControl?.remaining>0)return false;
      cancelBasicAttack();faceCombatTarget(target);travelPath=[];world.hero.walking=0;world.hero.attackAnim=0;
      active.ryuAction={wear,key:skill.key,targetId:target.id,started:world.time,direction:world.hero.direction,attack:stats.physical,penetration:stats.penetration||0,hasHaki,hit:false,token:response?.effect?.token,area};
      game.energy=Math.max(0,game.energy-skill.cost);active.skillEnergySpent+=skill.cost;active.skillUses[Number(skill.key)-1]++;
      game.fruitCooldowns ||= {};game.fruitCooldowns[id]=Date.now()+effectiveFruitCooldown(skill)*1000;active.fruitCooldown=effectiveFruitCooldown(skill);saveGame();updateUI();return true;
    }catch(error){if(manual)toast(error.message,'danger');return false;}finally{active.fruitCastPending=false;}
  }
  function stepRyuAction(){
    for(const m of world.mobs)if(m.ryuStunUntil&&world.time>=m.ryuStunUntil){delete m.ryuStunUntil;m.isStunned=MareRankB.stunned(m,world.time)||m.talentControl?.remaining>0||m.bisonStunUntil>world.time;}
    const a=session.ryuAction;if(!a)return;
    if(!isRyuForm()||scene!=='hunt'||game.hp<=0||session.respawn>0||a.area!==game.area||world.hero.talentControl?.remaining>0){clearRyuState();return;}
    const elapsed=world.time-a.started,timing=MareRyu.timing(a.key,a.direction);
    if(!a.hit&&elapsed>=timing.impact){
      a.hit=true;const target=world.mobs.find(m=>String(m.id)===String(a.targetId)),active=session,skill=MareRyu.skill(a.key);
      if(ryuTargetValid(target)){
        const apply=result=>{if(a.cancelled||session!==active||!isRyuForm()||scene!=='hunt'||a.area!==game.area||game.hp<=0||world.hero.talentControl?.remaining>0||!target.alive)return;outputDamage(target,result.damage,false,{skillKey:a.key},a.wear);if(result.stunDuration&&target.alive)MareRyu.stun(target,world.time);};
        if(akumaBackend&&a.token){active.ryuImpactPending=(active.ryuImpactPending||0)+1;void akumaRequest('ryu-impact',{token:a.token,instance:game.area,x:world.hero.x,y:world.hero.y,enemies:ryuEnemies(),controlled:false}).then(apply).catch(error=>{active.ryuSyncError=error.message;console.warn('Impacto Ryu não sincronizado:',error);}).finally(()=>active.ryuImpactPending--);}
        else apply({damage:MareRyu.damage(a.attack,enemyArmor(target),skill.multiplier,a.penetration,target,a.hasHaki),stunDuration:skill.stunDuration||0});
      }
    }
    if(elapsed>=timing.duration)session.ryuAction=null;
  }
  function isRyuForm(){return !!(game?.zoanTransformed&&equippedZoan()?.id===MareRyu.rules.id);}
  function isWolfForm(){return !!(game?.zoanTransformed&&equippedZoan()?.id===MareWolf.rules.id);}
  function wolfAuraActive(){return !!session&&MareWolf.auraActive({equipped:equippedZoan()?.id,transformed:game?.zoanTransformed,hp:game?.hp,until:session.wolfAuraUntil});}
  function wolfSkillActive(){return !!(isWolfForm()&&session?.wolfAction);}
  function clearWolfState(){if(!session)return;const active=session.wolfAuraUntil>0;session.wolfAction=null;session.wolfAuraUntil=0;session.wolfBasicUntil=0;if(active&&akumaBackend)void akumaRequest('end-protection',{}).catch(error=>console.warn('Aura não sincronizada:',error));}
  function stepWolfAction(dt){
    const a=session?.wolfAction;if(!a)return;
    if(!isWolfForm()||scene!=='hunt'||game.hp<=0||session.respawn>0||world.hero.talentControl?.remaining>0){session.wolfAction=null;return;}
    if(a.phase==='finish'){if(world.time-a.finished>=4/12)session.wolfAction=null;return;}
    const target=world.mobs.find(m=>String(m.id)===String(a.targetId)&&m.alive);
    if(!target||world.time-a.started>=MareWolf.rules.chargeTimeout){session.wolfAction=null;return;}
    let dx=Number(keys.has('arrowright'))-Number(keys.has('arrowleft')),dy=Number(keys.has('arrowdown'))-Number(keys.has('arrowup'));
    if(!dx&&!dy){dx=target.x-world.hero.x;dy=target.y-world.hero.y;}
    const length=Math.hypot(dx,dy);if(length>.001){a.dx=dx/length;a.dy=dy/length;world.hero.direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front');world.hero.facing=dx<0?-1:dx>0?1:world.hero.facing;}
    let budget=Math.min(MareWolf.rules.range-a.travel,MareWolf.rules.chargeSpeed*dt);
    while(budget>0&&a.phase==='charge'){
      const amount=Math.min(budget,8),from={x:world.hero.x,y:world.hero.y},to={x:from.x+a.dx*amount,y:from.y+a.dy*amount};
      if(!navigator().clear(from,to)||!navigator().walkable(to.x,to.y)){session.wolfAction=null;return;}
      navigator().move(world.hero,a.dx*amount,a.dy*amount);const moved=distance(from,world.hero);if(moved<.01){session.wolfAction=null;return;}a.travel+=moved;budget-=amount;world.hero.walking=.2;
      if(MareNeko.segmentHit(from,world.hero,target,MareWolf.rules.hitRadius)){
        a.phase='finish';a.finished=world.time;world.hero.walking=0;
        outputDamage(target,MareWolf.damage(a.attack,enemyArmor(target),1),false,{},a.wear);
        if(target.alive)target.wolfBleed={started:world.time,nextTick:1,attack:a.attack,wear:a.wear};world.fx.push({wolfImpact:true,x:target.x,y:target.y,started:world.time,life:.32,max:.32});
      }
    }
    if(a.phase==='charge'&&a.travel>=MareWolf.rules.range-.01)session.wolfAction=null;
  }
  function stepWolfBleeds(){for(const mob of world.mobs){const bleed=mob.wolfBleed;if(!bleed)continue;if(!mob.alive){delete mob.wolfBleed;continue;}for(const tick of MareWolf.dueTicks(bleed,world.time)){if(!mob.alive)break;outputDamage(mob,MareWolf.damage(bleed.attack,enemyArmor(mob),.2),false,{exclusive:true},bleed.wear);world.fx.push({wolfImpact:true,x:mob.x,y:mob.y,started:world.time,life:.32,max:.32});}if(bleed.nextTick>5)delete mob.wolfBleed;}}
  function isUshiForm(){return !!(game?.zoanTransformed&&equippedZoan()?.id===MareUshi.rules.id);}
  function ushiSkillActive(){return !!(isUshiForm()&&session?.ushiAction);}
  function ushiBuffActive(){return !!session&&MareUshi.buffActive({equipped:equippedZoan()?.id,transformed:game?.zoanTransformed,hp:game?.hp,until:session.ushiBuffUntil});}
  function clearUshiState(){if(!session)return;const active=session.ushiBuffUntil>0;session.ushiAction=null;session.ushiBasicUntil=0;session.ushiBuffUntil=0;if(active&&akumaBackend)void akumaRequest('end-protection',{}).catch(error=>console.warn('Proteção não sincronizada:',error));}
  function stepUshiAction(){
    const action=session?.ushiAction;if(!action)return;
    if(!isUshiForm()||scene!=='hunt'||game.hp<=0||session.respawn>0||world.hero.talentControl?.remaining>0){session.ushiAction=null;return;}
    const elapsed=world.time-action.started;
    if(!action.hit&&elapsed>=MareUshi.rules.impactAt){
      action.hit=true;const target=world.mobs.find(m=>String(m.id)===String(action.targetId)&&m.alive);
      if(target&&distance(world.hero,target)<=MareUshi.rules.range&&MareUshi.frontal(world.hero,target,action.direction||zoanDirection())&&combatLine(world.hero,target)){
        outputDamage(target,MareUshi.damage(getFruitDerived().physical,enemyArmor(target),getFruitDerived().penetration),false,{},a.wear);
        if(target.alive&&!MareDoru.isRooted(target,world.time)){const dest=MareUshi.knockback(world.hero,target,(from,to)=>navigator().clear(from,to)&&navigator().walkable(to.x,to.y)&&!livingMobs().some(m=>m!==target&&distance(m,to)<24));target.x=dest.x;target.y=dest.y;target.patrolTarget=null;}
      }
    }
    if(elapsed>=MareUshi.rules.headbuttDuration)session.ushiAction=null;
  }
  function nekoSkillActive(){return !!(isNekoForm()&&session?.nekoAction);}
  function cancelNekoAction(){if(session){session.nekoAction=null;session.nekoBasicUntil=0;}if(world?.hero)world.hero.attackAnim=0;}
  function stepNekoAction(dt){
    const action=session?.nekoAction;if(!action)return;
    if(!isNekoForm()||scene!=='hunt'||game.hp<=0||session.respawn>0||world.hero.talentControl?.remaining>0){cancelNekoAction();return;}
    const target=world.mobs.find(m=>String(m.id)===String(action.targetId)&&m.alive),elapsed=(world.time-action.started)*1000;
    if(action.kind==='dash'){
      let budget=MareNeko.rules.dashSpeed*dt;
      while(action.remaining>0&&budget>0){
        const step=Math.min(action.remaining,budget,8),from={x:world.hero.x,y:world.hero.y},next={x:from.x+action.dx*step,y:from.y+action.dy*step};
        if(!navigator().clear(from,next)||!navigator().walkable(next.x,next.y)){action.remaining=0;}
        else{navigator().move(world.hero,action.dx*step,action.dy*step);action.remaining-=step;budget-=step;
          if(!action.hit&&target&&MareNeko.segmentHit(from,world.hero,target)){
            action.hit=true;action.visualHitAt=world.time;const critical=MareNeko.backstab(world.hero.x-from.x,world.hero.y-from.y,target.emberFacing||'south');
            outputDamage(target,MareCharacters.damage(getFruitDerived(),enemyArmor(target),{type:'physical',multiplier:MareNeko.rules.skills[0].damage_multiplier,critical}),critical,{},a.wear);
          }
        }
      }
      if(elapsed>=750)cancelNekoAction();
    }else{
      if(!target){cancelNekoAction();return;}
      for(const hit of MareNeko.dueHits(action,elapsed)){
        if(!target.alive)break;
        if(distance(world.hero,target)<=MareNeko.rules.comboRange&&combatLine(world.hero,target))outputDamage(target,MareCharacters.damage(getFruitDerived(),enemyArmor(target),{type:'physical',multiplier:MareNeko.rules.skills[1].damage_multiplier}),false,{},a.wear);
      }
      if(elapsed>=MareNeko.rules.comboDuration)cancelNekoAction();
    }
  }
  function zoanDirection(){return ({front:[0,1],back:[0,-1],left:[-1,0],right:[1,0]})[world.hero.direction]||[0,1];}
  function syncZoanTransition(visualPlayer=game){
    if(!game||!session||!world)return;
    session.zoanTransition ||= MareZoanTransition.create();
    if(game.hp<=0||session.respawn>0){MareZoanTransition.clear(session.zoanTransition);return;}
    MareZoanTransition.observe(session.zoanTransition,MareZoanTransition.profile(equippedZoan(visualPlayer),!!visualPlayer?.zoanTransformed,MareUltimates.selected(game)==='titan'?1.35:1),world.time);
  }
  async function toggleZoanTransform(){
    if(duelBlocks('akuma'))return false;
    if(ONLINE_GAME)return onlineWorldCommand("fruit.transform",{enabled:!game.zoanTransformed});
    const fruit=equippedZoan();if(!fruit||!game)return false;
    const enabled=!game.zoanTransformed;
    if(akumaBackend){try{await akumaRequest('transform',{enabled});}catch(error){toast(error.message,'danger');return false;}}
    cancelBasicAttack();cancelNekoAction();clearUshiState();clearWolfState();clearRyuState();clearExpansion();game.zoanTransformed=enabled;world.hero.attackAnim=0;session.zoanDash=null;saveGame();updateUI();renderPortrait();
    if(currentPanel)renderPanel();toast(enabled?'Forma Zoan ativada.':'Forma humana restaurada.','good');return true;
  }


  function jikiEquipped(){return MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs)?.id===MareJiki.rules.id;}
  function jikiElapsed(c){return Math.max(0,(world.time-c.started)*1000,Date.now()-c.realStarted);}
  function clearJiki(sync=true){if(!session)return;const active=!!session.jikiCharge||(session.jikiShots||[]).length>0;session.jikiCharge=null;session.jikiShots=[];session.jikiFx=[];session.jikiFruitId=null;if(active&&sync&&akumaBackend)void akumaRequest('end-protection',{}).catch(()=>{});}
  function jikiClear(a,b){return combatLine(a,b);}
  function jikiPoint(){
    const h=world.hero,c=session.jikiCharge,m=world.target?.alive?world.target:null;let point=m&&distance(h,m)<=MareJiki.rules.range?{x:m.x,y:m.y}:c?.point;
    if(!point){const d=zoanDirection();point={x:h.x+d[0]*MareJiki.rules.range,y:h.y+d[1]*MareJiki.rules.range};}
    const d=distance(h,point);if(d>MareJiki.rules.range)point={x:h.x+(point.x-h.x)/d*MareJiki.rules.range,y:h.y+(point.y-h.y)/d*MareJiki.rules.range};return point;
  }
  async function releaseJiki(manual=false){
    const punchToken=session?.fruitAction?.token;
    const c=session.jikiCharge;if(!c||c.releasing||!jikiEquipped()||scene!=='hunt'||game.hp<=0||MareRankC.controlled(world.hero,world.time))return false;
    c.releasing=true;const initial=session,area=game.area,origin={x:world.hero.x,y:world.hero.y},point=jikiPoint();let v=MareJiki.chargeValues(jikiElapsed(c)),response;
    try{
      if(akumaBackend)response=await akumaRequest('jiki-release',{token:c.token,instance:area,...origin,point,controlled:false});
      if(!fruitIntentCurrent(punchToken)||session!==initial||session.jikiCharge!==c||!jikiEquipped()||game.area!==area||scene!=='hunt'||game.hp<=0)return false;
      if(response)v={...v,...response.effect};session.jikiCharge=null;session.jikiShots ||= [];
      session.jikiShots.push(MareJiki.projectile('mass',origin,point,null,{wear:c.wear,attack:c.attack,penetration:c.penetration,multiplier:v.multiplier,scale:v.scale,token:response?.effect.token,launched:world.time,initialDistance:distance(origin,point),lift:120+48*v.scale,assemblyAge:jikiElapsed(c)/1000}));updateUI();return true;
    }catch(e){if(manual)toast(e.message,'danger');if(session===initial&&session.jikiCharge===c){session.jikiCharge=null;if(akumaBackend)void akumaRequest('jiki-cancel-charge',{}).catch(()=>{});}return false;}
  }
  async function useJikiSkill(fruit,skill,manual,wear){
    const punchToken=session?.fruitAction?.token;
    if(skill.key==='1'&&session.jikiCharge)return manual?releaseJiki(true):false;
    if(scene!=='hunt'||game.hp<=0||session.respawn>0||session.fruitCastPending||MareRankC.controlled(world.hero,world.time))return false;
    const target=world.target?.alive?world.target:null;if(skill.key==='2'&&(!target||distance(world.hero,target)>MareJiki.rules.range||!jikiClear(world.hero,target))){if(manual)toast('Selecione um alvo vivo a até 4 passos, com caminho livre.');return false;}
    const cd=MareAkuma.cooldownKey(fruit.id,skill.key);if(game.energy<skill.cost||Date.now()<(game.fruitCooldowns?.[cd]||0))return false;
    const initial=session,area=game.area,stats=getFruitDerived(),origin={x:world.hero.x,y:world.hero.y};session.fruitCastPending=true;let response;
    try{
      if(akumaBackend)response=await akumaRequest('cast',{instance:area,...origin,skill_key:skill.key,energy:game.energy,physical_attack:stats.physical,target_id:target?.id,enemies:rankBEnemies(),rank_c_context:{penetration:stats.penetration||0,controlled:false}});
      if(!fruitIntentCurrent(punchToken)||session!==initial||scene!=='hunt'||game.area!==area||!jikiEquipped()||game.hp<=0)return false;
      session.jikiFruitId=fruit.id;session.jikiShots ||= [];session.jikiFx ||= [];
      if(skill.key==='1'){cancelBasicAttack();classCombatController()?.reset(world.hero.direction);session.jikiCharge={wear,started:world.time,realStarted:Date.now(),attack:stats.physical,penetration:stats.penetration||0,token:response?.effect.token,point:target?{x:target.x,y:target.y}:null};}
      else if(target?.alive)session.jikiShots.push(MareJiki.projectile('rocket',origin,target,target.id,{wear,attack:stats.physical,penetration:stats.penetration||0,multiplier:2.5,token:response?.effect.token,launched:world.time}));
      game.energy=Math.max(0,game.energy-(response?.energy_spent??skill.cost));game.fruitCooldowns ||= {};game.fruitCooldowns[cd]=response?.effect.ready_at?response.effect.ready_at*1000:Date.now()+effectiveFruitCooldown(skill)*1000;session.skillEnergySpent+=skill.cost;session.skillUses[Number(skill.key)-1]++;saveGame();updateUI();return true;
    }catch(e){if(manual)toast(e.message,'danger');return false;}finally{initial.fruitCastPending=false;}
  }
  function jikiImpact(p,result){
    session.jikiFx ||= [];session.jikiFx.push({kind:p.kind==='mass'?'blast':'rocket',x:p.x,y:p.y-24,started:world.time,angle:p.angle||0});
    const initial=session,area=game.area,targets=result.hit?livingMobs().filter(m=>(p.kind==='mass'?distance(p,m)<=MareJiki.rules.radius:String(m.id)===String(p.targetId)&&distance(p,m)<=MareJiki.rules.hitRadius+2)&&jikiClear(p,m)):[];
    const apply=hits=>{if(session!==initial||game.area!==area||!jikiEquipped()||scene!=='hunt'||game.hp<=0)return;for(const hit of hits){const m=world.mobs.find(m=>String(m.id)===String(hit.id)&&m.alive);if(m)outputDamage(m,hit.damage,false,{},p.wear);}};
    if(akumaBackend&&p.token)void akumaRequest('jiki-impact',{token:p.token,instance:area,x:p.x,y:p.y,hit:!!result.hit,enemies:targets.map(m=>({id:m.id,x:m.x,y:m.y,hp:m.hp,alive:m.alive,defense:enemyArmor(m)}))}).then(r=>apply(r.hits)).catch(e=>console.warn('Impacto Jiki:',e.message));
    else apply(targets.map(m=>({id:m.id,damage:MareCharacters.damage({physical:p.attack},enemyArmor(m)*(1-p.penetration),{type:'physical',multiplier:p.multiplier})})));
  }
  function stepJiki(dt){
    if(!jikiEquipped()||scene!=='hunt'||game.hp<=0||session.respawn>0){if(session.jikiFruitId||session.jikiCharge||(session.jikiShots||[]).length||(session.jikiFx||[]).length)clearJiki();return;}
    const c=session.jikiCharge;if(c){if(MareRankC.controlled(world.hero,world.time)){session.jikiCharge=null;if(akumaBackend)void akumaRequest('jiki-cancel-charge',{}).catch(()=>{});}else{const m=world.target;if(m?.alive&&distance(world.hero,m)<=MareJiki.rules.range)c.point={x:m.x,y:m.y};if(jikiElapsed(c)>=MareJiki.rules.chargeDuration&&!c.releasing)void releaseJiki();}}
    for(const p of session.jikiShots||[]){const hit=MareJiki.step(p,Math.min(dt,Math.max(0,world.time-p.launched)),world.mobs,jikiClear);if(hit)jikiImpact(p,hit);}
    session.jikiShots=(session.jikiShots||[]).filter(p=>!p.done);session.jikiFx=(session.jikiFx||[]).filter(f=>MareJiki.frame(f.kind,(world.time-f.started)*1000,f.kind==='rocket'?'impact':'once'));
  }
  function drawJiki(){
    const J=MareJiki,c=session.jikiCharge;if(c){const v=J.chargeValues(jikiElapsed(c)),size=96*v.scale,x=world.hero.x,y=world.hero.y-120-size/2;J.draw(ctx,'charge',x,y,jikiElapsed(c),{width:size,assembling:true});
      px(ctx,x-50,world.hero.y-108,100,8,'#10202b');px(ctx,x-49,world.hero.y-107,98*v.progress,6,'#d2b17d');ctx.font='bold 11px Trebuchet MS';ctx.textAlign='center';ctx.fillStyle='#f3e2c6';ctx.fillText('Sucata '+(v.progress*6).toFixed(1)+' / 6s · '+Math.round(v.multiplier*100)+'%',x,world.hero.y-113);
    }
    if(!session.onlineFruitShots)for(const p of session.jikiShots||[]){const lift=p.kind==='mass'?24+(p.lift-24)*(1-Math.min(1,p.travel/(p.initialDistance||1))):24;J.draw(ctx,p.kind==='mass'?'charge':'rocket',p.x,p.y-lift,p.elapsed*1000,{width:p.kind==='mass'?96*p.scale:96,freezeAge:p.assemblyAge??p.seconds??6,phase:p.kind==='mass'?'assembled':'flight',angle:p.kind==='rocket'?(p.angle||0)+Math.PI/4:0});}
    for(const f of session.jikiFx||[])J.draw(ctx,f.kind,f.x,f.y,(world.time-f.started)*1000,{width:f.kind==='blast'?320:96,phase:f.kind==='rocket'?'impact':'once',angle:f.kind==='rocket'?f.angle+Math.PI/4:0});
  }

  function hoyaEquipped(){return MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs)?.id===MareHoya.rules.id;}
  function hoyaActive(){return (scene==='hunt'||isOnlinePvpCombat())&&hoyaEquipped()&&game?.hp>0&&MareHoya.active(session?.genie,world.time);}
  function combatFocus(){return hoyaActive()?session.genie:world.hero;}
  function clearHoya(sync=true){
    const g=session?.genie;if(g){g.commandSeq++;g.clock.reset();session.genie=null;if(sync&&akumaBackend)void akumaRequest('end-protection',{}).catch(()=>{});for(const m of world?.mobs||[])m.telegraph=null;}
    if(world?.hero){world.hero.isUntargetable=false;world.hero.isInvulnerable=false;}
  }
  async function cancelHoya(){
    const punchToken=session?.fruitAction?.token;
    if(!hoyaActive()||session.fruitCastPending)return false;
    const initial=session,g=session.genie;session.fruitCastPending=true;
    try{
      if(akumaBackend)await akumaRequest('hoya-cancel',{instance:game.area});
      if(!fruitIntentCurrent(punchToken)||session!==initial||session.genie!==g)return false;
      clearHoya(false);world.hero.walking=0;camera.update(world.hero,activeMap(),0,true);saveGame();updateUI();
      toast('Gênio cancelado. A recarga continua contando.');return true;
    }catch(error){toast(error.message,'danger');return false;}finally{initial.fruitCastPending=false;}
  }
  async function useHoyaSkill(fruit,skill,manual,wear){
    const punchToken=session?.fruitAction?.token;
    if(skill.key==='1'&&hoyaActive())return manual?cancelHoya():false;
    if(scene!=='hunt'||game.hp<=0||session.respawn>0||session.fruitCastPending||MareRankC.controlled(world.hero,world.time))return false;
    if(skill.key==='2'&&!hoyaActive()||skill.key==='1'&&hoyaActive())return false;
    const cd=MareAkuma.cooldownKey(fruit.id,skill.key);if(game.energy<skill.cost||Date.now()<(game.fruitCooldowns?.[cd]||0))return false;
    const origin={x:world.hero.x,y:world.hero.y},total=getFruitDerived(),stats=Object.fromEntries(Object.entries(total).filter(([,v])=>typeof v==='number'&&Number.isFinite(v)&&v>=0));
    const summon=[{x:origin.x+96,y:origin.y},{x:origin.x-96,y:origin.y},{x:origin.x,y:origin.y+96},{x:origin.x,y:origin.y-96}].find(p=>navigator().walkable(p.x,p.y)&&navigator().clear(origin,p));
    if(skill.key==='1'&&!summon){if(manual)toast('Libere espaço ao lado do personagem.');return false;}
    const initial=session,area=game.area;let response;session.fruitCastPending=true;
    try{
      if(akumaBackend){try{response=await akumaRequest('cast',{instance:area,...origin,skill_key:skill.key,energy:game.energy,rank_c_context:{stats,summon,controlled:false}});}catch(e){if(manual)toast(e.message,'danger');return false;}}
      if(!fruitIntentCurrent(punchToken)||session!==initial||scene!=='hunt'||game.area!==area||!hoyaEquipped()||game.hp<=0)return false;
      if(skill.key==='1'){
        cancelBasicAttack();classCombatController()?.reset(world.hero.direction);travelPath=[];session.zoanDash=null;world.hero.walking=0;
        session.genie=MareHoya.create(stats,summon.x,summon.y,world.time);session.genie.wear=wear;session.genie.started=world.time;session.genie.area=area;MareRankC.cleanse(world.hero);
        world.hero.isUntargetable=true;world.hero.isInvulnerable=true;for(const m of world.mobs)m.telegraph=null;
        toast('Gênio invocado: clique no chão ou em um inimigo para comandá-lo.','good');
      }else if(!MareHoya.empower(session.genie,world.time))return false;
      game.energy=Math.max(0,game.energy-(response?.energy_spent??skill.cost));game.fruitCooldowns ||= {};game.fruitCooldowns[cd]=response?.effect.ready_at?response.effect.ready_at*1000:Date.now()+effectiveFruitCooldown(skill)*1000;
      session.skillEnergySpent+=skill.cost;session.skillUses[Number(skill.key)-1]++;saveGame();updateUI();return true;
    }finally{initial.fruitCastPending=false;}
  }
  function commandHoya(point){
    if(ONLINE_GAME){const target=livingMobs().find(m=>Math.hypot(m.x-point.x,m.y-30-point.y)<48);void onlineWorldCommand(target?"battle.target":"fruit.move",target?{targetId:target.id}:point);return true;}
    if(!hoyaActive())return false;const g=session.genie;
    const target=livingMobs().find(m=>monsterPointerHit(m,point.x,point.y));
    const goal=target||point,path=navigator().path(g,goal);if(!path.length&&distance(g,goal)>MareHoya.rules.range)return false;
    g.commandSeq++;g.targetId=target?.id??null;g.path=path;pursuit.delete(g);world.target=target||null;
    // Finish the current swing before accepting a new attack, preserving its single impact latch.
    if(akumaBackend)void akumaRequest('hoya-command',{instance:game.area,x:goal.x,y:goal.y,target_id:target?.id}).catch(()=>{});
    updateUI();return true;
  }
  async function startHoyaAttack(g,target){
    const seq=g.commandSeq,initial=session,area=game.area;g.pending=true;
    const enemy=()=>({id:target.id,x:target.x,y:target.y,alive:target.alive,defense:enemyArmor(target)});let response;
    try{
      if(akumaBackend)response=await akumaRequest('hoya-attack',{instance:area,x:g.x,y:g.y,target:enemy()});
      if(session!==initial||session.genie!==g||!hoyaActive()||seq!==g.commandSeq||!target.alive)return;
      const dx=target.x-g.x,dy=target.y-g.y;g.direction=Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'back':'front';
      g.clock.play('attack',{direction:g.direction,attackSpeed:MareHoya.stats(g,world.time).speed,onImpact:()=>{
        if(!hoyaActive()||session.genie!==g||!target.alive||g.targetId!==target.id||distance(g,target)>MareHoya.rules.range+2||!combatLine(g,target))return;
        const apply=result=>{if(session!==initial||session.genie!==g||!hoyaActive()||!target.alive||g.targetId!==target.id||distance(g,target)>MareHoya.rules.range+2||!combatLine(g,target))return;const s=MareHoya.stats(g,world.time);const dealt=outputDamage(target,result?.damage??MareCharacters.damage({physical:s.attack},enemyArmor(target)*(1-(s.penetration||0)),{type:'physical'}),false,{},g.wear);g.hp=Math.min(s.maxHP,g.hp+dealt*(s.lifesteal||0));};
        if(akumaBackend)void akumaRequest('hoya-impact',{token:response.token,instance:area,x:g.x,y:g.y,target:enemy()}).then(apply).catch(()=>{});else apply();
      }});
    }catch{g.retryUntil=world.time+.25;}finally{g.pending=false;}
  }
  function stepHoya(dt){
    const g=session?.genie;if(!g)return;if(!hoyaActive()||g.area!==game.area){clearHoya();return;}
    MareHoya.sync(g,world.time,dt);MareRankC.cleanse(world.hero);world.hero.isUntargetable=true;world.hero.isInvulnerable=true;world.hero.walking=0;
    g.walking=Math.max(0,g.walking-dt);g.clock.step(dt,{moving:g.walking>0,inCombat:true,direction:g.direction});
    if(g.clock.locked()||g.pending||g.retryUntil>world.time)return;
    const target=world.mobs.find(m=>m.id===g.targetId&&m.alive&&m.hp>0),s=MareHoya.stats(g,world.time),before={x:g.x,y:g.y};
    if(target){if(distance(g,target)>MareHoya.rules.range-8||!combatLine(g,target))navigateEntity(g,target,s.moveSpeed,dt,MareHoya.rules.range-8);else void startHoyaAttack(g,target);}
    else{g.targetId=null;MareRankB.followGlide(g,g.path,s.moveSpeed,dt,navigator());}
    if(distance(before,g)>.01){g.walking=.15;const dx=g.x-before.x,dy=g.y-before.y;g.direction=Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'back':'front';}
  }
  function receiveEnemyAttack(opponent,amount,source,physical=true,direct=false,reflected=false,damageType=null,avoidable=true){
    amount=MareCharacters.monsterAttackPower(amount,source?.source,source?.level,source);
    if(opponent===world.hero)return takeDamage(amount,source,physical,direct,reflected,damageType,false,avoidable);
    if(!hoyaActive()||opponent!==session.genie)return;const g=opponent,s=MareHoya.stats(g,world.time),defense=physical?s.defense:s.magicDefense??s.defense;
    const damage=Math.max(1,Math.floor(amount*100/(100+defense*3)*(1-(s.mitigation||0))));const hpBefore=g.hp;g.hp=Math.max(0,g.hp-damage);MareSpriteCombatV2.hurt(g,hpBefore-g.hp,world.time,{protected:g.hp<=0});spawnVisual(g.x,g.y-80,'−'+damage,'#f79c90',14);
    if(akumaBackend)void akumaRequest('hoya-damage',{amount,physical}).catch(()=>{});
    if(g.hp<=0){clearHoya();toast('O Gênio foi derrotado. Sua proteção terminou.','danger');}
  }
  function drawHoyaGenie(g){
    if(MareHoya.empowered(g,world.time))MareHoya.drawEffect(ctx,'buff',g.x,g.y-64*g.scale,(world.time-g.started)*1000,{width:128*g.scale,height:128*g.scale});
    MareHoya.drawActor(ctx,g,world.time);const stats=MareHoya.stats(g,world.time);drawCombatHeader(g,'Gênio · '+Math.ceil(Math.min(g.until-world.time,(g.realUntil-Date.now())/1000))+'s',g.hp,stats.maxHP,64,'#67d8f3');
  }

  function betaEquipped(player=game){return MareAkuma.itemData(player?.equipment?.akuma_no_mi,itemDefs)?.id===MareRankB.rules.beta.id;}
  function clearRankB(){
    if(!session)return;const active=(session.rankBJobs||[]).length>0;session.rankBJobs=[];session.rankBBursts=[];session.rankBFruitId=null;
    for(const m of world?.mobs||[]){delete m.betaRootUntil;delete m.hanaStunFrom;delete m.hanaStunUntil;m.isRooted=MareDoru.isRooted(m,world.time);m.isStunned=m.talentControl?.remaining>0||m.bisonStunUntil>world.time;m.isImmobilized=false;}
    if(active&&akumaBackend)void akumaRequest('end-protection',{}).catch(()=>{});
  }
  function rankBEnemies(){return livingMobs().map(m=>({id:m.id,x:m.x,y:m.y,hp:m.hp,maxHP:m.maxHP,attack:m.attack,alive:m.alive,defense:enemyArmor(m),magicDefense:enemyArmor(m,true)}));}
  function rankBHit(m,power,multiplier,magic=false,penetration=0,visual={},wear=null){return outputDamage(m,MareCharacters.damage({physical:magic?0:power,elemental:magic?power:0},enemyArmor(m,magic)*(1-penetration),{type:magic?'elemental':'physical',multiplier}),false,visual,wear);}
  function stepRankB(){
    const now=world.time,X=MareRankB;session.rankBJobs=(session.rankBJobs||[]).filter(job=>{
      const m=world.mobs.find(m=>String(m.id)===String(job.targetId)&&m.alive&&m.hp>0);if(!m)return false;
      const elapsed=(now-job.started)*1000;
      if(job.kind==='root'){m.isRooted=X.rooted(m,now)||MareDoru.isRooted(m,now);return X.rooted(m,now);}
      if(job.kind==='choke'){if(!Number.isFinite(m.hanaStunUntil))return false;m.isStunned=X.stunned(m,now)||m.talentControl?.remaining>0||m.bisonStunUntil>now;m.isImmobilized=X.stunned(m,now);if(X.stunned(m,now))m.telegraph=null;}
      for(const index of X.due(job,elapsed)){
        if(!m.alive)break;
        if(akumaBackend&&job.token)void akumaRequest('rank-b-tick',{token:job.token,index,instance:game.area,enemies:rankBEnemies()}).catch(e=>console.warn('Tick Rank B:',e.message));
        rankBHit(m,job.power,job.kind==='punch'?.8:.9,false,job.penetration,{exclusive:job.kind==='choke'},job.wear);
      }
      if(elapsed>=(job.kind==='punch'?X.effects.punch.duration:X.chokeEnd)||!m.alive){if(job.kind==='choke'){delete m.hanaStunFrom;delete m.hanaStunUntil;m.isStunned=m.talentControl?.remaining>0||m.bisonStunUntil>now;m.isImmobilized=false;}return false;}return true;
    });
    for(const m of world.mobs){if(m.betaRootUntil<=now){delete m.betaRootUntil;m.isRooted=MareDoru.isRooted(m,now);}if(m.hanaStunUntil<=now){delete m.hanaStunFrom;delete m.hanaStunUntil;m.isStunned=m.talentControl?.remaining>0||m.bisonStunUntil>now;m.isImmobilized=false;}}
    session.rankBBursts=(session.rankBBursts||[]).filter(f=>(now-f.started)*1000<X.effects.burst.duration);
  }
  async function useRankBSkill(fruit,skill,manual,wear){
    const punchToken=session?.fruitAction?.token;
    const X=MareRankB,beta=fruit.id===X.rules.beta.id,target=world.target?.alive?world.target:null,view={x:camera.x,y:camera.y,width:W,height:H},cd=MareAkuma.cooldownKey(fruit.id,skill.key);
    if(scene!=='hunt'||game.hp<=0||session.respawn>0||session.fruitCastPending||MareRankC.controlled(world.hero,world.time))return false;
    if(!(beta&&skill.key==='1')&&(!target||!X.visible(target,view)||!beta&&skill.key==='1'&&distance(world.hero,target)>128)){if(manual)toast('Selecione um alvo vivo, visível e ao alcance.');return false;}
    if(game.energy<skill.cost||Date.now()<(game.fruitCooldowns?.[cd]||0))return false;
    const initial=session,area=game.area,origin={x:world.hero.x,y:world.hero.y},stats=getFruitDerived(),power=beta?stats.elemental:stats.physical,penetration=beta?stats.magicPen||0:stats.penetration||0;let response;session.fruitCastPending=true;
    try{
      if(akumaBackend){try{response=await akumaRequest('cast',{instance:area,...origin,enemies:rankBEnemies(),skill_key:skill.key,energy:game.energy,physical_attack:stats.physical,target_id:target?.id,rank_c_context:{view,special_attack:stats.elemental,penetration:stats.penetration||0,magic_penetration:stats.magicPen||0,controlled:false}});}catch(e){if(manual)toast(e.message,'danger');return false;}}
      if(!fruitIntentCurrent(punchToken)||session!==initial||scene!=='hunt'||area!==game.area||game.hp<=0||MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id!==fruit.id)return false;
      session.rankBJobs ||= [];session.rankBBursts ||= [];session.rankBFruitId=fruit.id;
      if(beta&&skill.key==='1'){
        session.rankBBursts.push({...origin,started:world.time});for(const m of livingMobs())if(distance(origin,m)<=128)rankBHit(m,power,1.5,true,penetration,{},wear);
      }else{
        if(!target?.alive||!world.mobs.includes(target))return false;const kind=beta?'root':skill.key==='1'?'punch':'choke';
        const job={wear,kind,targetId:target.id,started:world.time,power,penetration,next:0,token:response?.effect.token};session.rankBJobs.push(job);
        if(kind==='root'){target.betaRootUntil=world.time+4;target.isRooted=true;target.moving=0;}
        if(kind==='choke'){rankBHit(target,power,1,false,penetration,{skillKey:'2'},wear);target.hanaStunFrom=world.time+X.chokeLead/1000;target.hanaStunUntil=world.time+X.chokeEnd/1000;}
      }
      game.energy=Math.max(0,game.energy-(response?.energy_spent??skill.cost));game.fruitCooldowns ||= {};game.fruitCooldowns[cd]=response?.effect.ready_at?response.effect.ready_at*1000:Date.now()+effectiveFruitCooldown(skill,fruit.id)*1000;session.skillEnergySpent+=skill.cost;session.skillUses[Number(skill.key)-1]++;saveGame();updateUI();return true;
    }finally{initial.fruitCastPending=false;}
  }
  function drawRankB(){
    const X=MareRankB;
    for(const f of session.rankBBursts||[])X.drawBurst(ctx,f,(world.time-f.started)*1000);
    for(const job of session.rankBJobs||[]){const m=world.mobs.find(m=>String(m.id)===String(job.targetId)&&m.alive);if(!m)continue;const elapsed=(world.time-job.started)*1000;if(job.kind==='root'){X.drawTether(ctx,world.hero,m,elapsed);X.drawLegs(ctx,m,elapsed);}else X.draw(ctx,job.kind,m.x,m.y-40,elapsed,{width:104,height:104});}
  }
  function isBisonForm(){return !!(game?.zoanTransformed&&equippedZoan()?.id===MareRankCExpansion.rules.bison.id);}
  function bisonSkillActive(){return !!(isBisonForm()&&session?.bisonAction);}
  function bisonShellActive(){return !!(isBisonForm()&&game.hp>0&&session?.bisonShellUntil>Date.now());}
  function clearExpansion(){
    if(game?.bisonHPScale){game.hp=Math.max(0,game.hp/game.bisonHPScale);delete game.bisonHPScale;}
    if(!session)return;for(const ally of session.kobuRecipients||[])delete (ally.status||ally).kobuSupportUntil;session.kobuRecipients=[];const active=session.expansionFruitId;session.bisonAction=null;session.bisonShellUntil=0;session.expansionShots=[];session.expansionFx=[];session.kobuFlags=[];session.kobuSupportUntil=0;session.kobuTickAt=0;session.expansionFruitId=null;
    if(world?.mobs)for(const m of world.mobs)delete m.kobuDebuffUntil;
    if(active&&akumaBackend)void akumaRequest('end-protection',{}).catch(()=>{});
  }
  function expansionView(){return {x:camera.x,y:camera.y,width:W,height:H};}
  function expansionEnemies(){return livingMobs().map(m=>({id:m.id,x:m.x,y:m.y,alive:m.alive,defense:enemyArmor(m)}));}
  function expansionImpact(shot,hit){
    if(hit){shot.x=hit.x;shot.y=hit.y;}
    const X=MareRankCExpansion,kind=shot.key==='1'?'breath':'bomb',targets=shot.key==='1'?(hit?[hit]:[]):livingMobs().filter(m=>X.inSplash(shot,m));
    if(!session.expansionFx.some(f=>f.group===shot.group&&f.index===(shot.key==='1'?0:shot.index)))session.expansionFx.push({kind,x:shot.x,y:shot.y-24,started:world.time,group:shot.group,index:shot.key==='1'?0:shot.index});
    if(akumaBackend&&shot.token&&targets.length)void akumaRequest('expansion-impact',{token:shot.token,index:shot.index,instance:game.area,x:shot.x,y:shot.y,enemies:expansionEnemies()}).catch(e=>console.warn('Impacto Bomu:',e.message));
    for(const m of targets)outputDamage(m,MareCharacters.damage({physical:shot.attack,elemental:0},enemyArmor(m)*(1-shot.penetration),{type:'physical',multiplier:shot.key==='1'?.75:1.5}),false,{},shot.wear);
  }
  function refreshKobu(now){
    const X=MareRankCExpansion,view=expansionView(),flags=session.kobuFlags||[];session.kobuSupportUntil=0;
    for(const m of world.mobs)delete m.kobuDebuffUntil;
    const allies=MareRankC.partyMembers({player:game,world,instance:game.area,view});
    for(const ally of session.kobuRecipients||[])delete (ally.status||ally).kobuSupportUntil;session.kobuRecipients=[];
    for(const flag of flags){
      if(flag.kind==='revolution'){
        if(X.affected(flag,world.hero,view,now))session.kobuSupportUntil=flag.until;
        if(game.party?.id||game.partyId)for(const ally of allies)if(ally&&ally.partyId===(game.party?.id||game.partyId)&&ally.instance===game.area&&ally.hp>0&&X.affected(flag,ally,ally.view,now)){const status=ally.status||ally;status.kobuSupportUntil=flag.until;session.kobuRecipients.push(ally);}
      }else for(const m of livingMobs())if(X.visible(m,flag.view))m.kobuDebuffUntil=flag.until;
    }
    if(akumaBackend&&flags.length)void akumaRequest('expansion-field',{instance:game.area,x:world.hero.x,y:world.hero.y,view,enemies:expansionEnemies()}).catch(()=>{});
  }
  function stepExpansion(dt){
    const now=Date.now(),X=MareRankCExpansion;
    for(const m of world.mobs)if(m.bisonStunUntil&&world.time>=m.bisonStunUntil){m.isStunned=MareRankB.stunned(m,world.time)||m.talentControl?.remaining>0;delete m.bisonStunUntil;}
    if(game.bisonHPScale&&!bisonShellActive()){game.hp=Math.max(0,game.hp/game.bisonHPScale);delete game.bisonHPScale;session.bisonShellUntil=0;}
    session.kobuFlags=(session.kobuFlags||[]).filter(f=>f.until>now);
    if(now>=(session.kobuTickAt||0)){refreshKobu(now);session.kobuTickAt=now+1000;}
    if(!session.kobuFlags.some(f=>f.kind==='revolution'))session.kobuSupportUntil=0;
    if(!session.kobuFlags.some(f=>f.kind==='deposition'))for(const m of world.mobs)delete m.kobuDebuffUntil;
    for(const shot of session.expansionShots||[]){if(world.time<shot.launch)continue;const was=shot.done;MareRankC.stepProjectile(shot,dt,world.mobs,(a,b)=>combatLine(a,b),(m,p)=>{p.resolved=true;expansionImpact(p,m);});if(!was&&shot.done&&!shot.resolved){shot.resolved=true;expansionImpact(shot,null);}}
    session.expansionShots=(session.expansionShots||[]).filter(p=>!p.done);
    session.expansionFx=(session.expansionFx||[]).filter(f=>X.effectFrame(f.kind,(world.time-f.started)*1000,'impact'));
    const a=session.bisonAction;if(!a)return;
    if(!isBisonForm()||game.hp<=0||MareRankC.controlled(world.hero,world.time)){session.bisonAction=null;return;}
    if(a.finished){if(world.time-a.started>=.67)session.bisonAction=null;return;}
    let budget=Math.min(640*dt,256-a.travel);
    while(budget>0&&!a.finished){const step=Math.min(8,budget),from={x:world.hero.x,y:world.hero.y},to={x:from.x+a.dx*step,y:from.y+a.dy*step};if(!navigator().clear(from,to)||!navigator().walkable(to.x,to.y)){session.bisonAction=null;return;}navigator().move(world.hero,a.dx*step,a.dy*step);a.travel+=distance(from,world.hero);budget-=step;
      const hit=livingMobs().find(m=>MareNeko.segmentHit(from,world.hero,m,24));
      if(hit){a.finished=true;a.visualHitAt=world.time;world.hero.walking=0;if(akumaBackend&&a.token)void akumaRequest('expansion-impact',{token:a.token,index:0,instance:game.area,x:hit.x,y:hit.y,enemies:expansionEnemies()}).catch(()=>{});outputDamage(hit,MareCharacters.damage({physical:a.attack,elemental:0},enemyArmor(hit)*(1-a.penetration),{type:'physical',multiplier:1.8}),false,{},a.wear);if(hit.alive){hit.talentControl={type:'stun',remaining:2};hit.isStunned=true;hit.bisonStunUntil=world.time+2;hit.telegraph=null;}}
    }
    if(a.travel>=256&&!a.finished)session.bisonAction=null;
  }
  async function useExpansionSkill(fruit,skill,manual,wear){
    const punchToken=session?.fruitAction?.token;
    const X=MareRankCExpansion,target=world.target?.alive?world.target:null,bison=fruit.id===X.rules.bison.id,bomu=fruit.id===X.rules.bomu.id;
    if(scene!=='hunt'||game.hp<=0||session.respawn>0||session.fruitCastPending||MareRankC.controlled(world.hero,world.time)||bisonSkillActive())return false;
    if(bison&&!isBisonForm())return false;
    if((bomu||bison&&skill.key==='1')&&(!target||distance(world.hero,target)>(bomu?384:256)||!combatLine(world.hero,target)))return false;
    const cdkey=MareAkuma.cooldownKey(fruit.id,skill.key),cost=skill.cost;if(game.energy<cost||Date.now()<(game.fruitCooldowns?.[cdkey]||0))return false;
    const point=skill.key==='2'&&!bison&&!bomu?(session.kobuGround||{x:world.hero.x,y:world.hero.y}):{x:world.hero.x,y:world.hero.y},view=expansionView();
    if(!X.visible(point,view)||!navigator().walkable(point.x,point.y))return false;
    const before=session,area=game.area,origin={x:world.hero.x,y:world.hero.y},stats=getFruitDerived();let response;session.fruitCastPending=true;
    try{
      if(akumaBackend){try{response=await akumaRequest('cast',{instance:area,...origin,enemies:expansionEnemies(),direction:zoanDirection(),skill_key:skill.key,energy:game.energy,physical_attack:stats.physical,target_id:target?.id,rank_c_context:{view,point,controlled:false,self:{hp:game.hp,maxHP:stats.maxHP}}});}catch(e){if(manual)toast(e.message,'danger');return false;}}
      if(!fruitIntentCurrent(punchToken)||session!==before||game.area!==area||scene!=='hunt'||game.hp<=0||MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id!==fruit.id)return false;
      session.expansionFruitId=fruit.id;
      if(bison&&skill.key==='1'){
        if(!target?.alive)return false;faceCombatTarget(target);cancelBasicAttack();travelPath=[];const d=distance(origin,target);session.bisonAction={wear,dx:(target.x-origin.x)/d,dy:(target.y-origin.y)/d,travel:0,started:world.time,attack:stats.physical,penetration:stats.penetration||0,token:response?.effect.token};
      }else if(bison){session.bisonShellUntil=response?.effect.expires_at?response.effect.expires_at*1000:Date.now()+30000;session.bisonShellStarted=Date.now();if(!game.bisonHPScale){game.bisonHPScale=1.2;game.hp*=1.2;}}
      else if(bomu){
        const d=distance(origin,target)||1,direction=[(target.x-origin.x)/d,(target.y-origin.y)/d],count=skill.key==='1'?6:2,group=Date.now()+'-'+Math.random();session.expansionShots ||= [];session.expansionFx ||= [];
        for(let index=0;index<count;index++){const p=MareRankC.projectile(origin,direction,null,stats.physical,false,activeMap());Object.assign(p,{wear,key:skill.key,index,group,launch:world.time+(skill.key==='2'?index*.18:0),penetration:stats.penetration||0,token:response?.effect.token});session.expansionShots.push(p);}
      }else{
        const kind=skill.key==='1'?'revolution':'deposition';session.kobuFlags=(session.kobuFlags||[]).filter(f=>f.kind!==kind);session.kobuFlags.push({kind,...point,started:Date.now(),until:Date.now()+skill.duration,view:X.flagArea(point,view)});refreshKobu(Date.now());session.kobuTickAt=Date.now()+1000;
      }
      game.energy-=response?.energy_spent??cost;game.fruitCooldowns ||= {};game.fruitCooldowns[cdkey]=response?.effect.ready_at?response.effect.ready_at*1000:Date.now()+effectiveFruitCooldown(skill,fruit.id)*1000;session.skillEnergySpent+=cost;session.skillUses[Number(skill.key)-1]++;saveGame();updateUI();return true;
    }finally{before.fruitCastPending=false;}
  }
  function drawExpansion(){
    const X=MareRankCExpansion;
    for(const flag of session.kobuFlags||[])X.drawEffect(ctx,flag.kind,flag.x,flag.y-32,Date.now()-flag.started,{width:64,mode:flag.kind==='deposition'?'hold':'loop'});
    if(!session.onlineFruitShots)for(const p of session.expansionShots||[])if(world.time>=p.launch)X.drawEffect(ctx,p.key==='1'?'breath':'bomb',p.x,p.y-24,p.elapsed*1000,{width:64,mode:'flight'});
    for(const f of session.expansionFx||[])X.drawEffect(ctx,f.kind,f.x,f.y,(world.time-f.started)*1000,{width:f.kind==='bomb'?256:96,mode:'impact',mirror:f.kind==='breath'});
  }
  function horuBuffActive(){return !!(game?.hp>0&&MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs)?.id===MareRankC.rules.horu.id&&session?.horuBuffUntil>Date.now());}
  function rankCFreeCasts(){return MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs)?.id===MareRankC.rules.mato.id&&MareRankC.marked(world.target)&&world.target.matoCharges>0;}
  function clearRankC(){if(!session)return;const active=session.horuBuffUntil>0||(session.rankCProjectiles||[]).length>0||world?.mobs?.some(m=>m.hasMatoMark);session.horuBuffUntil=0;session.rankCProjectiles=[];session.horuHealFx=[];if(world?.hero)world.hero.horuSpeedUntil=0;for(const m of world?.mobs||[])MareRankC.clearMark(m);if(active&&akumaBackend)void akumaRequest('end-protection',{}).catch(error=>console.warn('Efeitos Rank C não sincronizados:',error));}
  function stepRankC(dt){
    for(const mob of world.mobs)if(mob.hasMatoMark&&!MareRankC.marked(mob))MareRankC.clearMark(mob);
    for(const p of session.rankCProjectiles||[])MareRankC.stepProjectile(p,dt,world.mobs,(a,b)=>combatLine(a,b),(mob,shot)=>{
      if(akumaBackend&&shot.serverId)void akumaRequest('rank-c-impact',{projectile_id:shot.serverId,instance:game.area,x:shot.x,y:shot.y,target_id:mob.id,enemies:[{id:mob.id,x:mob.x,y:mob.y,alive:mob.alive,defense:enemyArmor(mob)}]}).catch(error=>console.warn('Impacto Mato não sincronizado:',error));
      outputDamage(mob,MareCharacters.damage({physical:shot.attack,elemental:0},enemyArmor(mob)*(1-shot.penetration),{type:'physical',multiplier:1.1}),false,{},shot.wear);
    });
    session.rankCProjectiles=(session.rankCProjectiles||[]).filter(p=>!p.done);
    session.horuHealFx=(session.horuHealFx||[]).filter(f=>Date.now()-f.started<MareRankC.effects.heal.duration/MareRankC.rules.horu.healPlaybackRate);
  }
  function retainRankCTarget(m){return (session.jikiShots||[]).some(p=>p.kind==='rocket'&&String(p.targetId)===String(m.id))||(session.rankBJobs||[]).some(j=>String(j.targetId)===String(m.id))||MareRankC.marked(m)||(session.rankCProjectiles||[]).some(p=>p.homing&&String(p.targetId)===String(m.id));}
  async function useRankCSkill(fruit,skill,manual,wear){
    const punchToken=session?.fruitAction?.token;
    if(scene!=='hunt'||session.respawn>0||game.hp<=0||session.fruitCastPending)return false;
    const horu=fruit.id===MareRankC.rules.horu.id,healing=horu&&skill.key==='2',controlled=MareRankC.controlled(world.hero,world.time),target=world.target?.alive?world.target:null,view={x:camera.x,y:camera.y,width:W,height:H};
    if(controlled&&!healing){if(manual)toast('Aguarde o fim do controle.');return false;}
    if(!horu&&skill.key==='2'&&(!target||!MareRankC.visible(target,view))){if(manual)toast('Selecione um inimigo visível.');return false;}
    const homing=!horu&&skill.key==='1'&&MareRankC.marked(target),free=homing&&target.matoCharges>0,cost=free?0:skill.cost,key=MareAkuma.cooldownKey(fruit.id,skill.key);
    if(game.energy<cost||!free&&Date.now()<(game.fruitCooldowns?.[key]||0)){if(manual)toast('Habilidade em recarga ou energia insuficiente.');return false;}
    const initial=session,area=game.area,position={x:world.hero.x,y:world.hero.y},stats=getFruitDerived(),d=target?[target.x-position.x,target.y-position.y]:zoanDirection(),length=Math.hypot(...d),direction=length>0?d.map(n=>n/length):zoanDirection();let response=null;
    session.fruitCastPending=true;
    try{
      if(akumaBackend){try{response=await akumaRequest('cast',{instance:area,x:position.x,y:position.y,enemies:livingMobs().map(m=>({id:m.id,x:m.x,y:m.y,hp:m.hp,alive:m.alive,defense:enemyArmor(m)})),direction,skill_key:skill.key,energy:game.energy,physical_attack:stats.physical,target_id:target?.id,rank_c_context:{view,controlled,penetration:stats.penetration||0,self:{hp:game.hp,maxHP:stats.maxHP}}});}catch(error){if(manual)toast(error.message,'danger');return false;}}
      if(!fruitIntentCurrent(punchToken)||session!==initial||scene!=='hunt'||game.area!==area||game.hp<=0||MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id!==fruit.id)return false;
      if(!horu&&skill.key==='2'&&(!target?.alive||!world.mobs.includes(target)))return false;
      if(horu&&skill.key==='1'){session.horuBuffUntil=response?.effect.expires_at?response.effect.expires_at*1000:Date.now()+30000;session.horuBuffStarted=Date.now();}
      else if(healing){
        cancelBasicAttack();classCombatController()?.reset(world.hero.direction);
        const self={id:game.akumaPlayerId||'hero',partyId:game.party?.id||game.partyId,instance:area,x:world.hero.x,y:world.hero.y,hp:game.hp,maxHP:getFruitDerived().maxHP,status:world.hero};
        const recipients=MareRankC.healParty(self,MareRankC.partyMembers({player:game,world,instance:area,view}),view);session.healingDone+=restoreHero(self.hp-game.hp,{ignoreEfficiency:true});
        session.horuHealFx ||= [];for(const member of recipients)session.horuHealFx.push({member:member===self?null:member,started:Date.now()});
      }else if(skill.key==='2'){for(const mob of world.mobs)MareRankC.clearMark(mob);MareRankC.mark(target);}
      else{const shot=MareRankC.projectile(position,direction,target,stats.physical,homing,activeMap());shot.wear=wear;shot.penetration=stats.penetration||0;shot.serverId=response?.effect.projectile_id;session.rankCProjectiles ||= [];session.rankCProjectiles.push(shot);if(free)target.matoCharges--;}
      game.energy=Math.max(0,game.energy-(response?.energy_spent??cost));session.skillEnergySpent+=response?.energy_spent??cost;session.skillUses[Number(skill.key)-1]++;
      game.fruitCooldowns ||= {};if(!free||target.matoCharges===0){game.fruitCooldowns[key]=Math.max(game.fruitCooldowns[key]||0,response?.effect.ready_at?response.effect.ready_at*1000:Date.now()+effectiveFruitCooldown(skill)*1000);}
      saveGame();updateUI();return true;
    }finally{initial.fruitCastPending=false;}
  }
  function currentFruitSkill(key){const id=MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs)?.id;return MareRankA.has(id)?MareRankA.skill(id,key??'1',session?.rankA,world.time):MareAkuma.activeSkill(id,key);}
  let rankAClearQueue=Promise.resolve();
  function clearRankA(){if(session?.rankA){const active=session.rankA.room||session.rankA.jobs.length||session.rankA.expansion?.dome||session.rankA.expansion?.jobs.length||session.rankA.expansion?.fields.length||session.rankA.expansion?.dots.length||session.rankA.rankS?.jobs.length||session.rankA.rankS?.burns.length;MareRankA.clear(session.rankA,world?.mobs||[]);if(active&&akumaBackend)rankAClearQueue=rankAClearQueue.then(()=>akumaRequest('rank-a-clear',{})).catch(()=>{});}}
  function rankAContext(fruit,key,target=world.target){return {fruit,key:String(key),now:world.time,epoch:Date.now(),hero:world.hero,target,enemies:world.mobs,stats:getFruitDerived(),view:{x:camera.x,y:camera.y,width:W,height:H},path:(a,b)=>navigator().path(a,b),clear:combatLine,move(m,dx,dy){const nav=navigator(),length=Math.hypot(dx,dy),n=Math.ceil(length/4),from={x:m.x,y:m.y};for(let i=0;i<n;i++){const next={x:m.x+dx/n,y:m.y+dy/n};if(!nav.clear(m,next))break;const before={x:m.x,y:m.y};nav.move(m,dx/n,dy/n);if(distance(before,m)<.01)break;}return distance(from,m);},walkable:p=>navigator().walkable(p.x,p.y),heal(ratio){game.hp=Math.min(getFruitDerived().maxHP,game.hp+getFruitDerived().maxHP*ratio);},onSwap(){cancelBasicAttack();classCombatController()?.reset(world.hero.direction);travelPath=[];lobbyDestination=null;pursuit=new WeakMap();world.hero.walking=0;camera.update(world.hero,activeMap(),0,true);},damage(m,power,mult,magic,pen,absolute){return MareRankA.damage({...m,defense:enemyArmor(m),magicDefense:enemyArmor(m,true)},power,mult,magic,pen,absolute);},hit(m,amount,flags){if(akumaBackend&&flags.token)void akumaRequest('rank-a-impact',{token:flags.token,event_key:flags.eventKey,context:{hero:{x:world.hero.x,y:world.hero.y},impact_point:flags.impactPoint,effect_age:flags.effectAge},instance:game.area,enemies:rankBEnemies(),target_id:m.id}).catch(e=>console.warn('Impacto Rank A:',e.message));const {wear,...visual}=flags;outputDamage(m,amount,false,{exclusive:true,skillKey:String(key),...visual},wear);}};}
  function stepRankA(){if(!session.rankA)return;const id=MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id;if(session.rankAFruitId!==id||scene!=='hunt'||game.hp<=0||session.respawn>0){clearRankA();return;}if(session.rankA.room?.realUntil<=Date.now())session.rankA.room=null;if(MareRankC.controlled(world.hero,world.time))session.rankA.jobs=[];MareRankA.step(session.rankA,rankAContext(id,'1'));}
  async function useRankASkill(fruit,key,manual,wear){
    const punchToken=session?.fruitAction?.token;
    const state=session.rankA ||= MareRankA.create(),skill=MareRankA.skill(fruit.id,key,state,world.time),cd=MareRankA.cooldownKey(fruit.id,key,state,world.time);
    if(!skill||scene!=='hunt'||game.hp<=0||session.respawn>0||session.fruitCastPending||MareRankC.controlled(world.hero,world.time))return false;
    if(game.energy<skill.cost||Date.now()<(game.fruitCooldowns?.[cd]||0)){if(manual)toast(game.energy<skill.cost?'Energia insuficiente.':'Habilidade em recarga.');return false;}
    if(fruit.id===MareRankS.rules.phoenix.id&&!game.zoanTransformed){if(manual)toast('Transforme-se para usar esta habilidade.');return false;}
    const barrier=session.fruitAction?.bariTarget,selectedTarget=barrier?world.mobs.find(m=>m.id===barrier.id)||null:world.target;
    const context=()=>({...rankAContext(fruit.id,key,selectedTarget),...(barrier?{bariTargetId:barrier.id}:{})});
    if(!MareRankA.valid(state,context())){if(manual)toast('Selecione um alvo válido ao alcance e com caminho livre.');return false;}
    const initial=session,area=game.area;
    const castCurrent=()=>fruitIntentCurrent(punchToken)&&session===initial&&scene==='hunt'&&area===game.area&&game.hp>0&&game.energy>=skill.cost
      &&(barrier?world.mobs.includes(selectedTarget)&&MareRankA.valid(state,context()):world.target===selectedTarget)
      &&MareRankA.skill(fruit.id,key,state,world.time)?.name===skill.name&&MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id===fruit.id;
    session.fruitCastPending=true;try{
      await akumaInitPending;await rankAClearQueue;
      if(!castCurrent())return false;
      const rankSTargeted=[MareRankS.rules.gura.id,MareRankS.rules.hie.id,MareRankS.rules.phoenix.id].includes(fruit.id)&&selectedTarget&&!(fruit.id===MareRankS.rules.gura.id&&key==='2');
      const aim=barrier?.atStart??selectedTarget,origin=barrier?.origin??world.hero;
      const delta=(rankSTargeted||barrier)?[aim.x-origin.x,aim.y-origin.y]:null;
      const length=delta?Math.hypot(...delta):0;
      const castDirection=length>0?delta.map(v=>v/length):MareRankA.direction(world.hero);
      let response;
      if(akumaBackend){
        const enemies=rankBEnemies(),stats=getFruitDerived();
        if(barrier){const target=enemies.find(m=>m.id===barrier.id);if(target)Object.assign(target,barrier.atStart);}
        response=await akumaRequest('cast',{instance:area,direction:castDirection,x:origin.x,y:origin.y,enemies,skill_key:String(key),energy:game.energy,physical_attack:stats.physical,target_id:selectedTarget?.id,rank_c_context:{special_attack:stats.elemental,attack:stats.attack,magic_penetration:stats.magicPen||0,controlled:false}});
      }
      if(!castCurrent())return false;
      if((rankSTargeted||barrier)&&selectedTarget)faceCombatTarget(selectedTarget);
      if(!MareRankA.cast(state,{...context(),wear,token:response?.effect.token}))return false;
      if(fruit.id===MareRankA.rules.ope.id&&skill.name==='ROOM'){state.room.realUntil=Date.now()+30250;world.fx.push({x:world.hero.x,y:combatHudBox(world.hero,60,game.name).nameY-30,text:'ROOOM!',color:'#ff9d32',size:22,life:2,max:2});}
      session.rankAFruitId=fruit.id;game.energy=Math.max(0,game.energy-(response?.energy_spent??skill.cost));game.fruitCooldowns ||= {};game.fruitCooldowns[cd]=response?.effect.ready_at?response.effect.ready_at*1000:Date.now()+effectiveFruitCooldown(skill,fruit.id)*1000;session.skillUses[Number(key)-1]++;session.skillEnergySpent+=skill.cost;saveGame();updateUI();return true;
    }catch(error){if(manual)toast(error.message,'danger');return false;}finally{initial.fruitCastPending=false;}
  }
  let fruitIntentSequence=0;
  const fruitIntentCurrent=token=>token===undefined||session?.fruitAction?.token===token;
  function fruitPunchPose(){const a=session?.fruitAction;if(a?.online)a.elapsed=world.time-a.started;return a&&(!a.online||world.time<a.until)&&a.area===(isOnlinePvpCombat()?mapKey():game.area)&&a.fruit===MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs)?.id&&game.hp>0?{locked:true,action:'attack-unarmed',direction:a.direction,elapsed:a.elapsed,progress:Math.min(.999,a.elapsed/MareCombatPolicy.punch.duration)}:null;}
  function actionLocked(){return !!(!ONLINE_GAME&&fruitPunchPose()||session?.fruitCastPending||basicAttackPose()||classCombatController()?.locked()||world.time<(session?.onlineActionUntil||0));}
  function stepFruitPunch(dt){
    const a=session?.fruitAction;if(!a||a.online)return;
    if(scene!=='hunt'||game.hp<=0||session.respawn>0||a.area!==game.area||a.fruit!==MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id||MareRankC.controlled(world.hero,world.time)&&!MareCombatPolicy.cleansesControl(a.fruit,a.key)){session.fruitAction=null;a.resolve(false);return;}
    a.elapsed+=dt;world.hero.walking=0;world.hero.direction=a.direction;
    if(!a.hit&&a.elapsed>=MareCombatPolicy.punch.impact){a.hit=true;void performFruitSkill(a.manual,a.key,a.wear).then(ok=>{a.done=true;a.result=ok;},()=>{a.done=true;a.result=false;});}
    if(a.done&&a.elapsed>=MareCombatPolicy.punch.duration&&session.fruitAction===a){session.fruitAction=null;a.resolve(a.result);}
  }
  async function useFruitSkill(manual=false,key=null){
    if(duelBlocks('akuma'))return false;
    const fruit=MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs),skill=currentFruitSkill(key);key=String(key??skill?.key??'1');
    if(!skill||actionLocked()||(scene!=='hunt'&&!isOnlinePvpCombat())||game.hp<=0||session.respawn>0||MareRankC.controlled(world.hero,world.time)&&!MareCombatPolicy.cleansesControl(fruit?.id,key))return false;
    if(ONLINE_GAME){
      if(!MareAkuma.isZoan(fruit)){
        const direction=world.target?.alive?combatDirection(world.target):world.hero.direction;
        combatArtReady({action:'attack-unarmed',direction,weaponless:true,prioritize:true});
      }
      return performFruitSkill(manual,key);
    }
    if(MareAkuma.isZoan(fruit))return performFruitSkill(manual,key,captureWear());
    const special=key==='1'&&(fruit.id===MareHoya.rules.id&&hoyaActive()||fruit.id===MareJiki.rules.id&&session.jikiCharge),free=fruit.id===MareRankC.rules.mato.id&&key==='1'&&MareRankC.marked(world.target)&&world.target?.matoCharges>0;
    if(MareRankS.silenced(world.hero,world.time)||game.energy<(free||special?0:skill.cost||0))return false;
    const cd=MareRankA.has(fruit.id)?MareRankA.cooldownKey(fruit.id,key,session.rankA,world.time):MareAkuma.cooldownKey(fruit.id,key);
    if(!free&&!special&&Date.now()<(game.fruitCooldowns?.[cd]||0))return false;
    const targetedBarrier=globalThis.MareRankAExpansion.bariTargeted(fruit.id,key);
    if(targetedBarrier&&!MareRankA.valid(session.rankA||MareRankA.create(),rankAContext(fruit.id,key))){
      if(manual)toast('Selecione um alvo válido a até 4 tiles e com caminho livre.');
      return false;
    }
    if(world.target?.alive)faceCombatTarget(world.target);
    if(!targetedBarrier&&MareRankA.has(fruit.id)&&!MareRankA.valid(session.rankA||MareRankA.create(),rankAContext(fruit.id,key)))return false;
    const bariTarget=targetedBarrier?{id:world.target.id,atStart:{x:world.target.x,y:world.target.y},origin:{x:world.hero.x,y:world.hero.y}}:null;
    world.hero.walking=0;return new Promise(resolve=>{session.fruitAction={token:++fruitIntentSequence,fruit:fruit.id,key,manual,area:game.area,direction:world.hero.direction,elapsed:0,hit:false,done:false,resolve,wear:captureWear(),bariTarget};});
  }
  async function performFruitSkill(manual=false,key=null,wear=null){
    const punchToken=session?.fruitAction?.token;
    if(ONLINE_GAME){const skill=currentFruitSkill(key);if(!skill)return false;const payload={key:String(key??skill.key)};if(game.equipment.akuma_no_mi?.fruitId===MareRankCExpansion.rules.kobu.id&&payload.key==="2"&&session.kobuGround)payload.point={...session.kobuGround};return onlineWorldCommand("fruit.cast",payload);}
    if(MareRankS.silenced(world.hero,world.time)){if(manual)toast('Suas habilidades de Akuma no Mi estão silenciadas.','danger');return false;}
    const fruit=MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs),skill=currentFruitSkill(key);
    if(skill&&MareRankA.has(fruit?.id))return useRankASkill(fruit,String(key??skill.key),manual,wear);
    if(skill&&fruit?.id===MareRyu.rules.id)return useRyuSkill(fruit,skill,manual,wear);
    if(skill&&fruit?.id===MareJiki.rules.id)return useJikiSkill(fruit,skill,manual,wear);
    if(skill&&fruit?.id===MareHoya.rules.id)return useHoyaSkill(fruit,skill,manual,wear);
    if(skill&&MareRankB.has(fruit?.id))return useRankBSkill(fruit,skill,manual,wear);
    if(skill&&MareRankCExpansion.has(fruit?.id))return useExpansionSkill(fruit,skill,manual,wear);
    if(skill&&[MareRankC.rules.horu.id,MareRankC.rules.mato.id].includes(fruit?.id))return useRankCSkill(fruit,skill,manual,wear);
    if(!skill||scene!=='hunt'||session.respawn>0||game.hp<=0||session.fruitCastPending||nekoSkillActive()||ushiSkillActive()||ryuSkillActive()||wolfSkillActive()||bisonSkillActive())return false;
    if(fruit.id==='akuma_neko_leopard'&&world.hero.talentControl?.remaining>0){if(manual)toast('Aguarde o fim do controle para usar a habilidade.');return false;}
    const wolfTarget=fruit.id===MareWolf.rules.id&&skill.key==='1'?world.target:null;
    if(fruit.id===MareWolf.rules.id&&(world.hero.talentControl?.remaining>0||skill.key==='1'&&(!wolfTarget?.alive||distance(world.hero,wolfTarget)>MareWolf.rules.range||distance(world.hero,wolfTarget)<1||!navigator().clear(world.hero,wolfTarget)))){if(manual)toast('Selecione um alvo vivo a até 4 passos e aguarde o fim do controle.');return false;}
    const doruTarget=fruit.id===MareDoru.rules.id?world.target:null;
    if(fruit.id===MareDoru.rules.id&&(world.hero.talentControl?.remaining>0||!doruTarget?.alive||distance(world.hero,doruTarget)>MareDoru.rules.range||distance(world.hero,doruTarget)<1)){if(manual)toast('Selecione um alvo vivo a até 4 passos.');return false;}
    const doruDirection=doruTarget?[(doruTarget.x-world.hero.x)/distance(world.hero,doruTarget),(doruTarget.y-world.hero.y)/distance(world.hero,doruTarget)]:null,doruPower=fruit.id===MareDoru.rules.id?getFruitDerived().attack:null;
    const ushiTarget=fruit.id===MareUshi.rules.id&&skill.key==='1'?world.target:null;
    if(fruit.id===MareUshi.rules.id&&(world.hero.talentControl?.remaining>0||skill.key==='1'&&(!ushiTarget?.alive||distance(world.hero,ushiTarget)>MareUshi.rules.range||!combatLine(world.hero,ushiTarget)))){if(manual)toast('Selecione um alvo vivo ao alcance e aguarde o fim do controle.');return false;}
    const nekoTarget=fruit.id==='akuma_neko_leopard'?world.target:null;
    if(fruit.id==='akuma_neko_leopard'&&(!nekoTarget?.alive||distance(world.hero,nekoTarget)>(skill.key==='1'?MareNeko.rules.dashRange:MareNeko.rules.comboRange)||!(skill.key==='1'?navigator().clear(world.hero,nekoTarget):combatLine(world.hero,nekoTarget))||skill.key==='1'&&distance(world.hero,nekoTarget)<1)){if(manual)toast('Selecione um alvo vivo e ao alcance.','danger');return false;}
    if(game.energy<(skill.cost||0)){if(manual)toast('Energia insuficiente.','danger');return false;}
    if(MareAkuma.isZoan(fruit)&&!game.zoanTransformed){if(manual)toast('Transforme-se para usar esta habilidade.');return false;}
    const cooldownId=MareAkuma.cooldownKey(fruit.id,skill.key);
    if(Date.now()<(game.fruitCooldowns?.[cooldownId]||0)){if(manual)toast('Habilidade em recarga.');return false;}
    const castingSession=session,castArea=game.area,castPosition={x:world.hero.x,y:world.hero.y};
    session.fruitCastPending=true;
    try{
    const target=fruit.id==='akuma_inu_dachshund'?livingMobs().filter(m=>distance(m,world.hero)<=130&&combatLine(world.hero,m)).sort((a,b)=>distance(a,world.hero)-distance(b,world.hero))[0]:null;
    if(fruit.id==='akuma_inu_dachshund'&&!target){if(manual)toast('Nenhum alvo próximo para morder.');return false;}
    const beriSpheres=fruit.id==='akuma_beri_beri'?captureBeriSprite():null;
    if(fruit.id==='akuma_beri_beri'&&!beriSpheres){if(manual)toast('Aguarde o carregamento da sprite para usar esta habilidade.');return false;}
    let serverEffect=null;if(akumaBackend){try{await akumaCorpseQueue;const response=await akumaRequest('cast',{instance:castArea,x:castPosition.x,y:castPosition.y,enemies:livingMobs().map(m=>({id:m.id,x:m.x,y:m.y,alive:m.alive,defense:enemyArmor(m),facing:m.emberFacing||'south'})),direction:doruDirection||zoanDirection(),skill_key:skill.key,energy:game.energy,physical_attack:doruPower??getFruitDerived().physical,target_id:wolfTarget?.id??ushiTarget?.id??nekoTarget?.id,crit_multiplier:getFruitDerived().critMultiplier||1.65});serverEffect=response.effect;}catch(error){if(manual)toast(error.message,'danger');return false;}}
    if(!fruitIntentCurrent(punchToken)||session!==castingSession||scene!=='hunt'||game.area!==castArea||game.hp<=0||MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id!==fruit.id)return false;
    if(game.zoanTransformed&&!(skill.key==='2'&&[MareWolf.rules.id,MareUshi.rules.id].includes(fruit.id)))cancelBasicAttack();
    if(fruit.id===MareWolf.rules.id){
      if(!isWolfForm()||world.hero.talentControl?.remaining>0)return false;
      if(skill.key==='1'){faceCombatTarget(wolfTarget);travelPath=[];world.hero.walking=0;world.hero.attackAnim=0;session.wolfAction={wear,phase:'charge',targetId:wolfTarget.id,started:world.time,travel:0,attack:getFruitDerived().physical,dx:zoanDirection()[0],dy:zoanDirection()[1]};}
      else{session.wolfAuraStartedAt=Date.now();session.wolfAuraUntil=serverEffect?.expires_at?serverEffect.expires_at*1000:Date.now()+MareWolf.rules.auraDuration;retimeAttack(session.basicAttack?.clock,getFruitDerived().speed);syncBasicAttackVisual();}
    }else if(fruit.id===MareDoru.rules.id){
      faceCombatTarget(doruTarget);session.doruProjectiles ||= [];session.doruProjectiles.push({...MareDoru.create(skill.key,castPosition,doruDirection,doruPower,serverEffect?.projectile_id),wear});
    }else if(fruit.id===MareUshi.rules.id){
      if(!isUshiForm()||world.hero.talentControl?.remaining>0)return false;
      if(skill.key==='1'){faceCombatTarget(ushiTarget);travelPath=[];world.hero.walking=0;world.hero.attackAnim=0;session.ushiAction={wear,targetId:ushiTarget.id,hit:false,direction:zoanDirection(),started:world.time};}
      else{session.ushiBuffStartedAt=Date.now();session.ushiBuffUntil=serverEffect?.expires_at?serverEffect.expires_at*1000:Date.now()+MareUshi.rules.duration;}
    }else if(fruit.id==='akuma_neko_leopard'){
      faceCombatTarget(nekoTarget);travelPath=[];world.hero.walking=0;world.hero.attackAnim=0;
      if(skill.key==='1'){
        const dx=nekoTarget.x-world.hero.x,dy=nekoTarget.y-world.hero.y,length=Math.hypot(dx,dy);
        if(length<1)return false;
        session.nekoAction={wear,kind:'dash',targetId:nekoTarget.id,dx:dx/length,dy:dy/length,remaining:Math.min(MareNeko.rules.dashRange+MareNeko.rules.dashBeyond,length+MareNeko.rules.dashBeyond),hit:false,started:world.time};
      }else{session.nekoAction={wear,kind:'combo',targetId:nekoTarget.id,x:nekoTarget.x,y:nekoTarget.y-24,nextHit:0,started:world.time};stepNekoAction(0);}
    }else if(fruit.id==='akuma_supa_supa'){
      playOrangeSfx(skill.key==='1'?'supa-espiral-cortante':'supa-retaliacao-metalica');
      if(skill.key==='1'){
        const ids=serverEffect?new Set(serverEffect.target_ids.map(String)):null;
        const targets=ids?livingMobs().filter(m=>ids.has(String(m.id))):MareAkuma.supaTargets(castPosition,livingMobs());
        for(const mob of targets)outputDamage(mob,serverEffect?serverEffect.hits.find(hit=>String(hit.id)===String(mob.id)).damage:MareCharacters.damage(getFruitDerived(),enemyArmor(mob),{type:'physical',multiplier:skill.damage_multiplier}),false,{},wear);
        const duration=MareSupaArt.animations.slash.duration/1000;
        world.fx.push({x:castPosition.x,y:castPosition.y-32,supaVfx:'slash',startedAt:Date.now(),life:duration,max:duration});
      }else{session.supaShieldStartedAt=Date.now();session.supaShieldUntil=serverEffect?.expires_at?serverEffect.expires_at*1000:session.supaShieldStartedAt+MareAkuma.supaRules.duration;}
    }else if(fruit.id==='akuma_kuku_kuku'){
      const corpses=world.corpses.filter(c=>c.instance===game.area).sort((a,b)=>Math.hypot(a.x-world.hero.x,a.y-world.hero.y)-Math.hypot(b.x-world.hero.x,b.y-world.hero.y));
      const corpse=serverEffect?world.corpses.find(c=>String(c.id)===String(serverEffect.id))||serverEffect:corpses[0];if(!corpse){if(manual)toast('Nenhum monstro abatido nesta área.');return false;}
      world.corpses=world.corpses.filter(c=>String(c.id)!==String(corpse.id));world.food.push({id:corpse.id,x:corpse.x,y:corpse.y,readyAt:world.time+.75,expires:Infinity});world.fx.push({x:corpse.x,y:corpse.y,fruit:'akuma_kuku_kuku',life:.75,max:.75});
    }else if(fruit.id==='akuma_beri_beri'){
      session.beriSpheres=beriSpheres;session.fruitInvulnerable=1.5;session.fruitBurst=1.5;world.hero.visible=false;
      if(serverEffect){for(const moved of serverEffect.enemies){const mob=world.mobs.find(m=>m.id===moved.id&&m.alive);if(mob)navigator().move(mob,moved.x-mob.x,moved.y-mob.y);}}else for(const mob of livingMobs().filter(m=>distance(m,world.hero)<=130)){const dx=mob.x-world.hero.x,dy=mob.y-world.hero.y,d=Math.max(1,Math.hypot(dx,dy));navigator().move(mob,dx/d*65,dy/d*65);}
    }else if(fruit.id==='akuma_tori_albatroz'){
      game.zoanAltitudeUntil=Date.now()+5000;session.zoanActionUntil=world.time+.75;
      world.fx.push({x:world.hero.x,y:world.hero.y,zoanVfx:fruit.id,followHero:true,loop:true,life:5,max:5});
    }else if(fruit.id==='akuma_uma_uma'){
      const [dx,dy]=serverEffect?.direction||zoanDirection();session.zoanVisualHitAt=null;session.zoanDash={wear,dx,dy,remaining:Math.min(256,serverEffect?.distance||256),hitId:serverEffect?.hit_id??null,hit:false};session.zoanActionUntil=world.time+.75;
      world.fx.push({x:world.hero.x,y:world.hero.y,zoanVfx:fruit.id,followHero:true,life:2/3,max:2/3});
    }else if(fruit.id==='akuma_inu_dachshund'){
      const victim=world.mobs.find(m=>m.id===(serverEffect?.target_id??target.id)&&m.alive);
      if(victim){faceCombatTarget(victim);const d=Math.max(1,distance(world.hero,victim));navigator().move(world.hero,(victim.x-world.hero.x)/d*Math.max(0,d-35),(victim.y-world.hero.y)/d*Math.max(0,d-35));victim.zoanSlow={remaining:3,percent:.30};victim.zoanDefense={remaining:3,percent:.05};outputDamage(victim,MareCharacters.damage(getFruitDerived(),enemyArmor(victim),{type:'physical',multiplier:.85}),false,{},wear);world.fx.push({x:victim.x,y:victim.y,zoanVfx:fruit.id,life:2/3,max:2/3});}session.zoanActionUntil=world.time+.75;
    }
    game.energy=Math.max(0,game.energy-(skill.cost||0));session.skillEnergySpent+=skill.cost||0;
    if(Number(skill.key)<=2)session.skillUses[Number(skill.key)-1]++;
    game.fruitCooldowns ||= {};const effectiveCooldown=effectiveFruitCooldown(skill,fruit.id);game.fruitCooldowns[cooldownId]=Date.now()+effectiveCooldown*1000;session.fruitCooldown=effectiveCooldown;saveGame();updateUI();return true;
    }finally{castingSession.fruitCastPending=false;}
  }
  const forgeUI={tab:'upgrade',itemId:null,transferSourceId:'',transferTargetId:'',transferSlot:'source',successItemId:'',protectionItemId:'',pearlItemId:'',socket:0,fusionId:'pearl_for_1',fusionMode:'equipment',fusionIds:Array(MareForge.equipmentFusionCount).fill(null),pearlFusionIds:Array(5).fill(null),dismantleIds:[],pearlFilters:{},outputSlot:'weapon',reforgeMode:'line',filters:{},page:0,list:false};
  let forgeOutcome=null,forgeFusionStamp='';
  let inventoryFeedback=null,attributeSuccessUntil=0,forgeFeedback=null,rewardTimer=null;
  let factionShowcase=false,showcaseAction='idle',showcaseDirection='south';
  window.addEventListener('mare-faction-sprite-ready',()=>{if(game){renderPortrait();if($('inventorySprite'))drawInventoryAvatar($('inventorySprite'),{force:true});drawCharacterStatusPreview();}});
  window.addEventListener('mare-zoan-sprite-ready',()=>{if(game){renderPortrait();if($('inventorySprite'))drawInventoryAvatar($('inventorySprite'),{force:true});drawCharacterStatusPreview();}});
  let impelRun=null,dungeonRun=null,selectedDungeon='alvida',dungeonCraftDraft=null;
  let scene = 'lobby', lobbyDestination = null, lobbyAction = null;
  const npcs = [
    {name:'Luffy',x:340,y:206,kind:'hunt',art:'luffy',visualWidth:43,visualHeight:105},
    {name:'Shimotsuki Kozaburo',x:660,y:404,kind:'forge',art:'ryuma',sprite:'shimotsuki-kozaburo',visualWidth:54,visualHeight:105},
    {name:'Nami',x:660,y:206,kind:'contracts',art:'nami',visualWidth:40,visualHeight:105},
    {name:'Donquixote',x:340,y:404,kind:'shop',art:'donquixote',visualWidth:72,visualHeight:105}
  ];
  for(const npc of npcs)Object.assign(npc,(globalThis.MareLobby?.npcs||MareIsland.npcs)[npc.art]);
  const forgeNpcName=npcs.find(npc=>npc.kind==='forge').name;
  const islandImages={};
  for(const [key,data] of Object.entries(MareIslandAssets)){
    const image=new Image();image.src=data.url;image.addEventListener('load',()=>{delete expandedAtlas.lobby;});islandImages[key]=image;
  }
  const islandBuildings=new Image();islandBuildings.src='pixellab-pip-generations/ilha-porto-20261018/port-buildings.png';
  const harborArt=new Image();if(globalThis.MareHarborArt)harborArt.src=MareHarborArt.url;
  const npcArt=Object.fromEntries(npcs.map(npc=>{
    const image=new Image();
    image.src='assets/npcs/'+(npc.sprite||npc.art)+'-map.png';
    return [npc.art,image];
  }));
  const seeded = (x,y,extra=0) => { let n = Math.sin(x*127.1+y*311.7+extra*39.81)*43758.5453; return n-Math.floor(n); };
  function newItem(def,level=1,rolled=false,forcedRarity=null){
    const item={id:'it'+Date.now().toString(36)+(world.nextID++).toString(36),def:itemDefs.indexOf(def),level:Math.max(1,level),plus:0,locked:false,obtainedAt:Date.now()};
    if(def.kind==='visual-completo'){item.level=1;return item;}
    if(def.type==='akuma_no_mi'){Object.assign(item,{type:'akuma_no_mi',fruitId:def.fruitId,rank:def.rank,rarity:def.rarity});return item;}
    if(def.kind==='pearl')item.pearlId=def.pearlId;else item.rarity=def.fixedRarity?def.rarity:(forcedRarity||(rolled?MareTalentCombat.rarity(Math.random,game?getDerived().rareChance*(MareUltimates.selected(game)==='underworld'?2:1):0):def.rarity));
    return MareForge.generateItem(item,itemDefs,Math.random,{source:'catalog'});
  }
  function eligibleGearForDrop(rarity,world=false){
    const worldAllowed=!world||MarePrison.canDrop('equipment','world');
    return itemDefs.filter(d=>worldAllowed&&!d.kind&&d.type!=='akuma_no_mi'&&d.rarity===rarity&&d.rarity!=='supreme'&&d.rarity!=='legendary');
  }
  function itemBase(item){return itemDefs[item?.def]||itemDefs[0];}
  function itemRarity(item){if(MareVisualCompleto.isVisual(item,itemDefs))return null;const fruit=MareAkuma.itemData(item,itemDefs);return fruit?MareAkuma.rarityFor(fruit):item?.rarity||itemBase(item).rarity;}
  function itemStats(item){return MareForge.itemStats(item,itemDefs);}
  function starterWeapon(cls){return {sword:0,brawler:2,gunner:4,rogue:12,cyborg:14,strategist:16,healer:healerWeaponIndex}[cls]??0;}
  function createGame(name, cls) {
    world.nextID=1;
    const initialWeapon = starterWeapon(cls);
    const g={version:VERSION,talentVersion:MareTalents.VERSION,talentLegacyBudget:0,name,classId:cls,factionId:selectedFaction,level:1,xp:0,xpCurveVersion:MareCharacterCatalog.xpCurveVersion,gold:120,hp:0,energy:0,inventory:[],warehouse:[],equipment:Object.fromEntries([...inventorySlotsLeft,...inventorySlotsRight].map(key=>[key,null])),potions:4,materials:0,stats:{kills:0,crab:0,bandit:0,spirit:0,boss:0,damage:0,goldEarned:0,xpEarned:0},claimed:[],area:'beach',created:Date.now(),totalPlay:0,hasSeenBoss:false,preferences:{hideItems:false}};
    Object.assign(g,MareCharacters.migrate(g),{forgeVersion:MareForge.VERSION,forgeSeq:0,forgeHistory:[],cosmetics:MareCosmetics.normalize()});
    g.equipment.weapon = newItem(itemDefs[initialWeapon]); g.equipment.coat = newItem(itemDefs[6]); g.inventory.push(newItem(itemDefs[8])); g.hp=getDerived(g).maxHP;g.energy=getDerived(g).maxEnergy;
    return MareBossDungeons.migrate(MareHierarchy.migrate(MareAkuma.migrate(MareHaki.migrate(MareTalents.migrate(MarePrison.migrate(MareHunt.migrate(g)))))));
  }
  function getDerived(g=game,runtime=g===game?session?.talents:null) {
    if(!g)return{maxHP:100,maxEnergy:80,attack:0,defense:0,crit:0,speed:1,range:50,power:0};
    const gear=MareAkuma.applyGear(MareForge.aggregate(g.equipment,itemDefs,g.level),g.equipment?.akuma_no_mi,itemDefs);
    gear.akumaRegistered=MareAkuma.passiveCount(g);
    const stats=MareHaki.stats(MareTalents.applyStats(MareCharacters.derive(g,classes[g.classId],factions[g.factionId]||factions.pirate,gear,{crewVitality:ONLINE_GAME?.data?.online.combatPreview?.crewVitality||0}),g,runtime),g,runtime&&g===game?session?.haki:null);
    Object.assign(stats,MareAkumaPassives.apply(stats,MareAkuma.itemData(g.equipment?.akuma_no_mi,itemDefs)?.id,{magic:!!MareCharacters.roles[g.classId].magic,healer:g.classId==='healer'}));
    if(g.zoanTransformed&&MareAkuma.isZoan(MareAkuma.itemData(g.equipment?.akuma_no_mi,itemDefs))){stats.range=[MareUshi.rules.id,MareWolf.rules.id,MareRyu.rules.id].includes(g.equipment.akuma_no_mi.fruitId)?96:65;stats.attack=stats.physical;if(g.equipment.akuma_no_mi.fruitId==='akuma_tori_albatroz'&&Date.now()<(g.zoanAltitudeUntil||0)){stats.moveSpeed*=1.30;stats.huntSpeed*=1.30;}}
    stats.magicDefense=stats.magicDefense??stats.defense;
    stats.physicalDamageReduction=MareAkuma.itemData(g.equipment?.akuma_no_mi,itemDefs)?.id===MareRankB.rules.beta.id?.3:0;
    stats.isImmuneToExplosions=MareAkuma.itemData(g.equipment?.akuma_no_mi,itemDefs)?.id===MareRankCExpansion.rules.bomu.id;
    if(runtime&&g===game&&bisonShellActive()){stats.maxHP*=1.2;stats.defense*=1.35;stats.magicDefense*=1.35;}
    if(runtime&&g===game&&session.kobuSupportUntil>Date.now()){stats.physical*=1.2;stats.elemental*=1.2;stats.defense*=1.2;stats.magicDefense*=1.2;stats.crit=Math.min(.65,stats.crit+.1);stats.attack=g.zoanTransformed||!MareCharacters.roles[g.classId].magic?stats.physical:stats.elemental;}
    if(runtime&&g===game&&horuBuffActive()){stats.physical*=1.3;stats.elemental*=1.3;stats.defense*=1.3;stats.magicDefense*=1.3;stats.attack=MareCharacters.roles[g.classId].magic?stats.elemental:stats.physical;}
    if(runtime&&g===game&&world?.hero?.horuSpeedUntil>Date.now()){stats.moveSpeed*=1.25;stats.huntSpeed*=1.25;}
    if(runtime&&g===game&&wolfAuraActive())stats.speed*=1+MareWolf.rules.attackSpeed;
    if(runtime&&g===game&&session?.rankA?.rankS?.jobs.some(j=>j.kind==='guraBuff'&&world.time<j.until)){stats.physical*=1.6;stats.elemental*=1.6;stats.attack*=1.6;stats.defense*=1.6;stats.magicDefense*=1.6;}
    if(runtime&&g===game&&MareRankA.roomActive(session?.rankA,world.time)){stats.physical*=1.3;stats.elemental*=1.3;stats.attack*=1.3;stats.defense*=1.3;stats.magicDefense*=1.3;stats.speed*=1.3;}
    const finalStats=MareAttributeRules.finalize(stats,ONLINE_GAME&&g===game?0:g.hierarchyTier);
    return ONLINE_GAME&&g===game?MareOnlineGameUI.derived(finalStats,ONLINE_GAME.data):MareCombatBalance.combatStats(finalStats,{classId:g.classId,level:g.level,combatMode:'pve'},g===game?session:null);
  }
  function xpNeeded(level){if(ONLINE_GAME)return Number(ONLINE_GAME.data?.online?.progression?.xpForNextLevel||1);return MareCharacterCatalog.xpNeeded(level);}
  let bountySnapshot,bountyCheck=0,bountyCharacter;
  function playerBounty(){
    if(ONLINE_GAME)return ONLINE_GAME.data?.online.bounty??null;
    if(!game)return null;
    const now=performance.now();
    if(bountyCharacter===game.characterId&&now<bountyCheck)return bountySnapshot;
    bountyCheck=now+1000;bountyCharacter=game.characterId;
    const haki=MareHakiProgression.ids.filter(id=>MareHakiProgression.learned(game,id)).length;
    bountySnapshot=MareBounty.calculate({
      power:getDerived(game,null).power,level:game.level,hierarchy:game.hierarchyTier,hierarchyMax:MareHierarchy.titles[game.factionId]?.length,
      impel:game.impelDown?.cleared,impelMax:MarePrison.FLOOR_COUNT,haki,
      achievements:MareBounty.countAchievements(MareAchievements.list(game)),berry:game.gold,crew:0
    }).berry;
    return bountySnapshot;
  }
  function observeAchievements(g=game){if(ONLINE_GAME)return g;return MareAchievements.observe(g,{power:getDerived(g,null).power});}
  function saveGame(){if(ONLINE_GAME)return;if(!game||suppressSave||!saveWriter.owner)return;if(DEV_ACTIVE)game.devSandbox=true;game=observeAchievements(); try {localStorage.setItem(STORAGE_KEY,JSON.stringify(game));$('saveDot').style.background='#65c9bc';return true;} catch(e) {toast('Não foi possível salvar o progresso no navegador.','danger');return false;} }
  function preserveSave(raw,key=STORAGE_KEY+'-before-attributes-v1'){
    if(raw&&!localStorage.getItem(key))localStorage.setItem(key,raw);
  }
  function loadGame(){try{let data=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(!data||!classes[data.classId]||!Number.isInteger(data.level)||data.level<1||typeof data.name!=='string'||!data.equipment)return null;let clean={...data,claimed:Array.isArray(data.claimed)?data.claimed:[],inventory:Array.isArray(data.inventory)?data.inventory:[],warehouse:Array.isArray(data.warehouse)?data.warehouse:[],stats:{kills:0,crab:0,bandit:0,spirit:0,boss:0,damage:0,goldEarned:0,xpEarned:0,...data.stats}};for(const slot of [...inventorySlotsLeft,...inventorySlotsRight])if(!(slot in clean.equipment))clean.equipment[slot]=null;
      clean.cosmetics=MareCosmetics.normalize(clean.cosmetics);
      if(clean.appearance96)clean.appearance96=MareCharacterAppearance.normalize(clean.appearance96);
      if(!clean.preferences||typeof clean.preferences!=='object')clean.preferences={};
      if(!zones[clean.area])clean.area='beach';if(!factions[clean.factionId])clean.factionId='pirate';
      if(!clean.attributeVersion)preserveSave(localStorage.getItem(STORAGE_KEY));
      if(clean.attributeVersion!==2)preserveSave(localStorage.getItem(STORAGE_KEY),STORAGE_KEY+'-before-attributes-v2');
      if(clean.forgeVersion!==MareForge.VERSION)preserveSave(localStorage.getItem(STORAGE_KEY),STORAGE_KEY+'-before-forge-v'+MareForge.VERSION);
      if(clean.impelDown?.version!==MarePrison.VERSION)preserveSave(localStorage.getItem(STORAGE_KEY),STORAGE_KEY+'-before-impel-v1');
      if(clean.talentVersion!==MareTalents.VERSION)preserveSave(localStorage.getItem(STORAGE_KEY),STORAGE_KEY+'-before-talents-v3');
      if(clean.haki?.mastery?.version!==MareHakiProgression.VERSION)preserveSave(localStorage.getItem(STORAGE_KEY),STORAGE_KEY+'-before-haki-mastery-v1');
      if(!clean.haki)preserveSave(localStorage.getItem(STORAGE_KEY),STORAGE_KEY+'-before-haki-v1');
      clean=MareCharacterCatalog.migrateXP(clean);
      return MareBossDungeons.migrate(MareHierarchy.migrate(MareAkuma.migrate(MareHaki.migrate(MareTalents.migrate(MarePrison.migrate(MareForge.migrate(MareCharacters.migrate(MareHunt.migrate({...clean,inventory:MareInventoryBatch.compact(clean.inventory,itemDefs),warehouse:MareInventoryBatch.compact(clean.warehouse,itemDefs)})),itemDefs)))))));}catch(e){return null;}}
  function elapsedString(sec){let s=Math.floor(sec),m=Math.floor(s/60);return String(m).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
  function log(text,type='normal'){let box=$('gameLog');let el=document.createElement('div');el.className='log-line '+type;let t=new Date();el.innerHTML=`<time>${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}</time>${escapeHTML(text)}`;const follow=box.scrollHeight-box.clientHeight-box.scrollTop<=32;
    el.dataset.chatAt=String(t.getTime());box.append(el);
    while(box.children.length>90)box.firstElementChild.remove();
    if(follow)box.scrollTop=box.scrollHeight;
    if(!ONLINE_GAME)box.dispatchEvent(new Event('scroll'));
  }
  function toast(text,type='normal'){let box=$('toastContainer'),el=document.createElement('div');el.className='toast '+type;el.textContent=text;box.appendChild(el);while(box.children.length>3)box.firstElementChild.remove();setTimeout(()=>el.remove(),3500);}
  const acquisitionBuffer=MareAcquisitionNotices.create();let acquisitionSerial=0,visibleAcquisition=null,lootTick=0;
  function rewardNotice({gold=0,xp=0,item=null,quantity=1,resource=null,eventId=null}={}){
    const gains=[];
    if(gold>0)gains.push({type:'berry',key:'berry',name:'Berry',icon:'assets/ui/inventory-final/berry.png',quantity:gold});
    if(xp>0&&scene!=='hunt')gains.push({type:'xp',key:'xp',name:'XP',icon:'assets/ui/contracts-hd/xp.png',quantity:xp});
    if(item){const d=itemBase(item),p=MareForge.pearlOf(item,itemDefs),gear=MareForge.isGear(item,itemDefs);gains.push({type:'item',key:gear?'gear:'+item.id:JSON.stringify({...item,id:undefined,qty:undefined,quantity:undefined,obtainedAt:undefined,origin:undefined,sources:undefined}),name:p?.name||(gear?MareForge.gearName(item,itemDefs):d.name),icon:MareItemArt.path(item.def,d)||d.icon_path,quantity,rarity:itemRarity(item),binding:item.boundToCharacter||item.binding,detail:''});}
    if(resource)gains.push({type:'item',key:resource.id,name:resource.name,icon:MareItemArt.path(resource.id)||resource.icon,quantity:resource.quantity,rarity:resource.rarity||'common'});
    if(!acquisitionBuffer.push({id:eventId||'receipt:'+ (++acquisitionSerial),gains})||rewardTimer)return;
    rewardTimer=setTimeout(flushAcquisitionNotices,650);
  }
  function flushAcquisitionNotices(){
    rewardTimer=null;
    const box=$('lootNotices'), now=performance.now(), room=MareUI.lootSpace(box);
    if(visibleAcquisition&&room&&box.hasAttribute('data-visible'))visibleAcquisition.remaining-=Math.min(300,now-lootTick);
    lootTick=now;
    if(visibleAcquisition?.remaining<=0){visibleAcquisition=null;box.replaceChildren();}
    if(room&&!visibleAcquisition){
      const [row]=acquisitionBuffer.drain(1);
      if(row){
        const el=document.createElement('div');
        el.className='toast acquisition'+(row.rarity?' reward-'+row.rarity:'');
        el.setAttribute('role','status');
        el.innerHTML=MareUI.art({icon:row.icon,name:row.name})+'<div><strong>+'+fmt(row.quantity)+' · '+escapeHTML(row.name)+'</strong>'+
          (rarityNames[row.rarity]?'<small>'+escapeHTML(rarityNames[row.rarity])+'</small>':'')+'</div>';
        el.title=row.detail||row.name;
        box.append(el);MareUI.inspectImages(el);visibleAcquisition={remaining:3100};
      }
    }
    box.toggleAttribute('data-visible',room&&!!visibleAcquisition);
    if(visibleAcquisition||acquisitionBuffer.size)rewardTimer=setTimeout(flushAcquisitionNotices,250);
  }

  window.addEventListener('pagehide',()=>{if(game)saveGame();});
  Object.defineProperty(window,'has_haki_unlocked',{get:()=>game?.has_haki_unlocked===true,configurable:true});
  function initializeSession(){session?.fruitAction?.resolve?.(false);clearRankA();if(session)for(const p of session.combatProjectiles||[])p.phase='done';clearJiki();clearHoya();clearRankB();clearExpansion();clearRankC();clearWolfState();clearRyuState();clearUshiState();clearSupaProtection();travelPath=[];keys.clear();rejectedTargets.clear();pursuit=new WeakMap();session={haki:MareHaki.start(),talents:MareTalentCombat.create(),start:performance.now()/1000,elapsed:0,xp:0,gold:0,recentLoot:[],cooldowns:[0,0,0],fruitCooldown:0,fruitInvulnerable:0,fruitBurst:0,guard:0,blessing:0,skillUses:[0,0,0],skillEnergySpent:0,healingDone:0,respawn:0,spent:0,attackClock:0,lastHit:0,heroKOs:0,bossNotice:0};world={mobs:[],corpses:[],food:[],fx:[],projectiles:[],decor:[],time:0,hero:{x:scene==='lobby'?540:580,y:scene==='lobby'?338:313,facing:1,attackAnim:0,walking:0,visible:true},target:null,spawnClock:0,bossCooldown:0,nextID:Math.floor(Date.now()%1000000)};Object.assign(world.hero,scene==='battlefield'&&!isDuelCombat()?MareGoodValleyData.spawnForFaction(game.factionId)||activeMap().spawn:activeMap().spawn,{direction:'front'});syncZoanTransition();camera.update(world.hero,activeMap(),0,true);if(!ONLINE_GAME&&scene==='hunt')for(let i=0;i<7;i++)spawnMob();}
  function startGame(){
    scene='lobby';initializeSession();primePlayerWorldVisual();syncFruitVfx();if(!ONLINE_GAME){void initAkumaBackend();void syncHierarchy();}$('startOverlay').classList.add('hidden');autoPlay=true;autoSkills=true;setAreaLabels();configureFactionVisual();applySceneHudLayout();updateUI();renderPortrait();log('Bem-vindo ao Porto das Correntes.','good');log('Converse com os NPCs ou inicie sua expedição.');saveGame();}
  function enterHunt(){if(ONLINE_GAME){openPanel(ONLINE_GAME.data?.online.world?'map':'modes');return;}if(!game)return;if(dungeonRun?.unsaved&&!persistBossVictory())return;dungeonRun=null;prepareRegion(game.area);if(impelRun?.pending&&!persistImpelVictory())return;impelRun=null;factionShowcase=false;document.body.classList.remove('faction-showcase-open');$('factionInspection')?.classList.add('hidden');scene='hunt';autoPlay=archipelagoAutoPlay;autoSkills=true;lobbyDestination=null;lobbyAction=null;initializeSession();session.attackClock=0;world.target=null;setAreaLabels();applySceneHudLayout();closePanel();updateUI();toast('Expedição iniciada: '+zones[game.area].name,'good');log('Você partiu para '+zones[game.area].name+'.','gold');saveGame();}
  function enterGoodValley(){if(!game)return;closeModesMenu();globalThis.MareGodValleyWarUI?.open();}
  function returnLobby(){if(isDuelCombat()){void onlineWorldCommand('duel.execute',{op:'leave'},true);return;}if(ONLINE_GAME?.data?.online.battle?.chroniclesInstanceId){const encounter=ONLINE_GAME.data.online.chronicles?.encounter;if(encounter?.status==='active')void globalThis.MareChroniclesUI?.active?.challenge(encounter.guardianId);else void onlineWorldCommand('chronicles.execute',{op:'return'},true);return;}if(ONLINE_GAME?.data?.online.battle?.godValleyInstanceId){void onlineWorldCommand('godValley.execute',{op:'leave'},true);return;}if(ONLINE_GAME?.data?.online.world){void onlineWorldCommand(ONLINE_GAME.data.online.battle?.weeklyBossInstanceId?'weeklyBoss.execute':'world.return',ONLINE_GAME.data.online.battle?.weeklyBossInstanceId?{op:'leave'}:{},true);return;}if(!game)return;if(dungeonRun?.unsaved&&!persistBossVictory())return;dungeonRun=null;if(impelRun?.pending&&!persistImpelVictory())return;impelRun=null;scene='lobby';lobbyDestination=null;lobbyAction=null;initializeSession();setAreaLabels();applySceneHudLayout();closePanel();updateUI();toast('Você retornou ao Porto das Correntes.','good');log('De volta ao porto. Seus espólios foram preservados.','good');saveGame();}

  function persistDungeonState(next){
    if(ONLINE_GAME)throw Error('online_action_unavailable');
    if(!saveWriter.owner||!saveWriter.exclusive)throw Error('Abra em um navegador com proteção de gravação entre abas.');
    const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');
    if(saved?.characterId!==game.characterId||(saved.bossDungeons?.seq||0)!==(game.bossDungeons?.seq||0))throw Error('O progresso mudou em outra janela. Recarregue antes de continuar.');
    localStorage.setItem(STORAGE_KEY,JSON.stringify(next));return true;
  }
  function activateOfflineCompleteSword(swordId){
    const item=game.inventory.find(i=>!i.locked&&itemBase(i).kind==='sword-collection'&&itemBase(i).swordId===swordId);
    const transition=item&&MareSwordCompendium.activateComplete(game.swords||{},swordId);
    if(!transition)return;
    const inventory=game.inventory.filter(i=>i.id!==item.id);
    const excess=transition.excess[swordId]??0;
    if(excess){
      const def=itemDefs.findIndex(i=>i.kind==='sword-fragment'&&i.swordId===swordId);
      if(def<0||inventory.length+Math.ceil(excess/99999)>BAG_CAPACITY){toast('Libere espaço para os fragmentos excedentes.','danger');return;}
      for(let left=excess;left>0;left-=99999){
        const catalogItem=itemDefs[def];
        inventory.push({id:crypto.randomUUID(),def,rank:catalogItem.rank,rarity:catalogItem.rarity,qty:Math.min(left,99999),level:1,plus:0,locked:false,obtainedAt:Date.now(),origin:'Compêndio de Espadas'});
      }
    }
    const next={...game,swords:transition.collection,inventory};
    try{persistDungeonState(next);}catch{toast('Não foi possível salvar a ativação.','danger');return;}
    game=next;toast('Espada ativada no Compêndio.','good');renderPanel();updateUI();
  }
  function applyDungeonXP(next,amount){if(ONLINE_GAME)return false;
    next.xp+=amount;next.stats.xpEarned=(next.stats.xpEarned||0)+amount;
    for(let n=0;n<200&&next.xp>=xpNeeded(next.level);n++){next.xp-=xpNeeded(next.level);next.level++;next.attributePoints=MareCharacters.earned(next.level)-MareCharacters.spent(next.attributes);}
  }
  let dungeonPreparing=false;
  async function enterBossDungeon(id,restart=false){
    if(ONLINE_GAME){
      if(dungeonPreparing||!game||!ONLINE_GAME.controlled)return false;
      if(dungeonRun?.id===id&&!restart){closePanel();return true;}
      const d=MareBossDungeons.byId[id];if(!d)return false;
      dungeonPreparing=true;let ready;try{ready=MareBossDungeons.status(game,id)==='pending'||await MareSpriteCombatV2.prepare(d.monster);}finally{dungeonPreparing=false;}
      if(!ready){toast('Não foi possível carregar as animações de '+d.name+'. Tente novamente.','danger');return false;}
      await onlineWorldCommand('dungeon.enter',{dungeonId:id},true);return true;
    }
    if(dungeonPreparing)return false;
    if(!game||!saveWriter.owner)return;
    if(dungeonRun?.id===id&&!restart){closePanel();return;}
    if(dungeonRun?.unsaved&&!persistBossVictory())return;
    if(impelRun?.pending&&!persistImpelVictory())return;
    const definition=MareBossDungeons.byId[id];if(!definition)return;
    const entryState=MareBossDungeons.status(game,id);
    if(['locked','claimed'].includes(entryState)){toast('Masmorra indisponível.','danger');return;}
    dungeonPreparing=true;const characterId=game.characterId;
    let ready;try{ready=entryState==='pending'||await MareSpriteCombatV2.prepare(definition.monster);}finally{dungeonPreparing=false;}
    if(!ready){toast('Não foi possível carregar as animações de '+definition.name+'. Tente novamente.','danger');return;}
    if(!game||game.characterId!==characterId||!saveWriter.owner||dungeonRun?.unsaved)return;
    const result=MareBossDungeons.begin(game,id,crypto.randomUUID());if(!result.ok){toast(result.message,'danger');return;}
    try{persistDungeonState(result.state);}catch(error){toast(error.message,'danger');return;}
    game=result.state;impelRun=null;dungeonRun={id,runId:result.record.runId,encounterId:result.record.encounterId};
    if(globalThis.MareBossArenaLiving)void MareBossArenaLiving.prepare().catch(()=>{});
    else MareMapExports.prepare('quest-dungeons');
    scene='hunt';autoPlay=!result.resume;autoSkills=true;lobbyDestination=null;lobbyAction=null;initializeSession();
    if(!result.resume){
      const def=MareBossDungeons.byId[id],type=def.monster,base=monsterTypes[type],point=MareQuestDungeonWorld.enemySpawn;
      if(MareSpriteCombatV2Data[type])MareSpriteCombatV2.preload(type);
      world.mobs=[{...base,type,id:world.nextID++,source:'boss-dungeon',dungeonId:id,dungeonRunId:dungeonRun.runId,dungeonEncounterId:dungeonRun.encounterId,area:game.area,maxHP:base.hp,hp:base.hp,attack:base.atk,defense:base.def,magicDefense:base.magicDefense,level:def.level,...point,anchorX:point.x,anchorY:point.y,aggro:activeMap().width,attackClock:1,attackCount:0,bob:0,alive:true,hit:0,slow:0,telegraph:null,emberFacing:'south',emberElapsed:0,attackAnim:0,moving:0,patrolClock:0}];
    }
    resizeViewport();setAreaLabels();applySceneHudLayout();closePanel();updateUI();toast(result.resume?'Vitória preservada. Aproxime-se do baú.':'Confronto: '+MareBossDungeons.byId[id].name);
  }
  function completeBossDungeonEnemy(m){if(ONLINE_GAME)return false;
    if(!dungeonRun||m.source!=='boss-dungeon'||m.dungeonId!==dungeonRun.id)return;
    const result=MareBossDungeons.defeat(game,dungeonRun.id,{runId:m.dungeonRunId,encounterId:m.dungeonEncounterId},MareCharacterCatalog.legacyXpNeeded);
    if(!result.ok)return;m.alive=false;world.target=null;autoPlay=false;dungeonRun.unsaved=result;persistBossVictory();
  }
  function persistBossVictory(){if(ONLINE_GAME)return false;
    if(!dungeonRun?.unsaved)return true;
    try{persistDungeonState(dungeonRun.unsaved.state);}catch{toast('Não foi possível salvar a vitória. Abra a masmorra para tentar salvar novamente.','danger');return false;}
    game=dungeonRun.unsaved.state;dungeonRun.unsaved=null;toast('Vitória! Aproxime-se do baú para receber.','good');updateUI();return true;
  }
  function claimDungeonChest(){if(ONLINE_GAME){if(dungeonRun)void onlineItemCommand('dungeon.claim',{dungeonId:dungeonRun.id});return;}
    if(!dungeonRun||dungeonRun.claiming)return;if(dungeonRun.unsaved&&!persistBossVictory())return;dungeonRun.claiming=true;const claimRun=dungeonRun;
    try{const r=MareBossDungeons.claim(game,dungeonRun.id,{runId:dungeonRun.runId,position:world.hero,chest:MareQuestDungeonWorld.chest,defs:itemDefs,applyXP:applyDungeonXP,commit:persistDungeonState});
      if(!r.ok){toast(r.message,'danger');return;}
      game=r.state;session.xp+=r.reward.xp;session.gold+=r.reward.berry;updateUI();
      const receipt='dungeon:'+game.characterId+':'+dungeonRun.id;
      rewardNotice({gold:r.reward.berry,xp:r.reward.xp,eventId:receipt});
      const entries=MareBossDungeons.rewardEntries(r.reward);
      entries.forEach((entry,index)=>{
        const source=entries.length===1?receipt:receipt+':'+index;
        const item=game.inventory.find(i=>i.id===source||i.sources?.includes(source));
        if(item)rewardNotice({item,quantity:entry.quantity,eventId:receipt+':item:'+index});
      });
      returnLobby();
    }finally{claimRun.claiming=false;}
  }
  async function formDungeonAkuma(seq,rank){if(ONLINE_GAME){if(await onlineItemCommand('dungeon.craft',{expectedSeq:seq,rank}))openPanel('akuma-reveal');return;}
    const r=MareBossDungeons.craft(game,{expectedSeq:seq,rank,defs:itemDefs,catalog:MareAkuma.catalog,chosenId:dungeonCraftDraft?.seq===seq&&dungeonCraftDraft.rank===rank?dungeonCraftDraft.fruitId:null,commit:persistDungeonState});
    if(!r.ok){if(r.chosenId)dungeonCraftDraft={seq,rank,fruitId:r.chosenId};toast(r.message,'danger');return false;}
    dungeonCraftDraft=null;game=r.state;selectedItem=r.item.id;openPanel('akuma-reveal');updateUI();
  }
  function renderBossDungeons(body){
    if(dungeonRun?.unsaved)persistBossVictory();
    const scroll=body.querySelector('.boss-dungeon-list')?.scrollTop||0,focused=document.activeElement?.closest('[data-dungeon-select]')?.dataset.dungeonSelect;
    const pickerFocused=!!document.activeElement?.closest('.dungeon-picker');
    body.innerHTML=MareBossDungeonUI.render(game,selectedDungeon,MareCharacterCatalog.legacyXpNeeded,id=>monsterTypes[id]?.name||id,dungeonRun?.id);
    body.querySelector('.boss-dungeon-list').scrollTop=scroll;
    if(pickerFocused)queueMicrotask(()=>body.querySelector('[data-dungeon-picker]')?.focus({preventScroll:true}));
    else if(focused&&MareBossDungeons.byId[focused])body.querySelector('[data-dungeon-select="'+focused+'"]').focus({preventScroll:true});
  }
  function drawDungeonChestLabel(){
    if(!dungeonRun)return;const c=MareQuestDungeonWorld.chest,state=MareBossDungeons.status(game,dungeonRun.id);if(state!=='pending')return;
    ctx.save();ctx.font='bold 14px Georgia';ctx.textAlign='center';const text='Clique para receber sua recompensa.',w=ctx.measureText(text).width+20;
    const x=c.bounds.x+c.bounds.w/2,y=c.bounds.y-32;
    ctx.fillStyle='#171014ee';ctx.fillRect(x-w/2,y,w,26);ctx.strokeStyle='#d3ab58';ctx.strokeRect(x-w/2,y,w,26);ctx.fillStyle='#ffe3a0';ctx.fillText(text,x,y+18);ctx.restore();
  }

  function enterImpelDown(floor){
    if(ONLINE_GAME){void onlineWorldCommand('prison.enter',{floor},true);return;}
    if(impelRun||dungeonRun||!MarePrison.canEnter(game,floor))return;
    const prepared=ensurePrisonEncounter(floor);if(!prepared){toast('Não foi possível salvar o encontro. Tente novamente.','danger');return;}impelRun=MarePrison.createRun({floor,catalog:monsterTypes,prepared:game.impelDown.encounter});scene='hunt';autoPlay=true;autoSkills=true;lobbyDestination=null;lobbyAction=null;initializeSession();startImpelFloor();applySceneHudLayout();closePanel();updateUI();
  }
  function startImpelFloor(){
    if(impelRun.phase==='idle'){
      const prepared=ensurePrisonEncounter(impelRun.currentFloor);
      if(!prepared){impelRun.preparationPending=true;toast('Não foi possível salvar o próximo encontro. Abra os andares para tentar novamente.','danger');return false;}
      impelRun.prepareFloor(game.impelDown.encounter);impelRun.preparationPending=false;
    }
    clearJiki();clearHoya();clearRankB();clearExpansion();clearRankC();clearWolfState();clearRyuState();clearUshiState();clearSupaProtection();cancelBasicAttack();cancelNekoAction();classCombatController()?.reset('front');
    for(const p of session.combatProjectiles||[])p.phase='done';session.combatProjectiles=[];world.projectiles=[];world.fx=[];world.corpses=[];world.food=[];
    const spec=impelRun.startFloor(),point=MareImpel.enemySpawn;
    world.mobs=[{...spec,id:world.nextID++,source:'impel-down',prisonToken:spec.token,area:game.area,maxHP:spec.hp,hp:spec.hp,attack:spec.atk,defense:spec.def,magicDefense:spec.magicDefense??spec.def,level:impelRun.currentFloor,...point,anchorX:point.x,anchorY:point.y,aggro:activeMap().width,attackClock:1,attackCount:0,bob:0,alive:true,hit:0,slow:0,telegraph:null,emberFacing:'west',emberElapsed:0,attackAnim:0,moving:0,patrolClock:0}];
    Object.assign(world.hero,activeMap().spawn,{talentControl:null,walking:0,attackAnim:0});world.target=null;session.attackClock=0;travelPath=[];keys.clear();rejectedTargets.clear();pursuit=new WeakMap();game.hp=getDerived().maxHP;camera.update(world.hero,activeMap(),0,true);prisonFloor=impelRun.currentFloor;setAreaLabels();if(currentPanel==='prison')renderPanel();
    if(spec.placeholder)toast('Andar '+impelRun.currentFloor+' · Guardião provisório','danger');
  }
  function completeImpelEnemy(m){
    if(m.source!=='impel-down'||!impelRun.defeat(m.prisonToken))return;
    m.alive=false;world.target=null;impelRun.pending={floor:impelRun.currentFloor,type:m.type};persistImpelVictory();
  }
  function persistImpelVictory(){
    const pending=impelRun?.pending;if(!pending)return true;
    const result=MarePrison.completeFloor(game,pending.floor,true,itemDefs);if(!result.ok){toast(result.message,'danger');return false;}
    result.state.stats.kills++;result.state.stats[pending.type]=(result.state.stats[pending.type]||0)+1;
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(result.state));}catch{toast('Não foi possível salvar a vitória. Abra os andares e tente salvar novamente.','danger');return false;}
    game=result.state;if(result.reward)rewardNotice({item:result.item,eventId:'milestone:'+game.characterId+':'+pending.floor});impelRun.pending=null;impelRun.transitionAt=world.time+.85;toast('Andar Concluído · '+pending.floor,'good');log('Impel Down · Andar '+pending.floor+' concluído.','good');if(result.rewardPending)toast('Caixa de Pérolas pendente. Libere espaço na mochila.');if(currentPanel==='prison')renderPanel();return true;
  }
  let impelRewardsClaiming=false;
  function impelRewardsWritable(){return ONLINE_GAME?ONLINE_GAME.available&&ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending:!suppressSave&&saveWriter.owner;}
  async function claimImpelMilestone(floor,{batch=false}={}){
    if(impelRewardsClaiming&&!batch||!impelRewardsWritable())return false;
    if(ONLINE_GAME)return onlineItemCommand('prison.claim',{floor});
    const result=MarePrison.claimMilestone(game,floor,itemDefs);if(!result.ok){toast(result.message,'danger');return false;}
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(result.state));}catch{toast('Não foi possível salvar. A recompensa continua disponível.','danger');return false;}
    game=result.state;renderPanel();updateUI();rewardNotice({item:result.item,eventId:'milestone:'+game.characterId+':'+floor});return true;
  }
  async function claimAllImpelRewards(){
    if(impelRewardsClaiming||!game||!impelRewardsWritable())return;
    const rewards=MarePrison.pendingRewards(game);
    if(!rewards.length)return;
    const characterId=ONLINE_GAME?.data?.character?.id||game.characterId;
    let received=0;impelRewardsClaiming=true;
    try{
      if(currentPanel==='prison')renderPanel();
      claimBatch:for(const {floor,quantity} of rewards){
        for(let count=0;count<quantity;count++){
          if((ONLINE_GAME?.data?.character?.id||game.characterId)!==characterId||!impelRewardsWritable())break claimBatch;
          if(!MarePrison.pendingFloors(game).includes(floor))break;
          if(!await claimImpelMilestone(floor,{batch:true}))break claimBatch;
          received++;
        }
      }
    }finally{impelRewardsClaiming=false;if(currentPanel==='prison')renderPanel();}
    if(received)toast(received===1?'1 recompensa de Impel Down resgatada.':received+' recompensas de Impel Down resgatadas.','good');
  }
  function activateNPC(npc){lobbyAction=null;if(npc.kind==='dungeon-chest'){claimDungeonChest();return;}if(npc.kind==='return'){returnLobby();return;}if(npc.kind==='hunt')openPanel('modes');else openPanel(npc.kind);}
  function setAreaLabels(){let inLobby=scene==='lobby';let weekly=ONLINE_GAME?.data?.online.weeklyBoss?.current;let z=isDuelCombat()?{name:'Coliseu de Dressrosa',sub:'Duelo entre jogadores',label:'DUELO · COMBATE MANUAL'}:!inLobby&&ONLINE_GAME?.data?.online.battle?.chroniclesInstanceId?{name:'Santuário dos Poneglyphs',sub:'Crônicas do Século Perdido',label:'GUARDIÃO REGIONAL · PARTY'}:scene==='battlefield'?{name:'God Valley',sub:'Vale das Quatro Facções',label:'CAMPO DE BATALHA · QUATRO BASES'}:!inLobby&&weekly?{name:weekly.mapId==='arena-espadachins'?'Arena · '+weekly.boss.name:weekly.mode==='test'?(weekly.boss.name+' · Teste privado'):('Marineford · '+weekly.boss.name),sub:weekly.mapId==='arena-espadachins'?'Desafio das Sete Lâminas':weekly.mode==='test'?'Ensaio sem recompensas':'Boss semanal',label:'EVENTO · VIDA COMPARTILHADA'}:inLobby?{name:'Porto das Correntes',sub:'Refúgio dos Navegantes',label:'ÁREA SEGURA · CIDADE'}:dungeonRun?{name:'Masmorra · '+MareBossDungeons.byId[dungeonRun.id].name,sub:'Quest Dungeons',label:'CONCLUSÃO ÚNICA'}:impelRun?{name:'Impel Down',sub:'Andar '+impelRun.currentFloor,label:'DUELO · ANDAR '+impelRun.currentFloor}:zones[game.area];$('locationName').textContent=z.name;$('mapTitle').textContent=z.name.toUpperCase();$('overlayArea').textContent=z.sub.toUpperCase();$('sceneEyebrow').textContent=inLobby?'PORTO PRINCIPAL':isDuelCombat()?'DUELO':scene==='battlefield'?'GOD VALLEY':'REGIÃO DE CAÇA';$('dangerRating').textContent=z.label;
    $('returnLobby').classList.toggle('hidden',inLobby);$('navLobby').classList.toggle('active',inLobby);$('navHunt').classList.toggle('active',scene==='hunt');
    $('sceneInfo').textContent=inLobby?'ÁREA SEGURA · CLIQUE PARA CAMINHAR':'COMBATE AUTOMÁTICO ATIVO';$('worldHint').textContent=inLobby?'Clique para caminhar · Setas · Clique nos NPCs para interagir':'Clique no chão para caminhar · Monstro: retomar caçada · Setas';document.body.classList.toggle('scene-lobby',inLobby);document.body.classList.toggle('scene-hunt',scene==='hunt');document.body.classList.toggle('scene-battlefield',scene==='battlefield');if(scene==='battlefield'){$('sceneInfo').textContent=isDuelCombat()?'DUELO · COMBATE MANUAL':'GUERRA DAS QUATRO FACÇÕES';$('worldHint').textContent=isDuelCombat()?'Clique para mover · Clique no adversário ou Espaço para atacar · Habilidades nos atalhos':'Clique em um adversário para atacar · Setas para caminhar · Voltar ao porto encerra sua participação';}}

  function monsterName(m){return m?.name||monsterTypes[m?.type]?.name||'';}
  function huntAnchors(){const imported=MareMapExports.get(activeMap().id);if(imported?.districts?.length)return imported.districts;if(MareLateArchipelago.has(activeMap().id))return MareLateArchipelago.worlds[activeMap().id].districts;if(MareEniesLobby.has(activeMap().id))return MareEniesLobby.worlds[activeMap().id].districts;if(MareSkypiea.has(activeMap().id))return MareSkypiea.worlds[activeMap().id].districts;if(MareAlubarna.worlds[activeMap().id])return MareAlubarna.worlds[activeMap().id].districts;if(activeMap().id==='alabasta')return MareAlabasta.districts;return MareNewIslands[activeMap().id]?.districts||(activeMap().id==='dawn'?MareDawn.districts:activeMap().id==='conchas'?MarePixelWorldMaps.conchas.districts:activeMap().id==='orange'?MarePixelWorldMaps.orange.districts:activeMap().id==='loguetown'?MarePixelWorldMaps.loguetown.districts:activeMap().id==='embers'?MareEmber.districts:[]);}
  function contractsBoardData(){
    const {daily,weekly}=ONLINE_GAME?ONLINE_GAME.data?.online.contracts||{}:localRecurring();
    const activities=[...(daily?.missions||[]),...(weekly?.missions||[])].map(q=>q.minLevel>game.level?{...q,gated:true,desc:q.desc+' Disponível no nível '+q.minLevel+'.'}:q);
    return {quests:[...activities,...(daily?.objectives||[]),...(weekly?.objectives||[]),...questDefs],period:contractPeriod,progress:q=>q.current??questProgress(q),claimed:game.claimed,daily,weekly,blocked:ONLINE_GAME?(!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||!!ONLINE_GAME.pending):suppressSave||!saveWriter.owner};
  }
  function renderProfessionalContracts(body){
    const list=body.querySelector('.contracts-list');
    if(!list||contractPeriod!=='professional')return;
    if(crewProfessionStatus==='ready'){
      MareCrewUI.bindContracts(list,{data:crewProfession,group:crewProfessionGroup,
        canWrite:()=>!!ONLINE_GAME?.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending,
        onChoose:profession=>{
          const choice=crewProfession?.choices?.find(row=>row.id===profession);
          if(!choice||crewProfession.profession||!ONLINE_GAME?.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending)return;
          showConfirmation('Confirmar primeira profissão?',choice.name+' será a profissão deste personagem.',async()=>{
            if(await onlineItemCommand('crew.profession',{profession}))await loadProfessionalContracts();
          },'Confirmar profissão',false,null,'crew-confirm-profession');
        },
      });
      return;
    }
    list.innerHTML=crewProfessionStatus==='error'?'<p role="status">Não foi possível consultar seus contratos. <button type="button" class="crew-button" data-profession-retry>Tentar novamente</button></p>':'<p role="status">Consultando seus contratos…</p>';
  }
  async function loadProfessionalContracts(){
    const request=++crewProfessionRequest;crewProfessionStatus='loading';renderProfessionalContracts($('dialogBody'));
    try{const {crew,profession}=await ONLINE_GAME.api(crewRoute());if(request!==crewProfessionRequest)return;crewProfession=profession;crewProfessionGroup=crew.group;crewProfessionStatus='ready';professionPanel?.update({crew,profession});}
    catch{if(request!==crewProfessionRequest)return;crewProfessionStatus='error';}
    if(currentPanel==='contracts')renderProfessionalContracts($('dialogBody'));
  }
  function renderContractsPanel(body){
    body.innerHTML=MareContractsBoard.render(contractsBoardData());
    if(!crewAvailable())return;
    const board=body.querySelector('[data-contract-board]'),tabs=board.querySelector('.contracts-tabs'),professional=contractPeriod==='professional';
    const tab=document.createElement('button');tab.type='button';tab.className='contract-tab ui-button';tab.dataset.contractPeriod='professional';tab.setAttribute('aria-pressed',String(professional));tab.innerHTML='<img class="contract-icon" src="assets/ui/contracts-hd/weekly.png" alt=""><span>PROFISSIONAIS</span>';tabs.append(tab);
    if(professional){
      for(const other of tabs.querySelectorAll('button:not([data-contract-period=professional])'))other.setAttribute('aria-pressed','false');
      board.classList.add('contracts-professional');board.querySelector('.contracts-footer').hidden=true;board.querySelector('.contracts-list').setAttribute('aria-label','Contratos profissionais');
      renderProfessionalContracts(body);
      if(crewProfessionStatus==='idle')void loadProfessionalContracts();
    }
  }
  function refreshContractsBoard(){MareContractsBoard.refresh($('dialogBody'),contractsBoardData());}
  function questProgress(q){return ONLINE_GAME?(ONLINE_GAME.data?.online.contracts?.progress[q?.id]||0):MareContracts.progress(game,q);}
  function updateHuntHUD(){
    $('huntRoute').classList.toggle('hidden',scene!=='hunt'||!!(impelRun||dungeonRun||ONLINE_GAME?.data?.online.battle?.weeklyBossInstanceId||ONLINE_GAME?.data?.online.battle?.chroniclesInstanceId));if(ONLINE_GAME?.data?.online.battle?.chroniclesInstanceId){$('worldHint').textContent='Evite as áreas marcadas · Poções: 15s · Party isolada';return;}if(ONLINE_GAME?.data?.online.battle?.weeklyBossInstanceId){$('worldHint').textContent='Evite as áreas marcadas · Retornar encerra sua participação';return;}if(dungeonRun){$('worldHint').textContent='Derrote o adversário e recolha o baú da arena.';return;}if(impelRun){$('worldHint').textContent='Impel Down · Andar '+impelRun.currentFloor+' · 1 adversário';return;}if(scene!=='hunt')return;
    const s=MareHunt.sectorAt(game.area,world.hero,huntAnchors()),progress=game.hunts.areas[game.area];
    $('worldHint').textContent=s.name+' · Nv. '+s.min+'–'+s.max+' · '+(game.level<s.min?'Área perigosa para seu nível':MareHunt.get(game.area).boss&&progress.bosses?'Chefe vencido · confira suas recompensas':'Explore a rota da ilha');
  }
  function renderHuntRoute(body){
    const r=MareHunt.get(game.area),p=game.hunts.areas[game.area],list=MareHunt.sectors(game.area,huntAnchors()),current=MareHunt.sectorAt(game.area,world.hero,huntAnchors()),ready=p.bosses>0&&!p.firstRewardClaimed;
    const lateSpec=MareLateArchipelago.worlds[game.area]?.spec;
    const loot=MareForge.mapFragmentRules,percent=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:2});
    body.innerHTML=`<section class="hunt-route"><header><div><h2>${escapeHTML(r.name)}</h2><p>Expedição Nv. ${r.min}–${r.max} · Você: Nv. ${game.level}</p></div><strong>${p.kills} abates${r.boss?' · '+p.bosses+' chefes':''}</strong></header><p>${r.boss?'Os níveis pertencem aos setores.':lateSpec?escapeHTML(lateSpec.monster)+' patrulha esta ilha no Nv. '+lateSpec.level+'.':game.area==='rare'?'Os Cocox da ilha são Nv. 18.':game.area==='syrup'?'Sham e Buchi patrulham a vila no Nv. 23.':game.area==='baratie'?'Pearl e Gin defendem o Baratie no Nv. 28.':game.area==='orange'?'Mr. 3 e Cabaji patrulham Orange Town no Nv. 13.':game.area==='loguetown'?'Marinheiros patrulham as ruas no Nv. 40.':'Kuroobi e Chew protegem o Parque Arlong no Nv. 33.'} Escolha uma parada para caminhar até ela; ao chegar, retome a auto-caçada. A rota não teleporta o personagem.</p><div class="hunt-sectors">${list.map((s,i)=>`<button type="button" data-hunt-sector="${s.id}" ${scene!=='hunt'?'disabled':''} aria-current="${s.id===current.id?'location':'false'}"><span>${i+1}</span><div><strong>${escapeHTML(s.name)}</strong><small>Nv. ${s.min}–${s.max}${r.boss&&s.id===list.at(-1).id?' · Arena do chefe':''}${game.level<s.min?' · Perigo':''}</small></div><b>Seguir rota →</b></button>`).join('')}</div>${r.boss?`<section class="hunt-boss-brief"><h3>${escapeHTML(r.boss)} · Nv. ${r.bossLevel}</h3><p>Derrote 12 inimigos nesta ilha e aproxime-se do último setor para encontrar o chefe. Respawn: ${r.respawn/MareCharacters.monsterBalance.respawnSpeed}s após a derrota. Abates em outra ilha não contam.</p><p><strong>Leia o chão:</strong> círculos e faixas vermelhas mostram onde o ataque vai acertar. Saia antes de preencher. A auto-caçada tenta desviar quando existe caminho livre.</p><p>Primeira vitória: arma ${r.firstRarity==='rare'?'rara':'épica'} da sua classe + ${r.firstGold} Berry. Resgate único, preservado com mochila cheia.</p><button class="dialog-button" type="button" data-hunt-first="${game.area}" ${!ready?'disabled':''}>${p.firstRewardClaimed?'Recompensa recebida':ready?'RESGATAR PRIMEIRA VITÓRIA':'Derrote o chefe para resgatar'}</button></section>`:`<section class="hunt-boss-brief"><h3>${lateSpec?escapeHTML(lateSpec.monster)+' · Nv. '+lateSpec.level:game.area==='rare'?'Cocox · Nv. 18':game.area==='syrup'?'Sham e Buchi · Nv. 23':game.area==='baratie'?'Pearl e Gin · Nv. 28':game.area==='orange'?'Mr. 3 e Cabaji · Nv. 13':game.area==='loguetown'?'Marinheiro · Nv. 40':'Kuroobi e Chew · Nv. 33'}</h3><p>Os inimigos comuns permanecem no ponto de surgimento até serem atacados.</p></section>`}<p class="hunt-economy">Drops: equipamentos de nível ${r.min}–${r.max} e poções. Fragmentos de Akuma no Mi por abate · Rank D ${percent.format(loot.dWeight/loot.scale)} a partir de monstros Nv. ${loot.dMinLevel} · Rank C ${percent.format(loot.cWeight/loot.scale)} a partir de monstros Nv. ${loot.cMinLevel}. Equipamentos lendários têm ${percent.format(MareForge.legendaryLootChance())} de chance a partir de monstros Nv. ${MareForge.legendaryLootMinLevel}. Monstros comuns não entregam gemas ou pérolas. ${MareHunt.mapXpMultiplier(game.area,game.level)===.5?'Esta ilha concede 50% da XP de caçada porque você já liberou um mapa mais avançado.':'Esta ilha concede a XP normal de caçada.'}</p></section>`;
  }
  function claimHuntFirst(area){if(ONLINE_GAME){if(area===ONLINE_GAME.data?.online.battle?.area)void onlineItemCommand('battle.first',{});return;}
    if(ONLINE_GAME)return false;
    const r=MareHunt.get(area);if(!r)return;const item=newItem(itemDefs[starterWeapon(game.classId)],Math.ceil(r.bossLevel/5),false,r.firstRarity);item.origin='Primeira vitória · '+r.name;
    const result=MareHunt.claimFirst(game,area,item,BAG_CAPACITY);if(!result.ok){toast(result.message,'danger');return;}
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(result.state));}catch{toast('Não foi possível salvar. Sua recompensa continua disponível.','danger');return;}
    game=result.state;session.gold+=r.firstGold;updateUI();renderPanel();rewardNotice({item,gold:r.firstGold,eventId:'first:'+game.characterId+':'+area});
  }
  function followHuntSector(id){
    if(scene!=='hunt')return;const s=MareHunt.sectors(game.area,huntAnchors()).find(s=>s.id===id);if(!s)return;
    const candidates=[s];for(const radius of [30,60,100])for(let a=0;a<Math.PI*2;a+=Math.PI/4)candidates.push({x:s.x+Math.cos(a)*radius,y:s.y+Math.sin(a)*radius});
    const target=candidates.find(p=>navigator().walkable(p.x,p.y)&&navigator().path(world.hero,p).length);if(!target){toast('Não foi encontrado caminho livre para esse setor.','danger');return;}
    closePanel();if(walkTo(target))toast('Seguindo para '+s.name+'. Ao chegar, retome a auto-caçada.');
  }
  function spawnMob(forceBoss=false){
    if(impelRun||dungeonRun)return;
    const region=MareHunt.get(game.area);if(!region||forceBoss&&!region.boss)return;
    const slots=MareMonsterBehavior.ready(game.area,world.mobs,game.hunts.areas[game.area]?.respawns,Date.now(),forceBoss);
    for(const slot of slots){
      const sector=region.sectors.find(s=>s.id===slot.sector),type=slot.type,profile=MareHunt.profile(game.area,slot.sector,type,.5),skin=activeMap().id==='dawn'?MareEmber.skins.cesar:activeMap().id==='embers'?MareEmber.skins[type]:null;
      world.mobs.push({id:world.nextID++,spawnId:slot.id,area:game.area,source:'world',type,name:forceBoss?region.boss:skin?.name||monsterTypes[type]?.name,skin:skin?.id,district:sector.id,x:slot.x,y:slot.y,anchorX:slot.x,anchorY:slot.y,...profile,hp:profile.maxHP,engaged:false,returning:false,attackClock:1,attackCount:0,bob:rand(0,6.28),alive:true,hit:0,slow:0,telegraph:null,emberFacing:'south',emberElapsed:0,attackAnim:0,moving:0});
      if(forceBoss){
        session.bossNotice=3.3;
        const banner=$('bossBanner');
        banner.querySelector('strong').textContent=region.boss;
        banner.classList.remove('hidden');
        log(region.boss+' aguarda no setor final.','danger');
      }
    }
  }
  function spawnVisual(x,y,text,color='#f9e9bc',size=15){world.fx.push({x,y,text,color,life:1.25,max:1.25,dy:-28,size});if(world.fx.length>70)world.fx.splice(0,10);}
  function monsterPointerHit(m,x,y){
    const scale=MareSpriteCombatV2.monsterScale(m.type);
    if(activeMap().id==='rare'&&m.type==='cocox')return MareRareRenderer.cocoxHitTest(m,x,y);
    return Math.hypot(m.x-x,m.y-30*scale-y)<48*scale;
  }
  function combatActorHeight(actor){
    if(actor===world.hero){let height=isRyuForm()?MareRyu.rules.worldSize:isBisonForm()?MareRankCExpansion.rules.bison.visuals.worldSize:isUshiForm()?74+MareUshi.visuals.labelLift:isWolfForm()?74+MareWolf.visuals.labelLift:isNekoForm()?74+MareNeko.visuals.labelLift:74;if(horuBuffActive())height*=MareRankC.rules.horu.scale;if(MareUltimates.selected(game)==='titan')height*=1.35;return height;}
    if(actor?.source==='chronicles')return globalThis.MareChroniclesArt?.height(actor)??112;
    if(actor?.source==='duel'||isDuelCombat()&&actor?.instanceId===ONLINE_GAME.data.online.battle.duelInstanceId)return actor.visualHeight||96;
    if(actor?.source==='weekly-boss')return globalThis.MareWeeklyAdmiralArt?.height(actor)??114;
    if(actor===session?.genie)return 106*(actor.scale||1);
    const visualType=MareSabaodyMonsters.form(actor,world.time,MareSpriteCombatV2.HURT_SECONDS)||actor.type;
    const spriteHeight=MareSpriteCombatV2.monsterHeight(visualType);if(spriteHeight)return spriteHeight;
    if(activeMap().id==='rare'&&actor.type==='cocox')return actor.y-(MareRareRenderer.cocoxHealthBarY(actor)+22);
    const art=MareNewIslandArt.layout(actor);return art?Math.max(48,actor.y-art.top):actor.type==='boss'?92:64;
  }
  function combatChest(actor){return {x:actor.x,y:actor.y-combatActorHeight(actor)*.45,alive:actor.alive!==false,isUntargetable:actor.isUntargetable,isInvulnerable:actor.isInvulnerable};}
  function combatVisualHeight(actor){
    const logical=combatActorHeight(actor);
    if(actor!==world.hero){
      const height=actor===session?.genie?MareSpriteCombatV2Data.hoya:null;
      return height?.world_scale?Math.max(logical,Math.ceil(height.worldHeight*height.world_scale*(actor.scale||1))):logical;
    }
    if(!game.zoanTransformed){const height=lobby96.height(game,scene);return height?height*logical/74:logical;}
    const key=MareSpriteCombatV2.fruits[equippedZoan()?.id],height=MareSpriteCombatV2Data[key]?.world_header_height;
    return height?Math.max(logical,Math.ceil(height*(MareUltimates.selected(game)==='titan'?1.35:1))):logical;
  }
  function classSkillEffect(skill){return MareCombatVfx.data.classSkills?.[game.classId]?.[classes[game.classId].skills.indexOf(skill)];}
  function emitCombatVfx(kind,actor,visual={}){
    if(!kind||!MareCombatVfx.data.effects[kind])return;
    session.combatHits ||= [];
    if(kind==='heal'&&session.combatHits.some(f=>f.kind===kind&&f.actor===actor&&world.time-f.queuedAt<.15))return;
    const effect=MareCombatVfx.data.effects[kind];
    const point=effect.rangeBound?{x:actor.x,y:actor.y}:combatChest(actor);
    const start=MareCombatVfx.impactStart(kind);
    const weaponStyle=visual.source==='class'&&!game.zoanTransformed&&!effect.fixedPalette
      ?MareClassWeaponVfx.style(itemDefs[game.equipment.weapon?.def]):null;
    const rate=effect.playbackRate??(kind==='heal'?1:MareCombatVfx.data.impactPlaybackRate);
    const clipMs=MareCombatVfx.duration(kind,start);
    const lifeMs=(effect.activeSeconds?effect.activeSeconds*1000+MareCombatVfx.duration(kind,effect.loopFrames):clipMs/rate)
      +(effect.impactTailMs??(kind==='heal'?0:83));
    session.combatHits.push({
      kind,actor,zoanRework:isNekoForm()&&actor!==world.hero&&session.nekoAction?'leopard':null,
      radius:effect.rangeBound?getDerived().range+125:undefined,x:point.x,y:point.y,
      queuedAt:world.time,started:MareCombatVfx.ready(kind,actor.direction)?world.time:null,
      start,weaponStyle,rate,clipMs,lifeMs
    });
    if(session.combatHits.length>96)session.combatHits.shift();
  }
  function launchCombatProjectile(kind,origin,target,onHit){
    const active=session,area=game.area,identity=basicAttackIdentity(),equippedFruitId=game.equipment?.akuma_no_mi?.fruitId||null,reach=getDerived().range+125;
    const p=MareCombatVfx.projectile(kind,origin,target.id,{target,commit:onHit,session:active,area,identity,equippedFruitId,born:world.time,releaseId:origin.releaseId??null,originOffset:{x:origin.x-world.hero.x,y:origin.y-world.hero.y}});if(kind==='cyborg'){const point=combatChest(target);p.x=point.x;p.y=point.y;}
    if(!ONLINE_GAME&&combatVfxBackend&&akumaBackend){const point=combatChest(target);p.launchReady=false;p.receipt=akumaRequest('vfx-launch',{instance:area,kind:kind==='disparoPreciso'?'gunner':kind==='chamaConcentrada'?'mage':kind,x:origin.x,y:origin.y,target:{...point,id:target.id},reach}).then(r=>{p.launchReady=true;p.age=0;p.born=world.time;return r.token;});p.receipt.catch(()=>{if(p.phase!=='impact')p.phase='done';});}
    p.weaponStyle=!game.zoanTransformed&&!MareCombatVfx.data.effects[kind].fixedPalette?MareClassWeaponVfx.style(itemDefs[game.equipment.weapon?.def]):null;
    active.combatProjectiles ||= [];active.combatProjectiles.push(p);if(active.combatProjectiles.length>64){active.combatProjectiles[0].phase='done';active.combatProjectiles.shift();}return p;
  }
  function combatBeamOrigin(p){return p.mode==='beam'?{x:world.hero.x+p.originOffset.x,y:world.hero.y+p.originOffset.y}:p.origin;}
  function autoAttackLine(target,hero=world.hero){
    if(!combatLine(hero,target))return false;
    if(game.zoanTransformed||!MareCombatVfx.data.flightEnds[MareCombatVfx.data.classHits[game.classId]])return true;
    // The native weapon emitter can be behind scenery even when the feet ray is clear.
    // Use the same emission point and collision projection as the actual projectile.
    const dx=target.x-hero.x,dy=target.y-hero.y,direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front');
    const muzzle=lobby96.projectileOrigin(game,hero,{direction},horuBuffActive()?MareRankC.rules.horu.scale:1);
    const origin=muzzle||{x:hero.x+(dx<0?-1:dx>0?1:hero.facing)*13,y:hero.y-27},point=combatChest(target);
    return combatLine({x:origin.x,y:origin.y+24},{x:point.x,y:point.y+24});
  }
  function stepCombatVfx(dt){
    session.combatHits=(session.combatHits||[]).filter(f=>{
      if(f.started===null){
        if(world.time-f.queuedAt>.6)return false;
        if(MareCombatVfx.ready(f.kind,f.actor?.direction))f.started=world.time;
        return true;
      }
      return (world.time-f.started)*1000<f.lifeMs;
    });
    for(const p of session.combatProjectiles||[]){
      const valid=()=>session===p.session&&game.area===p.area&&(scene==='hunt'||isOnlinePvpCombat())&&game.hp>0&&session.respawn<=0&&basicAttackIdentity()===p.identity&&(game.equipment?.akuma_no_mi?.fruitId||null)===p.equippedFruitId&&(world.mobs.includes(p.target)||p.target.alive===false);
      if(p.serverImpact){
        const battle=ONLINE_GAME?.data?.online?.battle,seq=p.launchSeq??p.attackSeq;
        const events=session.onlineBattleEvents?.snapshot===battle?session.onlineBattleEvents.events:battle?.events;
        const confirmed=p.onlineOutcome||events?.some(e=>['damage','miss'].includes(e.type)&&e.id===p.targetId&&
          (!Number.isInteger(p.launchSeq)||e.seq>p.launchSeq)&&MareOnlineGameUI.sameOnlineStrike(p,e));
        const cancelled=Number.isInteger(seq)&&seq<=(battle?.peerPoseFloor??0);
        if(p.session!==session||p.area!==game.area||!confirmed&&(!valid()||cancelled)){p.phase='done';continue;}
        if(p.born!==world.time){
          const phase=p.phase;
          MareOnlineGameUI.stepOnlineProjectile(p,dt,combatChest(p.target));
          if(phase!==p.phase&&(p.phase==='impact'||p.phase==='done'&&p.onlineOutcome==='miss')){
            if(p.outcomeEvent)showOnlineDamage(p.outcomeEvent,p.target);
          }
        }
        continue;
      }
      if(p.phase!=='impact'&&!valid()){p.phase='done';continue;}if(p.phase!=='impact'&&!p.serverImpact&&p.target.alive===false){MareCombatVfx.finishImpact(p,combatChest(p.target));p.launchReady=true;continue;}if(p.launchReady===false){p.age+=dt;if(p.age>MareCombatVfx.data.maxFlight)p.phase='done';continue;}MareCombatVfx.step(p,p.born===world.time?0:dt,{
      target:combatChest(p.target),origin:combatBeamOrigin(p),valid,
      clear:(a,b)=>combatLine({x:a.x,y:a.y+24},{x:b.x,y:b.y+24}),
      authorize:()=>p.receipt?p.receipt.then(token=>{const point=combatChest(p.target);return akumaRequest('vfx-impact',{token,instance:p.area,x:p.x,y:p.y,target:{...point,id:p.target.id}});}):true,
      onHit:()=>p.commit()
    });}
    session.combatProjectiles=(session.combatProjectiles||[]).filter(p=>p.phase!=='done');
  }
  function combatStatus(actor){
    const hero=actor===world.hero,genie=actor===session.genie,rt=session.talents,rankA={stun:MareRankA.stunned(actor,world.time),bind:MareRankA.attackBlocked(actor,world.time),armorDown:MareRankA.defenseFactor(actor,world.time)<1},room=MareRankA.roomActive(session.rankA,world.time)||MareRankA.domeActive(session.rankA,world.time);
    return MareCombatVfx.statuses(actor,world.time,Date.now(),hero?{...rankA,armorUp:room||session.guard>0||supaShieldActive()||bisonShellActive()||rt.shield>0&&rt.shieldTime>0||session.haki.active==='armament',buff:room||session.blessing>0||bisonShellActive()||ushiBuffActive()||wolfAuraActive()||horuBuffActive()||session.kobuSupportUntil>Date.now()||rt.bloodlust>0||hoyaActive()||rt.ultimate.immortal>0||rt.ultimate.holyHP>0||rt.ultimate.holyAttack>0}:genie?{...rankA,buff:MareHoya.empowered(actor,world.time)}:rankA);
  }
  function combatHudBox(actor,width=60,name=''){ctx.save();ctx.font='bold 13px Trebuchet MS';const nameWidth=ctx.measureText(name).width;ctx.restore();return MareCombatVfx.layout(actor.x,actor.y,{height:combatVisualHeight(actor),barWidth:width,nameWidth});}
  function enemyHudBox(actor){
    const name=monsterName(actor)+' · Nv.'+actor.level;
    const boss=actor.type==='boss'||actor.source==='boss-dungeon'||actor.source==='weekly-boss'||actor.source==='chronicles';
    const width=boss?88:66;
    const layout=MareCombatVfx.layout(actor.x,actor.y,{height:combatVisualHeight(actor),barWidth:width,nameWidth:MareMapPlayerHud.measure(ctx,name)});
    return {...layout,name,width,boss};
  }
  function drawCombatHeader(actor,name,hp,maxHP,width=60,color='#5ed09c'){
    const box=combatHudBox(actor,width,name);ctx.save();ctx.textAlign='center';ctx.font='bold 13px Trebuchet MS';ctx.lineWidth=3;ctx.strokeStyle='#03171c';ctx.strokeText(name,actor.x,box.nameY);ctx.fillStyle='#effcf5';ctx.fillText(name,actor.x,box.nameY);px(ctx,actor.x-width/2,box.barY,width,7,'#001819');px(ctx,actor.x-width/2+1,box.barY+1,(width-2)*Math.max(0,Math.min(1,hp/Math.max(1,maxHP))),5,color);if(world.target===actor){ctx.strokeStyle='#d9b777';ctx.lineWidth=2;ctx.strokeRect(actor.x-width/2-3,box.barY-3,width+6,13);}ctx.restore();
  }
  // Presentation only: reuse the authoritative impact clock, anchor and dimensions.
  const classSkillArtImages=new Map(),classSkillArtClips=new Map();
  const classSkillLegacyGroups={corteMare:'sword-rebrand',arcoHorizonte:'sword-rebrand',pontoFraco:'class-rebrand',dancaAdagas:'class-rebrand',blindagemAtiva:'class-rebrand',bencaoFarol:'class-rebrand'},classSkillLegacyRequested=new Set();
  function preloadLegacyClassSkill(kind){
    const group=classSkillLegacyGroups[kind];if(!group)return;
    const base='assets/combat-vfx/'+group+'/';
    if(!classSkillArtImages.has(kind)){const image=new Image();classSkillArtImages.set(kind,image);image.src=base+kind+'.png';}
    if(!classSkillLegacyRequested.has(group)){classSkillLegacyRequested.add(group);fetch(base+'clips.json'+(group==='class-rebrand'?'?v=farol-v2':'')).then(response=>response.ok?response.json():{}).then(clips=>{
      for(const [id,clip]of Object.entries(clips))classSkillArtClips.set(id,clip);
    }).catch(()=>{});}
  }
  function drawClassSkillArt(c,kind,x,y,elapsed,rate,options){
    const binding='class:'+kind,authoredDuration={corteMare:250,arcoHorizonte:350}[kind],effect=MareCombatVfx.data.effects[kind];
    const age=authoredDuration?elapsed/(rate||1):elapsed,phase=Number.isInteger(effect?.loopFrames)&&options.start===effect.loopFrames?'outro':undefined;
    if(globalThis.MareSkillRemake?.draw(c,binding,{x,y,elapsedMs:age,durationMs:options.loop&&!phase?undefined:authoredDuration||MareCombatVfx.duration(kind,options.start||0,options.end),width:options.width,mode:options.loop?'loop':'once',phase})||globalThis.MareSkillRemake?.shouldFallback(binding)===false)return true;
    preloadLegacyClassSkill(kind);
    const clip=classSkillArtClips.get(kind),image=classSkillArtImages.get(kind);
    if(!clip||!image?.naturalWidth)return false;
    let index;
    if(clip.duration){
      const age=elapsed/(rate||1);
      if(age<0||age>=clip.duration)return false;
      index=Math.min(clip.frames.length-1,Math.floor(age*60/1000));
    }else index=MareCombatVfx.frame(kind,elapsed,options);
    if(index===null)return true;
    const frame=clip.frames[index];
    if(frame===null)return true; // Preserve intentionally transparent frames.
    if(!frame)return false;
    const [sx,sy,w,h,ox,oy]=frame,scale=options.width/512;
    c.save();c.imageSmoothingEnabled=false;c.translate(Math.round(x),Math.round(y));
    c.drawImage(image,sx,sy,w,h,ox*scale,oy*scale,w*scale,h*scale);c.restore();
    return true;
  }
  // The healing tide is tied to the existing healing effect, not to a new
  // cast, buff or health update. Its two layers bracket the actual body.
  const healingTideArt={manifest:null,images:new Map()};
  const healingTideBase='assets/combat-vfx/tide-v3/';
  function preloadLegacyTide(){
    if(healingTideArt.requested)return;healingTideArt.requested=true;
    fetch(healingTideBase+'clips.json').then(response=>response.ok?response.json():null).then(manifest=>{
      if(!manifest)return;
      for(const {file} of Object.values(manifest.clips))if(!healingTideArt.images.has(file)){const image=new Image();image.src=healingTideBase+file;healingTideArt.images.set(file,image);}
      healingTideArt.manifest=manifest;
    }).catch(()=>{});
  }
  function healingTideState(){
    if(world.hero.visible===false)return null;
    const direction=({front:'south',back:'north',left:'west',right:'east'})[world.hero.direction]||world.hero.direction||'south';
    const flip=direction==='east',key=flip?'west':direction,bindings=['back','front'].map(layer=>'tide:'+key+'-'+layer),remake=globalThis.MareSkillRemake;
    if(bindings.every(id=>remake?.has(id)&&!remake.shouldFallback(id))){void remake.preload(bindings);return {remake:true,bindings,flip,durationMs:800};}
    preloadLegacyTide();const {manifest,images}=healingTideArt;if(!manifest)return null;
    const clips=['back','front'].map(layer=>manifest.clips[key+'-'+layer]);
    if(!clips.every(clip=>clip&&images.get(clip.file)?.naturalWidth))return null;
    return {manifest,clips,flip};
  }
  function drawHealingTide(c,state,layer,x,y,height){
    if(!state)return;
    if(state.remake){
      for(const fx of session.combatHits||[]){if(fx.started===null||fx.kind!=='mareRestauradora'||fx.actor!==world.hero)continue;const elapsedMs=(world.time-fx.started)*1000;if(elapsedMs<0||elapsedMs>=state.durationMs)continue;const size=128*Math.max(.55,Math.min(2.5,(height||107)/107));globalThis.MareSkillRemake.draw(c,state.bindings[layer],{x,y,elapsedMs,durationMs:state.durationMs,mode:'once',width:size,height:size,flipX:state.flip});}return;
    }
    const {manifest,clips,flip}=state,clip=clips[layer];
    const scale=Math.max(.55,Math.min(2.5,(height||107)/107))/manifest.sourceDensity;
    for(const fx of session.combatHits||[]){
      if(fx.started===null||fx.kind!=='mareRestauradora'||fx.actor!==world.hero)continue;
      const age=(world.time-fx.started)*1000;
      if(age<0||age>=manifest.durationMs)continue;
      const frame=clip.frames[Math.min(clip.frames.length-1,Math.floor(age*manifest.fps/1000))];
      if(!frame)continue;
      const [sx,sy,w,h,dx,dy]=frame;
      c.save();c.imageSmoothingEnabled=false;c.translate(Math.round(x),Math.round(y));
      if(flip)c.scale(-1,1);
      c.drawImage(healingTideArt.images.get(clip.file),sx,sy,w,h,dx*scale,dy*scale,w*scale,h*scale);
      c.restore();
    }
  }
  function drawCombatVfx(layer='front'){
    if(layer==='front')for(const p of session.combatProjectiles||[])if(!MareClassWeaponVfx.projectile(ctx,p,{origin:combatBeamOrigin(p)}))MareCombatVfx.drawProjectile(ctx,p,{origin:combatBeamOrigin(p)});
    for(const f of session.combatHits||[]){
      if(f.started===null)continue;
      if(f.kind==='mareRestauradora'&&f.actor===world.hero){
        const renderedWithBody=healingTideState();
        if(renderedWithBody)continue; // Fall back to the original while the density-4 art is unavailable.
      }
      const effect=MareCombatVfx.data.effects[f.kind];if((effect.layer||'front')!==layer)continue;const bodyHeight=effect.bodyScale&&f.actor?combatVisualHeight(f.actor):0;
      // The uploaded origin is off-centre; wrap the visible body rather than its chest or HUD.
      const point=effect.rangeBound?{x:f.x,y:f.y}:bodyHeight?{x:f.actor.x,y:f.actor.y-bodyHeight/2}:f.actor?combatChest(f.actor):f;
      let elapsed=Math.min((world.time-f.started)*1000*(f.rate||1),f.clipMs-.001),options={width:effect.rangeBound?f.radius*2:bodyHeight?bodyHeight*effect.bodyScale:effect.worldWidth??(f.kind==='explosion'?96:f.kind==='heal'?Math.min(120,combatActorHeight(f.actor)+16):64),start:f.start||0};
      if(effect.activeSeconds){const age=(world.time-f.started)*1000;if(age<effect.activeSeconds*1000){elapsed=age;options.loop=true;options.end=effect.loopFrames-1;}else{elapsed=age-effect.activeSeconds*1000;options.start=effect.loopFrames;}}
      point.x+=(effect.offsetX||0);
      if(f.zoanRework){MareZoanArt.drawRework(ctx,f.zoanRework,point.x,point.y,world.time-f.started,{index:Math.floor(f.started*6)});continue;}
      if(effect.rangeBound){ctx.save();ctx.beginPath();ctx.arc(f.x,f.y,f.radius,0,Math.PI*2);ctx.clip();}
      if(!drawClassSkillArt(ctx,f.kind,point.x,point.y,elapsed,f.rate,options)&&!MareClassWeaponVfx.hit(ctx,f.weaponStyle,f.kind,point.x,point.y,elapsed,options))MareCombatVfx.draw(ctx,f.kind,point.x,point.y,elapsed,options);
      if(effect.rangeBound)ctx.restore();
    }
    if(layer!=='front')return;
    if(game.hp>0&&session.respawn<=0)MareCombatVfx.drawStatuses(ctx,playerMapHudBox(),combatStatus(world.hero),world.time);
    for(const actor of livingMobs())MareCombatVfx.drawStatuses(ctx,enemyHudBox(actor),combatStatus(actor),world.time);
    if(hoyaActive())MareCombatVfx.drawStatuses(ctx,combatHudBox(session.genie,64,'Gênio'),combatStatus(session.genie),world.time);
  }
  function addProjectile(x,y,tx,ty,color='#f4dfa1',born=null,releaseId=null){world.projectiles.push({x,y,tx,ty,progress:0,color,born,releaseId});}
  function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y);}
  function livingMobs(){return world.mobs.filter(m=>m.alive&&m.hp>0&&!m.returning);}
  function classCombatController(){
    return classCombat.controller(game,world.hero,{inHunt:scene==='hunt'||isOnlinePvpCombat(),transformed:!!(game?.zoanTransformed&&equippedZoan())});
  }
  function combatDirection(m){
    const dx=m.x-world.hero.x,dy=m.y-world.hero.y;
    return Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front');
  }
  function faceCombatTarget(m){
    const dx=m.x-world.hero.x;
    world.hero.direction=combatDirection(m);
    if(dx)world.hero.facing=dx<0?-1:1;
  }
  function chooseTarget(){let monsters=livingMobs().filter(m=>(rejectedTargets.get(m.id)||0)<=world.time);if(!monsters.length)return null;return monsters.reduce((best,cur)=>!best||distance(world.hero,cur)<distance(world.hero,best)?cur:best,null);}
  function captureWear(){return MareForge.beginWear(game.equipment,itemDefs);}
  function outputDamage(m,amount,crit=false,visual={},wear=null){if(!m||!m.alive||m.hp<=0||m.returning||m.isUntargetable||m.isInvulnerable||!Number.isFinite(amount)||amount<=0)return 0;MareMonsterBehavior.hurt(m);MareHaki.touch(game,session.haki);if(m.rankSFreezeUntil>world.time){amount+=m.rankSFreezePower||0;m.rankSFreezeUntil=0;m.rankAStunUntil=0;m.rankSIceSlowUntil=world.time+3;m.rankSIceHeavyAttackUntil=world.time+3;}const damage=Math.min(m.hp,Math.max(1,MareCharacters.monsterDamage(amount)));m.hp=Math.max(0,m.hp-damage);if(damage>0&&wear&&!ONLINE_GAME)MareForge.confirmWear(wear,game,itemDefs);MareSpriteCombatV2.hurt(m,damage,world.time,{protected:m.hp<=0||!!m.telegraph});m.hit=.25;game.stats.damage+=damage;const fruitVisual=MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs);emitCombatVfx(MareCombatVfx.classify({fruitId:fruitVisual?.id,name:fruitVisual?.skills?.[0]?.name||'',damageType:fruitVisual?.family==='logia'?'magic':undefined,...visual}),m,visual);spawnVisual(m.x+rand(-8,8),m.y-40,String(damage),crit?'#ffcd73':'#fff5e4',crit?22:15);if(((getDerived().fruitLifesteal||0)>0||wolfAuraActive())&&!session.wolfLeechResolving){session.wolfLeechResolving=true;try{session.healingDone+=restoreHero(damage*((getDerived().fruitLifesteal||0)+(wolfAuraActive()?MareWolf.rules.lifesteal:0)),{ignoreEfficiency:true});}finally{session.wolfLeechResolving=false;}}if(m.hp<=0)killMob(m);return damage;}
  function basicAttackIdentity(){return game?.zoanTransformed&&equippedZoan()?equippedZoan().id:game?.classId+':'+game?.factionId;}
  function basicAttackPose(){const a=session?.basicAttack;return a?.clock.locked()?a.clock.snapshot():null;}
  function cancelBasicAttack(){if(session?.basicAttack)session.basicAttack.clock.reset();if(session){session.basicAttack=null;session.classSkillPose=null;}if(world?.hero)world.hero.attackAnim=0;}
  function retimeAttack(clock,speed){
    const before=clock?.snapshot();if(!before?.scaled||!clock.setAttackSpeed(speed))return;
    const after=clock.snapshot();if(session.attackClock>0)session.attackClock*=after.duration/before.duration;
  }
  function syncBasicAttackVisual(){
    const pose=basicAttackPose();if(!pose)return;world.hero.attackAnim=Math.max(0,pose.duration-pose.elapsed);
    if(isWolfForm()){session.wolfBasicDuration=pose.duration;session.wolfBasicUntil=world.time+world.hero.attackAnim;}
    if(isNekoForm())session.nekoBasicUntil=world.time+world.hero.attackAnim;
    if(isUshiForm())session.ushiBasicUntil=world.time+world.hero.attackAnim;
  }
  function isGodValleyCombat(){return scene==='battlefield'&&!!ONLINE_GAME?.data?.online?.battle?.godValleyInstanceId;}
  function isDuelCombat(){return !!ONLINE_GAME?.data?.online?.battle?.duelInstanceId&&mapKey()==='dressrosa-colosseum';}
  function isOnlinePvpCombat(){return isGodValleyCombat()||isDuelCombat();}
  function duelBlocks(kind){const rules=globalThis.GameDuel?.controls(ONLINE_GAME?.data?.online);return !!(rules?.active&&(!rules.canAttack||kind==='akuma'&&!rules.allowAkuma||kind==='potion'&&!rules.allowPotions));}
  function manualDuelAttack(target=world.target){
    if(!isDuelCombat()||duelBlocks('attack'))return;
    const opponent=ONLINE_GAME.data.online.duel?.arena?.opponentId;
    target=target?.id===opponent?target:livingMobs().find(m=>m.id===opponent);
    if(!target?.alive)return;
    combatArtReady({action:'attack',direction:combatDirection(target),prioritize:true});
    void onlineWorldCommand('duel.execute',{op:'attack',targetId:target.id});
  }
  function stepBasicAttack(dt){
    const a=session.basicAttack;if(!a)return;
    if((scene!=='hunt'&&!isOnlinePvpCombat())||game.area!==a.area||basicAttackIdentity()!==a.identity||game.hp<=0||session.respawn>0||world.hero.talentControl?.remaining>0){cancelBasicAttack();return;}
    if(!ONLINE_GAME)retimeAttack(a.clock,getDerived().speed);
    const elapsed=a.onlineAt===undefined?dt:Math.max(0,a.onlineElapsed+(performance.now()-a.onlineAt)/1000-a.clock.snapshot().elapsed);
    a.clock.step(elapsed,{inCombat:true,direction:world.hero.direction});
    if(!a.clock.locked()){session.basicAttack=null;world.hero.attackAnim=0;}else syncBasicAttackVisual();
  }
  function beginBasicAttack(m,mult,area,speed){
    if(world.time<(session.nextBasicAt??0)||basicAttackPose())return false;
    const fruit=game.zoanTransformed?equippedZoan():null;faceCombatTarget(m);
    const clip=fruit?MareZoanArt.attackTiming(fruit.id,world.hero.direction):{frames:4,fps:8,impact_frame:2,loop:false};if(!clip)return false;
    const clock=MareCombatAnimation.create({attack:clip}),identity=basicAttackIdentity(),zone=game.area,wear=captureWear();
    clock.play('attack',{direction:world.hero.direction,attackSpeed:speed,onImpact:()=>{
      if(basicAttackIdentity()!==identity||game.area!==zone)return;
      playOrangeSfx(orangeBasicSfx());
      if(world.mobs.includes(m))heroAttack(m,mult,null,area,true,wear);
    }});
    session.nextBasicAt=world.time+1/MareAttributeRules.maxBasicAttacks;
    session.basicAttack={clock,identity,area:zone};session.classSkillPose=null;world.hero.walking=0;syncBasicAttackVisual();return true;
  }
  function heroAttack(m,mult=1,skill=null,area=false,commit=false,wear=null){
    if(!commit&&actionLocked()||hoyaActive()||session.jikiCharge)return false;
    if(ryuSkillActive()||wolfSkillActive()||ushiSkillActive()||nekoSkillActive()||!commit&&basicAttackPose())return false;
    if(isNekoForm()||isUshiForm()||isWolfForm()||isRyuForm())faceCombatTarget(m||world.hero);
    let s=getDerived();
    const range=MareCombatPolicy.classSkillRange(skill,classes[game.classId].skills.indexOf(skill),s.range);
    if(scene!=='hunt'||!m||!m.alive||world.hero.talentControl?.remaining>0||session.respawn>0||distance(world.hero,m)>range+(area?125:1)||!combatLine(world.hero,m))return false;
    const controller=classCombatController();
    if(controller&&!commit){
      if(controller.locked()||!skill&&world.time<(session.nextBasicAt??0))return false;
      const action=skill?'skill':classCombat.basicAction(game,world.hero);
      faceCombatTarget(m);world.hero.walking=0;
      const execution=wear||captureWear();
      const accepted=controller.play(action,{direction:world.hero.direction,...(!skill?{attackSpeed:s.speed}:{}),onImpact:()=>{if(!skill)playOrangeSfx(orangeBasicSfx());heroAttack(m,mult,skill,area,true,execution);}});
      if(accepted){controller.visualClip=null;controller.visualSkillIndex=null;controller.visualClassId=null;controller.visualDirection=null;session.classSkillPose=null;if(!skill){world.hero.combatSequence++;session.nextBasicAt=world.time+1/MareAttributeRules.maxBasicAttacks;}}
      return accepted;
    }
    if(!controller&&!commit&&!skill)return beginBasicAttack(m,mult,area,s.speed);
    MareHaki.touch(game,session.haki);s=getDerived();if(session.haki.active==='observation')session.haki.eyeFX=.25;
    if(session.talents.targetId!==m.id){session.talents.targetId=m.id;session.talents.combo=0;}
    const zoan=!!(game.zoanTransformed&&equippedZoan()),elemental=MareCharacters.roles[game.classId].magic;
    const balanceContext={classId:game.classId,level:game.level,combatMode:'pve'},balanceState={blessing:session.blessing,fruit:{transformed:zoan}},canonicalStats=s;
    s=MareCombatBalance.classAttackStats(s,balanceContext,balanceState);
    const type=skill?.damageType||(elemental?'elemental':'physical');
    if(type==='physical'&&!MareRankC.marked(m)&&Math.random()>=MareCharacters.hitChance(s.accuracy,m.evasion)){spawnVisual(m.x,m.y-40,'ERROU','#cec4a6',11);return true;}
    const rt=session.talents,ultimate=MareUltimates.selected(game),passiveArea=area||(!skill&&ultimate==='titan'),prepared=MareTalentCombat.beforeHit(game,rt,{target:m,hero:world.hero,stats:s,basic:!skill,magic:type==='elemental',area:passiveArea,critical:Math.random()<s.crit,deferFocus:true});
    const basicMultiplier=skill?1:MareAkuma.zoanBasicMultiplier(equippedZoan(),zoan);
    const crit=prepared.critical,damageStats=prepared.critMultiplier?{...s,critMultiplier:prepared.critMultiplier}:s,damageOptions={type,multiplier:mult*prepared.multiplier*basicMultiplier,variance:prepared.trueAmount==null?rand(.90,1.12):1,critical:crit};
    const amount=prepared.trueAmount==null?MareCharacters.damage(damageStats,prepared.armor,damageOptions):prepared.trueAmount*basicMultiplier;
    const raw=MareCombatBalance.classDamage(amount,balanceContext,skill?'class':'basic',balanceState);
    const focusRaw=MareTalents.keystone(game)==='focus'&&!crit&&prepared.trueAmount==null?MareCombatBalance.classDamage(MareCharacters.damage(damageStats,prepared.armor,{...damageOptions,critical:true}),balanceContext,skill?'class':'basic',balanceState):null;
    if(!commit)world.hero.attackAnim=zoan?.75:.22;
    const color=skill?.element==='fire'?'#ff995b':skill?.element==='lightning'?'#dac2ff':elemental?'#70d9f1':classes[game.classId].color;
    const land=()=>{
    if(!m.alive||m.isUntargetable||m.isInvulnerable)return 0;
    if(skill?.element==='lightning')m.slow=4.5;
    const focused=focusRaw!=null&&MareTalentCombat.focusReady(game,rt,m,getDerived()),impactRaw=focused?focusRaw:raw,impactCritical=crit||focused;
    const amount=isRyuForm()&&type==='physical'?MareRyu.mitigate(impactRaw,m,MareHaki.eligibleOffensive(game,session.haki)):impactRaw;
    const offensiveDamage=Math.min(amount,m.hp/MareCharacters.monsterBalance.playerDamage);
    const actual=outputDamage(m,amount,impactCritical,{source:'class',classId:game.classId,category:!zoan&&skill&&['impactoAncora','pontoFraco','corteMare'].includes(classSkillEffect(skill))?classSkillEffect(skill):zoan?MareCombatVfx.classify({fruitId:equippedZoan()?.id}):null,exclusive:!zoan&&!!MareCombatVfx.data.flightEnds[MareCombatVfx.data.classHits[game.classId]]},wear);
    if(actual>0&&!skill&&type==='physical')playOrangeSfx('espada-acerto');
    const passive=MareTalentCombat.afterHit(game,rt,{target:m,stats:canonicalStats,basic:!skill,magic:type==='elemental',projectile:['gunner','cyborg','strategist','healer'].includes(game.classId),critical:impactCritical,damage:actual,offensiveDamage});
    applyTalentContact(passive,m);
    applyUltimateActions(MareUltimates.after(game,rt.ultimate,{target:m,hero:world.hero,stats:canonicalStats,damage:offensiveDamage,basic:!skill,magic:type==='elemental',critical:impactCritical,projectile:['gunner','cyborg','strategist','healer'].includes(game.classId)||ultimate==='spatial',enemies:livingMobs(),clear:(a,b)=>combatLine(a,b)}));

    if(passive.notice&&m.alive)spawnVisual(m.x,m.y-65,passive.notice,'#a7d5a4',10);
    if(passive.pierce)for(const other of MareTalentCombat.piercingTargets(world.hero,m,livingMobs(),s.range+125)){if(!combatLine(m,other))continue;const hit=()=>outputDamage(other,offensiveDamage*.5,false,{source:'class',classId:game.classId,exclusive:true});launchCombatProjectile(MareCombatVfx.data.classHits[game.classId] in MareCombatVfx.data.flightEnds?MareCombatVfx.data.classHits[game.classId]:'gunner',combatChest(m),other,hit);}
    if(skill)spawnVisual(world.hero.x,world.hero.y-59,skill.element==='fire'?'FOGO':skill.element==='lightning'?'RAIO':'HABILIDADE!',color,11);
    return actual;
    };
    if(!zoan&&MareCombatVfx.data.flightEnds[MareCombatVfx.data.classHits[game.classId]]){
      const muzzle=!skill?(lobby96.projectileOrigin(game,world.hero,classCombatController()?.snapshot()||basicAttackPose()||{},horuBuffActive()?MareRankC.rules.horu.scale:1)):null;
      launchCombatProjectile(MareCombatVfx.data.effects[classSkillEffect(skill)]?.flightOnly?classSkillEffect(skill):MareCombatVfx.data.classHits[game.classId],{x:muzzle?.x??world.hero.x+world.hero.facing*13,y:muzzle?.y??world.hero.y-27,releaseId:muzzle?.releaseId??null},m,land);
    }else land();
    return true;
  }
  function applyTalentContact(passive,target){
    if(passive.heal>0)restoreHero(passive.heal);
    if(passive.gold){game.gold+=passive.gold;game.stats.goldEarned+=passive.gold;session.gold+=passive.gold;spawnVisual(target.x,target.y-60,'+'+passive.gold+' Berry','#edcf83',11);}
  }
  function applyUltimateActions(actions){
    for(const action of actions){
      if(action.delay>0){session.talents.ultimate.delayed.push(action);continue;}
      if(action.selfBurn){takeDamage(action.selfBurn,null,false,true);continue;}
      if(action.visualOnly){world.fx.push({x:action.target.x,y:action.target.y,ring:1,life:.55,max:.55,color:{meteor:'#f79a53',lightning:'#d9c7fa',ice:'#a1ecff'}[action.kind]||'#a1ecff'});continue;}
      if(!action.target?.alive||session.respawn>0||game.hp<=0)continue;
      const amount=['artillery','empathy'].includes(action.kind)?MareCharacters.damage({...getDerived(),elemental:action.amount},enemyArmor(action.target,true),{type:'elemental'}):action.amount;
      const kind=MareCombatVfx.classify({source:'ability',name:action.kind,damageType:['artillery','empathy','meteor','lightning'].includes(action.kind)?'elemental':'physical'});
      const hit=()=>{if(!action.target.alive)return;const actual=outputDamage(action.target,amount,false,{source:'ability',category:kind,exclusive:!!action.from||['burn','poison'].includes(action.kind)});if(action.kind==='clone')applyTalentContact(MareTalentCombat.afterHit(game,session.talents,{target:action.target,...action.contact,damage:actual,contactScale:.5,fromClone:true}),action.target);};
      if(action.from)launchCombatProjectile(MareCombatVfx.data.classHits[game.classId] in MareCombatVfx.data.flightEnds?MareCombatVfx.data.classHits[game.classId]:'mage',{x:action.from.x,y:action.from.y-24},action.target,hit);else hit();
    }
  }
  function restoreHero(amount,{quiet=false,ignoreEfficiency=false,effect='heal'}={}){
    if(game.hp<=0||session.respawn>0)return 0;
    const recipient={id:'hero',x:world.hero.x,y:world.hero.y,hp:game.hp,maxHP:getDerived().maxHP};
    const healed=MareCharacters.healRecipients([recipient],amount*(ignoreEfficiency?1:1+(getDerived().healingReceivedPercent||0)))[0].amount;game.hp=recipient.hp;
    if(healed>0&&!quiet)emitCombatVfx(effect,world.hero);
    if(healed>0&&!quiet)spawnVisual(world.hero.x,world.hero.y-59,'+'+Math.round(healed),'#88e0b3',17);
    if(scene==='hunt'&&(session.talents.combatRemaining>0||world.target?.alive))applyUltimateActions(MareUltimates.heal(game,session.talents.ultimate,{amount,effective:healed,stats:getDerived(),hero:world.hero,enemies:livingMobs(),clear:(a,b)=>combatLine(a,b)}));
    return healed;
  }
  function useSkill(i,manual=false){if(duelBlocks('skill'))return false;if(ONLINE_GAME){if(ONLINE_GAME.data?.online.battle)void onlineWorldCommand('battle.skill',{index:i});else toast('Habilidades ainda não estão disponíveis online.');return false;}
    if(actionLocked()||hoyaActive()||session.jikiCharge)return false;
    if(classSkillReason())return false;
    if(scene!=='hunt'||!game||!session||world.hero.talentControl?.remaining>0||session.respawn>0)return false;
    const controller=classCombatController();if(controller?.locked()||game.classId==='brawler'&&i===0&&basicAttackPose())return false;
    const skill=classes[game.classId].skills[i];if(!skill)return false;
    const balanceContext={classId:game.classId,level:game.level,combatMode:'pve'},tunedSkill=MareCombatBalance.classSkill(skill,balanceContext);
    const freeArea=manual&&i===1&&skill.type==='area',m=world.target?.alive?world.target:freeArea?null:chooseTarget(),d=getDerived();
    const self=['guard','heal','blessing'].includes(skill.type);
    const energyCost=MareUltimates.selected(game)==='archmage'?0:skill.cost*(1-d.energyEfficiency);
    if(session.cooldowns[i]>0||game.energy<energyCost){if(manual)toast('Habilidade indisponível: cooldown ou energia.');return false;}
    if((skill.type==='heal'&&game.hp>=d.maxHP&&!(MareUltimates.selected(game)==='eternalBlessing'&&(session.talents.combatRemaining>0||world.target?.alive)))||(skill.type==='blessing'&&session.blessing>0)){if(manual)toast('Você já está com vida cheia ou proteção ativa.');return false;}
    if(!self&&!(freeArea&&!m)&&(!m||distance(world.hero,m)>MareCombatPolicy.classSkillRange(skill,i,d.range)||!combatLine(world.hero,m))){if(manual)toast('Não há alvo ao alcance.');return false;}
    const areaOrigin=freeArea&&!m?{x:world.hero.x,y:world.hero.y}:null;
    const restorativeStrike=game.classId==='healer'&&skill.type==='heal'&&m;
    const wear=!self||restorativeStrike?captureWear():null;
    const impact=()=>{
      if(scene!=='hunt'||game.hp<=0||session.respawn>0)return;
      if(skill.damageType==='elemental')playOrangeSfx('magia-fogo');
      if(skill.type==='strike')heroAttack(m,tunedSkill.multiplier,skill,false,true,wear);
      if(skill.type==='guard'){session.guard=7;const effect=classSkillEffect(skill)||'heal',healed=restoreHero(Math.round(d.maxHP*(game.classId==='cyborg'?.12:.18)+d.healing*.25),{effect});if(effect!=='heal'&&!healed)emitCombatVfx(effect,world.hero);}
      if(skill.type==='heal'){const healed=restoreHero(MareCombatBalance.restoration(d,balanceContext),{effect:classSkillEffect(skill)||'heal'});session.healingDone=(session.healingDone||0)+healed;const self={id:'hero',x:world.hero.x,y:world.hero.y,hp:game.hp,maxHP:d.maxHP};MareTalentCombat.chainHeal(game,[self],self,healed);if(game.classId==='healer'&&m?.alive)heroAttack(m,MareCombatBalance.rules.healerPveStrike,skill,false,true,wear);}
      if(skill.type==='blessing'){session.guard=8;session.blessing=8;emitCombatVfx(classSkillEffect(skill)||'heal',world.hero);}
      if(skill.type==='taunt'){
        session.guard=Math.max(session.guard,4);
        for(const other of livingMobs().filter(other=>distance(world.hero,other)<=d.range+125&&combatLine(world.hero,other))){
          other.taunt={targetId:'hero',remaining:5};heroAttack(other,tunedSkill.multiplier,skill,true,true,wear);
        }
        const effect=classSkillEffect(skill);if(effect)emitCombatVfx(effect,world.hero);
      }
      if(skill.type==='area'){
        const center=m||areaOrigin;
        for(const other of livingMobs().filter(other=>distance(center,other)<125))heroAttack(other,tunedSkill.multiplier||1.55,skill,true,true,wear);
        const effect=classSkillEffect(skill);if(effect)emitCombatVfx(effect,game.classId==='rogue'?world.hero:center);
      }
    };
    let visualClock=controller;
    if(controller){
      const action=classCombat.basicAction(game,world.hero);
      if(!self&&m)faceCombatTarget(m);
      if(!controller.play(action,{direction:world.hero.direction,onImpact:impact}))return false;
      world.hero.walking=0;
    }else if(!self||skill.type==='heal'){
      if(!self&&m)faceCombatTarget(m);
      const clock=MareCombatAnimation.create({attack:{frames:4,fps:8,impact_frame:2,loop:false}});
      clock.play('attack',{direction:skill.element==='lightning'?'south':world.hero.direction,onImpact:impact});
      session.basicAttack={clock,identity:basicAttackIdentity(),area:game.area};
      visualClock=session.basicAttack;
      world.hero.walking=0;syncBasicAttackVisual();
    }
    presentClassSkill(i,skill,visualClock);
    game.energy-=energyCost;session.skillEnergySpent+=energyCost;session.cooldowns[i]=MareAttributeRules.classCooldown(skill,getDerived(),game.factionId);
    session.skillUses=session.skillUses||[0,0];session.skillUses[i]++;
    if(!controller&&self&&skill.type!=='heal')impact();
    return true;
  }
  function presentClassSkill(index,skill,clock=null,duration=.5){
    // Cosmetic metadata follows the accepted action; this never owns a combat impact.
    session.classSkillPose=null;
    if(clock){
      clock.visualSkillIndex=index;clock.visualClassId=game.classId;clock.visualDirection=world.hero.direction;
      clock.visualClip=game.classId==='sword'?({'Corte de Maré':'specialTide','Arco do Horizonte':'specialHorizon'})[skill.name]||null:null;
    }else{
      session.classSkillPose={index,classId:game.classId,area:game.area,direction:world.hero.direction,started:world.time,duration:Number.isFinite(duration)&&duration>0?duration:.5};
    }
  }
  function useAutoSkills(stats){
    if(!autoPlay||!autoSkills||actionLocked()||world.time<(session.nextSkillDecision||0))return false;
    session.nextSkillDecision=world.time+.25;
    const id=MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id,now=world.time,rt=session.rankA,active={holyShield:(session.talents?.ultimate?.holyHP||0)>0,classProtection:session.guard>0||session.blessing>0,genie:hoyaActive(),genieBuff:session.genie?.buffUntil>now,jikiCharge:!!session.jikiCharge,room:MareRankA.roomActive(rt,now),dome:MareRankA.domeActive(rt,now),supa:supaShieldActive(),horu:horuBuffActive(),horuSpeed:(world.hero.horuSpeedUntil||0)>Date.now(),ushi:ushiBuffActive(),wolf:wolfAuraActive(),bison:session.bisonShellUntil>Date.now()};
    const jobs=[...(rt?.jobs||[]),...(rt?.expansion?.jobs||[]),...(rt?.rankS?.jobs||[])];for(const kind of ['redPoison','blackHole','pillar','guraBuff','phoenixTotem'])active[kind]=jobs.some(j=>j.kind===kind);
    active.revolution=session.kobuFlags?.some(f=>f.kind==='revolution'&&f.until>Date.now());active.deposition=session.kobuFlags?.some(f=>f.kind==='deposition'&&f.until>Date.now());
    const state={hero:world.hero,target:world.target,enemies:livingMobs(),hp:game.hp,maxHP:stats.maxHP,active,allies:[],controlled:MareRankC.controlled(world.hero,now),healThreshold:game.preferences?.healThreshold,foodAvailable:world.corpses.some(c=>c.instance===game.area),clear:combatLine};
    const blocked=MareCombatPolicy.classBlocked({transformed:!!game.zoanTransformed,genie:hoyaActive(),charging:!!session.jikiCharge,controlled:world.hero.talentControl?.remaining>0});
    const candidates=classes[game.classId].skills.map((s,index)=>({source:'class',index,meta:MareCombatPolicy.classMeta(s,index,stats.range,{hybrid:s.type==='heal'&&MareUltimates.selected(game)==='eternalBlessing'}),ready:!blocked&&session.cooldowns[index]<=0&&game.energy>=(MareUltimates.selected(game)==='archmage'?0:(s.cost||0)*(1-(stats.energyEfficiency||0)))}));
    for(const s of MareAkuma.activeSkills(id)){if(MareAkuma.isZoan(MareAkuma.byId(id))&&!game.zoanTransformed)continue;const meta=MareCombatPolicy.fruitMeta(id,s.key),cd=MareRankA.has(id)?MareRankA.cooldownKey(id,s.key,rt,now):MareAkuma.cooldownKey(id,s.key);if(id==='akuma_ope_ope'&&s.key==='1'&&active.room)Object.assign(meta,{kind:'damage',active:null});const current=MareRankA.has(id)?MareRankA.skill(id,s.key,rt,now):s,free=id===MareRankC.rules.mato.id&&s.key==='1'&&MareRankC.marked(world.target,Date.now())&&world.target?.matoCharges>0;candidates.push({source:'fruit',key:s.key,meta,ready:world.time>=(session.autoSkillRejected?.[id+':'+s.key]||0)&&(free||Date.now()>=(game.fruitCooldowns?.[cd]||0))&&game.energy>=(free?0:current?.cost||0)});}
    for(const candidate of MareCombatPolicy.choose(candidates,state)){
      if(candidate.source==='class'){if(useSkill(candidate.index))return true;}
      else{if(MareRankA.has(id)&&!MareRankA.valid(rt||MareRankA.create(),rankAContext(id,candidate.key)))continue;const initial=session;void useFruitSkill(false,candidate.key).then(ok=>{if(!ok&&session===initial){session.autoSkillRejected||={};session.autoSkillRejected[id+':'+candidate.key]=world.time+1;}});return true;}
    }
    return false;
  }
  function localRecurring(){
    const now=Date.now(),input={level:game.level,classId:game.classId,goldFactor:factions[game.factionId]?.gold||1};
    game.recurringContracts||={};
    const entry=game.recurringContracts;
    const previousDaily=entry.daily,previousWeekly=entry.weekly;
    entry.daily=MareContracts.rebalanceDaily(previousDaily,{...input,cycle:MareContracts.day(now)});
    const cycle=MareContracts.week(now);
    if(entry.weekly?.cycle!==cycle)entry.weekly=MareContracts.weekly({...input,cycle});
    if(currentPanel==='contracts'&&(entry.daily!==previousDaily||entry.weekly!==previousWeekly))saveGame();
    return entry;
  }
  function gainXP(amount){if(!ONLINE_GAME&&game.xpBoostUntil>Date.now())amount*=1+(game.xpBoostPercent??100)/100;let g=game;g.xp+=amount;g.stats.xpEarned+=amount;session.xp+=amount;let loops=0;while(g.xp>=xpNeeded(g.level)&&loops++<20){g.xp-=xpNeeded(g.level);g.level++;g.attributePoints=MareCharacters.earned(g.level)-MareCharacters.spent(g.attributes);if(g.attributeBuild?.automatic&&MareAttributeRules.profiles[g.attributeBuild.profile]){const plan=MareAttributeRules.distribute(5,g.attributeBuild.profile,g.attributeBuild.credits);if(MareCharacters.commit(g,plan.allocation))g.attributeBuild.credits=plan.credits;}let st=getDerived();g.hp=st.maxHP;g.energy=st.maxEnergy;spawnVisual(world.hero.x,world.hero.y-69,'NÍVEL '+g.level,'#e8c680',25);toast('Nível '+g.level+' alcançado! +5 pontos de atributo. Confira suas Conquistas.','good');if(currentPanel==='character'||currentPanel==='map')renderPanel();void syncHierarchy();log('Você alcançou o nível '+g.level+'.','good');if(g.level===MareArchipelago.byArea('swamp').minLevel)toast('Nova região desbloqueada: Cidade das Conchas!','good');renderPortrait();}return amount;}
  function receiveHuntEquipment(item){
    if(ONLINE_GAME)return false;
    const outcome=MareLootAutomation.decision(item,game.preferences?.huntLoot,game,itemDefs);
    if(outcome.action!=='keep'&&!suppressSave&&saveWriter.owner){
      const next=observeAchievements({...game,gold:game.gold+outcome.gold,materials:game.materials+outcome.materials,stats:{...game.stats,goldEarned:game.stats.goldEarned+outcome.gold}});
      let saved=false;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));saved=true;}catch{toast('Não foi possível salvar a automação. O equipamento será guardado se houver espaço.','danger');}
      if(saved){
        game=next;session.gold+=outcome.gold;
        if(outcome.action==='sell'){
          addLoot(MareForge.gearName(item,itemDefs)+' · vendido por '+fmt(outcome.gold)+' Berry');
          rewardNotice({gold:outcome.gold,eventId:'auto-sale:'+item.id});
        }else{
          addLoot(MareForge.itemFragment.name,'');
          rewardNotice({resource:{id:MareForge.itemFragment.id,name:MareForge.itemFragment.name,quantity:outcome.materials},eventId:'auto-dismantle:'+item.id});
        }
        return true;
      }
    }
    if(game.inventory.length>=BAG_CAPACITY)return false;
    game.inventory.unshift(item);addLoot(MareForge.gearName(item,itemDefs),itemDefs[item.def].symbol,item.def);rewardNotice({item,eventId:'drop:'+item.id});return true;
  }
  function killMob(m){if(ONLINE_GAME)return;if(!m.alive)return;if(dungeonRun){completeBossDungeonEnemy(m);return;}if(m.spawnId){const p=game.hunts.areas[m.area||game.area];p.respawns||={};p.respawns[m.spawnId]=Date.now()+MareMonsterBehavior.RESPAWN_MS;}if(impelRun){completeImpelEnemy(m);return;}m.alive=false;world.corpses.push({id:m.id,x:m.x,y:m.y,instance:game.area,expires:world.time+12});if(akumaBackend)akumaCorpseQueue=akumaCorpseQueue.then(()=>akumaRequest('corpse',{corpse_id:String(m.id),instance:game.area,x:m.x,y:m.y})).catch(error=>console.warn('Cadáver não sincronizado:',error));const mana=MareTalentCombat.onKill(game,session.talents,getDerived());if(mana>0){game.energy=Math.min(getDerived().maxEnergy,game.energy+mana);spawnVisual(world.hero.x,world.hero.y-56,'+'+Math.round(mana)+' ENERGIA','#8ccfef',11);}world.target=world.target===m?null:world.target;const area=m.area||game.area,reward=MareHunt.rewards(area,m,game.level,Math.random()),record=MareHunt.recordKill(game,area,m.type);game=record.state;let gold=Math.round(reward.gold*(factions[game.factionId]?.gold||1)),xp=reward.xp;game.gold+=gold;game.stats.goldEarned+=gold;session.gold+=gold;game.stats.kills++;game.stats[m.type]=(game.stats[m.type]||0)+1;for(const cycle of Object.values(localRecurring()))MareContracts.applyDaily(cycle,{area,monster:m,berry:gold,reward});xp=gainXP(xp);rewardNotice({gold,xp,eventId:'kill:'+m.id+':'+game.stats.kills});spawnVisual(m.x,m.y-70,'+'+gold+' ✦','#e7cb87',13);world.fx.push({x:m.x,y:m.y,ring:1,life:.7,max:.7,color:'#ffdb9b'});
    const lootMultiplier=MareUltimates.selected(game)==='underworld'?2:1;
    if(game.inventory.length<BAG_CAPACITY||MareLootAutomation.active(game.preferences?.huntLoot)){const plan=MareForge.normalLoot(itemDefs,game.level,MareHunt.get(area),Math.random,m);if(plan){const item=newItem(itemDefs[plan.def],plan.level,false,plan.rarity);item.origin=zones[area].name;item.generation.source='map:'+area;receiveHuntEquipment(item);}}
    const fragmentRank=MareForge.rollMapFragment(m);
    if(fragmentRank){
      const fragment=MareBossDungeons.addTradeableFragment(game.inventory,itemDefs,fragmentRank,'Caçada · '+zones[area].name,()=>crypto.randomUUID());
      if(fragment){rewardNotice({item:{...fragment,quantity:1},eventId:'akuma-'+fragmentRank.toLowerCase()+':'+m.id+':'+game.stats.kills});saveGame();}
    }
    if(Math.random()<Math.min(1,reward.potionChance*lootMultiplier)){game.potions+=reward.potions;addLoot('Poção de vida','♥');rewardNotice({resource:{id:'potion',name:'Poção de Vida',quantity:reward.potions},eventId:'potion:'+m.id+':'+game.stats.kills});}
    if(MareHaki.drop(m)){const it={...newItem(MareHaki.book),origin:zones[game.area].name};const packed=MareInventoryBatch.compact([...game.inventory,it],itemDefs);if(packed.length<=BAG_CAPACITY){game.inventory=packed;addLoot(MareHaki.book.name,'▤');rewardNotice({item:it,eventId:'drop:'+it.id});saveGame();}else toast('Um Livro da Vontade caiu, mas a mochila está cheia.','danger');}
    if(m.type==='boss'){toast(''+monsterName(m)+' derrotado!','good');log('Você derrotou '+monsterName(m)+'!','gold');game.hasSeenBoss=true;world.bossCooldown=90;if(record.first)toast('Primeira vitória! Abra Rota & recompensas para resgatar sua arma.','good');saveGame();}
    else if(game.stats.kills===1){toast('Primeiro inimigo derrotado!','good');log('Primeira vitória! Continue sua caçada.','good');}
    if(game.stats.kills%6===0)saveGame();if(currentPanel==='hunt')renderPanel();
  }
  function addLoot(name,symbol,def){session.recentLoot.unshift({name,symbol,def});session.recentLoot=session.recentLoot.slice(0,4);}
  function lootIcon(name,def){if(Number.isInteger(def))return itemIcon(def,name);const index=itemDefs.findIndex(item=>item.name===name);return index>=0?itemIcon(index,name):name===MareForge.itemFragment.name?itemIcon(MareForge.itemFragment.iconKey,name):/poção/i.test(name)?itemIcon('potion',name):'';}
  const potionSettings=$('potionSettings'),potionSettingsToggle=$('potionSettingsToggle'),potionSettingsForm=$('potionSettingsForm');
  const potionHUD=Object.fromEntries(Object.entries(potionControls).map(([kind,control])=>{
    const key=$(kind==='health'?'usePotion':'useManaPotion'),card=document.createElement('div');
    const caption=document.createElement('span'),row=potionSettingsForm.querySelector('[data-potion-option="'+kind+'"]');
    const percent=row.querySelector('input'),toggle=row.querySelector('button');
    card.className='potion-hotkey-group';
    caption.className='potion-cooldown-status';caption.hidden=true;
    percent.value=control.initial;
    key.classList.remove('hidden');
    key.before(card);card.append(key,caption);
    toggle.addEventListener('click',()=>setPotionActive(toggle,toggle.getAttribute('aria-pressed')!=='true'));
    return [kind,{key,percent,toggle,caption}];
  }));
  function setPotionActive(toggle,active){
    if(toggle.getAttribute('aria-pressed')!==String(active)){
      toggle.setAttribute('aria-pressed',String(active));
      toggle.textContent=active?'Ligado':'Desligado';
    }
  }
  function showPotionSettings(open,restoreFocus=false){
    potionSettingsForm.hidden=!open;
    potionSettingsToggle.setAttribute('aria-expanded',String(open));
    if(open){
      for(const [kind,{percent,toggle}] of Object.entries(potionHUD)){
        const control=potionControls[kind];
        percent.value=game?.preferences?.[control.percent]??control.initial;
        setPotionActive(toggle,game?.preferences?.[control.enabled]===true);
      }
    }else if(restoreFocus)potionSettingsToggle.focus({preventScroll:true});
  }
  potionSettingsToggle.addEventListener('click',()=>showPotionSettings(potionSettingsForm.hidden));
  document.addEventListener('pointerdown',event=>{
    if(!potionSettingsForm.hidden&&!potionSettings.contains(event.target))showPotionSettings(false);
  });
  potionSettings.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||potionSettingsForm.hidden)return;
    event.preventDefault();event.stopPropagation();showPotionSettings(false,true);
  });
  potionSettingsForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!game||!potionSettingsForm.reportValidity())return;
    const submit=potionSettingsForm.querySelector('[type=submit]');
    if(submit.disabled)return;
    const patch={};
    for(const [kind,{percent,toggle}] of Object.entries(potionHUD)){
      const control=potionControls[kind],threshold=percent.valueAsNumber,active=toggle.getAttribute('aria-pressed')==='true';
      if(threshold!==(game.preferences?.[control.percent]??control.initial))patch[control.percent]=threshold;
      if(active!==(game.preferences?.[control.enabled]===true))patch[control.enabled]=active;
    }
    if(Object.keys(patch).length){
      if(ONLINE_GAME){
        if(!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending){
          toast('Aguarde a sincronização para ajustar as poções.');return;
        }
        submit.disabled=true;
        const saved=await onlineItemCommand('profile.preferences',patch);
        submit.disabled=false;
        if(!saved)return;
      }else{
        game.preferences={...game.preferences,...patch};saveGame();
      }
    }
    const opened=!potionSettingsForm.hidden;
    showPotionSettings(false,opened);syncPotionHUD();
  });
  function currentPotionCooldownMs(){return potionCooldownMs(dungeonRun?'boss-dungeon':null);}
  function combatClockNow(){
    const frame=ONLINE_GAME&&onlineWorldFrame,serverNow=frame&&Date.parse(frame.snapshot.serverNow);
    return Number.isFinite(serverNow)?serverNow+Math.max(0,performance.now()-frame.received):Date.now();
  }
  function syncPotionHUD(){
    const now=combatClockNow();
    potionSettings.classList.toggle('potion-auto-enabled',game.preferences?.autoHealthPotion===true||game.preferences?.autoManaPotion===true);
    for(const [kind,{key,caption}] of Object.entries(potionHUD)){
      const remaining=Math.max(0,Math.ceil(((game[potionControls[kind].readyAt]||0)-now)/1000));
      const cooldown=remaining?remaining+'s':'';
      if(caption.textContent!==cooldown)caption.textContent=cooldown;
      caption.hidden=!remaining;
      key.classList.toggle('potion-recharging',remaining>0);
      const title=potions[kind].name+' ('+potions[kind].key+') · '+(cooldown||'Recarga '+currentPotionCooldownMs()/1000+'s');
      if(key.title!==title)key.title=title;
    }
  }
  function autoUsePotion(stats){
    if(session.respawn>0)return;
    const kind=automaticPotion(game,stats,game,game.preferences,Date.now());
    if(kind)usePotion(false,kind);
  }
  function selectedPotion(kind){
    const tier=game.services?MareProfessionServices.select(kind,{...game.services,potions:game.potions,manaPotions:game.manaPotions},game.services):1;
    return MareItemCatalog.potionVariants.find(p=>p.kind===kind&&p.tier===tier);
  }
  function potionQuantity(p){return p?(p.tier>1?game.services?.[p.stock]:game[p.stock])||0:0;}
  function usePotion(manual=false,kind='health'){
    if(duelBlocks('potion'))return false;
    if(window.MareColiseuUI?.combatLocked?.()){if(manual)toast('Poções não podem ser usadas no Coliseu.','danger');return false;}
    if(ONLINE_GAME){
      if(typeof game!=='undefined'&&game.services&&!selectedPotion(kind)){
        if(manual)showConfirmation('Estoque autorizado esgotado','Confira a prioridade em Minha Profissão ou compre poções na Loja da Tripulação.',openSupplyStore);
        return false;
      }
      if(!ONLINE_GAME.busy&&!ONLINE_GAME.pending)void onlineItemCommand('potions.use',kind==='health'?{}:{kind});
      return false;
    }
    if(!game||!session||game.hp<=0||session.respawn>0)return false;
    const potion=potions[kind],stats=getDerived(),mana=kind==='mana';
    const max=mana?stats.maxEnergy:stats.maxHP;
    if(!game[potion.stock]){if(manual)toast('Você não possui '+potion.name.toLowerCase()+'.','danger');return false;}
    if(game[mana?'energy':'hp']>=max){if(manual)toast(potion.resource+' já está no máximo.');return false;}
    if(Date.now()<(game[potionControls[kind].readyAt]||0)){if(manual)toast('Aguarde a recarga desta poção.');return false;}
    game[potion.stock]--;
    game[potionControls[kind].readyAt]=Date.now()+currentPotionCooldownMs();
    const amount=potionRecovery(max);
    if(mana){
      const recovered=Math.min(max-game.energy,amount);
      game.energy+=recovered;
      spawnVisual(world.hero.x,world.hero.y-56,'+'+Math.round(recovered)+' ENERGIA','#8ccfef',11);
    }else restoreHero(amount);
    saveGame();if(manual)updateUI();
    return true;
  }
  let merchantPurchaseBusy=false;
  const merchantQuantity={health:1,mana:1};
  function potionReceipt(potion,quantity,eventId){
    rewardNotice({resource:{...potion,quantity,rarity:'uncommon'},eventId});
  }
  async function purchasePotion(kind,quantity){
    if(!game||merchantPurchaseBusy||!Object.hasOwn(potions,kind)||
        !Number.isInteger(quantity)||quantity<1||quantity>potionRules.maxPurchase)return false;
    const potion=potions[kind],cost=potion.price*quantity,stock=game[potion.stock]||0;
    if(game.gold<cost){toast('Berry insuficientes.','danger');return false;}
    if(stock+quantity>potionRules.maxStock){toast('A pilha de poções atingiu seu limite.','danger');return false;}
    if(ONLINE_GAME){
      if(!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending)return false;
      merchantPurchaseBusy=true;
      try{return await onlineItemCommand('potions.buy',{kind,quantity});}
      finally{merchantPurchaseBusy=false;if(currentPanel==='shop')renderPanel();}
    }
    if(suppressSave||!saveWriter.owner)return false;
    const next=observeAchievements({...game,gold:game.gold-cost,[potion.stock]:stock+quantity});
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}
    catch{toast('Não foi possível salvar. Nenhum Berry foi gasto.','danger');return false;}
    game=next;potionReceipt(potion,quantity);updateUI();
    if(currentPanel==='shop')renderPanel();
    return true;
  }
  function renderTransferMedalOffer(){
    if(!game)return '';
    const offer=MareForge.transferMedal,def=itemDefs.findIndex(d=>d.id===offer.itemId);
    const ready=!merchantPurchaseBusy&&game.gold>=offer.price&&(!ONLINE_GAME||ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending);
    return `<article class="market-forge-offer" aria-label="Medalha de Transferência no Mercado dos Mares">${itemIcon(def,offer.name)}<div><strong>${escapeHTML(offer.name)}</strong><small>Uma medalha por transferência na Forja das Correntes.</small></div><span class="market-forge-price">${fmt(offer.price)} Berry</span><button type="button" class="dialog-button market-button market-primary" data-buy-transfer-medal ${ready?'':'disabled'}>Comprar</button></article>`;
  }
  async function purchaseTransferMedal(){
    if(!game||merchantPurchaseBusy||ONLINE_GAME&&(!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending))return false;
    merchantPurchaseBusy=true;
    try{
      if(ONLINE_GAME){const ok=await onlineItemCommand('items.buy-transfer-medal',{});if(ok)toast('Medalha de Transferência recebida.','good');return ok;}
      if(suppressSave||!saveWriter.owner)return false;
      const result=MareForge.buyTransferMedal(game,itemDefs);
      if(!result.ok){toast(result.message,'danger');return false;}
      try{localStorage.setItem(STORAGE_KEY,JSON.stringify(result.state));}
      catch{toast('Não foi possível salvar. Nenhum Berry foi gasto.','danger');return false;}
      game=result.state;
      const medal=game.inventory.find(i=>itemDefs[i.def]?.id===MareForge.transferMedal.itemId);
      if(medal)rewardNotice({item:medal,quantity:1});
      updateUI();toast('Medalha de Transferência recebida.','good');return true;
    }finally{
      merchantPurchaseBusy=false;
      if(currentPanel==='market')void marketUI.refresh();else if(currentPanel==='shop')renderPanel();
    }
  }
  function confirmTransferMedalPurchase(){
    const ownerId=ONLINE_GAME?.data?.character?.id||game?.characterId;
    if(!ownerId)return;
    const describe=()=>{
      const offer=MareForge.transferMedal,preview=MareForge.buyTransferMedal(game,itemDefs);
      let error=preview.ok?'':preview.message;
      if(ownerId!==(ONLINE_GAME?.data?.character?.id||game?.characterId))error='O personagem mudou. Abra o mercado novamente.';
      else if(ONLINE_GAME&&(!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending))error='Aguarde a conexão e o controle do personagem para comprar.';
      return {title:'Comprar Medalha de Transferência',subject:{name:offer.name,icon:MareItemArt.path({id:261})},costs:[{name:'Berry',needed:offer.price,available:game.gold,remaining:game.gold-offer.price}],result:'1 Medalha de Transferência na mochila.',error,fingerprint:JSON.stringify([ownerId,game.gold,game.inventory,game.reservedItemIds,error])};
    };
    showConfirmation('Comprar Medalha de Transferência','Confira o custo e a entrega na mochila.',purchaseTransferMedal,'COMPRAR',false,describe);
  }
  function potionDescription(potion){
    if(potion.tier>1){
      const i=potion.tier-1,c=MareProfessionServices.config;
      return 'Recupera '+c.world[i]+'% da poção comum no mundo e '+c.instance[i]+'% em instâncias e PvP. Recarga por recurso. Defina a ordem em Minha Profissão → Serviços.';
    }
    return 'Restaura '+potionRules.restorePercent+'% de '+potion.resource.toLowerCase()+' máxima. Recarga individual de '+potionRules.cooldownMs/1000+'s; '+potionRules.dungeonCooldownMs/1000+'s na Masmorra de Chefes.';
  }
  function compactHudHelp(id,title,copy){
    return `<button type="button" class="hud-help-trigger" data-hud-help="${id}" aria-label="Sobre ${escapeHTML(title)}" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="${id}" data-hud-help-title="${escapeHTML(title)}"><p>${escapeHTML(copy)}</p></template>`;
  }
  function renderMerchantShop(body){
    const onlineReady=!ONLINE_GAME||ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending;
    const stockAvailable=!ONLINE_GAME||ONLINE_GAME.data?.online.originalInventory?.manaPotions!==undefined;
    const cards=Object.entries(potions).filter(([kind])=>kind==='health'||stockAvailable).map(([kind,potion])=>{
      const quantity=merchantQuantity[kind],cost=potion.price*quantity;
      return `<form class="item-detail merchant-item" data-merchant-order="${kind}">
        ${itemIcon(potion.id,potion.name)}<div class="merchant-item-heading"><h3>${potion.name}</h3>${compactHudHelp('merchant-help-'+kind,potion.name,potionDescription(potion))}</div>
        <p class="merchant-item-summary">Restaura ${potionRules.restorePercent}% de ${potion.resource.toLowerCase()}<span><strong>${fmt(potion.price)} Berry</strong> / un.</span></p>
        <div class="merchant-order-controls">
          <label>Quantidade <input type="number" inputmode="numeric" min="1" max="${potionRules.maxPurchase}" step="1" value="${quantity}" data-merchant-quantity required></label>
          <span>Total <strong data-merchant-total>${fmt(cost)} Berry</strong></span>
          <button type="submit" class="dialog-button" data-buy-potion="${kind}" ${!onlineReady||merchantPurchaseBusy||game.gold<cost?'disabled':''}>Comprar</button>
        </div>
      </form>`;
    }).join('');
    body.innerHTML=`<div class="merchant-shop"><div class="mini-heading">CONSUMÍVEIS <strong>${fmt(game.gold)} Berry disponíveis</strong></div><div class="merchant-catalog">${cards}</div>${renderTransferMedalOffer()}</div>`;
    globalThis.MareHudHelp?.refresh(body);
  }
  function takeDamage(amount,source=null,physical=true,direct=false,reflected=false,damageType=null,hasHaki=false,avoidable=true){
    if(hoyaActive())return;
    const bariActive=MareRankA.domeActive(session?.rankA,world.time),{projectile:bariProjectile,melee:bariMelee}=MareRankA.attackTags(world.hero,source,{physical,damageType:damageType||source?.damageType||'',reach:monsterTypes[source?.type]?.reach||60});
    if(bariActive&&bariProjectile)return;
    if(MareRankCExpansion.explosionImmune(MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs)?.id,damageType||source?.damageType||source?.damage_type))return;
    if(session.respawn>0||game.hp<=0)return;
    if(!direct)MareHaki.touch(game,session.haki);
    if(DEV_ACTIVE&&game.devOptions?.godMode)return;
    if(session.fruitInvulnerable>0)return;
    const d=getDerived();if(avoidable&&!direct&&(!source||['world','impel-down'].includes(source.source))&&Math.random()>=MareCharacters.hitChance(source?.accuracy,d.evasion)){session.haki.eyeFX=.35;session.haki.dodgeFX=.35;spawnVisual(world.hero.x,world.hero.y-46,'ESQUIVA','#b8a8ef',13);return;}
    const rawBeforeLogia=direct?amount:MareCharacters.incoming(physical?d:{...d,defense:d.magicDefense??d.defense},amount*(source?.kobuDebuffUntil>Date.now()?.8:1)*(source?.hakiDebuff>0?1-MareHakiProgression.limits.bossReduction:1)*(physical?1-(d.impactResistancePercent||0):1),session.guard>0,rand(.85,1.1),{monster:source}),raw=MareRankB.reduction(rawBeforeLogia,{equipped:MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id,physical,hasHaki:hasHaki===true||source?.hasHaki===true}),retaliation=MareAkuma.retaliate(amount,raw,{active:supaShieldActive()&&!reflected,physical,direct}),reaction=direct?{damage:raw*(bariActive?.2:1)}:MareTalentCombat.receive(game,session.talents,{stats:d,amount:retaliation.damage*(bariActive?.2:1),physical,source,melee:!!source&&physical&&(source.reach??monsterTypes[source.type]?.reach??Infinity)<=60});
    if(reaction.untargetable||reaction.invulnerable)return;
    game.energy=Math.max(0,game.energy-(reaction.energyUsed||0));
    if(reaction.parry){spawnVisual(world.hero.x,world.hero.y-60,'APAROU','#e5d6a2',13);if(source?.alive&&distance(world.hero,source)<=d.range&&combatLine(world.hero,source))outputDamage(source,MareCharacters.damage(d,enemyArmor(source)*(1-d.penetration)));return;}
    const hpBefore=game.hp,dmg=MareUshi.receive(reaction.damage,ushiBuffActive());game.hp=reaction.shieldTriggered||reaction.trigger==='immortal'?1:Math.max(0,game.hp-dmg);const appliedDamage=Math.max(0,hpBefore-game.hp);MareSpriteCombatV2.hurt(world.hero,appliedDamage,world.time,{protected:game.hp<=0||ryuSkillActive()||wolfSkillActive()||ushiSkillActive()||nekoSkillActive()||bisonSkillActive()||world.time<(session.zoanActionUntil||0)||!!session.zoanTransition?.effect});if(dmg>0)emitCombatVfx(physical?'punch':'mage',world.hero);session.lastHit=.25;
    if(reaction.shieldTriggered){game.talentCooldowns.energyShieldUntil=Date.now()+MareUltimates.internalCooldown(game,90000);saveGame();spawnVisual(world.hero.x,world.hero.y-62,'ESCUDO DE ENERGIA','#8bd6f0',12);}
    if(dmg>0&&source?.alive){const fruitId=MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id,reflectedDamage=(retaliation.reflected||0)+MareAkumaPassives.reflection(dmg,fruitId,{physical,direct,reflected});if(reflectedDamage>0)outputDamage(source,reflectedDamage);}
    if(reaction.reflect&&source?.alive)outputDamage(source,reaction.reflect);
    if(bariActive&&bariMelee&&!reflected&&appliedDamage>0&&source?.alive)outputDamage(source,appliedDamage*.2,false,{exclusive:true,kind:'bari-reflect'});
    if(reaction.trigger){
      const u=reaction.trigger,now=Date.now();
      if(u==='immortal')game.talentCooldowns.immortalUntil=now+600000;
      if(u==='guardianAngel'){game.talentCooldowns.guardianUntil=now+600000;game.hp=d.maxHP;game.energy=d.maxEnergy;for(const m of onScreenMobs())m.talentControl={type:'stun',remaining:2};}
      if(u==='emp'){game.talentCooldowns.empUntil=now+45000;for(const m of onScreenMobs())m.empRemaining=10;}
      saveGame();spawnVisual(world.hero.x,world.hero.y-100,{immortal:'IMORTAL',guardianAngel:'ANJO GUARDIÃO',emp:'PULSO EMP'}[u],'#f4dd9f',16);
    }
    if(!direct&&dmg>0)spawnVisual(world.hero.x+10,world.hero.y-36,'-'+Math.round(dmg),'#ff9b94',14);
    if(reaction.explode&&game.hp>0)for(const m of livingMobs().filter(m=>distance(world.hero,m)<=120&&combatLine(world.hero,m)))outputDamage(m,MareCharacters.damage({...d,elemental:d.attack},enemyArmor(m,true)*(1-d.magicPen),{type:'elemental',multiplier:.6}));
    const controller=classCombatController();
    if(controller&&(!direct||game.hp<=0)){world.hero.walking=0;controller.play(game.hp<=0?'death':'hurt',{direction:world.hero.direction});}
    if(game.hp<=0){clearRankA();clearRankB();clearExpansion();clearRankC();cancelBasicAttack();cancelNekoAction();clearUshiState();clearWolfState();clearRyuState();clearSupaProtection();session.respawn=4.1;for(const mob of world.mobs)if(mob.alive)MareMonsterBehavior.disengage(mob);session.heroKOs++;MareHaki.stop(session.haki);session.talents=MareTalentCombat.create();toast('Você caiu em combate. Retornando em 4 segundos.','danger');log('Derrotado em batalha. Você renascerá em breve.','danger');world.target=null;}
  }
  function enemyArmor(m,magic=false){return (magic?1:MareRankA.defenseFactor(m,world.time))*(m.rankSDefenseUntil>world.time?.2:1)*(m.rankSPhoenixDefenseUntil>world.time?.5:1)*(m.kobuDebuffUntil>Date.now()?.8:1)*(m.empRemaining>0?0:(magic?(m.magicDefense??m.defense):m.defense)*(m.hakiDebuff>0?1-MareHakiProgression.limits.bossReduction:1)*(m.zoanDefense?.remaining>0?.95:1));}
  function onScreenMobs(){return livingMobs().filter(m=>m.x>=camera.x&&m.x<=camera.x+W&&m.y>=camera.y&&m.y<=camera.y+H);}
  function enterOnlineCombat(){
    if(!ONLINE_GAME?.data||ONLINE_GAME.data.online.combat.status!=='active')return;
    scene='hunt';game.area='beach';autoPlay=true;autoSkills=false;lobbyDestination=null;lobbyAction=null;travelPath=[];onlineEncounterId=null;
    initializeSession();prepareRegion('beach');applySceneHudLayout();setAreaLabels();syncOnlineGame();closePanel();
  }
  function onlinePvpMovementContext(){
    const data=ONLINE_GAME?.data,online=data?.online,id=data?.character?.id,battle=online?.battle;
    if(!ONLINE_GAME?.available||!ONLINE_GAME.controlled||document.hidden||session?.genie||!id||!(battle?.hp>0)||battle.respawn>0)return null;
    if(isDuelCombat()){
      const arena=online.duel?.arena;
      return arena?.selfId===id&&arena.id===battle.duelInstanceId&&arena.phase==='active'?'duel:'+id+':'+arena.id:null;
    }
    if(isGodValleyCombat()){
      const valley=online.godValley,arena=valley?.arena;
      return online.world?.mapId==='good-valley'&&arena?.id===battle.godValleyInstanceId&&valley.event?.status==='active'
        ?'valley:'+id+':'+arena.id:null;
    }
    return null;
  }
  function onlinePvpTargetValid(action,payload){
    if(action!=='battle.target'&&!(action==='duel.execute'&&payload.op==='attack'))return true;
    if(action==='battle.target'&&payload.targetId===null)return true;
    const data=ONLINE_GAME?.data;if(!data?.character)return false;
    const view=isDuelCombat()?globalThis.GameDuel?.presentation(data.online,data.character.id)
      :MareOnlineGameUI.godValleyPresentation(data.online,data.character.id,data.character.factionId);
    return !!view?.targets.some(target=>target.id===payload.targetId);
  }
  function syncOnlinePvpSelection(){
    const context=onlinePvpMovementContext(),battle=ONLINE_GAME?.data?.online?.battle;
    if(onlinePvpSelection&&(onlinePvpSelection.context!==context||!onlinePvpTargetValid('battle.target',{targetId:onlinePvpSelection.id})||
      onlinePvpSelection.accepted&&onlinePvpSelection.snapshot!==battle))onlinePvpSelection=null;
    if(!context){if(isOnlinePvpCombat())world.target=null;return;}
    const id=onlinePvpSelection?onlinePvpSelection.id:battle.targetId;
    world.target=id&&onlinePvpTargetValid('battle.target',{targetId:id})?world.mobs?.find(target=>target.id===id&&target.alive&&!target.returning)||null:null;
  }
  function onlinePvpPredictionBlocked(){
    const effects=ONLINE_GAME?.data?.online?.battle?.fruit?.effects,hero=world.hero,now=Date.now();
    return !onlinePvpMovementContext()||!!(effects?.action||effects?.dash||effects?.jikiCharge||
      hero?.talentControl?.remaining>0||hero?.stunRemaining>0||hero?.isRooted||hero?.isStunned||hero?.isFrozen||hero?.isImmobilized||
      hero?.rootUntil>now||hero?.stunUntil>now||hero?.frozenUntil>now||hero?.rankSFreezeUntil>now/1000||hero?.doruRootUntil>now/1000||hero?.betaRootUntil>now/1000);
  }
  function flushOnlinePvpMovement(){
    if(!onlinePvpMovement)return;
    if(onlinePvpMovement.context!==onlinePvpMovementContext()){
      onlinePvpMovement.presentation?.cancelPrediction?.(performance.now());onlinePvpMovement=null;return;
    }
    if(onlineMoveWorking||ONLINE_GAME.busy||ONLINE_GAME.pending)return;
    syncOnlinePvpSelection();
    if(!onlinePvpTargetValid(onlinePvpMovement.action,onlinePvpMovement.payload)){
      onlinePvpMovement.presentation?.cancelPrediction?.(performance.now());onlinePvpMovement=null;return;
    }
    const intent=onlinePvpMovement;onlinePvpMovement=null;
    // A destination can replace an unsent attack without losing selection.
    // Piggyback only that unconfirmed target, with no extra network round trip.
    if(['world.move','world.stop'].includes(intent.action)&&onlinePvpSelection&&!onlinePvpSelection.accepted&&
      ONLINE_GAME.data.online.battle.targetId!==onlinePvpSelection.id){
      intent.payload.targetId=onlinePvpSelection.id;intent.selection=onlinePvpSelection;
    }
    return sendOnlineWorldCommand(intent.action,intent.payload,intent.close,intent);
  }
  async function onlineWorldCommand(action,payload={},close=false,preview=null){
    if(isOnlinePvpCombat()&&(['world.move','world.stop','battle.target'].includes(action)||action==='duel.execute'&&payload.op==='attack')){
      const context=onlinePvpMovementContext();if(!context){onlinePvpMovement=null;return;}
      if(!onlinePvpTargetValid(action,payload))return;
      // One slot for the latest destination or opponent, never a backlog of
      // clicks. Ground input cancels pursuit while preserving the chosen target.
      // The session assigns its version and request ID only when sent.
      const presentation=onlineWorldFrame?.presentation,token=++onlinePvpInputSeq;
      onlinePvpMovement={context,action,payload:{...payload},close,retry:0,presentation,token};
      if(action==='battle.target'||action==='duel.execute'){
        onlinePvpSelection={context,id:payload.targetId??null,accepted:false,snapshot:null};
        onlinePvpMovement.selection=onlinePvpSelection;
      }
      syncOnlinePvpSelection();
      if(payload.targetId){lobbyAction=null;lobbyDestination=null;}
      if(action==='world.move'||action==='world.stop')presentation?.predict?.(action==='world.move'?payload:null,performance.now(),{
        token,speed:getDerived().moveSpeed,blocked:onlinePvpPredictionBlocked()});
      else if(payload.targetId&&world.target){const stats=getDerived();presentation?.predict?.({x:world.target.x,y:world.target.y},performance.now(),{
        token,speed:stats.moveSpeed,stopRange:stats.range,blocked:onlinePvpPredictionBlocked()});}
      else presentation?.cancelPrediction?.(performance.now());
      return flushOnlinePvpMovement();
    }
    if(onlineMoveWorking||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending)return;
    if(action==='world.move'||action==='world.stop')onlineMoveSendAt=performance.now()+125;
    // The send window may reopen between frames. A fresh dispatch supersedes
    // the unsent walk even if the frame loop has not had a chance to flush it.
    // A new preview already owns the presentation and must not be cancelled.
    if(queuedOnlineWalk){
      if(!preview)queuedOnlineWalk.preview?.presentation.cancel(performance.now());
      queuedOnlineWalk=null;
    }
    onlineMoveWorking=action;
    let accepted=false,superseded=false;
    try{await ONLINE_GAME.command(action,payload);accepted=true;if(close)closePanel();}
    catch(error){
      lobbyAction=null;lobbyDestination=null;
      // The session has reconciled this conflict. Discard the failed move,
      // not a newer unsent input. Never retry the rejected destination.
      superseded=error.code==='state_version_conflict'&&!!queuedOnlineWalk&&
        (action==='world.move'||action==='world.stop');
      if(!superseded)onlineUI?.error(error);
    }
    finally{
      const newer=superseded&&queuedOnlineWalk?.preview;
      if(!newer||newer.presentation!==preview?.presentation||newer.id<=preview.id)
        preview?.presentation.settle(preview.id,performance.now(),{accepted});
      onlineMoveWorking=null;
      void flushOnlinePvpMovement();
      if(accepted||superseded)flushOnlineWalk();
      else{queuedOnlineWalk?.preview?.presentation.cancel(performance.now());queuedOnlineWalk=null;}
    }
  }
  async function sendOnlineWorldCommand(action,payload,close,intent=null){
    onlineMoveWorking=true;
    try{
      await ONLINE_GAME.command(action,payload);
      if(intent?.selection&&onlinePvpSelection===intent.selection){onlinePvpSelection.accepted=true;onlinePvpSelection.snapshot=ONLINE_GAME.data?.online?.battle;}
      intent?.presentation?.settlePrediction?.(intent.token,performance.now(),{accepted:true});if(close)closePanel();
    }
    catch(error){
      // The session has already reloaded the conflicting version. Retry a
      // still-valid movement once, with a fresh receipt; newer input wins.
      if(error.code==='state_version_conflict'&&['world.move','world.stop'].includes(action)&&intent?.retry===0&&intent.context===onlinePvpMovementContext()){
        if(!onlinePvpMovement)onlinePvpMovement={...intent,retry:1};
        return;
      }
      if(intent?.selection&&onlinePvpSelection===intent.selection&&(!onlinePvpMovement||!['world.move','world.stop'].includes(onlinePvpMovement.action)))onlinePvpSelection=null;
      intent?.presentation?.settlePrediction?.(intent.token,performance.now(),{accepted:false});
      if(!onlinePvpMovement){lobbyAction=null;lobbyDestination=null;}onlineUI?.error(error);
    }
    finally{onlineMoveWorking=false;syncOnlinePvpSelection();void flushOnlinePvpMovement();}
  }
  function syncOnlineWorld(){
    const w=ONLINE_GAME.data?.online.world;if(!w)return;
    const duel=ONLINE_GAME.data.online.battle?.duelInstanceId;
    const nextScene=w.mapId==='lobby'?'lobby':['good-valley','dressrosa-colosseum'].includes(w.mapId)?'battlefield':'hunt',weekly=ONLINE_GAME.data.online.battle?.weeklyBossInstanceId,chronicles=ONLINE_GAME.data.online.battle?.chroniclesInstanceId;
    const dungeon=ONLINE_GAME.data.online.battle?.dungeon,prison=ONLINE_GAME.data.online.battle?.prison,oldFloor=impelRun?.currentFloor;
    dungeonRun=dungeon?{id:dungeon.id,runId:dungeon.record.runId,encounterId:dungeon.record.encounterId}:null;
    impelRun=prison?{currentFloor:prison.floor,enemy:MarePrison.resolveEncounter(prison.spec,monsterTypes),phase:prison.transitionAt?'cleared':'active'}:null;
    if(scene!==nextScene||onlineWorldFrame?.snapshot.mapId!==w.mapId){
      scene=nextScene;if(w.area&&!duel&&!prison&&!dungeon&&!weekly&&!chronicles)game.area=w.area;autoPlay=false;autoSkills=false;lobbyDestination=null;lobbyAction=null;travelPath=[];initializeSession();
      if(w.area&&!duel&&!prison&&!dungeon&&!weekly&&!chronicles)prepareRegion(w.area);applySceneHudLayout();setAreaLabels();resizeViewport();
    }
    if(duel)sharedLobbyPlayers();
    if(prison&&oldFloor!==prison.floor){prisonFloor=prison.floor;setAreaLabels();if(currentPanel==='prison')renderPanel();}
    const battle=ONLINE_GAME.data.online.battle,effects=battle?.fruit?.effects,special=!!(effects?.action||effects?.dash),predict=!!onlinePvpMovementContext()&&!special;
    if(onlineWorldFrame?.snapshot!==w||onlineWorldFrame?.predict!==predict){
      const presentation=onlineWorldFrame?.special===special&&onlineWorldFrame?.predict===predict?onlineWorldFrame.presentation:MareOnlineGameUI.createWorldPresentation({walk:!special,predict,route:(from,to)=>navigator().path(from,to),predictRoute:(from,to)=>navigator().path(from,to)}),received=performance.now();
      const respawn=onlineBattleSeq!==null&&battle?.events.some(e=>e.seq>onlineBattleSeq&&e.type==='respawn');
      const snap=presentation.update(w,received,{buffered:!!battle?.auto&&!w.path.length,reset:!!respawn,blocked:predict&&onlinePvpPredictionBlocked()});
      onlineWorldFrame={snapshot:w,received,presentation,special,predict};
      if(snap){Object.assign(world.hero,w.position,{direction:w.direction});camera.update(world.hero,activeMap(),0,true);}
    }
  }
  function requestWorldTravel(area){
    if(!ONLINE_GAME){worldChange(area);return;}
    const island=MareArchipelago.byArea(area);if(voyageTravelReady()&&island)void onlineWorldCommand('world.travel',{islandId:island.id},true);else if(currentPanel==='map')renderPanel();else openPanel('modes');
  }
  function tickOnlineWorld(){
    if(!onlineWorldFrame)return;
    if(!onlinePvpMovementContext())onlineWorldFrame.presentation.cancelPrediction?.(performance.now());
    if(!ONLINE_GAME.controlled||!ONLINE_GAME.available||game?.hp<=0||session.respawn>0){onlineWorldFrame.presentation.cancel?.(performance.now());queuedOnlineWalk=null;}
    const pose=MareOnlineGameUI.worldPosition(onlineWorldFrame.snapshot,performance.now()-onlineWorldFrame.received);
    const sampledAt=performance.now(),visual=onlineWorldFrame.presentation.sample(sampledAt);
    Object.assign(world.hero,{x:visual.x,y:visual.y,direction:visual.direction,walking:visual.moving?.2:0,onlineSampledAt:sampledAt});
    if(visual.direction==='left')world.hero.facing=-1;if(visual.direction==='right')world.hero.facing=1;
    if(!ONLINE_GAME.controlled){keys.clear();lobbyAction=null;onlinePvpMovement=null;return;}
    const pvpMovement=!!onlinePvpMovementContext();
    if(actionLocked()&&!pvpMovement){onlineMoveKeys='';onlineNextMove=0;return;}
    const walkingBlocked=currentPanel||!pvpMovement&&autoPlay&&isArchipelagoHunt();
    const dx=walkingBlocked?0:Number(keys.has('arrowright'))-Number(keys.has('arrowleft'));
    const dy=walkingBlocked?0:Number(keys.has('arrowdown'))-Number(keys.has('arrowup'));
    const signature=dx+','+dy,now=performance.now();
    const queueable=!session.genie&&(onlineMoveWorking==='world.move'||onlineMoveWorking==='world.stop');
    if(ONLINE_GAME.available&&(pvpMovement||queueable||!ONLINE_GAME.busy&&!ONLINE_GAME.pending&&!onlineMoveWorking)&&(signature!==onlineMoveKeys||(dx||dy)&&now>=onlineNextMove)){
      const previous=onlineMoveKeys;onlineMoveKeys=signature;onlineNextMove=now+2200;
      if(dx||dy){
        if(pvpMovement){
          lobbyAction=null;lobbyDestination=null;
          const target={x:pose.x,y:pose.y},length=Math.hypot(dx,dy),distance=getDerived().moveSpeed*2.5;
          navigator().move(target,dx/length*distance,dy/length*distance);
          if(Math.hypot(target.x-pose.x,target.y-pose.y)>1)void onlineWorldCommand('world.move',target);
        }else if(session.genie){
          lobbyAction=null;lobbyDestination=null;const actor=session.genie,target={x:actor.x,y:actor.y},length=Math.hypot(dx,dy),distance=getDerived().moveSpeed*2.5;
          navigator().move(target,dx/length*distance,dy/length*distance);
          if(Math.hypot(target.x-actor.x,target.y-actor.y)>1)void onlineWorldCommand('fruit.move',target);
        }else moveOnlineKeyboard(dx,dy);
      }else if(previous&&previous!=='0,0'){
        if(pvpMovement)void onlineWorldCommand('world.stop');else if(session.genie)void onlineWorldCommand('fruit.move',{x:session.genie.x,y:session.genie.y});else stopOnlineWalk();
      }
      // Publish the new keyboard pose in this frame, including turns with no
      // displacement yet. Rendering the earlier sample adds a stale-facing frame.
      const inputAt=performance.now(),inputPose=onlineWorldFrame.presentation.sample(inputAt);
      Object.assign(world.hero,{x:inputPose.x,y:inputPose.y,direction:inputPose.direction,walking:inputPose.moving?.2:0,onlineSampledAt:inputAt});
      if(inputPose.direction==='left')world.hero.facing=-1;if(inputPose.direction==='right')world.hero.facing=1;
    }
    flushOnlineWalk();
    void flushOnlinePvpMovement();
    if(pose.moving||!lobbyAction||!lobbyDestination)return;
    const action=lobbyAction,destination=lobbyDestination;
    if(distance(pose,destination)<5){
      lobbyAction=null;lobbyDestination=null;
      if(distance(pose,action)<80)activateNPC(action);
    }else if(action.art&&!onlineWorldFrame.snapshot.path.length&&!onlineMoveWorking&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending){
      // A collision can end the server path early. Replan the NPC approach once from its confirmed position.
      if(action.approachRetried){lobbyAction=null;lobbyDestination=null;return;}
      lobbyAction={...action,approachRetried:true};
      void onlineWorldCommand('world.move',destination);
    }
  }
  function applyOnlineEquipment(){
    if(ONLINE_GAME.data.online.originalInventory)return;
    const o=ONLINE_GAME.data.online,equipped=o.combat.status==='active'?o.combat.fighter?.equipped:o.inventory.equipped;
    const visual=(id,def)=>({id:'online:'+id,onlineItemId:id,def,level:1,plus:0,rarity:'common',locked:false});
    if(equipped?.weapon==='training-weapon-v1')game.equipment.weapon=visual(equipped.weapon,starterWeapon(game.classId));
    if(equipped?.armor==='dock-vest-v1')game.equipment.coat=visual(equipped.armor,6);
  }
  async function onlineItemCommand(action,payload){
    const previous=ONLINE_GAME.data?.online,priorGold=previous?.state.gold,priorIds=new Set(previous?.originalInventory?.inventory.map(i=>i.id)||[]);
    try{await ONLINE_GAME.command(action,payload);syncOnlineGame();
      const confirmed=ONLINE_GAME.data.online,eventId='online:'+ONLINE_GAME.data.character.id+':'+confirmed.state.version+':'+action;
      if(action==='dungeon.claim'&&confirmed.dungeons?.records?.[payload.dungeonId]?.mailId&&!previous?.dungeons?.records?.[payload.dungeonId]?.mailId){toast('Itens enviados ao Correio.','good');log('Recompensa disponível no Correio.','gold');void socialUI?.refreshBadge();}
      if(action==='items.buy-transfer-medal'){const received=confirmed.originalInventory?.inventory.find(i=>itemDefs[i.def]?.id===MareForge.transferMedal.itemId);if(received)rewardNotice({item:received,quantity:1,eventId});}
      else if(action==='potions.buy')potionReceipt(potions[payload.kind||'health'],payload.quantity??1,eventId);
      else if(action==='contract.claim'){const q=questDefs.find(q=>q.id===payload.contractId);if(q&&confirmed.contracts?.claimed.includes(q.id)&&!previous.contracts?.claimed.includes(q.id))rewardNotice({gold:q.gold,xp:Number(BigInt(confirmed.state.experience)-BigInt(previous.state.experience)),eventId});else if(payload.contractId.includes('-mission-')){const xp=Number(BigInt(confirmed.state.experience)-BigInt(previous.state.experience));if(xp>0)rewardNotice({xp,eventId});}else if(payload.contractId==='daily-reward'||payload.contractId==='weekly-reward'){
        const count=payload.contractId==='weekly-reward'?MareContracts.dailyRules.weeklyBoosts:MareContracts.dailyRules.dailyBoosts;
        const def=itemDefs.indexOf(MareContracts.boost),item=confirmed.originalInventory?.inventory.find(i=>i.def===def);
        if(item)rewardNotice({item,quantity:count,eventId});
      }}
      else if(action==='items.open-box'){const received=confirmed.originalInventory?.inventory.filter(i=>!priorIds.has(i.id));if(received?.length)noticeBoxLoot(received,eventId);const gain=BigInt(confirmed.state.gold)-BigInt(priorGold);if(gain>0n)rewardNotice({gold:Number(gain),eventId});}
      else if(action==='items.sell'){const gain=BigInt(confirmed.state.gold)-BigInt(priorGold);if(gain>0n)rewardNotice({gold:Number(gain),eventId});}
      else if(action==='forge.execute'&&['fuse','fuseEquipment','formEpicWeapon','formLegendaryWeapon'].includes(payload.operation.type)&&confirmed.originalInventory.forgeHistory.at(-1)?.success){const received=confirmed.originalInventory.inventory.find(i=>!priorIds.has(i.id));if(received)rewardNotice({item:received,eventId});}
      renderPanel();return true;}
    catch(error){onlineUI?.error(error);renderPanel();return false;}
  }
  let onlineBattleSeq=null,onlineBattleSnapshot=null;
  function syncOnlineFruit(b){
    const epoch=Date.parse(ONLINE_GAME.data.online.world?.serverNow)||b.fruit?.time||Date.now();
    session.onlineActionUntil=world.time+Math.max(0,((b.actionLockUntil||0)-epoch)/1000);
    const cast=MareOnlineGameUI.fruitCastPose(b,epoch,{liveOnly:onlineBattleSeq===null||onlineBattleSeq>b.seq});
    const old=session.onlineFruitPose;
    if(!cast||cast.startedAt!==old?.startedAt||cast.fruitId!==old?.fruitId||b.area!==old?.area){
      session.fruitAction=null;
      session.onlineZoanSkill=null;
      session.onlineFruitPose=cast?{...cast,area:b.area,deadline:world.time+(cast.startedAt-epoch+MareOnlineGameUI.fruitPoseGraceMs)/1000+cast.duration}:null;
    }else if(old.duration!==cast.duration){
      old.duration=cast.duration;
      old.deadline=world.time+(cast.startedAt-epoch+MareOnlineGameUI.fruitPoseGraceMs)/1000+cast.duration;
      if(session.onlineZoanSkill)session.onlineZoanSkill.duration=cast.duration;
    }
    const f=MareOnlineGameUI.fruitView(b,world.time),e=f?.effects||{},ms=n=>n?Date.now()+(n-world.time)*1000:0;
    const history=b.fruit?.lowerHistory;
    const shotLanes=history?.filter(entry=>entry.lane==='shots'||entry.lane==='jikiShots'||entry.lane==='bursts'&&entry.effect?.kind==='neko-slash');
    if(shotLanes?.length){
      if(!session.onlineFruitShots||session.onlineFruitShotsArea!==b.area){
        session.onlineFruitShots=MareOnlineGameUI.createPeerFruitPresentation(350);
        session.onlineFruitShotsArea=b.area;
      }
      session.onlineFruitShots.update({fruitId:b.fruit.id,effects:{
        shots:shotLanes.filter(e=>e.lane==='shots').map(e=>e.effect),
        jikiShots:shotLanes.filter(e=>e.lane==='jikiShots').map(e=>e.effect),
        bursts:shotLanes.filter(e=>e.lane==='bursts').map(e=>e.effect)
      }},new Date(b.fruit.time||epoch).toISOString(),performance.now());
    }else session.onlineFruitShots=null;
    session.rankA=f?.advanced||null;session.rankAFruitId=f?.id;
    const advancedHistory=MareOnlineGameUI.advancedFruitHistory(b);
    if(advancedHistory){
      if(!session.onlineAdvancedFruit||session.onlineAdvancedFruitArea!==b.area||session.onlineAdvancedFruitId!==b.fruit.id){
        session.onlineAdvancedFruit=MareOnlineGameUI.createPeerFruitPresentation(350);
        session.onlineAdvancedFruitArea=b.area;session.onlineAdvancedFruitId=b.fruit.id;
      }
      session.onlineAdvancedFruit.update(advancedHistory,new Date(b.fruit.time||epoch).toISOString(),performance.now());
    }else session.onlineAdvancedFruit=null;
    session.doruProjectiles=(e.shots||[]).filter(p=>p.kind==='doru');session.rankCProjectiles=(e.shots||[]).filter(p=>p.kind==='mato');session.expansionShots=(e.shots||[]).filter(p=>p.kind==='bomu');session.expansionFx=(session.expansionFx||[]).filter(v=>(world.time-v.started)<2);session.kobuFlags=(e.flags||[]).map(v=>({...v,kind:v.key==='1'?'revolution':'deposition',started:v.until-(v.key==='1'?20000:15000)}));
    session.rankBJobs=e.jobs||[];session.rankBBursts=(session.rankBBursts||[]).filter(v=>(world.time-v.started)*1000<MareRankB.effects.burst.duration);session.jikiShots=e.jikiShots||[];session.jikiCharge=e.jikiCharge||null;session.jikiFx=(session.jikiFx||[]).filter(v=>MareJiki.frame(v.kind,(world.time-v.started)*1000,v.kind==='rocket'?'impact':'once'));
    const a=e.action;session.nekoAction=a?.kind?.startsWith('neko-')?{...a,kind:a.kind==='neko-dash'?'dash':'combo'}:null;session.ushiAction=a?.kind==='ushi'?a:null;session.wolfAction=a?.kind==='wolf'?{...a,phase:a.finished?'finish':'charge'}:null;session.ryuAction=a?.kind==='ryu'?a:null;session.bisonAction=a?.kind==='bison'?a:null;
    session.wolfAuraUntil=ms(e.wolfUntil);session.wolfAuraStartedAt=session.wolfAuraUntil-6000;session.ushiBuffUntil=ms(e.ushiUntil);session.ushiBuffStartedAt=session.ushiBuffUntil-5000;session.supaShieldUntil=ms(e.supaUntil);session.supaShieldStartedAt=session.supaShieldUntil-5000;session.horuBuffUntil=ms(e.horuUntil);session.horuBuffStarted=session.horuBuffUntil-30000;session.bisonShellUntil=ms(e.bisonUntil);session.bisonShellStarted=session.bisonShellUntil-30000;session.kobuSupportUntil=ms(e.kobuUntil);game.zoanAltitudeUntil=ms(e.altitudeUntil);
    session.zoanDash=e.dash||null;session.genie=e.genie||null;if(session.genie){const g=session.genie,at=world.time;g.clock={snapshot(){const remaining=Math.max(0,(g.attackRemaining||0)-(world.time-at));return {locked:remaining>0,progress:g.attackDuration?1-remaining/g.attackDuration:0};},reset(){},setAttackSpeed(){}};}
    session.fruitInvulnerable=session.fruitBurst=Math.max(0,(e.invulnerableUntil||0)-world.time);if(session.fruitBurst>0&&!session.beriSpheres)session.beriSpheres=captureBeriSprite();world.hero.visible=session.fruitBurst<=0;world.food=(e.food||[]).map(v=>({...v,readyAt:v.ready,expires:Infinity}));syncZoanTransition();
  }
  function syncOnlineBattle(){
    const b=ONLINE_GAME.data.online.battle;
    if(b.chroniclesInstanceId)globalThis.MareChroniclesArt?.sync(ONLINE_GAME.data.online.world?.serverNow);
    if(b.weeklyBossInstanceId)globalThis.KaizokuAkainuArt?.sync(ONLINE_GAME.data.online.weeklyBoss?.serverNow);
    if(onlineBattleSnapshot===b)return;onlineBattleSnapshot=b;
    const previous=new Map(world.mobs.map(m=>[m.id,m]));
    const valley=globalThis.GameDuel?.presentation(ONLINE_GAME.data.online,ONLINE_GAME.data.character.id)||MareOnlineGameUI.godValleyPresentation(ONLINE_GAME.data.online,ONLINE_GAME.data.character.id,game.factionId);
    world.mobs=(valley?.targets||b.mobs).map(m=>{
      const old=previous.get(m.id),oldCount=old?.attackCount,oldHp=old?.hp,skin=m.source!=='weekly-boss'&&activeMap().id==='dawn'?MareEmber.skins.cesar:null;
      const presentation=old?.alive===m.alive&&old.onlinePresentation?old.onlinePresentation:MareOnlineGameUI.createWorldPresentation();
      const w=ONLINE_GAME.data.online.world;
      presentation.update({...w,position:{x:m.x,y:m.y},path:[]},performance.now(),{buffered:true});
      const pose=presentation.sample(performance.now());
      const visualClock=old?.alive===m.alive?old.emberElapsed:0;
      const actor=Object.assign(old||{},{...MareOnlineGameUI.fruitTimeline(m,b.fruit?.time,world.time),emberElapsed:visualClock||0,x:old?.alive===m.alive?old.x:pose.x,y:old?.alive===m.alive?old.y:pose.y,source:m.source||'world',name:b.prison||b.dungeon||b.weeklyBossInstanceId||b.godValleyInstanceId||b.duelInstanceId||b.chroniclesInstanceId?m.name:m.type==='boss'?MareHunt.get(b.area)?.boss:skin?.name||monsterTypes[m.type]?.name,skin:skin?.id,hit:old?.alive===m.alive?old.hit||0:0,onlinePresentation:presentation});
      if(oldCount!=null&&m.attackCount>oldCount)showEnemyShot(actor,m.shotTarget||world.hero);
      if(m.source==='weekly-boss'&&!m.weeklyAdmiralVersion&&!m.type.startsWith('daily-'))globalThis.KaizokuAkainuArt?.observe(actor,oldHp);return actor;
    });
    if(isOnlinePvpCombat())syncOnlinePvpSelection();
    else world.target=world.mobs.find(m=>m.id===b.targetId&&m.alive&&!m.returning)||null;
    session.talents={...MareTalentCombat.create(),...(b.talents?structuredClone(b.talents):{}),ultimate:{...MareUltimates.start(),...(b.talents?.ultimate?structuredClone(b.talents.ultimate):{})}};
    session.haki=structuredClone(ONLINE_GAME.data.online.haki?.runtime||MareHaki.start());session.hakiVisualReceived=world.time;
    syncOnlineFruit(b);
    autoPlay=b.duelInstanceId?false:b.auto;session.cooldowns=b.cooldowns.slice();session.guard=b.guard;session.blessing=b.blessing;session.respawn=b.respawn;
    const epoch=Date.parse(ONLINE_GAME.data.online.world?.serverNow)||b.fruit?.time||Date.now();
    const presentationEvents=MareOnlineGameUI.battlePresentationEvents(b,epoch);
    session.onlineBattleEvents={snapshot:b,events:presentationEvents};
    if(onlineBattleSeq===null||onlineBattleSeq>b.seq){
      const active=presentationEvents.findLast(e=>(e.type==='attack'||e.type==='skill')&&Number.isFinite(e.startedAt)&&
        MareOnlineGameUI.attackVisualTiming(e,epoch,.5));
      if(active)presentOnlineSwing(active,world.mobs.find(m=>m.id===active.id),epoch,
        active.type==='skill'?classes[game.classId].skills[active.index]:null);
      session.onlineImpacts=null;
      session.freeClassAreaCasts=null;
      onlineBattleSeq=b.seq;
    }
    const events=presentationEvents.filter(e=>e.seq>onlineBattleSeq);
    const selectedSwing=events.findLast(e=>e.type==='attack'||e.type==='skill');
    for(const e of events){
      const m=world.mobs.find(m=>m.id===e.id);
      if(e===selectedSwing&&e.type==='attack'&&m)presentReceivedSwing(e,m,epoch,events);
      if(e.type==='fruit')presentOnlineFruitEffect(e);
      if(e.type==='potion'&&e.amount>0)spawnVisual(world.hero.x,world.hero.y-56,'+'+Math.round(e.amount)+(e.kind==='mana'?' ENERGIA':''),e.kind==='mana'?'#8ccfef':'#79e8a1',11);
      if(e.type==='kill'&&b.dungeon)toast('Vitória! Aproxime-se do baú para receber.','good');
      if(e.type==='kill'&&b.prison)toast('Andar Concluído · '+b.prison.floor,'good');
      if(e.type==='dodge'){session.haki.eyeFX=.35;session.haki.dodgeFX=.35;spawnVisual(world.hero.x,world.hero.y-46,'ESQUIVA','#b8a8ef',13);}
      if(['damage','miss','projectile'].includes(e.type)&&m||isFreeClassAreaEffect(e)){
        if(!session.onlineImpacts?.schedule(e,world.time))presentOnlineImpact(e,m);
      }
      if(e.type==='talent'){world.fx.push({x:m?.x??world.hero.x,y:m?.y??world.hero.y,ring:1,life:.5,max:.5,color:'#e5c47f'});}
      if(e.type==='hurt'){if(MareVisualCompletoRenderer.equipped(game))MareSpriteCombatV2.hurt(world.hero,e.amount,world.time,{protected:game.hp<=0});spawnVisual(world.hero.x,world.hero.y-70,'-'+Math.round(e.amount),'#ff9b94',15);world.hero.hit=.2;}
      if(e.type==='skill'){
        const skill=classes[game.classId].skills[e.index];
        session.classSkillVisual={kind:classSkillEffect(skill),id:e.id,until:world.time+2};
        if(e===selectedSwing)presentReceivedSwing(e,m,epoch,events,skill);
        const ironBreath=!!classSkillEffect(skill);
        if(!ironBreath)world.fx.push({x:world.hero.x,y:world.hero.y,ring:1,life:.5,max:.5,color:classes[game.classId].color});
        if(['heal','guard','blessing'].includes(skill.type))emitCombatVfx(classSkillEffect(skill)||'heal',world.hero);
      }
    }
    onlineBattleSeq=b.seq;
    if(currentPanel==='hunt')renderPanel();
  }
  function presentReceivedSwing(event,target,epoch,events,skill=null){
    // Recover only the latest recent swing when its impact arrived in the
    // same snapshot. Keep the original cadence in the authoritative simulation.
    const correlated=events.some(e=>e.attackSeq===event.seq);
    const recent=Number.isFinite(event.startedAt)&&epoch-event.startedAt<=1400;
    const ratio=event.impactRatio??.5;
    const visualEpoch=correlated&&recent&&event.duration>0
      ?Math.min(epoch,event.startedAt+event.duration*1000*Math.max(0,ratio-.16))
      :epoch;
    if(!presentOnlineSwing(event,target,visualEpoch,skill))return;
    (session.onlineImpacts??=MareOnlineGameUI.createImpactTimeline()).remember(event.seq,visualEpoch,world.time);
  }
  function isFreeClassAreaEffect(event){
    return event.type==='skillEffect'&&event.source==='class'&&event.skillIndex===1&&classes[game.classId].skills[1]?.type==='area'&&
      Number.isInteger(event.attackSeq)&&Number.isFinite(event.x)&&Number.isFinite(event.y);
  }
  function presentOnlineImpact(event,target){
    if(event.type==='skillEffect'){
      if(!isFreeClassAreaEffect(event))return;
      const casts=session.freeClassAreaCasts??=new Set();if(casts.has(event.attackSeq))return;
      casts.add(event.attackSeq);if(casts.size>32)casts.delete(casts.values().next().value);
      emitCombatVfx(classSkillEffect(classes[game.classId].skills[1]),{...world.hero,x:event.x,y:event.y},{source:'class'});return;
    }
    if(event.type==='projectile'){
      const kind=MareOnlineGameUI.onlineKind(event,game.classId);
      if(!MareCombatVfx.data.flightEnds[kind])return;
      const projectile=launchCombatProjectile(kind,
        {x:event.x,y:event.y-27},target,()=>{});
      Object.assign(projectile,{serverImpact:true,attackSeq:event.attackSeq,launchSeq:event.seq,source:event.source,skillIndex:event.skillIndex??event.index});
      return;
    }
    const projectile=session.combatProjectiles?.find(p=>p.serverImpact&&!p.onlineOutcome&&
      p.targetId===target.id&&p.phase!=='done'&&MareOnlineGameUI.sameOnlineStrike(p,event));
    if(event.type==='miss'){
      if(projectile&&['flight','waiting'].includes(projectile.phase)){
        projectile.onlineOutcome='miss';projectile.outcomeEvent=event;return;
      }
      showOnlineDamage(event,target);return;
    }
    if(projectile&&['flight','waiting'].includes(projectile.phase)){
      projectile.onlineOutcome='damage';projectile.outcomeEvent=event;return;
    }
    showOnlineDamage(event,target);
    if(event.source==='class'&&session.freeClassAreaCasts?.has(event.attackSeq))return;
    if(event.source==='basic'&&!game.zoanTransformed){
      const kind=MareCombatVfx.classify({source:'class',classId:game.classId});
      if(!MareCombatVfx.data.flightEnds[kind])emitCombatVfx(kind,target,{source:'class'});
    }else if(event.source==='class'||(!event.fruitId&&game.classId==='brawler'&&!game.equipment.akuma_no_mi)){
      const skill=Number.isInteger(event.skillIndex)?classes[game.classId].skills[event.skillIndex]:null;
      const legacy=session.classSkillVisual;
      const kind=skill?classSkillEffect(skill):legacy?.id===target.id&&legacy.until>world.time?legacy.kind:null;
      if(kind&&MareCombatVfx.data.effects[kind]&&!MareCombatVfx.data.effects[kind].flightOnly){
        emitCombatVfx(kind,['dancaAdagas','protocoloProvocacao'].includes(kind)?world.hero:target,{source:'class'});
      }else if(game.classId==='brawler'&&!game.zoanTransformed)emitCombatVfx('punch',target,{source:'class'});
    }
  }
  function showOnlineDamage(event,target){
    if(event.type==='miss'){
      spawnVisual(target.x,target.y-62,'ESQUIVA','#b8a8ef',13);return;
    }
    const critical=event.critical===true;
    spawnVisual(target.x,target.y-70,'-'+fmt(event.amount),critical?'#ffcd73':'#e7cb87',critical?21:15);
    target.hit=.2;
  }
  function presentOnlineFruitEffect(e){
    if(e.kind==='jiki-impact')session.jikiFx.push({kind:e.projectile==='mass'?'blast':'rocket',x:e.x,y:e.y-24,angle:e.angle,started:world.time});
    if(e.kind==='bomu-impact')session.expansionFx.push({kind:e.key==='1'?'breath':'bomb',x:e.x,y:e.y-24,started:world.time});
    if(e.kind==='horu-heal'){
      const started=Date.now(),duration=MareRankC.effects.heal.duration/MareRankC.rules.horu.healPlaybackRate;
      session.horuHealFx=(session.horuHealFx||[]).filter(f=>started-f.started<duration);
      session.horuHealFx.push({started});
    }
    if(e.fruitId==='akuma_supa_supa'&&e.key==='1'){
      const duration=MareSupaArt.animations.slash.duration/1000;
      world.fx.push({x:e.x,y:e.y-32,supaVfx:'slash',startedAt:Date.now(),life:duration,max:duration});
    }
    if(e.fruitId==='akuma_beta_beta'&&e.key==='1')session.rankBBursts.push({x:e.x,y:e.y,started:world.time});
    if(['akuma_uma_uma','akuma_inu_dachshund','akuma_tori_albatroz'].includes(e.fruitId)){
      const duration=e.fruitId==='akuma_tori_albatroz'?5:.75;
      world.fx.push({x:e.x,y:e.y,zoanVfx:e.fruitId,followHero:true,life:duration,max:duration});
    }
  }
  function presentOnlineSwing(event,target,epoch,skill=null){
    const self=skill&&['heal','guard','blessing'].includes(skill.type);
    if(!target&&!skill)return;
    const timing=MareOnlineGameUI.attackVisualTiming(event,epoch,MareCombatAnimation.attackDuration(getDerived().speed));
    if(!timing)return;
    let visualClock=null;
    if(target&&!self){
      faceCombatTarget(target);
      const direction=['front','back','left','right'].includes(event.direction)?event.direction:world.hero.direction;
      world.hero.direction=direction;
      if(direction==='left'||direction==='right')world.hero.facing=direction==='left'?-1:1;
      const zoan=game.zoanTransformed&&equippedZoan();
      const clip=zoan?MareZoanArt.attackTiming(zoan.id,direction):{frames:4,fps:8,impact_frame:2,loop:false};
      const clock=MareCombatAnimation.create({attack:clip});
      if(clock.play('attack',{direction,attackDuration:timing.duration,hitFrameRatio:event.impactRatio})){
        clock.step(timing.elapsed,{inCombat:true,direction});
        session.basicAttack={clock,identity:basicAttackIdentity(),area:game.area,onlineAt:performance.now(),onlineElapsed:timing.elapsed};
        visualClock=session.basicAttack;syncBasicAttackVisual();
      }
    }
    if(skill){
      presentClassSkill(event.index,skill,visualClock,timing.duration);
      if(session.classSkillPose)session.classSkillPose.started-=timing.elapsed;
    }else session.classSkillPose=null;
    return true;
  }
  function presentOnlineFruitPose(){
    const cast=session.onlineFruitPose;
    if(!cast||cast.played||world.time>=cast.deadline||game.hp<=0||
       cast.fruitId!==MareAkuma.itemData(game.equipment.akuma_no_mi,itemDefs)?.id)return;
    if(cast.weaponless){
      const options={action:'attack-unarmed',direction:cast.direction,weaponless:true,freeHandPower:true,prioritize:true};
      if(!combatArtReady(options))return;
      session.fruitAction={online:true,area:cast.area,fruit:cast.fruitId,direction:cast.direction,
        started:world.time,until:world.time+cast.duration,elapsed:0};
    }else{
      const key=MareSpriteCombatV2.fruits[cast.fruitId],action=cast.action||(key==='uma'?'special':'attack');
      if(!game.zoanTransformed||MareSpriteCombatV2.status(key,action,cast.direction)!=='ready')return;
      session.onlineZoanSkill={action,started:world.time,duration:cast.duration,direction:cast.direction};
    }
    cast.played=true;
  }
  function tickOnlineBattle(dt){
    presentOnlineFruitPose();
    stepBasicAttack(dt);
    const impacts=session.onlineImpacts?.take(world.time)||[];
    for(const event of impacts){
      const target=world.mobs.find(m=>m.id===event.id);
      if(target||isFreeClassAreaEffect(event))presentOnlineImpact(event,target);
    }
    if(impacts.length)updateTargetHealth(world.target);
    stepCombatVfx(dt);
    const peers=sharedLobbyPlayers(),visualNow=lastTime||performance.now();
    const impactActors=peers.some(p=>p.impacts?.some(e=>e.type==='projectile'))?
      new Map([...world.mobs,...peers,{...world.hero,id:ONLINE_GAME.data.character.id,classId:game.classId}].map(a=>[a.id,a])):null;
    for(const peer of peers)for(const impact of peer.attackTimeline?.takeImpacts(visualNow,
      MareOnlineGameUI.createOnlineImpactClock(peer.impacts,impactActors,{sourceId:peer.id}))||[]){
      const target=world.mobs.find(m=>m.id===impact.id);
      if(!target)continue;
      if(impact.type==='miss')spawnVisual(target.x,target.y-62,'ESQUIVA','#b8a8ef',13);
      else if(impact.amount>0){
        target.hit=.2;
        spawnVisual(target.x,target.y-70,'-'+fmt(impact.amount),impact.critical?'#ffcd73':'#e7cb87',impact.critical?21:15);
      }
    }
    const valleyPeers=isOnlinePvpCombat()?new Map(peers.map(p=>[p.id,p])):null;
    for(const m of world.mobs){if(['god-valley','duel'].includes(m.source)){const peer=valleyPeers?.get(m.id);if(peer)Object.assign(m,{x:peer.x,y:peer.y});continue;}const pose=m.onlinePresentation.sample(performance.now());MareOnlineGameUI.stepMonsterVisual(m,pose,dt,lastTime);}
  }
  let onlineProjectionSnapshot=null;
  function currentInventoryStamp(){
    const repairCondition=currentPanel==='forge'&&forgeUI.tab==='repair'?Object.values(game.equipment).map(item=>item&&Math.floor(MareForge.durabilityOf(item)/100)):null;
    const access=[ONLINE_GAME.controlled,ONLINE_GAME.available];
    if(currentPanel==='character'&&characterTab==='status')
      return JSON.stringify(access)+MareInventoryControls.signature(game,'status');
    if(currentPanel==='contracts')return JSON.stringify([access,ONLINE_GAME.data.online.contracts,game.level]);
    if(currentPanel==='character'&&characterTab==='achievements')return JSON.stringify([access,game.onlineAchievements]);
    const focused=currentPanel==='inventory'||currentPanel==='forge';
    if(focused&&(inventoryProjection!==ONLINE_GAME.data||inventoryViewPanel!==currentPanel)){
      inventoryProjection=ONLINE_GAME.data;
      inventoryViewPanel=currentPanel;
      inventoryViewKey=globalThis.MareInventoryControls?.signature(game,currentPanel);
    }
    const revision=focused&&inventoryViewKey!=null?inventoryViewKey:ONLINE_GAME.data.online.state.version;
    if(currentPanel==='inventory')return JSON.stringify([currentPanel,ONLINE_GAME.controlled,ONLINE_GAME.available])+revision;
    return JSON.stringify([currentPanel,repairCondition,focused?false:ONLINE_GAME.busy,focused?false:!!ONLINE_GAME.pending,ONLINE_GAME.controlled,ONLINE_GAME.available])+revision;
  }
  function syncOnlineGame(){
    syncOnlinePvpSelection();
    void flushOnlinePvpMovement();
    if(!game||!session||!ONLINE_GAME.data)return;
    const c=ONLINE_GAME.data.online.combat;
    if(onlineProjectionSnapshot!==ONLINE_GAME.data){
      const previousHp=game.hp,previousAppearance=MareCharacterAppearance.read(game),previousFruit=MareAkuma.itemData(game.equipment.akuma_no_mi,itemDefs)?.id;
      game=MareOnlineGameUI.project(game,ONLINE_GAME.data,onlineProjectionSnapshot);applyOnlineEquipment();notifyCompletedMissions();
      if(JSON.stringify(previousAppearance)!==JSON.stringify(MareCharacterAppearance.read(game)))beginAppearanceWarm();
      syncOnlineWorld();
      MareHudTelemetry.syncRewards(session,ONLINE_GAME.data);
      if(previousFruit!==MareAkuma.itemData(game.equipment.akuma_no_mi,itemDefs)?.id)syncFruitVfx();
      if(ONLINE_GAME.data.online.battle){syncOnlineBattle();}
      else if(scene==='hunt'&&c.encounterId&&['active','won'].includes(c.status)&&(!ONLINE_GAME.data.online.world||c.worldMapId===ONLINE_GAME.data.online.world.mapId)){
        let enemy=world.mobs[0];
        if(onlineEncounterId!==c.encounterId||!enemy){
          const point=c.enemyPosition||navigator().nearest({x:world.hero.x+110,y:world.hero.y})||{x:world.hero.x,y:world.hero.y+60};
          enemy={...monsterTypes.cesar,id:c.encounterId,type:'cesar',name:c.enemyName,area:'beach',source:'online',level:1,x:point.x,y:point.y,anchorX:point.x,anchorY:point.y,maxHP:c.enemyMaxHp,hp:c.enemyHp,attack:0,defense:0,speed:0,attackSec:MareCharacters.monsterAttackInterval,bob:0,alive:c.enemyHp>0,hit:0,attackAnim:0,moving:0,emberFacing:'south',emberElapsed:0,telegraph:null};
          world.mobs=[enemy];onlineEncounterId=c.encounterId;
        }else if(enemy.hp!==c.enemyHp){spawnVisual(enemy.x,enemy.y-70,'-'+(enemy.hp-c.enemyHp),'#e7cb87',15);world.hero.attackAnim=.25;}
        enemy.hp=c.enemyHp;enemy.alive=c.enemyHp>0;world.target=enemy.alive?enemy:null;
        if(game.hp<previousHp)spawnVisual(world.hero.x,world.hero.y-70,'-'+(previousHp-game.hp),'#ff9b94',15);
        if(c.status!=='active')autoPlay=false;
      }else{world.mobs=[];world.target=null;onlineEncounterId=null;}
      if(currentPanel==='inventory')refreshCoveredHUD();else updateUI();
      onlineProjectionSnapshot=ONLINE_GAME.data;
    }
    if(currentPanel==='kairoseki')renderKairosekiStore();
    if(ONLINE_GAME.available&&!document.hidden&&currentPanel==='character'&&characterTab==='hierarchy'&&hierarchyView?.status==='ready'&&hierarchyView.scope!=='crews'&&performance.now()>=hierarchyRankingNextAt)void loadHierarchyRanking(true);
    if(currentPanel==='map'&&(voyageTravelAvailable!==voyageTravelReady()||voyageLevel!==game.level))renderPanel();
    if(ONLINE_GAME.data.online.originalInventory&&['inventory','utilities','warehouse','forge','shop','character','contracts','prison','dungeons','akuma-reveal','haki','compendium'].includes(currentPanel)){
      const inventoryStamp=currentInventoryStamp();
      // A panel opened during an in-flight command may have rendered
      // disabled controls. Refresh it once on release, never on each busy tick.
      if(onlineInventoryStamp!==inventoryStamp||onlinePanelWaiting&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending){onlineInventoryStamp=inventoryStamp;renderPanel();}
      else if(currentPanel==='inventory')syncInventoryActions();
    }else{
      onlineInventoryStamp=inventoryProjection=inventoryViewPanel=inventoryViewKey=null;
    }
    const balance=BigInt(ONLINE_GAME.data.online.state.gold).toLocaleString('pt-BR');
    if($('goldAmount').textContent!==balance)$('goldAmount').textContent=balance;
    const combatLabel=!ONLINE_GAME.available?'CONEXÃO INTERROMPIDA':!ONLINE_GAME.controlled?'SEM CONTROLE NESTA ABA':scene==='lobby'?'PORTO SEGURO':isDuelCombat()?'DUELO · COMBATE MANUAL':scene==='battlefield'?(session.respawn>0?'RENASCENDO · GOD VALLEY':autoPlay?'GUERRA DE FACÇÕES':'GUERRA · COMBATE PAUSADO'):ONLINE_GAME.data.online.battle?(session.respawn>0?'RENASCENDO':autoPlay?'CAÇADA ONLINE':'CAÇADA PAUSADA'):c.status==='won'?'VITÓRIA':c.status==='lost'?'DERROTA':c.status==='claimed'?'PRÊMIO RECEBIDO':c.status==='active'?'COMBATE ONLINE':'EXPLORANDO';
    if($('combatState').textContent!==combatLabel)$('combatState').textContent=combatLabel;
    $('saveDot').title='Progresso confirmado pelo servidor';
  }
  function tickOnline(dt){
    if(!game||!session||document.hidden||!ONLINE_GAME.available||!ONLINE_GAME.data)return;
    world.time+=dt;session.elapsed+=dt;world.hero.walking=Math.max(0,world.hero.walking-dt);world.hero.attackAnim=Math.max(0,world.hero.attackAnim-dt);
    if(ONLINE_GAME.data.online.world)tickOnlineWorld();else if(ONLINE_GAME.controlled)moveManually(dt);else{keys.clear();travelPath=[];}
    classCombatController()?.step(dt,{moving:world.hero.walking>0,inCombat:scene==='hunt'||isOnlinePvpCombat(),direction:world.hero.direction});
    world.fx=world.fx.filter(f=>(f.life-=dt)>0);for(const f of world.fx)if(Number.isFinite(f.dy))f.y+=f.dy*dt;
    const c=ONLINE_GAME.data.online.combat;
    if(ONLINE_GAME.data.online.battle){tickOnlineBattle(dt);return;}
    if(scene==='hunt'&&autoPlay&&c.status==='active'&&c.attackReady&&ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending&&!onlineAttackWorking){
      if(c.enemyPosition&&(Math.hypot(world.hero.x-c.enemyPosition.x,world.hero.y-c.enemyPosition.y)>getDerived().range||!combatLine(world.hero,c.enemyPosition))){if(!onlineMoveWorking&&!ONLINE_GAME.data.online.world?.path.length)void onlineWorldCommand('world.move',c.enemyPosition);return;}
      onlineAttackWorking=true;void ONLINE_GAME.command('combat.attack',{}).catch(error=>{autoPlay=false;onlineUI?.error(error);}).finally(()=>{onlineAttackWorking=false;});
    }
  }
  function tick(dt){
    if(!game||!session)return;
    const actor=world.hero,from={x:actor.x,y:actor.y},identity=scene+':'+game.area+':'+basicAttackIdentity();
    try{tickSimulation(dt);}finally{
      if(world.hero===actor){
        const context=scene+':'+game.area+':'+basicAttackIdentity(),active=identity===context&&!game.zoanTransformed&&actor.walking>0&&!classCombatController()?.locked()&&!basicAttackPose();
        const gait=lobby96.stepWalk(actor,world.time,active,{from,dt,context});
        if(!ONLINE_GAME)globalThis.MareAudio?.walkOrange(scene==='hunt'?mapKey():null,from,actor,gait);
      }
    }
  }
  function tickSimulation(dt){if(ONLINE_GAME){tickOnline(dt);return;}if(!game||!session)return;if(dungeonRun?.unsaved||impelRun?.pending||impelRun?.preparationPending)return;if(impelRun?.transitionAt!=null&&world.time>=impelRun.transitionAt){impelRun.transitionAt=null;impelRun.advance();if(impelRun.phase==='complete'){toast('Impel Down concluído!','good');returnLobby();return;}if(startImpelFloor()===false)return;}world.time+=dt;syncZoanTransition();session.elapsed+=dt;
    if(MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id===MareRankS.rules.phoenix.id){session.phoenixRegen=(session.phoenixRegen||0)+dt;while(session.phoenixRegen>=10){session.phoenixRegen-=10;const d=getDerived();game.hp=Math.min(d.maxHP,game.hp+d.maxHP*.1);game.energy=Math.min(d.maxEnergy,game.energy+d.maxEnergy*.1);}}else session.phoenixRegen=0;game.totalPlay+=dt;session.cooldowns=session.cooldowns.map(v=>Math.max(0,v-dt));session.fruitCooldown=Math.max(0,session.fruitCooldown-dt);session.fruitInvulnerable=Math.max(0,session.fruitInvulnerable-dt);session.fruitBurst=Math.max(0,session.fruitBurst-dt);if(session.fruitBurst<=0&&world.hero.visible===false){world.hero.visible=true;session.beriSpheres=null;}world.corpses=world.corpses.filter(c=>c.expires>world.time);world.food=world.food.filter(f=>f.expires>world.time);session.guard=Math.max(0,session.guard-dt);session.blessing=Math.max(0,session.blessing-dt);session.lastHit=Math.max(0,session.lastHit-dt);session.bossNotice=Math.max(0,session.bossNotice-dt);if(session.bossNotice<=0)$('bossBanner').classList.add('hidden');world.hero.attackAnim=Math.max(0,world.hero.attackAnim-dt);world.hero.walking=Math.max(0,world.hero.walking-dt);
    if(session.zoanDash){const dash=session.zoanDash,step=Math.min(dash.remaining,800*dt),beforeX=world.hero.x,beforeY=world.hero.y;navigator().move(world.hero,dash.dx*step,dash.dy*step);const moved=Math.hypot(world.hero.x-beforeX,world.hero.y-beforeY);dash.remaining-=step;world.hero.walking=.2;for(const mob of livingMobs())if(!dash.hit&&(dash.hitId==null||String(dash.hitId)===String(mob.id))&&Math.hypot(mob.x-world.hero.x,mob.y-world.hero.y)<45){dash.hit=true;session.zoanVisualHitAt=world.time;outputDamage(mob,MareCharacters.damage(getFruitDerived(),enemyArmor(mob),{type:'physical',multiplier:.55}),false,{},dash.wear);navigator().move(mob,dash.dx*45,dash.dy*45);world.fx.push({x:mob.x,y:mob.y,ring:1,life:.3,max:.3,color:'#e7a65a'});}if(dash.remaining<=0||moved<.1)session.zoanDash=null;}
    stepRankA();stepJiki(dt);stepHoya(dt);stepRankB();stepExpansion(dt);stepRankC(dt);stepBasicAttack(dt);stepNekoAction(dt);stepUshiAction();stepDoruProjectiles(dt);stepWolfAction(dt);stepWolfBleeds();stepRyuAction();stepCombatVfx(dt);
    MareHaki.tick(game,session.haki,dt,{alive:game.hp>0&&session.respawn<=0,inHunt:scene==='hunt'});
    // Visual timers are deliberately kept out of the hashed combat rules.
    const hakiVisual=session.haki;hakiVisual.dodgeFX=hakiVisual.eyeFX>0?Math.max(0,(hakiVisual.dodgeFX||0)-dt):0;
    if(!hakiVisual.kingFX)hakiVisual.kingOrigin=null;
    if(DEV_ACTIVE){if(game.devOptions?.infiniteWill&&game.has_haki_unlocked)game.haki.current=100;if(game.devOptions?.noCooldown){session.cooldowns=[0,0,0];game.talentCooldowns={};game.haki.kingReadyAt=0;}}
    for(const m of world.mobs)m.hakiDebuff=Math.max(0,(m.hakiDebuff||0)-dt);
    stepFruitPunch(dt);
    const combat=classCombatController();
    retimeAttack(combat,getDerived().speed);
    combat?.step(dt,{moving:world.hero.walking>0,inCombat:scene==='hunt'||isOnlinePvpCombat(),direction:world.hero.direction});
    world.fx=world.fx.filter(f=>(f.life-=dt)>0);for(let f of world.fx)if(Number.isFinite(f.dy))f.y+=f.dy*dt;world.projectiles=world.projectiles.filter(p=>(p.progress+=(p.born===world.time)?0:dt*3.7)<1);
    if(world.hero.talentControl)world.hero.talentControl.remaining=Math.max(0,world.hero.talentControl.remaining-dt);
    for(const action of MareTalentCombat.tick(session.talents,dt,scene==='hunt'?livingMobs():[])){if(scene==='hunt'&&session.respawn<=0&&action.target.alive)outputDamage(action.target,action.amount,false,{exclusive:true});}
    if(session.respawn<=0)applyUltimateActions(MareUltimates.tick(game,session.talents.ultimate,dt,{hero:world.hero,stats:getDerived(),inCombat:scene==='hunt'&&(session.talents.combatRemaining>0||!!world.target?.alive),inHunt:scene==='hunt',enemies:scene==='hunt'?livingMobs():[],clear:(a,b)=>combatLine(a,b),move:(m,dx,dy)=>navigator().move(m,dx,dy)}));
    if(MareUltimates.selected(game)==='armamentSkin'&&session.talents.ultimate.vigor>0&&world.hero.talentControl)world.hero.talentControl.remaining=0;
    const stats=getDerived();game.energy=Math.min(stats.maxEnergy,game.energy+dt*stats.energyRegen);
    if(scene==='battlefield'){moveManually(dt);return;}
    if(scene==='lobby'){
      game.hp=Math.min(stats.maxHP,game.hp+dt*(stats.healthRegen+1.9));
      autoUsePotion(stats);
      moveManually(dt);
      return;
    }
    if(session.respawn>0){session.respawn-=dt;if(session.respawn<=0){session.respawn=0;combat?.reset('front');world.hero.direction='front';game.hp=stats.maxHP;game.energy=stats.maxEnergy;Object.assign(world.hero,activeMap().spawn);travelPath=[];lobbyDestination=null;pursuit=new WeakMap();camera.update(world.hero,activeMap(),0,true);if(dungeonRun)enterBossDungeon(dungeonRun.id,true);else if(impelRun)startImpelFloor();toast(impelRun?'Tente novamente este andar.':'Você retornou ao cais da ilha.','good');}return;}
    for(const food of [...world.food])if(!food.pending&&world.time>=(food.readyAt||0)&&Math.hypot(food.x-world.hero.x,food.y-world.hero.y)<25){food.pending=true;const collect=async()=>{try{if(akumaBackend)await akumaRequest('pickup',{food_id:String(food.id),instance:game.area,x:world.hero.x,y:world.hero.y});restoreHero(stats.maxHP*.15,{ignoreEfficiency:true});world.food=world.food.filter(f=>f!==food);spawnVisual(food.x,food.y-45,'COMIDA','#ffd700',12);}catch(error){food.pending=false;}};void collect();}
    restoreHero(dt*(stats.healthRegen-(stats.vitalityHealthRegen||0)+(session.blessing>0?stats.regenBuff:0)),{quiet:true});restoreHero(dt*(stats.vitalityHealthRegen||0),{quiet:true,ignoreEfficiency:true});autoUsePotion(stats);
    moveManually(dt);
    if(scene!=='hunt')return; // The quay interaction may have returned to the lobby this tick.
    for(let mob of world.mobs){
      if(!mob.alive)continue;
      const enemyTarget=combatFocus();
      mob.emberElapsed=(mob.emberElapsed||0)+dt;mob.hit=Math.max(0,mob.hit-dt);mob.attackAnim=Math.max(0,(mob.attackAnim||0)-dt);
      const beforeX=mob.x,beforeY=mob.y;
      const behavior=MareMonsterBehavior.intent(mob,enemyTarget,game.hp>0&&session.respawn<=0,!!impelRun||!!dungeonRun);
      if(behavior!=='fight'){
        mob.moving=0;
        if(mob.dungeonAttack)MareBossDungeonCombat.cancel(mob);
        const immobilized=mob.talentControl?.remaining>0||mob.empRemaining>0||mob.bisonStunUntil>world.time||MareRyu.stunned(mob,world.time)||MareRankB.stunned(mob,world.time)||MareRankA.stunned(mob,world.time)||MareRankA.dragged(mob,world.time)||MareDoru.isRooted(mob,world.time)||MareRankB.rooted(mob,world.time);
        if(!immobilized)MareMonsterBehavior.stepPatrol(mob,navigator(),mob.speed,dt);
        continue;
      }
      if(mob.telegraph){const resolved=MareHunt.stepWarning(mob,dt,enemyTarget,{blocked:mob.empRemaining>0||mob.talentControl?.remaining>0||MareRyu.stunned(mob,world.time)||MareRankB.stunned(mob,world.time)||MareRankA.stunned(mob,world.time)||MareRankA.dragged(mob,world.time)||(enemyTarget===world.hero&&session.talents.ultimate.hidden),clear:combatLine(mob,enemyTarget)});if(resolved){if(resolved.hit&&!(resolved.warning?.groundTrap&&game.zoanTransformed&&equippedZoan()?.id==='akuma_tori_albatroz'&&Date.now()<(game.zoanAltitudeUntil||0)))receiveEnemyAttack(enemyTarget,mob.attack*resolved.multiplier,mob,mob.type!=='spirit',false,false,resolved.warning?.damageType,false);else spawnVisual(enemyTarget.x,enemyTarget.y-55,'FORA DE ALCANCE','#b8e1ca',10);mob.attackClock=(mob.attackSec||MareCharacters.monsterAttackInterval)+Math.max(-dt,mob.attackClock);}continue;}
      if(mob.bisonStunUntil&&world.time>=mob.bisonStunUntil){mob.isStunned=MareRankB.stunned(mob,world.time)||MareRankA.stunned(mob,world.time)||mob.talentControl?.remaining>0;delete mob.bisonStunUntil;}
      if(mob.talentControl?.remaining>0||MareRyu.stunned(mob,world.time)||MareRankB.stunned(mob,world.time)||MareRankA.stunned(mob,world.time)||(enemyTarget===world.hero&&session.talents.ultimate.hidden)){mob.telegraph=null;if(mob.dungeonAttack)MareBossDungeonCombat.cancel(mob);continue;}
      mob.slow=Math.max(0,(mob.slow||0)-dt);if(mob.zoanSlow)mob.zoanSlow.remaining=Math.max(0,mob.zoanSlow.remaining-dt);if(mob.zoanDefense)mob.zoanDefense.remaining=Math.max(0,mob.zoanDefense.remaining-dt);mob.attackClock-=dt*(mob.rankSIceHeavyAttackUntil>world.time?.5:mob.rankSIceAttackUntil>world.time?.6:1);mob.bob+=dt*2;
      if(mob.taunt)mob.taunt.remaining=Math.max(0,mob.taunt.remaining-dt);
      const reach=mob.reach||monsterTypes[mob.type].reach,md=distance(mob,enemyTarget);
      if(mob.source==='boss-dungeon'){
        const blocked=mob.empRemaining>0||MareRankA.attackBlocked(mob,world.time)||MareRankA.dragged(mob,world.time);
        if(mob.dungeonAttack){MareBossDungeonCombat.step(mob,dt,{blocked,valid:t=>t===enemyTarget&&game.hp>0&&session.respawn<=0&&distance(mob,t)<=reach+10&&combatLine(mob,t),hit:t=>receiveEnemyAttack(t,mob.attack,mob,true)});if(mob.dungeonAttack)continue;}
        if(mob.attackClock<=0&&!blocked&&md<=reach+10&&combatLine(mob,enemyTarget)){
          mob.emberFacing=Math.abs(enemyTarget.x-mob.x)>Math.abs(enemyTarget.y-mob.y)?(enemyTarget.x<mob.x?'west':'east'):(enemyTarget.y<mob.y?'north':'south');
          const clip=MareSpriteCombatV2.resolve(mob.type,'attack',mob.emberFacing)?.clip;
          if(MareBossDungeonCombat.begin(mob,enemyTarget,clip)){showEnemyShot(mob,enemyTarget);mob.attackCount++;mob.attackClock=mob.attackSec+Math.max(-dt,mob.attackClock);continue;}
        }
      }
       if(mob.source!=='boss-dungeon'&&mob.attackClock<=0){if(!MareRankA.attackBlocked(mob,world.time)&&md<=reach+10&&combatLine(mob,enemyTarget)&&!(enemyTarget===world.hero&&session.talents.ultimate.hidden)&&!(mob.empRemaining>0)){mob.emberFacing=Math.abs(enemyTarget.x-mob.x)>Math.abs(enemyTarget.y-mob.y)?(enemyTarget.x<mob.x?'west':'east'):(enemyTarget.y<mob.y?'north':'south');mob.attackAnim=(['bananawani',...MareEniesLobby.specs.map(s=>s.type),...MareLateArchipelago.specs.map(s=>s.type),...MareSkypiea.specs.map(s=>s.type),'cocox','sham','buchi','pearl','gin','kuroobi','chew','cesar','mr3','cabaji','marinheiro','helmeppo',...MareAlubarna.specs.map(s=>s.type)].includes(mob.type)||mob.type==='boss'&&mob.area==='beach')?MareCharacters.monsterAttackVisualDuration(mob.type):0;const warning=MareHunt.beginWarning(mob,enemyTarget);mob.attackCount=(mob.attackCount||0)+1;showEnemyShot(mob,enemyTarget,warning);if(warning){mob.telegraph=warning;spawnVisual(mob.x,mob.y-95,warning.name,'#ffcb82',12);}else receiveEnemyAttack(enemyTarget,mob.attack,mob,mob.type!=='spirit');mob.attackClock=mob.attackSec||monsterTypes[mob.type].attackSec;}else mob.attackClock=.3;}
      if(mob.telegraph)continue;
      if(MareDoru.isRooted(mob,world.time)||MareRankB.rooted(mob,world.time)){mob.moving=0;continue;}
      if(md>reach*.75||!combatLine(mob,enemyTarget))navigateEntity(mob,enemyTarget,mob.speed*MareRankA.slowFactor(mob,world.time)*Math.min(mob.slow>0?.55:1,mob.talentSlow?.remaining>0?1-mob.talentSlow.percent:1,mob.zoanSlow?.remaining>0?1-mob.zoanSlow.percent:1)*.65,dt,combatLine(mob,enemyTarget)?reach*.75:0);
      mob.moving=Math.hypot(mob.x-beforeX,mob.y-beforeY)>0.2?.2:Math.max(0,(mob.moving||0)-dt);
      const dx=mob.x-beforeX,dy=mob.y-beforeY;if(Math.hypot(dx,dy)>.01)mob.emberFacing=Math.abs(dx)>Math.abs(dy)?(dx<0?'west':'east'):(dy<0?'north':'south');
    }

    // Descartar inimigos derrotados: eles não podem bloquear novos spawns.
    if(world.mobs.some(m=>!m.alive||m.hp<=0))world.mobs=world.mobs.filter(m=>m.alive&&m.hp>0);
    const activeSector=MareHunt.sectorAt(game.area,combatFocus(),huntAnchors()).id;if(!impelRun&&!dungeonRun)world.mobs=world.mobs.filter(m=>m.engaged||m.spawnId||m.type==='boss'||MareMonsterCatalog[m.type]?.boss===true||m.district===activeSector||distance(m,world.hero)<380||world.target===m||retainRankCTarget(m));
    world.spawnClock-=dt;world.bossCooldown=Math.max(0,world.bossCooldown-dt);
    if(!impelRun&&!dungeonRun&&world.spawnClock<=0){world.spawnClock=2.4;spawnMob();if(!livingMobs().some(m=>m.type==='boss')&&MareHunt.bossReady(game,game.area,combatFocus(),Date.now(),huntAnchors()))spawnMob(true);}
    if(hoyaActive()){useAutoSkills(stats);return;}
    if(actionLocked()||!autoPlay||world.hero.talentControl?.remaining>0||nekoSkillActive()||ushiSkillActive()||ryuSkillActive()||wolfSkillActive()||bisonSkillActive()){session.attackClock=0;return;}
    // A transição entre cenas não pode deixar um alvo morto ou timer antigo congelar o Auto-Hunt.
    if(!Number.isFinite(session.attackClock)||session.attackClock>3)session.attackClock=0;
    const danger=livingMobs().find(m=>m.telegraph&&MareHunt.danger(m.telegraph,world.hero));
    if(danger){const candidates=[];for(const radius of [90,170,240])for(let a=0;a<Math.PI*2;a+=Math.PI/8){const p={x:world.hero.x+Math.cos(a)*radius,y:world.hero.y+Math.sin(a)*radius};if(!livingMobs().some(m=>m.telegraph&&MareHunt.danger(m.telegraph,p,22))&&navigator().walkable(p.x,p.y)&&navigator().clear(world.hero,p))candidates.push(p);}if(candidates.length){navigateEntity(world.hero,candidates[0],stats.huntSpeed,dt,2);session.attackClock=0;return;}}
    let target=world.target?.alive&&world.target.hp>0?world.target:chooseTarget();world.target=target;
    if(useAutoSkills(stats)||actionLocked())return;
    if(!target&&stats.range>=70&&!impelRun&&!dungeonRun){
      const map=activeMap(),center=navigator().nearest({x:map.width/2,y:map.height/2});
      if(center)navigateEntity(world.hero,center,stats.huntSpeed,dt,12);
    }
    if(target){let dist=distance(world.hero,target), desired=stats.range-8;const attackLine=autoAttackLine(target);
      if(dist>desired||!attackLine){
        const speed=stats.huntSpeed;
        if(!navigateEntity(world.hero,target,speed,dt,attackLine?desired:0)){rejectedTargets.set(target.id,world.time+4);world.target=null;}
      }

      else{
        // Ranged classes keep space when the local navigation permits a retreat.
        if(['gunner','strategist','healer'].includes(game.classId)&&dist<stats.range*.45&&dist>0){
          const dx=(world.hero.x-target.x)/dist,dy=(world.hero.y-target.y)/dist;
          const retreat={...world.hero,x:world.hero.x+dx*stats.huntSpeed*dt,y:world.hero.y+dy*stats.huntSpeed*dt};
          if(autoAttackLine(target,retreat))navigator().move(world.hero,dx*stats.huntSpeed*dt,dy*stats.huntSpeed*dt);
        }
        session.attackClock-=dt;if(session.attackClock<=0&&heroAttack(target))session.attackClock=MareCombatAnimation.attackDuration(stats.speed);

      }
    }
  }
  function bar(id,value,max){$(id).style.width=(clamp(value/max,0,1)*100).toFixed(1)+'%';}

  function showHakiRequirements(){
    const rules=MareHaki.rules;
    showConfirmation('Haki bloqueado','Confira os requisitos antes de continuar.',()=>{},'ENTENDI',false,()=>({
      requirements:[
        {label:'Nível '+rules.level,detail:'Seu nível: '+game.level,met:game.level>=rules.level,icon:'assets/ui/rebrand-v4/requirement-level.webp'},
        {label:'Consumir um Livro da Vontade',met:!!game.has_haki_unlocked,icon:'assets/ui/rebrand-v4/requirement-book.webp'}
      ],
      guidance:{title:'Onde obter o livro',points:[
        'Baú de Don Krieg (nível '+rules.level+').',
        (rules.bookChance*100).toLocaleString('pt-BR')+'% de chance em chefes de mundo aberto ou diários de nível '+rules.minBossLevel+' ou superior.'
      ]}
    }),'haki-requirements-v4');
  }
  function classSkillReason(){return MareCombatPolicy.classBlocked({transformed:!!game.zoanTransformed,genie:hoyaActive(),charging:!!session.jikiCharge,controlled:world.hero.talentControl?.remaining>0});}
  function updateSkillButtons(c,derived){
    const fruit=MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs),reason=classSkillReason();
    function paint(button,icon,el,skill,src,remaining,cd,id){
      button.dataset.skillId=id;button.setAttribute('aria-label',skill.name);button.removeAttribute('title');
      if(icon.dataset.fruitIcon!==src){icon.dataset.fruitIcon=src;icon.innerHTML=src?'<img src="'+src+'" alt="" draggable="false">':'';}
      if(!src)setHudText(icon,'✦');const cooling=remaining>0;el.classList.toggle('cooling',cooling);setHudText(el,cooling?MareTooltips.cooldownLabel(remaining):'');button.classList.toggle('is-cooling',cooling);button.style.setProperty('--cooldown-angle',Math.min(360,remaining/Math.max(.1,cd)*360)+'deg');
    }
    c.skills.forEach((skill,i)=>{const button=$('classSkill'+(i+1)),cd=MareAttributeRules.classCooldown(skill,derived||getDerived(),game.factionId);paint(button,$('classSkill'+(i+1)+'Icon'),$('classCooldown'+(i+1)),skill,MareCharacterStudio.skillIcon(game.classId,i),session.cooldowns[i]||0,cd,'class:'+game.classId+':'+i);if(button.disabled!==!!reason)button.disabled=!!reason;if(button.dataset.disabledReason!==reason)button.dataset.disabledReason=reason;button.setAttribute('aria-label',skill.name+(reason?' — '+reason:''));});
    $('fruitSkillGroup').classList.toggle('hidden',!MareAkuma.activeSkills(fruit?.id).length);
    for(const i of [1,2,3]){const key=String(i),button=$('skill'+i),skill=currentFruitSkill(key);button.classList.toggle('hidden',!skill);if(!skill)continue;
      const cdKey=MareRankA.has(fruit.id)?MareRankA.cooldownKey(fruit.id,key,session.rankA,world.time):MareAkuma.cooldownKey(fruit.id,key),cd=effectiveFruitCooldown(skill,fruit.id),remaining=fruit.id===MareRankC.rules.mato.id&&key==='1'&&rankCFreeCasts()?0:Math.max(0,((game.fruitCooldowns?.[cdKey]||0)-combatClockNow())/1000);
      paint(button,$('skill'+i+'Icon'),$('cooldown'+i),skill,skill.icon_path||fruit.skill_icon_path||'',remaining,cd,'fruit:'+fruit.id+':'+key);button.disabled=fruit.id===MareHoya.rules.id&&key==='2'&&!hoyaActive();
      if(fruit.id===MareHoya.rules.id&&key==='1'&&hoyaActive())button.setAttribute('aria-label','Cancelar Gênio — recarga preservada');if(fruit.id===MareJiki.rules.id&&key==='1'&&session.jikiCharge)button.setAttribute('aria-label','Lançar sucata — sem custo adicional');
    }
  }
  function updateHakiHUD(){
    const show=game.level>=MareHaki.rules.level,unlocked=show&&game.has_haki_unlocked,row=$('miniWillpower'),widget=$('hakiQuickCast');
    row.classList.toggle('hidden',!show);widget.classList.toggle('hidden',!unlocked);document.body.classList.toggle('has-haki',unlocked);
    if(show){const max=MareHaki.rules.maxWillpower,current=game.haki.current;
      $('willpowerFill').style.width=(clamp(current/max,0,1)*100)+'%';$('willpowerText').textContent=Math.floor(current)+' / '+max;
      row.setAttribute('aria-valuenow',Math.floor(current));row.setAttribute('aria-valuemax',max);
    }
    // Displaying the reserve at level 50 does not grant the book-gated Haki skills.
    if(!unlocked)return;
    const unavailable=(scene!=='hunt'&&!isOnlinePvpCombat())||session.respawn>0||game.hp<=0||ONLINE_GAME&&(!ONLINE_GAME.controlled||ONLINE_GAME.busy||!!ONLINE_GAME.pending),cd=MareHaki.cooldown(game);
    for(const b of widget.querySelectorAll('button')){
      const id=b.dataset.hakiToggle||'conqueror',king=id==='conqueror',active=king?session.haki.kingFX>0:session.haki.active===id,empty=king?game.haki.current<50:game.haki.current<=0;
      b.disabled=!MareHakiProgression.learned(game,id)||unavailable||empty||(king&&cd>0);b.classList.toggle('is-active',active);b.classList.toggle('is-empty',empty);b.classList.toggle('is-cooling',king&&cd>0);
      if(!king)b.setAttribute('aria-pressed',String(active));
      const status=!MareHakiProgression.learned(game,id)?'Conclua o ramo de domínio':unavailable?'Disponível em expedição':king&&cd>0?'Recarga: '+Math.ceil(cd)+'s':empty?'Vontade insuficiente':active?'Ativo':'Pronto';
       b.setAttribute('aria-label',MareHaki.catalog.find(c=>c.id===id).name+' · '+(king?'K · 50 Vontade':'armament'===id?'H · 5 Vontade/s':'J · 5 Vontade/s')+' · '+status);b.removeAttribute('title');
      b.querySelector('.haki-quick-state').textContent=king&&cd>0?Math.ceil(cd)+'s':!king&&active?'ON':'';
    }
    $('hakiKing').style.setProperty('--haki-cooldown',(cd/MareHaki.rules.kingCooldown*360)+'deg');
    $('hakiQuickStatus').textContent=unavailable?'Ative em uma expedição':game.haki.current<=0?'Vontade esgotada':session.haki.active?session.haki.active==='armament'?'Armamento ativo':'Observação ativa':'Haki pronto';
  }
  function toggleHaki(id){if(duelBlocks('haki'))return false;if(ONLINE_GAME){void onlineItemCommand('haki.toggle',{branch:id});return;}
    if(!game||!session)return;if(!game.has_haki_unlocked){showHakiRequirements();return;}
    const previous={haki:{...game.haki},runtime:{...session.haki}},result=MareHaki.toggle(game,session.haki,id,{inHunt:scene==='hunt',alive:game.hp>0&&session.respawn<=0});
    if(!result.ok)toast(result.message,'danger');else try{localStorage.setItem(STORAGE_KEY,JSON.stringify(game));}catch{game.haki=previous.haki;session.haki=previous.runtime;toast('Não foi possível salvar. Ativação cancelada.','danger');}updateUI();
  }
  function castHakiKing(){if(duelBlocks('haki'))return false;if(ONLINE_GAME){void onlineItemCommand('haki.cast',{});return;}
    if(!game||!session)return;if(!game.has_haki_unlocked){showHakiRequirements();return;}
    const snapshot={haki:{...game.haki},runtime:{...session.haki},mobs:livingMobs().map(m=>[m,m.hakiDebuff,m.talentControl?{...m.talentControl}:null])};
    const result=MareHaki.cast(game,session.haki,world.hero,livingMobs(),{inHunt:scene==='hunt',alive:game.hp>0&&session.respawn<=0,clear:(a,b)=>combatLine(a,b)});
    if(!result.ok){toast(result.message,'danger');return;}
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(game));}catch{game.haki=snapshot.haki;session.haki=snapshot.runtime;for(const [m,d,c] of snapshot.mobs){m.hakiDebuff=d;m.talentControl=c;}toast('Não foi possível salvar. Haki do Rei cancelado; Vontade preservada.','danger');return;}
    session.haki.kingOrigin={x:world.hero.x,y:world.hero.y,radius:MareHaki.progression.effects(game,'conqueror').radius};
    spawnVisual(world.hero.x,world.hero.y-65,'HAKI DO CONQUISTADOR','#e8374c',18);updateUI();
  }
  function hakiBookDetail(item){return `<div class="op-detail-wrap"><h3>Livro da Vontade</h3>${MareHakiUI.icon('book')}<small>Quantidade: ${MareInventoryBatch.quantity(item)}</small><p>Consumível de despertar. Requer nível 50 e libera acesso às árvores de domínio do Haki.</p><p>Origem: baú de Don Krieg Nv.50 (1 livro) ou chefes de mundo aberto/diários Nv.30+ (chance de 2,5%).</p><button type="button" class="op-action primary" data-use-haki-book="${escapeHTML(item.id)}" ${item.locked||game.level<50||game.has_haki_unlocked?'disabled':''}>Despertar o Haki</button><button type="button" class="op-action secondary" data-inv-lock="${escapeHTML(item.id)}">${item.locked?'Desbloquear':'Bloquear'}</button></div>`;}
  async function consumeHakiBook(id){if(ONLINE_GAME){if(await onlineItemCommand('haki.unlock',{itemId:id})){selectedItem=null;openPanel('haki');return true;}return false;}
    const result=MareHaki.unlock(game,id,itemDefs);if(!result.ok){toast(result.message,'danger');return false;}
    let next=result.state;
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{toast('Não foi possível salvar. Seu livro foi preservado.','danger');return false;}
    game=next;selectedItem=null;currentPanel='haki';renderPanel();updateUI();toast('Sua Vontade despertou. Desenvolva os ramos de Haki.','good');
  }
  document.addEventListener('change',e=>{
    const id=e.target.dataset?.hakiAuto;if(!id||!game)return;if(ONLINE_GAME){void onlineItemCommand('haki.configure',{branch:id,enabled:e.target.checked});return;}
    const next=MareHaki.configure(game,id,e.target.checked);if(!next)return;
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));game=next;session.haki.active=null;}catch{toast('Não foi possível salvar a preferência.','danger');}
    renderPanel();updateUI();
  });

  function updateTalentResource(){
    const el=$('talentResourceHUD');if(!el||!session)return;const u=MareUltimates.selected(game),rt=session.talents.ultimate,d=getDerived();let label='',value=0,max=1;
    if(u==='armamentSkin'){label='Vigor';value=rt.vigor??Math.round(d.maxHP*.25);max=Math.round(d.maxHP*.25);}
    else if(u==='archmage'){label='Escudo de Mana';value=game.energy;max=d.maxEnergy;}
    else if(rt.immortal>0){label='Invulnerável';value=rt.immortal;max=5;}
    else if(session.talents.shield>0){label='Escudo de Energia';value=session.talents.shield;max=Math.round(d.maxHP*.3);}
    el.classList.toggle('hidden',!label);$('miniTalentResource').classList.toggle('hidden',!label);if(label){$('miniTalentLabel').textContent={Vigor:'Vigor','Escudo de Mana':'Mana','Invulnerável':'Imune','Escudo de Energia':'Escudo'}[label];$('miniTalentResource').title=label;$('miniTalentText').textContent=fmt(value)+' / '+fmt(max);$('miniTalentFill').style.width=(Math.max(0,Math.min(1,value/max))*100)+'%';$('talentResourceLabel').textContent=label;$('talentResourceValue').textContent=fmt(value)+' / '+fmt(max);bar('talentResourceFill',value,max);}
  }
  const notificationManager=MareNotifications.create();
  window.NotificationManager=notificationManager;
  window.MareEventNotifications?.configure({onNavigate(destination,item){
    if(destination==='weekly-boss')window.MareWeeklyBossUI?.openWeekly(item.bossId);
    else if(destination==='sword-event')window.MareWeeklyBossUI?.openSwords();
    else if(destination==='god-valley')window.MareGodValleyWarUI?.open();
    else if(destination==='kingdom-war')window.MareKingdomWarUI?.open();
  }});
  const notificationLabels=new WeakMap();
  function renderNotificationBadges(state,scope=document){
    for(const button of scope.querySelectorAll('[data-notification]')){
      if(!notificationLabels.has(button))notificationLabels.set(button,button.getAttribute('aria-label')||button.querySelector('span')?.textContent||'Personagem');
      const count=state[button.dataset.notification]||0;
      let badge=button.querySelector('.hud-notification-badge');
      if(!badge){badge=document.createElement('span');badge.className='hud-notification-badge';badge.setAttribute('aria-hidden','true');button.append(badge);}
      badge.textContent=MareNotifications.label(count);badge.hidden=count<=0;
      button.setAttribute('aria-label',notificationLabels.get(button)+(count>0?', '+count+' pendência'+(count===1?'':'s'):''));
    }
  }
  notificationManager.subscribe(state=>{
    renderNotificationBadges(state);
    const trigger=$('characterMenuTrigger');
    trigger.setAttribute('aria-expanded',String(!$('characterQuickMenu').classList.contains('hidden')));
    let announcement=$('hudNotificationStatus');
    if(!announcement){announcement=document.createElement('span');announcement.id='hudNotificationStatus';announcement.className='hud-notification-status';announcement.setAttribute('role','status');announcement.setAttribute('aria-live','polite');announcement.setAttribute('aria-atomic','true');$('mainMenu').append(announcement);}
    announcement.textContent=[state.character>0?'Personagem: '+state.character+' pendências.':'',state.inventory>0?'Inventário: '+state.inventory+' pendências.':''].filter(Boolean).join(' ');
  });
  new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('[data-notification]')||n.querySelector('[data-notification]')))))renderNotificationBadges(notificationManager.state,$('dialogBody'));}).observe($('dialogBody'),{childList:true,subtree:true});
  let forgeNoticeKey='',forgeNotice=0;
  const progressionNotifications=MareNotifications.createProgression();
  const readyMissionsSeen=new Set();
  function notifyCompletedMissions(){
    const snapshot=ONLINE_GAME?.data?.online.contracts,id=ONLINE_GAME?.data?.character?.id;
    if(!snapshot||!id)return;
    for(const period of ['daily','weekly']){
      const state=snapshot[period];
      const ready=state?.missions?.filter(q=>q.current>=q.target&&!q.claimed);
      if(!ready?.length)continue;
      const key='kaizoku:mission-notices:'+id+':'+period;
      let seen=[];
      try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved?.cycle===state.cycle&&Array.isArray(saved.ids))seen=saved.ids;}catch{}
      const fresh=[];
      for(const q of ready){
        const marker=key+':'+state.cycle+':'+q.id;
        if(seen.includes(q.id)||readyMissionsSeen.has(marker))continue;
        readyMissionsSeen.add(marker);seen.push(q.id);fresh.push(q.title);
      }
      if(!fresh.length)continue;
      try{localStorage.setItem(key,JSON.stringify({cycle:state.cycle,ids:seen}));}catch{}
      toast((period==='daily'?'Diária':'Semanal')+' · '+fresh.join(', ')+' · Resgate no quadro de contratos.','good');
    }
  }
  function updateNotifications(){
    const online=ONLINE_GAME?.data?.online, writable=ONLINE_GAME?ONLINE_GAME.available&&ONLINE_GAME.controlled&&!!online?.originalInventory:saveWriter.owner&&saveWriter.exclusive&&!suppressSave;
    window.MareEventNotifications?.render(online?.eventAnnouncements??null);
    const events=online?.eventAnnouncements?.badges;
    const equipped=Object.values(game.equipment).filter(item=>MareForge.isGear(item,itemDefs));
    const key=JSON.stringify([writable,game.gold,game.materials,equipped.map(i=>[i.id,i.level,i.plus,i.locked])]);
    if(key!==forgeNoticeKey){
      forgeNoticeKey=key;forgeNotice=writable?equipped.filter(i=>{if(i.locked||i.plus>=MareForge.refinement.max)return false;const c=MareForge.upgradeCost(i);return game.gold>=c.gold&&game.materials>=c.materials;}).length:0;
    }
    const prison=game.impelDown, dungeons=game.bossDungeons?.records;
    const contracts=MareContractsBoard.notificationIds(contractsBoardData()).length;
    const first=game.hunts?.areas?.[game.area];
    const progression=progressionNotifications.update(game,itemDefs,{writable,online:!!ONLINE_GAME,fruits:!ONLINE_GAME||!!online?.fruits,haki:!ONLINE_GAME||!!online?.haki,dungeons:!ONLINE_GAME||!!online?.dungeons});
    notificationManager.update({...progression,attributes:game.attributePoints,talents:MareTalents.available(game),canBePromoted:hierarchyPromotion().state==='ready',
      unclaimedAchievements:(game.onlineAchievements?.entries??MareAchievements.list(game)).filter(a=>a.enabled&&!a.claimed&&a.ready).map(a=>a.id),forge:forgeNotice,contracts,
      professionDaily:ONLINE_GAME?(professionPanel?professionPanel.daily:crewProfession?.daily):null,
      prison:prison?MarePrison.pendingFloors(game).length:0,
      dungeons:Object.values(dungeons||{}).filter(r=>r.phase==='pending'&&r.reward).length,
      weeklyBoss:events?.weeklyBoss,swordEvent:events?.swordEvent,godValley:events?.godValley,kingdomWar:events?.kingdomWar,
      hunt:Number(!!first?.bosses&&!first.firstRewardClaimed)});
  }
  function updateTargetHealth(target){
    if($('targetHud').classList.contains('hidden'))return;
    const hp=target?(session.onlineImpacts?.hp(target.id,target.hp)??target.hp):0;
    const ratio=target?clamp(hp/target.maxHP,0,1):0;
    const text=target?fmt(hp)+' / '+fmt(target.maxHP):'—';
    $('targetHudFill').style.width=(ratio*100).toFixed(1)+'%';
    if($('targetHudHPText').textContent!==text)$('targetHudHPText').textContent=text;
    $('targetHudBar').setAttribute('aria-valuenow',String(Math.round(ratio*100)));
    $('targetHudBar').setAttribute('aria-valuetext',text);
  }

  // Replacing even identical text nodes wakes the document's mutation observers.
  // Only the HUD behind the inventory is sampled. Keep offline progression
  // and the visible comparison running at the original update cadence.
  function refreshCoveredHUD(){
    const now=performance.now();
    if(now>=inventoryHudAfter||!['lobby','hunt'].includes(scene)||isOnlinePvpCombat()||$('panelOverlay').classList.contains('hidden')){
      inventoryHudAfter=now+1000;
      updateUI();
    }else if(!ONLINE_GAME&&game){
      refreshInventoryComparison();
      game=observeAchievements();
    }
  }
  function setHudText(el,value){
    const text=String(value);
    if(el.textContent!==text)el.textContent=text;
  }
  function updateUI(){if(!game||!session)return;updatePartyUI();
    const partyBattle=ONLINE_GAME?.data?.online.battle,partyActivity=ONLINE_GAME?.data?.online.party?.group?.activity,partyHunt=partyActivity?.kind==='hunt'&&!!partyBattle?.partyInstanceId&&partyBattle.partyInstanceId===partyActivity.id;
    // Online rewards continue in background tabs; only this display uses wall time.
    const telemetry=MareHudTelemetry.stats({scene,elapsed:partyHunt?Math.max(0,(Date.now()-partyBattle.partyStartedAt)/1000):ONLINE_GAME?Math.max(0,performance.now()/1000-session.start):session.elapsed,xp:partyHunt?partyBattle.partyXpReceived||0:session.xp,gold:partyHunt?Number(partyBattle.partyGoldReceived??session.gold):session.gold,levelXP:game.xp,neededXP:xpNeeded(game.level)});
    const tracker=$('huntXpTracker');
    if(tracker){
      if(tracker.hidden===telemetry.active)tracker.hidden=!telemetry.active;
      if(telemetry.active){
        setHudText($('huntXpTime'),telemetry.duration);
        setHudText($('huntXpRate'),telemetry.rate===null?'Calculando…':fmt(telemetry.rate)+(partyHunt?' · Party':''));
        setHudText($('huntXpEarned'),fmt(telemetry.earned)+' XP');
        $('huntXpProgress').style.width=(telemetry.progress*100).toFixed(1)+'%';
        setHudText($('huntXpLevel'),fmt(game.xp)+' / '+fmt(xpNeeded(game.level))+' XP');
        tracker.setAttribute('aria-label','XP por hora '+(telemetry.rate===null?'calculando':fmt(telemetry.rate))+'; tempo de caçada '+telemetry.duration+'; XP obtido '+fmt(telemetry.earned));
      }
    }
    updateHuntHUD();updateHakiHUD();if(!ONLINE_GAME&&currentPanel==='contracts')refreshContractsBoard();if(!ONLINE_GAME&&currentPanel==='inventory')refreshInventoryComparison();if(currentPanel==='haki')MareHakiUI.refresh($('dialogBody'),game,session.haki,{inHunt:scene==='hunt',alive:game.hp>0&&session.respawn<=0,defs:itemDefs});game=observeAchievements();updateNotifications();if(!ONLINE_GAME&&characterTab==='achievements'&&currentPanel==='character')MareTalentUI.refreshAchievements($('dialogBody'),game);updateTalentResource();if(currentPanel==='forge'&&forgeUI.tab==='fusion'&&forgeFusionStamp!==fusionInventoryStamp())renderPanel();
    let derived=getDerived(),c=classes[game.classId];
    setHudText($('heroLevel'),game.level);
    setHudText($('heroClass'),c.name.toUpperCase());
    configureFactionVisual();
    setHudText($('heroName'),game.name);
    setHudText($('heroPower'),fmt(derived.power));
    setHudText($('hpText'),fmt(game.hp)+' / '+fmt(derived.maxHP));
    setHudText($('energyText'),fmt(game.energy)+' / '+fmt(derived.maxEnergy));
    setHudText($('xpText'),fmt(game.xp)+' / '+fmt(xpNeeded(game.level)));
    bar('hpFill',game.hp,derived.maxHP);
    bar('energyFill',game.energy,derived.maxEnergy);
    bar('xpFill',game.xp,xpNeeded(game.level));
    setHudText($('goldAmount'),fmt(game.gold));
    setHudText($('statAttack'),fmt(derived.attack));
    setHudText($('statDefense'),fmt(derived.defense));
    setHudText($('statCrit'),Math.round(derived.crit*100)+'%');
    setHudText($('statSpeed'),derived.speed.toFixed(2)+'/s');
    setHudText($('sessionTimer'),telemetry.duration);
    setHudText($('killsCount'),fmt(game.stats.kills));
    setHudText($('bossCount'),fmt(game.stats.boss));
    setHudText($('goldEarned'),fmt(telemetry.gold));
    setHudText($('damageTotal'),fmt(game.stats.damage));
    const presence=partyHunt&&partyBattle.professionPlus;
    const partyText=presence?[presence.navigator&&'Berry +'+MareProfessionServices.percent('navigator',presence.navigator)+'%',presence.command&&'XP +'+MareProfessionServices.percent('command',presence.command)+'%'].filter(Boolean).join(' · '):'';
    setHudText($('expeditionState'),partyText?'PT · '+partyText:scene==='lobby'?'NO PORTO':scene==='battlefield'?(isDuelCombat()?'DUELO MANUAL':isGodValleyCombat()?'PVP DE FACÇÕES':'EXPLORANDO'):session.respawn>0?'RENASCENDO':autoPlay?'CAÇANDO':'EM PAUSA');
    for(const kind of ['health','mana']){
      const p=selectedPotion(kind);
      setHudText($(kind==='health'?'potionCount':'manaPotionCount'),(p?.tier>1?(p.tier===2?'II ':'III '):'')+potionQuantity(p));
    }
    syncPotionHUD();
    setHudText($('autoLabel'),autoPlay?'ATIVADA':'PAUSADA');$('autoToggle').classList.toggle('active',autoPlay);$('autoToggle').disabled=scene!=='hunt';$('autoToggle').classList.toggle('hidden',scene!=='hunt');
    const combatStateMarkup='<i class="pulse-dot '+(autoPlay?'':'paused')+'"></i>'+(scene==='lobby'?'PORTO SEGURO':scene==='battlefield'?(isDuelCombat()?'DUELO MANUAL':'GOD VALLEY'):session.respawn>0?'RENASCENDO':autoPlay?'CAÇADA AUTOMÁTICA':'CAÇADA PAUSADA');
    if($('combatState').innerHTML!==combatStateMarkup)$('combatState').innerHTML=combatStateMarkup;
    setHudText($('targetHint'),scene==='lobby'?'NPCS · MISSÕES · FORJA · EXPEDIÇÕES':scene==='battlefield'?(isDuelCombat()?'DUELO · ATAQUES MANUAIS':isGodValleyCombat()?'PVP DE FACÇÕES · SELECIONE UM INIMIGO':'QUATRO BASES · PRAÇA CENTRAL · ROTAS LATERAIS'):world.target?.alive?'ALVO: '+monsterName(world.target).toUpperCase():'PROCURANDO ALVO...');
    const hasTarget=(scene==='hunt'||isOnlinePvpCombat())&&world.target?.alive;
    $('targetHud').classList.toggle('hidden',!hasTarget||isArchipelagoHunt());
    if(scene==='hunt'||isOnlinePvpCombat()){
      if(['orange','loguetown','rare','syrup','baratie','alabasta',...MareAlubarna.specs.map(s=>s.id),...MareEniesLobby.specs.map(s=>s.id),...MareLateArchipelago.specs.map(s=>s.id)].includes(activeMap().id))setHudText($('overlayArea'),MareHunt.sectorAt(game.area,world.hero,huntAnchors()).name.toUpperCase());
      if(activeMap().id==='dawn')setHudText($('overlayArea'),MareDawn.nearestDistrict(world.hero).name.toUpperCase());
      if(activeMap().id==='embers')setHudText($('overlayArea'),MareEmber.nearestDistrict(world.hero).name.toUpperCase());
      setHudText($('targetHudState'),session.respawn>0?'Renascendo':autoPlay?'Em combate':isGodValleyCombat()?'Combate pausado':'Caçada pausada');
      $('targetHudBoss').hidden=!(hasTarget && world.target.type==='boss');
      setHudText($('targetHudLevel'),hasTarget?'Nv. '+world.target.level:'—');
      setHudText($('targetHudName'),hasTarget?(['god-valley','duel'].includes(world.target.source)?world.target.name:monsterName(world.target)):'Sem alvo');
      updateTargetHealth(hasTarget?world.target:null);
      setHudText($('targetHudHint'),isGodValleyCombat()?(hasTarget?'ALVO SELECIONADO · ATAQUE AUTOMÁTICO':'SELECIONE UM INIMIGO DE OUTRA FACÇÃO'):hasTarget?'ALVO BLOQUEADO · AUTO-ATAQUE':'SELECIONE OU AGUARDE O AUTO-ALVO');
    }
    const versionCaption=document.querySelector('.version-caption'); if(versionCaption)setHudText(versionCaption,`VERSÃO ${VERSION} · ${ONLINE_GAME?'ONLINE':'DEMO LOCAL'}`);
    updateSkillButtons(c,derived);
    const zoan=equippedZoan(),transformButton=$('zoanTransform');
    transformButton.classList.toggle('hidden',!zoan);transformButton.classList.toggle('active',!!game.zoanTransformed);transformButton.setAttribute('aria-pressed',String(!!game.zoanTransformed));
    if(zoan){const icon=$('zoanTransformIcon'),src=MareItemArt.path(null,{fruitId:zoan.id})||zoan.icon_path;if(icon.dataset.src!==src){icon.dataset.src=src;icon.innerHTML=`<img src="${src}" alt="" draggable="false">`;}transformButton.setAttribute('aria-label',(game.zoanTransformed?'Retornar à forma humana':'Transformar em '+zoan.name)+' (T)');transformButton.removeAttribute('title');}

    syncExpeditionLauncher();
    setHudText($('xpPerHour'),telemetry.rate===null?'—':fmt(telemetry.rate));
    setHudText($('goldPerHour'),telemetry.goldRate===null?'—':fmt(telemetry.goldRate));
    
    const lootListMarkup=session.recentLoot.length?session.recentLoot.slice(0,3).map(x=>`<div class="loot-entry"><span>${lootIcon(x.name,x.def)}${escapeHTML(x.name)}</span></div>`).join(''):'<div class="empty-note">Nenhum item nesta caçada.</div>';
    if($('lootList').innerHTML!==lootListMarkup)$('lootList').innerHTML=lootListMarkup;
    
    if(currentPanel==='myprofile')MarePlayerHub.refresh(game,derived,playerBounty());
    if(isDuelCombat()){setHudText($('combatState'),'DUELO · COMBATE MANUAL');
    setHudText($('targetHint'),'CLIQUE NO ADVERSÁRIO OU ESPAÇO PARA ATACAR');
    setHudText($('targetHudState'),'Duelo manual');
    setHudText($('targetHudHint'),'ATAQUE MANUAL · USE SUAS HABILIDADES');}
    globalThis.GameDuel?.syncControls?.();
    updateMiniHud(derived);
  }
  function projectFruitPortraitAura(c,x,y,scale,drawSubject){
    if(duelBlocks('akuma'))return false;
    const fruit=MareAkuma.itemData(game?.equipment?.akuma_no_mi,itemDefs);
    return MareFruitBodyAura.draw(c,fruit?.id,x,y,world.time,scale,drawSubject,{reduced:reducedFX});
  }
  function renderPortrait(){
    if(!game)return;
    portrait.clearRect(0,0,72,72);portrait.fillStyle='#1b2632';portrait.fillRect(0,0,72,72);
    for(let i=0;i<18;i++){portrait.fillStyle=i%2?'#29394c':'#202f3f';portrait.fillRect((i*31)%72,(i*23)%72,4,4);}
    if(world.hero.visible===false)drawBeriSeparation(portrait,36,70,1-session.fruitBurst/1.5,64/48);
    else{
      const zoan=game.zoanTransformed?equippedZoan():null;
      const drawSubject=(c,x,y)=>{
        if(zoan)return MareZoanArt.draw(c,zoan.id,x,y,{fit:64,time:world.time,scale:zoan.id===MareRyu.rules.id?64/MareRyu.rules.worldSize:zoan.id==='akuma_tori_albatroz'?90/64:['akuma_neko_leopard',MareUshi.rules.id,MareWolf.rules.id,MareRankCExpansion.rules.bison.id,MareRyu.rules.id].includes(zoan.id)?1:64/48});
        c.save();try{c.translate(x,y);c.scale(.6,.6);return lobby96.drawWorldPortrait(c,game,{x:0,y:0,consumer:'compact-portrait'});}finally{c.restore();}
      };
      if(drawSubject(portrait,36,70)!==false)projectFruitPortraitAura(portrait,36,70,.67,drawSubject);
    }
    window.MareCharacterHUD?.portrait(c=>{
      const player=game.zoanTransformed?{...game,zoanTransformed:false}:game;
      lobby96.drawWorldPortrait(c,player,{consumer:'wantedPortrait',fit:true});
    });
  }
  function drawProfilePortrait(canvas,hideItems){
    const player=hideItems?{...game,equipment:{},cosmetics:null,zoanTransformed:false}:game;
    return drawContactPortrait(canvas,player);
  }
  // Prepare only the selected destination, before sailing or a direct transition.
  function prepareRegion(area){
    if(!zones[area]||game.level<zones[area].min)return;
    const id=area==='swamp'?'conchas':area==='beach'?'dawn':area,marineford=globalThis.MareMarinefordLiving?.has(id);
    const eniesLiving=/^enies-lobby(?:-0[1-5])?$/.test(id)&&globalThis.MareEniesLiving;
    const skypieaLiving=globalThis.MareSkypieaLiving&&MareSkypiea.has(id);
    const eastBlue=globalThis.MareEastBlueLiving?.get(id);
    const sabaody=globalThis.MareSabaodyLiving?.has(id);
    if(id==='dawn')void MareEmberRenderer.prepareMonsters(['cesar']);
    if(MareLateArchipelago.has(id)){if(!sabaody&&!marineford&&!globalThis.MareThrillerLiving?.has(id))MareLateArchipelago.prepare(id);MareSpriteCombatV2.preload(MareLateArchipelago.worlds[id].spec.type);}
    if(MareEniesLobby.has(id)){if(!eniesLiving)MareEniesLobby.prepare();MareSpriteCombatV2.preload(MareEniesLobby.worlds[id].spec.type);}
    if(MareSkypiea.has(id)){if(!skypieaLiving)MareSkypiea.prepare();MareSpriteCombatV2.preload(MareSkypiea.worlds[id].spec.type);}
    if(id==='arlong'&&globalThis.MareArlongPark)void MareArlongPark.prepare().catch(()=>{});
    if(eastBlue)void eastBlue.prepare().catch(()=>{});
    else if(eniesLiving)void eniesLiving.prepare().catch(()=>{});
    else if(skypieaLiving)void MareSkypieaLiving.prepare().catch(()=>{});
    else if(id==='baratie'&&globalThis.MareBaratieLiving)void MareBaratieLiving.prepare().catch(()=>{});
    else if(id==='syrup'&&globalThis.MareSyrupModular)void MareSyrupModular.prepare().catch(()=>{});
    else if(marineford)void MareMarinefordLiving.prepare().catch(()=>{});
    else if(id==='loguetown'&&globalThis.MareLoguetownLiving)MareLoguetownLiving.prepare();
    else if(globalThis.MareThrillerLiving?.has(id))MareThrillerLiving.prepare();
    else if(id==='alabasta'&&globalThis.MareAlabastaLiving)void MareAlabastaLiving.prepare().catch(()=>{});
    else if(/^alubarna-0[1-5]$/.test(id)&&globalThis.MareAlubarnaLiving)void MareAlubarnaLiving.prepare().catch(()=>{});
    else if(sabaody)void MareSabaodyLiving.prepare().catch(()=>{});
    else if(MareMapExports.get(id))MareMapExports.prepare(id);
    else if(MareAlubarna.worlds[id])MareAlubarna.prepare();
    else if(id==='alabasta')MareAlabasta.prepare();
    else if(MareNewIslands[id])MareNewIslands.prepare(id);
    else if(['orange','loguetown','conchas'].includes(id))MarePixelWorldMaps.prepare(id);
    for(const type of ({syrup:['sham','buchi'],baratie:['pearl','gin'],arlong:['chew','kuroobi'],orange:['mr3','cabaji'],loguetown:['marinheiro'],conchas:['helmeppo'],alabasta:['bananawani']})[id]||[])MareNewIslandArt.prepare(type);
    if(!eastBlue&&!sabaody&&!marineford&&!eniesLiving&&!skypieaLiving&&(id!=='syrup'||!globalThis.MareSyrupModular))MareWorldDepth.regions(id);
  }
  function worldChange(area){if(ONLINE_GAME){openPanel('modes');return;}if(!zones[area])return;if(game.level<zones[area].min){toast('Você precisa alcançar o nível '+zones[area].min+'.','danger');return;}game.area=area;const island=MareArchipelago.byArea(area);if(island)game=MareAchievements.record(game,'islandVisited',island.id);game.hp=getDerived().maxHP;game.energy=getDerived().maxEnergy;enterHunt();toast('Você navegou até '+zones[area].name+'.','good');log('Nova região: '+zones[area].name,'good');saveGame();}
  async function claimAllContracts(){
    if(MareContractsBoard.claiming||contractsBoardData().blocked)return;
    const owner=ONLINE_GAME?.data?.character?.id||game.characterId;
    const operation=MareContractsBoard.claimAll({getData:contractsBoardData,claim:id=>owner===(ONLINE_GAME?.data?.character?.id||game.characterId)?claimQuest(id,true):false});
    if(currentPanel==='contracts')refreshContractsBoard();
    try{
      const result=await operation,count=result.claimed.length;
      if(result.failed)toast((count?count+' recompensa'+(count===1?'':'s')+' resgatada'+(count===1?'':'s')+'. ':'')+'O resgate foi interrompido. As recompensas restantes continuam disponíveis.','danger');
      else if(count)toast(count+' recompensa'+(count===1?'':'s')+' resgatada'+(count===1?'':'s')+'.','good');
    }finally{if(currentPanel==='contracts')renderPanel();updateUI();}
  }
  function claimQuest(id,fromBatch=false){
    if(MareContractsBoard.claiming&&!fromBatch)return false;
    if(ONLINE_GAME){if(!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending)return false;return onlineItemCommand('contract.claim',{contractId:id});}
    if(suppressSave||!saveWriter.owner)return false;
    if(id==='daily-reward'||id==='weekly-reward'){
      const weekly=id==='weekly-reward',period=weekly?'weekly':'daily',cycle=localRecurring()[period];
      const count=weekly?MareContracts.dailyRules.weeklyBoosts:MareContracts.dailyRules.dailyBoosts;
      if(cycle.claimed||!MareContracts.dailyComplete(cycle))return false;
      const next=structuredClone(game);next.recurringContracts[period].claimed=true;
      const boost={...newItem(MareContracts.boost),qty:count,origin:weekly?'Missões semanais':'Missões diárias'};
      next.inventory=MareInventoryBatch.compact([...next.inventory,boost],itemDefs);
      if(next.inventory.length>BAG_CAPACITY){toast('Libere espaço na mochila.','danger');return false;}
      try{if(!persistDungeonState(next))return false;}catch(error){toast(error.message||'Não foi possível salvar. A recompensa continua disponível.','danger');return false;}
      game=next;updateUI();renderPanel();return true;
    }
    const q=questDefs.find(q=>q.id===id);if(!q||game.claimed.includes(id)||questProgress(q)<q.target)return false;
    const previous=game,previousXP=session.xp,previousGold=session.gold;game=structuredClone(game);
    game.claimed.push(id);game.gold+=q.gold;gainXP(q.xp);session.gold+=q.gold;game.stats.goldEarned+=q.gold;
    if(!saveGame()){game=previous;session.xp=previousXP;session.gold=previousGold;renderPortrait();updateUI();return false;}
    log('Recompensa do contrato: '+q.title,'gold');rewardNotice({gold:q.gold,xp:q.xp,eventId:'contract:'+game.characterId+':'+id});updateUI();return true;
  }
  async function transferWarehouseItem(direction,itemId){
    if(!game||warehouseTransferBusy||!['deposit','withdraw'].includes(direction))return false;
    if(ONLINE_GAME){
      if(!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending)return false;
      if(!Array.isArray(ONLINE_GAME.data?.online.originalInventory?.warehouse)){toast('O armazém está indisponível no momento. Tente novamente mais tarde.','danger');return false;}
      warehouseTransferBusy=true;
      if(currentPanel==='warehouse')renderPanel();
      try{return await onlineItemCommand(direction==='deposit'?'items.store':'items.withdraw',Array.isArray(itemId)?{itemIds:itemId}:{itemId});}
      finally{warehouseTransferBusy=false;if(['utilities','warehouse'].includes(currentPanel))renderPanel();}
    }
    if(suppressSave||!saveWriter.owner)return false;
    const result=MareWarehouse.transfer(game,direction,itemId,{defs:itemDefs,commit:next=>localStorage.setItem(STORAGE_KEY,JSON.stringify(next))});
    if(!result.ok){toast(result.message,'danger');return false;}
    game=result.state;for(const item of result.items)inventorySelection.ids.delete(item.id);updateUI();renderPanel();
    toast(direction==='deposit'?(result.items.length===1?'Item guardado no armazém.':result.items.length+' itens guardados no armazém.'):'Item retirado para o inventário.','good');return true;
  }
  function getInventoryItem(id){return game.inventory.find(i=>i.id===id)||Object.values(game.equipment).find(i=>i?.id===id)||null;}
  function hasEquipped(item){return Object.values(game.equipment).some(i=>i?.id===item?.id);}
  function commitVisual(result){
    if(!result.ok||suppressSave||!saveWriter.owner)return false;
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(result.state));}catch{toast('Não foi possível salvar. Seu visual foi preservado.','danger');return false;}
    game=result.state;primePlayerWorldVisual();renderPanel();renderPortrait();updateUI();return true;
  }
  async function equipItem(id){let i=game.inventory.find(i=>i.id===id);if(!i)return;if(!MareForge.meetsLevelRequirement(i,itemDefs,game.level)){toast('Requer nível '+MareForge.requiredLevel(i,itemDefs)+'.','danger');return;}if(ONLINE_GAME)return onlineItemCommand('items.equip',{itemId:id});if(MareVisualCompleto.isVisual(i,itemDefs))return commitVisual(MareVisualCompleto.equip(game,id,itemDefs));if(!MareBossDungeons.owner(i,game)){toast('Item vinculado a outro personagem.','danger');return;}const fruit=MareAkuma.isFruit(i,itemDefs);if(!fruit&&!MareForge.isGear(i,itemDefs))return;let def=itemBase(i),slot=fruit?'akuma_no_mi':def.slot;if(fruit&&!MareAkuma.itemData(i,itemDefs))return;if(fruit&&akumaBackend){try{await akumaRequest('equip',{fruit_id:i.fruitId});}catch(error){toast(error.message,'danger');return;}}if(slot==='weapon'&&def.type!==game.classId){toast('Essa arma não pertence ao seu estilo de combate.','danger');return;}let d=getDerived(),hpFraction=game.hp/d.maxHP;let previous=game.equipment[slot];game.inventory=game.inventory.filter(it=>it.id!==id);game.equipment[slot]=i;if(slot==='akuma_no_mi'){clearJiki();clearHoya();clearRankB();clearExpansion();cancelNekoAction();clearUshiState();clearWolfState();clearRyuState();game.zoanTransformed=['akuma_neko_leopard',MareUshi.rules.id,MareWolf.rules.id,MareRankCExpansion.rules.bison.id,MareRyu.rules.id].includes(i?.fruitId);session.zoanDash=null;}if(previous)game.inventory.push(previous);game.hp=Math.round(getDerived().maxHP*hpFraction);selectedItem=i.id;forgeUI.itemId=i.id;forgeOutcome=null;syncFruitVfx();recordEquipmentChange(d,slot,def.name+' equipado');toast(def.name+' equipado.','good');saveGame();renderPanel();updateUI();}
  let equipping=null;
  function syncEquipButton(){
    if(equipping===null)return;
    for(const button of $('dialogBody').querySelectorAll('[data-equip]')){
      if(button.dataset.equip!==equipping)continue;
      if(!button.disabled){button.disabled=true;button.dataset.equipBusy='';}
    }
  }
  async function equipSelectedItem(id){
    if(equipping!==null)return;
    equipping=id;syncEquipButton();
    try{await equipItem(id);}
    finally{
      equipping=null;
      for(const button of $('dialogBody').querySelectorAll('[data-equip-busy]')){
        delete button.dataset.equipBusy;button.disabled=false;
      }
    }
  }
  async function unequip(slot){if(ONLINE_GAME)return onlineItemCommand('items.unequip',{slot});if(slot===MareVisualCompleto.slot)return commitVisual(MareVisualCompleto.unequip(game,itemDefs));let item=game.equipment[slot];if(!item||game.inventory.length>=BAG_CAPACITY)return;if(slot==='akuma_no_mi'&&akumaBackend){try{await akumaRequest('equip',{fruit_id:null});}catch(error){toast(error.message,'danger');return;}}let d=getDerived(),hpFraction=game.hp/d.maxHP;if(slot==='akuma_no_mi'){clearJiki();clearHoya();clearRankB();clearExpansion();}game.equipment[slot]=null;if(slot==='akuma_no_mi'){cancelNekoAction();clearUshiState();clearWolfState();clearRyuState();game.zoanTransformed=false;session.zoanDash=null;}game.inventory.unshift(item);game.hp=Math.round(getDerived().maxHP*hpFraction);selectedItem=item.id;if(slot==='akuma_no_mi')syncFruitVfx();recordEquipmentChange(d,slot,itemBase(item).name+' retirado');saveGame();renderPanel();updateUI();}
  function sellItem(id){if(ONLINE_GAME)return onlineItemCommand('items.sell',{itemId:id});const item=game.inventory.find(i=>i.id===id);if(!item||suppressSave||!saveWriter.owner||['visual-completo','pearl-box','sword-fragment','sword-collection','haki-fragment','akuma-fragment','weapon-fragment'].includes(itemBase(item).kind)||!!MareInventoryBatch.reason(item,itemDefs,game.equipment))return;if(item.locked){toast('Destrave o item antes de vender.','danger');return;}const price=MareInventoryBatch.price(item)*MareInventoryBatch.quantity(item),next=observeAchievements({...game,inventory:game.inventory.filter(i=>i.id!==id),gold:game.gold+price,stats:{...game.stats,goldEarned:game.stats.goldEarned+price}});try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{toast('Não foi possível salvar. O item e os Berry foram preservados.','danger');return;}game=next;selectedItem=null;rewardNotice({gold:price,eventId:'sale:'+game.characterId+':'+id});renderPanel();updateUI();}
  function forgeCost(item){return MareForge.upgradeCost(item);}
  function forgeItem(slot){runForgeOperation({type:'upgrade',itemId:forgeTarget()?.id,expectedSeq:game.forgeSeq});}
  function forgeTarget(){return [getInventoryItem(forgeUI.itemId),game.equipment[forgeSlot],...Object.values(game.equipment),...game.inventory].find(i=>MareForge.isGear(i,itemDefs))||null;}
  function fusionInventoryStamp(){return JSON.stringify([game.gold,game.materials,game.inventory.map(i=>[i.id,i.locked,i.pearlId,i.rarity,i.level,i.plus,i.sockets])]);}
  function fusionSlotKey(){return forgeUI.fusionMode==='pearls'?'pearlFusionIds':'fusionIds';}
  function fusionAddition(token,index=-1){
    if(currentPanel!=='forge'||forgeUI.tab!=='fusion')return null;
    const key=fusionSlotKey(),slots=forgeUI[key],slot=index<0?slots.indexOf(null):index;
    if(!Number.isInteger(slot)||slot<0||slot>=slots.length||slots[slot])return null;
    let item;
    if(key==='pearlFusionIds'){
      item=game.inventory.find(i=>MareForge.pearlOf(i,itemDefs)?.id===token&&!i.locked&&!slots.includes(i.id));
      const pearl=MareForge.pearlOf(item,itemDefs),first=MareForge.pearlOf(game.inventory.find(i=>i.id===slots.find(Boolean)),itemDefs);
      if(!pearl||pearl.level>=5||(first&&first.id!==pearl.id))return null;
    }else{
      item=game.inventory.find(i=>i.id===token);const first=game.inventory.find(i=>i.id===slots.find(Boolean));
      if(!MareForge.isGear(item,itemDefs)||item.locked||item.binding||item.boundToCharacter||item.sockets.some(Boolean)||['legendary','supreme'].includes(item.rarity)||slots.includes(item.id)||(first&&first.rarity!==item.rarity))return null;
    }
    return {key,index:key==='fusionIds'&&item.rarity==='epic'&&slot>=5?0:slot,id:item.id};
  }
  function addFusionMaterial(token,index=-1){const selection=fusionAddition(token,index);if(!selection)return false;forgeUI[selection.key][selection.index]=selection.id;forgeOutcome=null;renderPanel();return true;}
  let forgeViewportKey='';
  window.addEventListener('resize',()=>{
    if(currentPanel!=='forge'||!game||forgeViewportKey===MareForgeUI.viewportKey())return;
    const active=document.activeElement,id=active?.closest('#dialogBody')?active.id:'',selection=typeof active?.selectionStart==='number'?[active.selectionStart,active.selectionEnd]:null;
    if(['forgeSearch','forgePearlSearch'].includes(id))forgeUI.selectionOpen=true;
    renderPanel();const field=id&&$(id);if(field){field.focus({preventScroll:true});if(selection)field.setSelectionRange(...selection);}
  },{passive:true});
  function renderForge(body){
    forgeViewportKey=MareForgeUI.viewportKey();
    let item=forgeTarget();if(item&&!MareForge.isGear(item,itemDefs))item=null;
    if(item){if(forgeUI.itemId!==item.id)forgeOutcome=null;forgeUI.itemId=item.id;forgeSlot=itemBase(item).slot;if(!Number.isInteger(forgeUI.socket)||forgeUI.socket<0||forgeUI.socket>=item.sockets.length)forgeUI.socket=Math.max(0,item.sockets.indexOf(null));}
    if(!game.inventory.some(i=>i.id===forgeUI.pearlItemId&&!i.locked))forgeUI.pearlItemId=game.inventory.find(i=>MareForge.isPearl(i,itemDefs)&&!i.locked)?.id||'';
    for(const effect of ['success','protection']){const key=effect+'ItemId';if(forgeUI[key]&&!MareForge.boosterItems(game,effect,itemDefs).some(i=>i.id===forgeUI[key]))forgeUI[key]='';}
    for(const key of ['fusionIds','pearlFusionIds']){
      const seen=new Set();forgeUI[key]=Array.from({length:key==='fusionIds'?(game.inventory.find(i=>i.id===forgeUI[key].find(Boolean))?.rarity==='epic'?5:MareForge.equipmentFusionCount):5},(_,n)=>{const id=forgeUI[key][n],i=game.inventory.find(i=>i.id===id);if(!i||i.locked||seen.has(id)||(key==='fusionIds'?(!MareForge.isGear(i,itemDefs)||i.sockets.some(Boolean)):!MareForge.isPearl(i,itemDefs)))return null;seen.add(id);return id;});
    }
    const selectedCount=forgeUI.dismantleIds.length;
    forgeUI.dismantleIds=forgeUI.dismantleIds.filter(id=>MareForge.dismantleReturn(game.inventory.find(i=>i.id===id),game,itemDefs)>0);
    if(forgeUI.dismantleIds.length<selectedCount)forgeUI.dismantlePruned=true;
    if(ONLINE_GAME?.data?.online.originalInventory)onlineInventoryStamp=currentInventoryStamp();
    forgeFusionStamp=fusionInventoryStamp();
    body.innerHTML=MareForgeUI.render({game,defs:itemDefs,item,ui:forgeUI,result:forgeOutcome,derive:getDerived,icon:itemIcon,escapeHTML,fmt});
  }
  let forgeOperationBusy=false;
  async function runForgeOperation(command){
    if(forgeOperationBusy)return false;forgeOperationBusy=true;
    if(['dismantle','repair','repairAll'].includes(command.type)){
      try{return await performForgeOperation(command);}
      finally{forgeOperationBusy=false;}
    }
    const beforeIds=new Set(game.inventory.map(i=>i.id)),stock=[...game.inventory,...Object.values(game.equipment).filter(Boolean)];
    const ids=command.type==='transfer'?[command.itemId,command.targetItemId]:['fuse','fuseEquipment'].includes(command.type)?(command.itemIds||[]):[command.type==='imbue'?command.pearlItemId:command.itemId];
    const inputs=ids.map(id=>stock.find(i=>i.id===id)).filter(Boolean);
    const stage=document.createElement('div'),confirmation=document.querySelector('.confirmation-overlay');
    stage.className='forge-presentation-overlay';
    stage.setAttribute('data-ui-modal','');
    stage.setAttribute('role','dialog');
    stage.setAttribute('aria-modal','true');
    stage.setAttribute('aria-labelledby','forgeResultTitle');
    stage.innerHTML='<section class="forge-presentation"><small class="forge-presentation-eyebrow">Forja das Correntes</small><div class="forge-presentation-art"></div><div class="forge-presentation-copy" aria-live="polite" aria-atomic="true"><h3 id="forgeResultTitle">Confirmando operação…</h3><p>Aguarde o resultado da Forja.</p></div><button type="button" disabled>AGUARDE</button></section>';
    const card=stage.querySelector('.forge-presentation'),art=stage.querySelector('.forge-presentation-art');
    const title=stage.querySelector('h3'),description=stage.querySelector('p'),button=stage.querySelector('button');
    MareUI.bindModal(stage,()=>{if(!button.disabled)button.click();});
    confirmation?.classList.add('forge-confirmation-hidden');
    document.body.append(stage);MareUI.syncModals();
    try{
      const ok=await performForgeOperation(command);if(!ok)return false;
      const outcome=forgeOutcome,received=game.inventory.find(i=>!beforeIds.has(i.id)),selected=[...game.inventory,...Object.values(game.equipment).filter(Boolean)].find(i=>i.id===(command.type==='transfer'?command.targetItemId:command.itemId)),item=command.type==='transfer'?selected:received||selected;
      const config=MareForgeUI.presentation;
      const wait=ms=>new Promise(resolve=>{
        const finish=()=>{clearTimeout(timer);button.onclick=null;resolve();};
        const timer=setTimeout(finish,ms);
        button.onclick=finish;button.focus({preventScroll:true});
      });
      button.disabled=false;
      if(!ambientReduced()){
        title.textContent='Revelando resultado…';stage.classList.add('is-preparing');
        art.innerHTML=inputs.map(i=>itemIcon(i.def,MareForge.gearName(i,itemDefs))).join('');
        button.textContent='PULAR ANIMAÇÃO';await wait(config.prepareMs);
      }
      stage.classList.remove('is-preparing');art.innerHTML=item?itemIcon(item.def,MareForge.gearName(item,itemDefs)):'';
      if(command.type==='upgrade' && item && Number.isInteger(outcome?.after) && Number.isInteger(outcome.before)){
        const level='+'+outcome.after;
        if(outcome.success)title.textContent='Aprimorado para '+level;
        else if(outcome.after===outcome.before)title.textContent='Falhou · permaneceu em '+level;
        else title.textContent='Falhou · voltou para '+level;
        description.textContent=itemBase(item).name;
      }else{
        title.textContent=outcome?.success?'Operação concluída':'Tentativa sem sucesso';
        description.textContent=outcome?.message||'Confira o resultado na Forja.';
      }
      card.classList.add(outcome?.success?'is-success':'is-failure');
      button.textContent='CONTINUAR';await wait(config.revealMs);
      return true;
    }finally{confirmation?.classList.remove('forge-confirmation-hidden');MareUI.destroy(stage);forgeOperationBusy=false;}
  }
  function resetTransferSelection(targetId){
    forgeUI.transferSourceId='';forgeUI.transferTargetId='';forgeUI.transferSlot='source';
    forgeUI.selectionOpen=false;forgeUI.page=0;forgeUI.filters={};
    if(targetId){forgeUI.itemId=targetId;selectedItem=targetId;}
  }
  function performForgeOperation(command){
    if(ONLINE_GAME){
      const fields={repair:['itemId','quote'],repairAll:['quote'],formEpicWeapon:[],formLegendaryWeapon:[],dismantle:['itemIds'],upgrade:['itemId'],imbue:['itemId','pearlItemId','socket'],remove:['itemId','socket'],fuse:['itemIds'],fuseEquipment:['itemIds','slot'],transfer:['itemId','targetItemId','medalItemId'],reforge:['itemId'],reforgeLine:['itemId','line']}[command.type];
      if(!fields)return;
      const operation=Object.fromEntries(['type','expectedSeq',...fields].map(k=>[k,command[k]]));
      if(command.type==='upgrade')for(const key of ['successItemId','protectionItemId'])if(command[key])operation[key]=command[key];
      return onlineItemCommand('forge.execute',{operation}).then(async ok=>{
        if(ok){forgeOutcome=game.forgeHistory.at(-1);if(command.type==='transfer')resetTransferSelection(command.targetItemId);renderPanel();}
        else if(command.type==='dismantle'&&ONLINE_GAME.available&&!ONLINE_GAME.pending){
          await ONLINE_GAME.read(true).catch(()=>null);syncOnlineGame();renderPanel();
        }
        return ok;
      });
    }
    const transition=MareForge.execute(game,command,itemDefs,Math.random);
    if(!transition.ok){forgeOutcome={type:command.type,success:false,message:transition.message};renderPanel();return false;}
    const next=observeAchievements(transition.state),d=getDerived(next,session?.talents);next.hp=Math.min(next.hp,d.maxHP);next.energy=Math.min(next.energy,d.maxEnergy);
    try{if(suppressSave||!saveWriter.owner)throw Error('Save indisponível');localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{toast('Não foi possível salvar. Nenhum recurso foi consumido.','danger');return false;}
    if(transition.result.success&&['fuse','fuseEquipment','formEpicWeapon','formLegendaryWeapon'].includes(command.type)){const beforeIds=new Set(game.inventory.map(i=>i.id)),received=next.inventory.find(i=>!beforeIds.has(i.id));if(received)rewardNotice({item:received,eventId:'forge:'+game.characterId+':'+next.forgeSeq});}
    game=next;forgeOutcome=transition.result;if(command.itemId)selectedItem=command.itemId;
    if(command.type==='transfer')resetTransferSelection(command.targetItemId);
    updateUI();renderPanel();if(!['repair','repairAll'].includes(command.type))renderPortrait();$('dialogBody').scrollTop=0;return true;
  }
  function extraListHtml(extras,hideZero=false){return (extras||[]).filter(x=>!hideZero||x.value!==0).map(x=>`<span>${escapeHTML(MareForge.names[x.stat]||x.stat)} <b>${Number.isFinite(x.value)?(x.value>0?'+':'')+(['crit','attackSpeedPercent','critDamage'].includes(x.stat)?(x.value*100).toFixed(2)+'%':fmt(x.value)):'—'}</b></span>`).join('');}
  function forgeItemDetails(item){
    const r=MareForge.rarity[itemRarity(item)],sums=MareForge.keys.map(k=>{const percent=(item.sockets||[]).reduce((sum,id)=>sum+(MareForge.pearlById[id]?.attribute===k?MareForge.pearlById[id].percent:0),0);return percent?`<span>${MareCharacters.attributes[k].short} +${Math.round(percent*100)}%</span>`:'';}).join('');
    const base=MareUI.inventoryNumericRows([{name:'ATQ',value:item.baseStats?.attack},{name:'DEF',value:item.baseStats?.defense},{name:'VIDA',value:item.baseStats?.hp}]).map(r=>r.name+' '+(Number.isFinite(r.value)?fmt(r.value):'—')).join(' · ');
    return `<details class="op-forge-details"><summary>${r.extras} extras · Sockets ${(item.sockets||[]).filter(Boolean).length}/${item.sockets?.length||0}</summary><p>${base?'Base: '+base+'. ':''}Raridade ×${item.generation?.baseMultiplier??r.mult}${item.plus?'; refinamento +'+item.plus:''}.</p><div class="forge2-extras-inline">${extraListHtml(item.extras,true)}</div><div class="forge2-pearl-strip">${(item.sockets||[]).map(id=>id?itemIcon(id,MareForge.pearlById[id]?.name):'<span class="forge2-empty">·</span>').join('')}</div>${sums?`<p>Bônus somados: ${sums}</p>`:''}</details>`;
  }
  function noticeBoxLoot(items,eventId){
    const rewards=new Map();
    for(const item of items){const reward=rewards.get(item.def);if(reward)reward.quantity++;else rewards.set(item.def,{item,quantity:1});}
    for(const [def,reward] of rewards)rewardNotice({...reward,eventId:eventId+':'+def});
  }
  function stackQuantityField(item,label){
    const quantity=MareInventoryBatch.quantity(item);
    return quantity>1&&!item.locked?`<label class="box-quantity">${label} <input type="number" data-stack-quantity required min="1" max="${Math.min(quantity,BAG_CAPACITY)}" step="1" value="1"></label>`:'';
  }
  function selectedStackQuantity(button){
    const input=button.closest('.op-detail-wrap').querySelector('[data-stack-quantity]');
    if(!input)return 1;
    return input.reportValidity()&&Number.isSafeInteger(input.valueAsNumber)?input.valueAsNumber:null;
  }
  function rewardConsumableDetail(item){
    const def=itemBase(item),booster=def.kind==='forge-booster',transfer=def.kind==='forge-transfer',quantity=MareInventoryBatch.quantity(item),bound=item.binding==='character'||!!item.boundToCharacter;
    const usable=!item.locked&&MareBossDungeons.owner(item,game);
    return `<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon rarity-${def.rarity}">${itemIcon(item.def,def.name)}</div><div><h3>${escapeHTML(def.name)}</h3><small>Consumível · Quantidade: ${quantity}</small></div></div><div class="op-detail-box"><p>${escapeHTML(def.description)}</p>${bound?'<p>Vinculado a este personagem · Não negociável</p>':''}${booster?'<p>Selecione este item no slot correspondente da aba Aprimorar. O consumo só acontece ao confirmar uma tentativa.</p>':''}</div>${booster||transfer?'':stackQuantityField(item,'Quantas abrir')}<button type="button" class="op-action primary" ${transfer?'data-open-forge-transfer':booster?'data-open-forge-booster':'data-open-reward-box'}="${escapeHTML(item.id)}" ${usable?'':'disabled'}>${booster||transfer?'USAR NA FORJA':quantity>1?'ABRIR CAIXAS':'ABRIR CAIXA'}</button><button type="button" class="op-action secondary" data-inv-lock="${escapeHTML(item.id)}">${item.locked?'DESBLOQUEAR':'BLOQUEAR'}</button><p class="op-sell-line">Origem: ${escapeHTML(item.origin||(transfer?'Mercado dos Mares':'Login Diário'))}.</p></div>`;
  }
  function openRewardBox(id,quantity){
    if(ONLINE_GAME)return onlineItemCommand('items.open-box',{itemId:id,quantity});
    if(suppressSave||!saveWriter.owner)return false;
    const result=MareRewardItems.openBox(game,id,itemDefs,Math.random,Date.now(),quantity);
    if(!result.ok){toast(result.message,'danger');return false;}
    if(!persistDungeonState(result.state))return false;
    game=result.state;selectedItem=result.item?.id||game.inventory.find(i=>i.id===id)?.id||null;inventoryFeedback=null;
    renderPanel();updateUI();
    const eventId='reward-box:'+id+':'+game.gold+':'+(result.item?.id||MareInventoryBatch.quantity(game.inventory.find(i=>i.id===id)));
    if(result.items.length)noticeBoxLoot(result.items,eventId);
    if(result.goldReward)rewardNotice({gold:result.goldReward,eventId});
    return true;
  }
  function pearlBoxDetail(item){
    const def=itemBase(item),quantity=MareInventoryBatch.quantity(item);
    const quantityControl=stackQuantityField(item,'Quantas abrir');
    return `<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon rarity-${def.rarity}">${itemIcon(item.def,def.name)}</div><div><h3>${escapeHTML(def.name)}</h3><small>Consumível · <span class="op-quantity">Quantidade: ${quantity}</span></small></div></div><div class="op-detail-box"><p>Contém uma Pérola Nível ${def.boxLevel}. O atributo é sorteado entre Força, Destreza, Vitalidade, Inteligência e Espírito, com 20% de chance para cada tipo.</p><p>Cada caixa aberta entrega uma pérola do mesmo nível, vinculada a este personagem.</p><p>Caixa vinculada ao personagem · Não negociável</p></div><p class="op-sell-line">Origem: ${escapeHTML(item.origin||'Impel Down')}.</p>${quantityControl}<button type="button" class="op-action primary" data-open-pearl-box="${escapeHTML(item.id)}" ${item.locked?'disabled':''}>${quantity>1?'ABRIR CAIXAS':'ABRIR CAIXA'}</button><button type="button" class="op-action secondary" data-inv-lock="${escapeHTML(item.id)}">${item.locked?'DESBLOQUEAR':'BLOQUEAR'}</button>${item.locked?'<p>Desbloqueie a caixa antes de abrir.</p>':''}</div>`;
  }
  function openPearlBox(id,quantity){
    if(ONLINE_GAME)return onlineItemCommand('items.open-box',{itemId:id,quantity});
    const result=MarePrison.openBox(game,id,itemDefs,Math.random,Date.now(),quantity);
    if(!result.ok){toast(result.message,'danger');return false;}
    const nextState=MareForge.migrate(result.state,itemDefs);
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(nextState));}
    catch{toast('Não foi possível salvar. Sua caixa foi preservada.','danger');return false;}
    game=nextState;selectedItem=result.item.id;inventoryFeedback=null;
    renderPanel();updateUI();noticeBoxLoot(result.items,'box:'+result.item.id);return true;
  }
  function pearlInventoryDetail(item){
    const p=MareForge.pearlOf(item,itemDefs);return `<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon rarity-${p.rarity}">${itemIcon(p.id,p.name)}</div><div><h3>${escapeHTML(p.name)}</h3><small>${rarityNames[p.rarity]} · Pérola · <span class="op-quantity">Quantidade: 1</span></small></div></div><div class="op-detail-box"><p>Concede +${p.level*2}% de ${MareForge.names[p.attribute]} quando instalada em um equipamento em uso. Os percentuais são somados antes de multiplicar o atributo total.</p><p>Multiplicador individual: ×${p.multiplier.toFixed(2)}.</p>${MareBossDungeons.bound(item)?'<p>Vinculada a este personagem · Não negociável</p>':''}</div><button type="button" class="op-action primary" data-open-imbue="${escapeHTML(item.id)}">FORJA</button><button type="button" class="op-action secondary" data-inv-lock="${escapeHTML(item.id)}">${item.locked?'DESBLOQUEAR':'BLOQUEAR'}</button><p class="op-sell-line">Origem: ${escapeHTML(item.origin||'Estoque anterior ou fusão na forja')}.</p></div>`;
  }

  // INVENTÁRIO V0.6 — layout RPG em três colunas, filtros e ações reais.
  function itemCategory(item){const def=itemBase(item),slot=def.slot;if(def.kind==='poneglyph')return 'consumables';if(def.kind==='guardian-material')return 'materials';if(def.kind==='visual-completo')return 'visuals';if(slot==='material'||['sword-fragment','sword-collection','haki-fragment','akuma-fragment','weapon-fragment'].includes(def.kind))return 'materials';if(MareAkuma.isFruit(item,itemDefs))return 'fruits';if(['pearl-box','epic-equipment-box','haki-book','xp-boost','drop-boost','change-class','change-faction','change-profession','reset-talents','reset-attributes','forge-booster','forge-transfer','berry-box','equipment-box'].includes(def.kind))return 'consumables';return slot==='pearl'?'pearls':slot==='weapon'?'weapons':'armor';}
  function itemPower(item){if(!MareForge.isGear(item,itemDefs)&&!MareAkuma.isFruit(item,itemDefs))return 0;const slot=MareAkuma.isFruit(item,itemDefs)?'akuma_no_mi':itemBase(item).slot,before={...game,equipment:{...game.equipment,[slot]:null}},after={...game,equipment:{...game.equipment,[slot]:item}};return getDerived(after).power-getDerived(before).power;}
  function tooltipItem(item,inspection=null){
    if(!item)return null;
    const def=itemBase(item),fruit=MareAkuma.isFruit(item,itemDefs),gear=MareForge.isGear(item,itemDefs);
    if(!fruit&&!gear&&(!def||def===itemDefs[0]))return null;
    const fruitData=fruit?MareAkuma.itemData(item,itemDefs):null;
    const stats=fruit?MareAkuma.bonusStats(item,itemDefs):gear?itemStats(item):{};
    const slot=fruit?'akuma_no_mi':def.slot;
    const className=slot==='weapon'?classes[def.type]?.name||def.type:null;
    const pearl=def.kind==='pearl'?MareForge.pearlOf(item,itemDefs):null;
    const binding=item.binding==='account'?'Vinculado à conta':inspection?(inspection.bound?'Vinculado ao personagem':''):
      MareBossDungeons.bound(item)?(MareBossDungeons.owner(item,game)?'Vinculado a este personagem':'Vinculado a outro personagem'):item.socketBindings?.some(Boolean)?'Pérola vinculada instalada · Remova para negociar':'';
    const power=inspection?(Number.isFinite(inspection.power)?inspection.power:null):(fruit||gear?itemPower(item):null);
    const description=(gear?'':def.description)||(pearl?`Concede +${Math.round(pearl.percent*100)}% de ${MareForge.names[pearl.attribute]} ao ser instalada.`:def.kind==='pearl-box'?'Contém uma pérola para usar na forja.':def.kind==='haki-book'?'Livro necessário para despertar a Vontade.':'');
    const equipmentSet=gear?window.MareEquipmentSetsUI?.itemModel(item,inspection?(inspection.equipment??null):MareForge.equipmentForLevel(game.equipment,itemDefs,game.level),itemDefs):null;
    return {durability:MareForge.hasDurability(item,itemDefs)?MareForge.durabilityOf(item):undefined,sockets:gear?item.sockets:undefined,icon:MareItemArt.path(item.def,def)||def.icon_path,kind:def.kind,quantity:MareInventoryBatch.quantity(item),binding,name:gear?MareForge.gearName(item,itemDefs):def.name,gear,family:item.generation?.family,potential:gear?item.potential:undefined,typeName:slotNames[slot]?.toLocaleLowerCase('pt-BR')||'item',rarity:itemRarity(item),rarityName:rarityNames[itemRarity(item)],level:item.level||1,requiredLevel:gear?MareForge.requiredLevel(item,itemDefs):undefined,levelAllowed:gear&&!inspection?MareForge.meetsLevelRequirement(item,itemDefs,game.level):undefined,rank:fruitData?.rank||def.rank,className,allowed:!className||def.type===(inspection?.classId??game.classId),stats,power,description:description+(fruitData?.physicalDamageReduction?' Intangibilidade Logia: −30% de dano físico. Ataques com Haki anulam essa redução.':''),origin:item.origin||'',slot,equipmentSet};
  }
  let backendFruitCatalog=null;
  function effectiveFruitCooldown(skill,id=MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id){return MareAttributeRules.cooldown(MareAkumaPassives.cooldown(skill.cooldown,id),MareCombatPolicy.fruitMeta(id,skill.key),getDerived());}
  function tooltipSkill(button){
    if(button.dataset.classSkill!==undefined){const s=classes[game.classId].skills[Number(button.dataset.classSkill)];return {key:String(Number(button.dataset.classSkill)+4),name:s.name,cooldown:MareAttributeRules.classCooldown(s,getDerived(),game.factionId),cost:s.cost,description:s.desc+(button.dataset.disabledReason?' '+button.dataset.disabledReason:'')};}
    const fruit=MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs),key=button.id==='skill3'?'3':button.id==='skill2'?'2':'1',active=currentFruitSkill(key);
    if(button.id==='zoanTransform')return {key:'T',name:game.zoanTransformed?'Retornar à forma humana':'Transformação Zoan',cooldown:0,cost:0,description:`Alterna entre a forma humana e ${fruit?.name||'a forma animal'}. Ataque básico transformado: +${Math.round((MareAkuma.zoanBasicMultiplier(fruit,true)-1)*100)}% de dano-base.`};
    if(fruit?.id===MareJiki.rules.id&&key==='1'&&session.jikiCharge){const v=MareJiki.chargeValues(jikiElapsed(session.jikiCharge));return {key,name:'Lançar Grande Devorador',cost:0,cooldown:0,description:'Arremessa a sucata acumulada: '+Math.round(v.multiplier*100)+'% de dano físico. Lançamento automático aos 6s. A recarga original continua contando.'};}
    if(fruit?.id===MareHoya.rules.id&&key==='1'&&hoyaActive())return {key,name:'Cancelar Gênio',cooldown:0,cost:0,description:'Encerra a invocação, o controle, o buff e a proteção. O personagem volta ao normal. A recarga original continua contando; reconjure quando ela terminar.'};
    if(MareRankA.has(fruit?.id)&&active)return {...active,resource:'Energia',cooldown:effectiveFruitCooldown(active,fruit.id)};
    if(active?.key===key){const backend=backendFruitCatalog?.[fruit.id]?.skills?.find(skill=>skill.key===key)||backendFruitCatalog?.[fruit.id]?.skill;return {key,name:fruit.id===MareHoya.rules.id&&key==='1'&&game.fruitCooldowns?.[MareHoya.rules.id+':1']?'Reconjurar Gênio':backend?.name||active.name,cooldown:effectiveFruitCooldown({...active,cooldown:backend?.cooldown??active.cooldown},fruit.id),cost:fruit.id===MareRankC.rules.mato.id&&key==='1'&&rankCFreeCasts()?0:backend?.cost??active.cost??0,costText:fruit.id===MareRankC.rules.mato.id&&key==='1'&&rankCFreeCasts()?'Gratuito · '+world.target.matoCharges+' cargas':null,resource:backend?.resource||'Energia',description:backend?.description||active.description||fruit.description,damageType:backend?.damage_type||active.damage_type||(['akuma_uma_uma','akuma_inu_dachshund'].includes(fruit.id)?'physical':'')};}
    if(key==='3')return null;
    const skill=classes[game.classId].skills[Number(key)-1];
    return {key,name:skill.name,cooldown:MareAttributeRules.classCooldown(skill,getDerived(),game.factionId),cost:skill.cost,resource:'Energia',description:skill.desc,damageType:game.classId==='strategist'?'magic':skill.type==='strike'||skill.type==='area'?'physical':''};
  }
  const gameTooltip=MareTooltips.attach(element=>{
    if(element.matches('[data-kairoseki-help],[data-voyage-xp-help]'))return {kind:'help',compact:true,description:element.dataset.helpText};
    if(element.hasAttribute('data-studio-help'))return {kind:'help',title:element.dataset.helpTitle,description:element.dataset.helpText};
    if(!game)return null;
    if(currentPanel==='market'&&element.dataset.marketItem)return marketUI?.tooltip(element.dataset.marketItem);
    if(element.hasAttribute('data-compendium-fruit'))return {kind:'compendium',fruit:MareCompendium.tooltip(game,element.dataset.compendiumFruit)};
    if(element.matches('[data-talent-select]')&&$('panelOverlay').classList.contains('talents-hd-mode'))return null;
    if(element.matches('#skill1,#skill2,#skill3,#classSkill1,#classSkill2,#zoanTransform')){if(element.classList.contains('hidden'))return null;const skill=tooltipSkill(element);return skill?{kind:'skill',skill}:null;}
    if(element.matches('[data-haki-toggle],[data-haki-cast]')){const id=element.dataset.hakiToggle||'conqueror',haki=MareHaki.catalog.find(entry=>entry.id===id);return haki?{kind:'skill',skill:{key:id==='armament'?'H':id==='observation'?'J':'K',name:haki.name,cooldown:id==='conqueror'?MareHaki.rules.kingCooldown:0,costText:haki.cost,description:haki.description,damageType:id==='conqueror'?'magic':''}}:null;}
    if(element.dataset.talentSelect){const tree=MareTalents.getTree(game.classId),id=element.dataset.talentSelect,node=MareTalents.nodes(game.classId).find(entry=>entry.id===id),special=[...(tree?.keystones||[]),...(tree?.ultimates||[])].find(entry=>entry.id===id);if(!node&&!special)return null;return {kind:'skill',skill:{passive:true,name:node?.name||special.name,description:node?MareTalents.describeNode(node):special.description}};}
    if(currentPanel==='myprofile'&&element.dataset.profileSlot){if(game.preferences?.hideItems)return null;const item=game.equipment?.[element.dataset.profileSlot];return item?{kind:'item',item:tooltipItem(item)}:null;}
    if(element.dataset.socialItem){
      const row=socialUI?.findItem(element.dataset.socialItem);
      if(row?.profileDetail)return {kind:'item',item:row.profileDetail};
      const detail=row&&tooltipItem(row.item);
      if(!detail)return null;
      const equipped=game.equipment?.[detail.slot];
      return {kind:'item',item:{...detail,quantity:row.qty,level:row.item.level,plus:row.item.plus,sockets:row.item.sockets},equipped:equipped&&equipped.id!==row.item.id?tooltipItem(equipped):null};
    }
    if(currentPanel==='forge'&&element.dataset.forgePiece){
      const piece=game.inventory.find(i=>i.id===element.dataset.forgePiece);
      const item=tooltipItem(piece);
      return item?{kind:'item',item:{...item,showLevel:true}}:null;
    }
    if(currentPanel!=='inventory')return null;
    if(inventorySelection.active&&element.hasAttribute('data-item'))return null;
    const potion=MareItemCatalog.potionVariants.find(p=>'virtual-'+p.id===element.dataset.item);
    if(potion)return {kind:'item',item:{name:potion.name,rarity:'uncommon',rarityName:'Incomum',level:1,stats:{},description:potionDescription(potion)}};
    const material=Object.values(MareItemCatalog.professionMaterials).find(m=>m.id===element.dataset.item);
    if(material)return {kind:'item',item:{...material,rarityName:'Incomum',level:1,stats:{}}};
    if(element.dataset.item===MareForge.itemFragment.id)return {kind:'item',item:{name:MareForge.itemFragment.name,rarity:'common',rarityName:'Comum',level:1,stats:{},description:MareForge.itemFragment.description}};
    const item=element.dataset.item?game.inventory.find(entry=>entry.id===element.dataset.item):element.dataset.invSlot?game.equipment[element.dataset.invSlot]:null;
    const data=tooltipItem(item);if(!data)return null;
    const equipped=element.dataset.item?game.equipment[data.slot]:null;
    return {kind:'item',item:data,equipped:equipped&&equipped.id!==item.id?tooltipItem(equipped):null};
  });
  function statDeltaHtml(before,after){
    return [['power','Poder'],['attack','Ataque'],['defense','Defesa'],['maxHP','Vida']].map(([key,label])=>({label,delta:after[key]-before[key]})).filter(r=>r.delta!==0).map(({label,delta})=>'<span class="delta-stat '+(delta>0?'positive':delta<0?'negative':'neutral')+'"><small>'+label+'</small><b>'+(Number.isFinite(delta)?(delta>0?'+':delta<0?'−':'')+fmt(Math.abs(delta)):'—')+'</b></span>').join('');
  }
  function recordEquipmentChange(before,slots,message){inventoryFeedback={before,after:getDerived(),slots:Array.isArray(slots)?slots:[slots],message,until:performance.now()+2500};}
  function activeEquipmentFeedback(){return inventoryFeedback&&inventoryFeedback.until>performance.now()?inventoryFeedback:null;}
  function isWeaponCompatible(item){return MareForge.isGear(item,itemDefs)&&MareForge.meetsLevelRequirement(item,itemDefs,game.level)&&(itemBase(item).slot!=='weapon'||itemBase(item).type===game.classId);}
  function sellPrice(item){return MareInventoryBatch.price(item)*MareInventoryBatch.quantity(item);}
  function inventoryEntries(){
    const items=game.inventory.map((item,index)=>({kind:'gear',item,index,id:item.id,category:itemCategory(item),name:itemBase(item).name,rarity:itemRarity(item),qty:MareInventoryBatch.quantity(item)}));
    for(const [index,potion] of MareItemCatalog.potionVariants.entries()){
      const qty=potionQuantity(potion);
      if(qty>0)items.push({kind:'potion',id:'virtual-'+potion.id,potion,category:'consumables',name:potion.name,rarity:'uncommon',qty,index:-1-index});
    }
    for(const [key,def] of Object.entries(MareItemCatalog.professionMaterials))if(game.services?.[key])items.push({...def,kind:'ingredient',key,qty:game.services[key],index:-8});
    if(game.materials>0)items.push({kind:'material',id:MareForge.itemFragment.id,category:MareForge.itemFragment.category,name:MareForge.itemFragment.name,rarity:MareForge.itemFragment.rarity,qty:game.materials,index:-3});
    let found=items.filter(entry=>{
      if(entry.category==='visuals')return false;
      const q=inventoryUI.query.trim().toLocaleLowerCase('pt-BR');
      return(!q||entry.name.toLocaleLowerCase('pt-BR').includes(q))&&(inventoryUI.category==='all'||inventoryUI.category===entry.category)&&(inventoryUI.rarity==='all'||inventoryUI.rarity===entry.rarity);
    });
    const rarityOrder={common:0,uncommon:1,rare:2,epic:3,legendary:4,supreme:5};
    found.sort((a,b)=>{
      if(inventoryUI.sort==='rarity')return (rarityOrder[b.rarity]??-1)-(rarityOrder[a.rarity]??-1)||a.name.localeCompare(b.name,'pt-BR');
      if(inventoryUI.sort==='power')return (b.kind==='gear'?itemPower(b.item):0)-(a.kind==='gear'?itemPower(a.item):0);
      if(inventoryUI.sort==='name')return a.name.localeCompare(b.name,'pt-BR');
      return (b.kind==='gear'?b.item.obtainedAt||0:0)-(a.kind==='gear'?a.item.obtainedAt||0:0)||b.index-a.index;
    });
    return found;
  }

  function itemIcon(key,name='',animatedSlot=false){
    const potion=key===potions.health.id?potions.health:key===potions.mana.id?potions.mana:null;
    const def=itemDefs[key],cosmetic=def?.kind==='visual-completo',label=name||potion?.name||def?.name||'Item';
    const hd=cosmetic?def.icon_path:window.MareItemArt?.path?.(key,potion||def);
    // Missing or stale registries must never restore retired item images or slot animations.
    if(typeof hd==='string'&&(cosmetic||window.MareItemArt?.isApprovedPath?.(hd)))return `<img class="item-icon item-icon-hd" src="${escapeHTML(hd)}" alt="${escapeHTML(label)}" draggable="false" decoding="async"${animatedSlot?' loading="lazy"':''}>`;
    return `<svg class="item-icon" viewBox="0 0 64 64" role="img" aria-label="${escapeHTML(label+' · Imagem indisponível')}"><path d="M32 12 52 32 32 52 12 32Z" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
  }
  function drawCharacterStatusPreview(){
    const canvas=$('characterSprite');
    if(canvas&&game)drawEquippedPortrait(canvas,'character-status');
  }
  function drawEquippedPortrait(canvas,consumer){
    const c=canvas.getContext('2d');
    const player=MarePlayerVisual.portraitPlayer(game.zoanTransformed?{...game,zoanTransformed:false}:game);
    c.clearRect(0,0,canvas.width,canvas.height);
    const fullSkin=MareVisualCompletoRenderer.equipped(player);
    const drawn=lobby96.drawWorldPortrait(c,player,{
      consumer,zoom:2,y:canvas.height-20,
      fit:consumer==='inventory',worldPose:consumer==='inventory',time:consumer==='inventory'?world.time:0
    });
    const renderer=drawn?(fullSkin?'visual-completo':'player-v6'):'pending-v6';
    if(canvas.dataset.avatarRenderer!==renderer)canvas.dataset.avatarRenderer=renderer;
  }
  let inventoryAvatarLast=null;
  function drawInventoryAvatar(canvas,{force=false}={}){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    const tick=Math.floor(world.time*10);
    if(!force&&inventoryAvatarLast?.canvas===canvas&&inventoryAvatarLast.width===width&&inventoryAvatarLast.height===height&&inventoryAvatarLast.tick===tick)return;
    inventoryAvatarLast={canvas,width,height,tick};
    if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
    drawEquippedPortrait(canvas,'inventory');
  }
  function materialIcon(key){return '<img class="item-icon item-icon-hd" alt="" src="assets/ui/profession-daily/'+key+'.webp">';}
  function invSymbol(entry){if(entry.kind==='ingredient')return materialIcon(entry.key);return itemIcon(entry.kind==='gear'?entry.item.def:entry.potion?.iconId||entry.kind,entry.name,true);}
  function invSlotHtml(slot){
    const item=game.equipment[slot],selected=item&&selectedItem===item.id, rarity=item?itemRarity(item):'';
    return `<button type="button" class="op-equip-slot ${activeEquipmentFeedback()?.slots.includes(slot)?'recent-equip':''} ${item?'filled rarity-'+rarity:''} ${selected?'selected':''}" data-inv-slot="${slot}" aria-label="${slotNames[slot]}${item?' · '+escapeHTML(itemBase(item).name):' · Vazio'}"><span class="op-slot-label">${slot==='weapon'?'ARMA':slotNames[slot]}</span><span class="op-slot-frame"><span class="op-slot-icon">${item?itemIcon(item.def,itemBase(item).name,true):'<span class="empty-slot-mark">·</span>'}</span>${item?.locked?'<span class="op-item-lock" role="img" aria-label="Item bloqueado"></span>':''}${item?`${Number.isFinite(item.plus)&&item.plus!==0?`<span class="op-slot-refine">${item.plus>0?'+':''}${item.plus}</span>`:''}${slot==='akuma_no_mi'?`<span class="op-slot-power">Rank ${escapeHTML(MareAkuma.itemData(item,itemDefs)?.rank||'?')}</span>`:`<span class="op-slot-power">${fmt(itemPower(item))}</span>`}`:''}</span></button>`;
  }
  function invSelected(){
    for(const potion of MareItemCatalog.potionVariants)
      if(selectedItem==='virtual-'+potion.id&&potionQuantity(potion)>0)return {kind:'potion',id:selectedItem,potion,potionKind:potion.kind};
    for(const [key,def] of Object.entries(MareItemCatalog.professionMaterials))if(selectedItem===def.id&&game.services?.[key])return {kind:'ingredient',key,id:selectedItem};
    if(selectedItem===MareForge.itemFragment.id&&game.materials>0)return {kind:'material',id:MareForge.itemFragment.id};
    const item=getInventoryItem(selectedItem);
    return item?{kind:'gear',item,id:item.id}:null;
  }
  const inventorySelection={active:false,ids:new Set()};
  const itemControls=globalThis.MareInventoryControls?.mount({
    body:$('dialogBody'),bag:()=>game.inventory,defs:itemDefs,select:selectInventoryItem,
    command:onlineItemCommand,online:()=>!!ONLINE_GAME,active:()=>inventorySelection.active,
    multi(ids,toggle){
      const present=new Set(game.inventory.map(i=>i.id));
      inventorySelection.active=true;
      for(const id of ids)if(present.has(id)){
        if(toggle&&inventorySelection.ids.has(id))inventorySelection.ids.delete(id);
        else inventorySelection.ids.add(id);
      }
      renderPanel();
    }
  });
  function batchPlan(){return MareInventoryBatch.preview(game,[...inventorySelection.ids],itemDefs);}
  function batchSummary(){const p=batchPlan();return {...p,fingerprint:JSON.stringify([p.fingerprint,ONLINE_GAME?.data?.online.state.version]),costs:p.rows.map(r=>({name:r.name,needed:r.quantity,available:r.quantity,remaining:0,detail:r.unitPrice+' Berry/unidade · '+r.total+' Berry'})),result:p.total+' Berry serão creditados.',notice:'A seleção de uma pilha vende todas as unidades indicadas.'};}
  async function runBatch(action){const ids=[...inventorySelection.ids],plan=batchPlan();if(!ids.length)return false;
    if(action==='sell'&&plan.error){toast(plan.error,'danger');return false;}
    if(ONLINE_GAME){const ok=await onlineItemCommand(action==='sell'?'items.sell-batch':'items.lock-batch',action==='sell'?{items:plan.items}:{itemIds:ids,locked:action==='lock'});if(!ok)return false;}
    else{if(suppressSave||!saveWriter.owner)return false;const next=structuredClone(game);if(action==='sell'){const wanted=new Set(ids);next.inventory=next.inventory.filter(i=>!wanted.has(i.id));next.gold+=plan.total;next.stats.goldEarned+=plan.total;}else for(const id of ids){const item=next.inventory.find(i=>i.id===id);if(!item)return false;item.locked=action==='lock';}try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{toast('Falha ao salvar. Nenhum item foi alterado.','danger');return false;}game=next;}
    inventorySelection.ids.clear();renderPanel();updateUI();toast(action==='sell'?'Itens vendidos em uma única operação.':'Bloqueios atualizados.','good');return true;
  }
  function selectInventoryBatch(scope){
    if(scope!=='all'&&scope!=='equipment'&&!Object.hasOwn(rarityNames,scope))return false;
    const items=game.inventory.filter(item=>!MareVisualCompleto.isVisual(item,itemDefs)&&
      (scope==='all'||MareForge.isGear(item,itemDefs)&&(scope==='equipment'||itemRarity(item)===scope)));
    inventorySelection.active=true;
    inventorySelection.ids.clear();
    for(const item of items)inventorySelection.ids.add(item.id);
    return true;
  }
  function batchButton(action,label,disabled=false,hint=''){
    return '<button type="button" class="batch-button" id="inventory-batch-'+action+'" data-batch="'+action+'"'+(disabled?' disabled':'')+(hint?' title="'+escapeHTML(hint)+'" aria-label="'+escapeHTML(hint)+'"':'')+'>'+label+'</button>';
  }
  function batchToolbar(shown){
    const {active,ids}=inventorySelection;
    if(!active)return '<div class="inventory-batch-toolbar">'+batchButton('toggle','Selecionar itens')+'</div>';
    const items=game.inventory.filter(item=>ids.has(item.id));
    if(items.length!==ids.size){
      const present=new Set(items.map(item=>item.id));
      for(const id of ids)if(!present.has(id))ids.delete(id);
    }
    const page=shown.filter(entry=>entry.item);
    const marked=page.filter(entry=>ids.has(entry.id)).length;
    const outside=ids.size-marked;
    const units=items.reduce((sum,item)=>sum+MareInventoryBatch.quantity(item),0);
    const count=ids.size===1?'1 selecionado':ids.size+' selecionados';
    const extra=[units>ids.size?units.toLocaleString('pt-BR')+' un.':'',outside?outside+' fora da página':''].filter(Boolean).join(' · ');
    const status=ids.size?'<strong>'+count+'</strong>'+(extra?'<small>'+extra+'</small>':''):'Nenhum selecionado';
    const bag=game.inventory.filter(item=>!MareVisualCompleto.isVisual(item,itemDefs));
    const equipment=bag.filter(item=>MareForge.isGear(item,itemDefs));
    const rarityOptions=Object.entries(rarityNames).map(([id,label])=>{
      const total=equipment.filter(item=>itemRarity(item)===id).length;
      return '<option value="'+id+'"'+(total?'':' disabled')+'>'+label+' ('+total+')</option>';
    }).join('');
    const rarityPicker='<select id="inventory-batch-rarity" name="batchRarity" aria-label="Selecionar equipamentos por raridade em toda a mochila"'+(equipment.length?'':' disabled')+'><option value="" selected disabled>Por raridade</option><option value="equipment">Todos os equipamentos ('+equipment.length+')</option>'+rarityOptions+'</select>';
    const plan=batchPlan();
    const help='Página adiciona os itens visíveis. Todos seleciona a mochila inteira. Por raridade seleciona apenas equipamentos, em todas as páginas. Todos e Por raridade substituem a seleção anterior. Venda até '+MareInventoryBatch.maxSaleItems+' itens por vez. Cada pilha conta como 1 item e é vendida inteira.'+(ids.size&&plan.error?' Venda indisponível: '+plan.error:'');
    const actions=ids.size?'<div class="batch-actions">'+batchButton('details','Detalhes')+
      (items.some(item=>!item.locked)?batchButton('lock','Bloquear'):'')+
      (items.some(item=>item.locked)?batchButton('unlock','Desbloquear'):'')+
      (items.length&&items.every(i=>MareForge.dismantleReturn(i,game,itemDefs)>0)?batchButton('dismantle','Forja',false,'Revisar os selecionados na forja'):'')+
      batchButton('sell','Vender',!!plan.error,plan.error?'Venda indisponível: '+plan.error:'Vender por '+plan.total.toLocaleString('pt-BR')+' Berry')+'</div>':'';
    return '<section class="inventory-batch-toolbar is-active" aria-label="Seleção de itens">'+
      '<div class="batch-heading"><span role="status" aria-live="polite">'+status+'</span><span class="batch-heading-actions">'+compactHudHelp('inventoryBatchHelp',ids.size&&plan.error?'Seleção e venda indisponível':'Seleção de itens',help)+batchButton('toggle','Sair')+'</span></div>'+
      '<div class="batch-tools">'+batchButton('page','Página',marked===page.length,'Adicionar os '+page.length+' itens desta página')+
      batchButton('all','Todos',!bag.length||bag.every(item=>ids.has(item.id)),'Selecionar todos os '+bag.length+' itens da mochila')+rarityPicker+
      batchButton('clear','Limpar',!ids.size)+'</div>'+actions+(ids.size>MareInventoryBatch.maxSaleItems?'<p class="batch-sale-limit" role="status">No máximo '+MareInventoryBatch.maxSaleItems+' itens por venda. Você selecionou '+ids.size+'. Reduza a seleção para vender.</p>':'')+'</section>';
  }

  function inventoryTopbar(visual=false){
    return `<div class="op-topbar">
      <div class="op-title-banner"><h2><img src="assets/ui/inventory-final/icons/bag.png" alt=""> Inventário</h2></div>
      <div class="op-top-actions"><kbd>[I]</kbd><button type="button" class="op-close" data-close-panel aria-label="Fechar inventário">${inventoryIcon('close')}</button></div>
      <nav class="op-section-nav" aria-label="Seções do inventário"><a href="#inventory-equipment" data-inv-section="equipment">${visual?'Visual':'Equipamentos'}</a><a href="#inventory-bag" data-inv-section="bag">${visual?'Coleção':'Mochila'}</a><a href="#inventory-detail" data-inv-section="detail">Detalhes</a></nav>
    </div>`;
  }

  function inventoryTabs(){
    const tabs=[['equipment','Equipamento','equipment'],['visual','Visual','eye']];
    return '<div class="op-tabs" aria-label="Apresentação do personagem">'+tabs.map(([id,label,icon])=>{
      const active=inventoryUI.tab===id;
      return `<button type="button" data-inv-tab="${id}" class="${active?'active':''}" aria-pressed="${active}">${inventoryIcon(icon)}<span>${label}</span></button>`;
    }).join('')+'</div>';
  }

  function inventoryAvatar(){
    const faction=factions[game.factionId]||factions.pirate;
    const factionId=factions[game.factionId]?game.factionId:'pirate';
    return `<div class="op-avatar-stage"><canvas id="inventorySprite" width="180" height="220" aria-label="Visual atual do personagem"></canvas>${MareHeadgear.button(game)}</div>
      <div class="op-avatar-meta"><strong><img src="assets/ui/faction-emblems/${escapeHTML(factionId)}.png" alt="${escapeHTML(faction.name)}"> ${escapeHTML(game.name)}</strong><span>Nível ${game.level}</span><span>Classe: ${escapeHTML(classes[game.classId].name.replace(' / ',' · '))}</span></div>`;
  }

  const visualSlotNames={head:'Cabeça',coat:'Peitoral',legs:'Calça',gloves:'Luva',boots:'Bota',weapon:'Arma',visual_completo:'Visual Completo'};

  function visualInventoryModel(){
    const state=MareCosmetics.normalize(game.cosmetics);
    const appearance=MareCharacterAppearance.read(game);
    const cosmetics=state.owned.map(id=>MareCosmetics.get(id)).filter(def=>MareCosmetics.available(def,appearance));
    const equipped=Object.fromEntries(cosmetics.filter(def=>state.equipped[def.slot]===def.id).map(def=>[def.slot,def]));
    const complete=game.inventory.filter(item=>MareVisualCompleto.isVisual(item,itemDefs));
    return {appearance,cosmetics,equipped,complete,full:game.equipment.visual_completo,
      available:!ONLINE_GAME||!!ONLINE_GAME.data?.online.cosmetics};
  }

  function cosmeticIcon(def){
    return `<img class="item-icon item-icon-hd" src="${escapeHTML(def.icon)}" alt="" draggable="false" decoding="async">`;
  }

  function visualSelectionMarkup(kind,id,label){
    const selected=visualInventoryUI.selection?.kind===kind&&visualInventoryUI.selection.id===id;
    return {selected,attrs:`data-inv-visual-kind="${kind}" data-inv-visual-id="${escapeHTML(id)}" aria-label="${escapeHTML(label)}" aria-pressed="${selected}"`};
  }

  function cosmeticSlotHtml(slot,model){
    const full=slot==='visual_completo';
    const item=full?model.full:model.equipped[slot];
    const label=visualSlotNames[slot];
    const {selected,attrs}=visualSelectionMarkup(item?(full?'full':'cosmetic'):'slot',item?.id??slot,
      label+' · '+(item?(full?itemBase(item).name:item.name):'Vazio'));
    const art=item?(full?itemIcon(item.def,itemBase(item).name):cosmeticIcon(item)):'<span class="empty-slot-mark" aria-hidden="true">·</span>';
    return `<button type="button" class="op-equip-slot op-cosmetic-slot ${item?'filled':''} ${selected?'selected':''} ${full?'op-full-visual-slot':''}" ${attrs} ${full?'data-inv-slot="visual_completo"':''}>
      <span class="op-slot-label">${label}</span><span class="op-slot-frame"><span class="op-slot-icon">${art}</span></span></button>`;
  }

  function visualInventoryDetail(model){
    const selection=visualInventoryUI.selection;
    if(selection?.kind==='full'){
      const item=getInventoryItem(selection.id);
      if(MareVisualCompleto.isVisual(item,itemDefs))return visualItemDetail(item);
    }
    const def=selection?.kind==='cosmetic'?model.cosmetics.find(option=>option.id===selection.id):null;
    if(!def){
      const title=selection?.kind==='slot'?visualSlotNames[selection.id]:'Nenhum visual selecionado';
      const hint=selection?.kind==='slot'?'Nenhum visual equipado neste espaço.':'Escolha um visual da coleção ou um espaço equipado.';
      return `<div class="op-detail-wrap op-detail-empty"><div class="op-detail-icon empty">${inventoryIcon('eye')}</div><div><h3>${escapeHTML(title)}</h3><small>${hint}</small></div></div>`;
    }
    const equipped=model.equipped[def.slot]?.id===def.id;
    const action=equipped?'unequip':'equip';
    return `<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon">${cosmeticIcon(def)}</div>
      <div><h3>${escapeHTML(def.name)}</h3><small>${escapeHTML(visualSlotNames[def.slot])}${equipped?(model.full?' · Equipado · Encoberto':' · Equipado'):''}</small></div></div>
      <p class="op-cosmetic-scope">Cosmético — altera apenas a aparência</p>
      ${def.description?`<p>${escapeHTML(def.description)}</p>`:''}
      <div class="op-item-actions"><button type="button" class="op-action primary" data-inv-cosmetic-action="${action}" data-cosmetic-id="${escapeHTML(def.id)}" data-cosmetic-slot="${escapeHTML(def.slot)}" ${cosmeticActionAvailable(model)?'':'disabled'}>
        ${inventoryIcon(equipped?'remove':'equip')}<span>${equipped?'RETIRAR':'EQUIPAR'}</span></button></div></div>`;
  }

  function renderVisualInventory(body){
    const model=visualInventoryModel();
    const visibleStock=model.cosmetics.concat(model.complete);
    const buttons=visibleStock.map(item=>{
      const full=MareVisualCompleto.isVisual(item,itemDefs);
      const def=full?itemBase(item):item;
      const label=visualSlotNames[full?'visual_completo':def.slot];
      const {selected,attrs}=visualSelectionMarkup(full?'full':'cosmetic',item.id,def.name+' · '+label);
      const equipped=!full&&model.equipped[def.slot]?.id===def.id;
      return `<button type="button" class="op-cosmetic-tile ${selected?'selected':''}" ${attrs}>
        ${full?itemIcon(item.def,def.name):cosmeticIcon(def)}<span><strong>${escapeHTML(def.name)}</strong><small>${label}${equipped?(model.full?' · Encoberto':' · Em uso'):''}</small></span></button>`;
    }).join('');
    const equipped=Object.keys(model.equipped).length;
    const count=visibleStock.length+(model.full?1:0);
    body.innerHTML=`<div class="op-inventory-shell ui-hd" data-inv-view="visual">
      ${inventoryTopbar(true)}
      <div class="op-body-grid">
        <section id="inventory-equipment" tabindex="-1" class="hd-frame op-panel op-character-panel">
          ${inventoryHeading('VISUAL')}${inventoryTabs()}
          <div class="op-character-core op-cosmetic-core">
            <div class="op-equip-side left">${['head','coat','legs'].map(slot=>cosmeticSlotHtml(slot,model)).join('')}</div>
            <div class="op-avatar-column">${inventoryAvatar()}</div>
            <div class="op-equip-side right">${['gloves','boots','weapon','visual_completo'].map(slot=>cosmeticSlotHtml(slot,model)).join('')}</div>
          </div>
          <output class="op-cosmetic-equipped">${equipped} / ${MareCosmetics.slots.length} espaços cosméticos em uso${model.full?'<span>Os cosméticos individuais estão encobertos pelo Visual Completo.</span>':''}</output>
        </section>
        <section id="inventory-bag" tabindex="-1" class="hd-frame op-panel op-bag-panel">
          <div class="op-panel-head"><div class="op-head-left">${inventoryIcon('shirt')}<h3>COLEÇÃO VISUAL</h3></div>
            <span class="op-cosmetic-count" role="status">${count} ${count===1?'visual':'visuais'}</span></div>
          <div class="op-cosmetic-grid">${buttons||'<p>Nenhum visual disponível na coleção.</p>'}</div>
        </section>
        <section id="inventory-detail" tabindex="-1" class="hd-frame op-panel op-detail-panel">
          ${inventoryHeading('DETALHES DO VISUAL')}${visualInventoryDetail(model)}
        </section>
      </div>
    </div>`;
  }

  function selectVisualInventory(kind,id){
    visualInventoryUI.selection={kind,id};
    for(const button of $('dialogBody').querySelectorAll('[data-inv-visual-kind]')){
      const selected=button.dataset.invVisualKind===kind&&button.dataset.invVisualId===id;
      button.classList.toggle('selected',selected);
      button.setAttribute('aria-pressed',String(selected));
    }
    $('inventory-detail').innerHTML=inventoryHeading('DETALHES DO VISUAL')+visualInventoryDetail(visualInventoryModel());
    layoutInventoryDetail();
  }

  // An in-flight command changes action availability, not the contents of the bag.
  function syncInventoryActions(){
    const panel=$('inventory-detail');if(!panel)return;
    const cosmetic=panel.querySelector('[data-inv-cosmetic-action]');
    if(cosmetic){
      const disabled=!cosmeticActionAvailable({available:!!ONLINE_GAME.data?.online.cosmetics});
      if(cosmetic.disabled!==disabled)cosmetic.disabled=disabled;
    }
    const potion=panel.querySelector('[data-inv-use-potion]');
    if(potion){
      const stats=getDerived();
      const full=potion.dataset.invUsePotion==='mana'?game.energy>=stats.maxEnergy:game.hp>=stats.maxHP;
      if(potion.disabled!==full)potion.disabled=full;
    }
    const reset=panel.querySelector('[data-use-point-reset]');
    if(reset){
      const plan=pointResetStatus(reset.dataset.usePointReset);
      if(reset.disabled!==!plan.ok)reset.disabled=!plan.ok;
      const notice=panel.querySelector('[data-reset-notice]');
      if(notice&&notice.dataset.resetNotice!==(plan.message||'')){
        notice.dataset.resetNotice=plan.message||'';
        notice.hidden=!plan.message;
        notice.innerHTML=plan.message?MareUI.notice({text:plan.message,tone:'info'}):'';
      }
    }
  }
  function cosmeticActionAvailable(model){
    return model.available&&(ONLINE_GAME?
      ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending:!!saveWriter.owner&&!suppressSave);
  }
  async function changeCosmetic(action,payload){
    const model=visualInventoryModel();
    if(!cosmeticActionAvailable(model))return;
    if(action==='equip'&&!model.cosmetics.some(def=>def.id===payload.cosmeticId))return;
    if(action==='unequip'&&!model.equipped[payload.slot])return;
    if(ONLINE_GAME)return onlineItemCommand('cosmetics.'+action,payload);
    try{
      const cosmetics=MareCosmetics.execute(game.cosmetics,'cosmetics.'+action,payload,model.appearance);
      commitVisual({ok:true,state:{...game,cosmetics}});
    }catch{
      toast('Não foi possível alterar este visual.','danger');
    }
  }
  function renderInventory(body){
    itemControls?.close();
    const scroll=body.querySelector('.op-inventory-shell')?MareKaizokuGuide.inventoryScroll(body):null;
    const overlay=$('panelOverlay');overlay.classList.add('inventory-mode','pirate-hd');
    const headMeta=$('inventoryHeadMeta');if(headMeta)headMeta.classList.add('hidden');
    if(inventoryUI.tab==='visual'){
      renderVisualInventory(body);
      finishInventoryRender(body,false);
      MareKaizokuGuide.restoreInventoryScroll(body,scroll);
      return;
    }
    const {pageSize:BAG_PER_PAGE}=inventoryGridLayout();
    if(inventoryUI.pageSize&&inventoryUI.pageSize!==BAG_PER_PAGE)inventoryUI.page=MareUI.inventoryPageAtResize(inventoryUI.page,inventoryUI.pageSize,BAG_PER_PAGE);
    inventoryUI.pageSize=BAG_PER_PAGE;
    const selected=invSelected();
    if(!selected||MareVisualCompleto.isVisual(selected.item,itemDefs))selectedItem=game.equipment.weapon?.id||game.inventory.find(item=>!MareVisualCompleto.isVisual(item,itemDefs))?.id||(game.potions>0?'virtual-potion':game.manaPotions>0?'virtual-mana-potion':game.materials>0?MareForge.itemFragment.id:null);
    const stats=getDerived();
    const filterCategories=[['all','Categorias'],['weapons','ARMAS'],['armor','ARMADURAS'],['fruits','AKUMA NO MI'],['consumables','CONSUMÍVEIS'],['materials','MATERIAIS'],['pearls','PÉROLAS']];
    const all=inventoryEntries();const pages=Math.max(1,Math.ceil(all.length/BAG_PER_PAGE));inventoryUI.page=Math.min(inventoryUI.page,pages-1);
    const shown=all.slice(inventoryUI.page*BAG_PER_PAGE,(inventoryUI.page+1)*BAG_PER_PAGE);
    const slots=shown.map(entry=>{
      const selected=inventorySelection.active?inventorySelection.ids.has(entry.id):selectedItem===entry.id; const item=entry.item; const icon=invSymbol(entry);
      return `<button class="op-item rarity-${entry.rarity} ${inventorySelection.active&&selected?'batch-selected':''} ${selected?'selected':''}" type="button" aria-pressed="${selected}" aria-label="${escapeHTML(entry.name)}${rarityNames[entry.rarity]?` · ${rarityNames[entry.rarity]}`:''}" id="bag-item-${escapeHTML(entry.id)}" data-item="${escapeHTML(entry.id)}" ${!inventorySelection.active&&item&&(MareForge.isGear(item,itemDefs)||MareInventoryBatch.canArrange(item,itemDefs))?'draggable="true" data-bag-drag':''} ${inventorySelection.active&&!item?'aria-disabled="true" title="Use os controles individuais deste item."':''} ${!inventorySelection.active&&item&&MareAkuma.isFruit(item,itemDefs)?'draggable="true" data-fruit-drag="'+escapeHTML(item.id)+'"':''}>${inventorySelection.active&&item?'<span class="batch-marker" aria-hidden="true">'+(selected?'✓':'')+'</span>':''}<span class="op-item-icon">${icon}</span>${item&&item.plus?`<span class="op-item-refine">+${item.plus}</span>`:''}${item&&item.locked?'<span class="op-item-lock" role="img" aria-label="Item bloqueado"></span>':''}${entry.qty>1?`<span class="op-item-qty">x${entry.qty}</span>`:''}</button>`;
    }).join('') + Array.from({length:BAG_PER_PAGE-shown.length},()=>'<span class="op-item empty" aria-hidden="true"></span>').join('');
    const sel=invSelected(); const detail=inventoryDetail(sel);
    const left=inventorySlotsLeft.map(invSlotHtml).join('')+'<span class="op-equip-spacer" aria-hidden="true"></span>'; const right=inventorySlotsRight.filter(slot=>slot!=='akuma_no_mi').map(invSlotHtml).join('');
    const tab=inventoryUI.tab,feedback=activeEquipmentFeedback();
    const avatarExtra=tab==='style'?`<div class="op-avatar-note"><strong>ESTILO</strong><p>${escapeHTML(classes[game.classId].skills[0].name)} · ${escapeHTML(classes[game.classId].skills[1].name)}</p></div>`:'';
    body.innerHTML=`<div class="op-inventory-shell ui-hd">
      ${inventoryTopbar()}
      <div class="op-body-grid">
        <section id="inventory-equipment" tabindex="-1" class="hd-frame op-panel op-character-panel">
          ${inventoryHeading('EQUIPAMENTO')}${inventoryTabs()}
          <div class="op-character-core">
            <div class="op-equip-side left">${left}</div>
            <div class="op-avatar-column">
              ${inventoryAvatar()}
              ${avatarExtra}
            </div>
            <div class="op-equip-side right">${right}</div>
          </div>
          <div class="op-character-summary">
            <div class="op-power-banner ${feedback?'power-updated':''}">${inventoryIcon('power')}<label>PODER TOTAL</label><b>${fmt(stats.power)}</b></div>
              <div class="op-stats-list"><div>${inventoryIcon('heart')}<span>Vida</span><b>${fmt(stats.maxHP)}</b></div><div>${inventoryIcon('attack')}<span>Ataque</span><b>${fmt(stats.attack)}</b></div><div>${inventoryIcon('shield')}<span>Defesa</span><b>${fmt(stats.defense)}</b></div></div>
          </div>
          <div id="inventorySetSummary"></div>
          ${feedback?`<output class="op-equip-feedback" aria-live="polite">${escapeHTML(feedback.message)}<span>${statDeltaHtml(feedback.before,feedback.after)}</span></output>`:''}<div class="op-fruit-equipped">${invSlotHtml('akuma_no_mi')}<div><strong>AKUMA NO MI</strong><span>${escapeHTML(MareAkuma.itemData(game.equipment.akuma_no_mi,itemDefs)?.name||'Nenhuma fruta equipada')}</span></div></div>
          <label class="op-hide-check"><input type="checkbox" id="invHideProfile" ${game.preferences?.hideItems?'checked':''}><span>Ocultar itens no perfil</span></label>
        </section>
        <section id="inventory-bag" tabindex="-1" class="hd-frame op-panel op-bag-panel">
          <div class="op-panel-head"><div class="op-head-left">${inventoryIcon('bag')}<h3>MOCHILA</h3></div><select id="invRarity" aria-label="Filtro de raridade">${[['all','Todas'],['common','Comum'],['uncommon','Incomum'],['rare','Raro'],['epic','Épico'],['legendary','Lendário'],['supreme','Supremo']].map(([v,l])=>`<option value="${v}" ${inventoryUI.rarity===v?'selected':''}>${l}</option>`).join('')}</select><button type="button" class="op-best-btn" data-auto-equip>${inventoryIcon('power')}<span>EQUIPAR MELHORES</span></button></div>
          <div class="op-tool-row"><label class="op-search">${inventoryIcon('search')}<input id="invSearch" type="search" aria-label="Buscar item pelo nome" placeholder="Buscar por item…" value="${escapeHTML(inventoryUI.query)}" autocomplete="off"></label><select id="invCategory" aria-label="Categorias">${filterCategories.map(([id,label])=>`<option value="${id}" ${inventoryUI.category===id?'selected':''}>${label}</option>`).join('')}</select><select id="invSort" aria-label="Ordenação"><option value="recent" ${inventoryUI.sort==='recent'?'selected':''}>Recentes</option><option value="rarity" ${inventoryUI.sort==='rarity'?'selected':''}>Raridade</option><option value="power" ${inventoryUI.sort==='power'?'selected':''}>Maior poder</option><option value="name" ${inventoryUI.sort==='name'?'selected':''}>Nome (A–Z)</option></select></div>
          ${batchToolbar(shown)}<div class="op-grid-wrap"><div class="op-grid">${slots}</div></div>
          <div class="op-pagination"><div class="op-bag-capacity">${inventoryIcon('bag')}<b>${game.inventory.length} / ${BAG_CAPACITY}</b></div><span class="op-page-count">${all.length?inventoryUI.page*BAG_PER_PAGE+1:0}–${Math.min((inventoryUI.page+1)*BAG_PER_PAGE,all.length)} de ${all.length}</span><button type="button" data-inv-page="${inventoryUI.page-1}" ${inventoryUI.page===0?'disabled':''} aria-label="Página anterior">${inventoryIcon('previous')}</button>${Array.from({length:pages},(_,n)=>`<button type="button" data-inv-page="${n}" class="${n===inventoryUI.page?'active':''}">${n+1}</button>`).join('')}<button type="button" data-inv-page="${inventoryUI.page+1}" ${inventoryUI.page===pages-1?'disabled':''} aria-label="Próxima página">${inventoryIcon('next')}</button></div>
        </section>
        <section id="inventory-detail" tabindex="-1" class="hd-frame op-panel op-detail-panel">${inventoryHeading('DETALHES DO ITEM')}${detail}</section>
      </div>
    </div>`;
    finishInventoryRender(body,true);
    MareKaizokuGuide.restoreInventoryScroll(body,scroll);
  }
  const mobileHud=matchMedia('(max-width: 760px), (max-width: 950px) and (max-height: 520px)');
  const inventorySectionScroll=new Map();
  function showInventorySection(section,focus=false){
    const shell=$('dialogBody').querySelector('.op-inventory-shell');
    if(!shell)return;
    const previous=shell.dataset.mobileSection,grid=shell.querySelector('.op-body-grid');
    const sectionNode=id=>shell.querySelector('#inventory-'+id);
    if(mobileHud.matches&&previous&&previous!==section)inventorySectionScroll.set(previous,[grid.scrollTop,sectionNode(previous)?.scrollTop??0]);
    inventoryUI.mobileSection=section;
    shell.dataset.mobileSection=section;
    if(mobileHud.matches&&previous!==section){
      const [top,panelTop]=inventorySectionScroll.get(section)??[0,0];
      grid.scrollTop=top;
      const node=sectionNode(section);
      if(node)node.scrollTop=panelTop;
    }
    if(focus&&section==='detail'){
      const content=shell.querySelector('.op-detail-content');
      if(content)content.scrollTop=0;
    }
    for(const link of shell.querySelectorAll('[data-inv-section]')){
      if(mobileHud.matches&&link.dataset.invSection===section)link.setAttribute('aria-current','true');
      else link.removeAttribute('aria-current');
    }
    if(focus)shell.querySelector('#inventory-'+section)?.focus({preventScroll:true});
  }
  mobileHud.addEventListener('change',()=>{
    if(currentPanel==='inventory')showInventorySection(inventoryUI.mobileSection);
  });

  function finishInventoryRender(body,observeGrid){
    if(ONLINE_GAME?.data?.online.originalInventory)onlineInventoryStamp=currentInventoryStamp();
    showInventorySection(inventoryUI.mobileSection);
    layoutInventoryDetail();
    body.querySelector('.op-inventory-shell').toggleAttribute('data-visual-tab',inventoryUI.tab==='visual');
    syncEquipButton();
    inventoryGridObserver?.disconnect();
    if(observeGrid){
      inventoryGridObserver=new ResizeObserver(scheduleInventoryGrid);
      inventoryGridObserver.observe(body.querySelector('.op-grid-wrap'));
    }
    const preview=$('inventorySprite');
    const redraw=()=>{if(currentPanel==='inventory'&&preview.isConnected)drawInventoryAvatar(preview,{force:true});};
    redraw();
    if(preview.dataset.avatarRenderer==='pending-v6')void lobby96.ready.then(()=>lobby96.prepareVisual(game,{consumer:'world',action:'idle',direction:'south'})).then(redraw);
  }
  function layoutInventoryDetail(){
    const wrap=$('inventory-detail')?.querySelector('.op-detail-wrap');if(!wrap)return;
    const content=document.createElement('div'),actions=document.createElement('footer');content.className='op-detail-content';actions.className='op-detail-actions';
    for(const child of [...wrap.children]){if(child.matches('.op-detail-head'))continue;(child.matches('.op-action,.op-item-actions,.op-bottom-actions,.op-sell-line')?actions:content).append(child);}
    wrap.append(content,actions);
    for(const button of actions.querySelectorAll('.op-action'))if(!button.querySelector('.inv-ui-icon')){const icon=button.hasAttribute('data-unequip')?'remove':button.hasAttribute('data-inv-lock')?(invSelected()?.item?.locked?'unlock':'lock'):button.hasAttribute('data-inv-use-potion')?'heart':button.hasAttribute('data-open-imbue')||button.dataset.panel==='forge'?'forge':'equip';button.insertAdjacentHTML('afterbegin',inventoryIcon(icon));}
    refreshInventoryComparison();MareUI.upgrade(wrap);
  }
  function selectInventoryItem(id){
    selectedItem=id;
    for(const button of $('dialogBody').querySelectorAll('[data-item],[data-inv-slot]')){const chosen=button.dataset.item?button.dataset.item===id:game.equipment[button.dataset.invSlot]?.id===id;button.classList.toggle('selected',chosen);button.setAttribute('aria-pressed',String(chosen));}
    const panel=$('inventory-detail');panel.innerHTML=inventoryHeading('DETALHES DO ITEM')+inventoryDetail(invSelected());layoutInventoryDetail();
  }
  function inventoryGridLayout(){
    const grid=$('inventory-bag')?.querySelector('.op-grid');
    if(mobileHud.matches&&!grid?.clientWidth&&inventoryUI.pageSize)return {pageSize:inventoryUI.pageSize};
    return MareUI.inventoryGrid(innerWidth,grid?{width:grid.clientWidth,height:grid.clientHeight,gap:parseFloat(getComputedStyle(grid).columnGap)||0}:undefined);
  }
  function scheduleInventoryGrid(){
    cancelAnimationFrame(inventoryGridFrame);
    inventoryGridFrame=requestAnimationFrame(()=>{
      if(guide.minimized())return;
      if(currentPanel!=='inventory'||inventoryUI.tab==='visual'||$('panelOverlay').classList.contains('hidden')){inventoryGridObserver?.disconnect();return;}
      if(inventoryUI.pageSize===inventoryGridLayout().pageSize)return;
      const active=document.activeElement,id=active?.id,start=active?.selectionStart,end=active?.selectionEnd;
      renderPanel();
      // Resizing must not interrupt typing in the inventory search field.
      const restored=id&&document.getElementById(id);
      if(restored){restored.focus({preventScroll:true});if(typeof start==='number')restored.setSelectionRange(start,end);}
    });
  }
  window.addEventListener('resize',scheduleInventoryGrid,{passive:true});
  function inventoryIcon(name){
    if(name==='close')return '<img class="inv-ui-icon" src="assets/ui/inventory-reference/close.png" alt="" draggable="false">';
    if(name==='previous'||name==='next'){const d=name==='previous'?'m20 7-9 9 9 9':'m12 7 9 9-9 9';return '<svg class="inv-ui-icon" viewBox="0 0 32 32" aria-hidden="true"><path d="'+d+'" fill="none" stroke="#f5d38a" stroke-width="3" stroke-linejoin="round"/></svg>';}
    if(!/^[a-z-]+$/.test(name))return '';
    const attributes=['strength','dexterity','vitality','intelligence','spirit'];
    const combat={energy:'energy',crit:'crit','attack-speed':'attackSpeed','crit-damage':'critDamage',accuracy:'accuracy',evasion:'evasion'};
    const dedicated=attributes.includes(name)?'assets/ui/character-studio/attributes/'+name+'.png?v=icon-identity-20261205':combat[name]?name==='accuracy'?'assets/ui/character-studio/summary/precision.png':'assets/ui/icon-refresh-20261205/talent-'+combat[name]+'.png':null;
    if(dedicated)return '<img class="inv-ui-icon inv-ui-'+name+'" src="'+dedicated+'" alt="" draggable="false">';
    const reference={equipment:'equipment',eye:'eye',shirt:'shirt',bag:'bag',lock:'lock',power:'power',heart:'heart',attack:'attack',equip:'attack',shield:'shield',anchor:'anchor',search:'search',forge:'hammer',strength:'strength',spirit:'spirit'};
    if(reference[name])return '<img class="inv-ui-icon inv-ui-'+name+'" src="assets/ui/inventory-reference/'+reference[name]+'.png" alt="" draggable="false">';
    const files={remove:'down'};
    const file=name==='berry'?'berry.png':'icons/'+(files[name]||name)+'.png';
    return '<img class="inv-ui-icon inv-ui-'+name+'" src="assets/ui/inventory-final/'+file+'" alt="" draggable="false">';
  }
  function inventoryHeading(title){return '<h3 class="hd-panel-heading">'+inventoryIcon('anchor')+'<span>'+escapeHTML(title)+'</span></h3>';}
  function inventoryItemStatRows(item){
    const a=itemStats(item),intrinsic=Object.entries(a.attributes).filter(([,value])=>value>0).map(([key,value])=>({key,name:MareForge.names[key],icon:key,value}));
    if(a.crit>0)intrinsic.push({key:'crit',name:'Chance crítica',icon:'crit',value:a.crit*100,percent:true});
    for(const key of ['energy','attackSpeedPercent','critDamage'])if(a[key]>0)intrinsic.push({key,name:MareForge.names[key],icon:({energy:'energy',attackSpeedPercent:'attack-speed',critDamage:'crit-damage'})[key],value:a[key]*(key==='energy'?1:100),percent:key!=='energy'});
    const rows=MareUI.inventoryNumericRows([{key:'attack',name:'Ataque',icon:'attack',value:a.attack},{key:'defense',name:'Defesa',icon:'shield',value:a.defense},{key:'hp',name:'Vida',icon:'heart',value:a.hp},{key:'power',name:'Poder',icon:'power',value:itemPower(item)},...intrinsic]);
    return rows.length?'<div class="op-item-stats" role="list">'+rows.map(r=>'<div class="op-stat-row" role="listitem" data-item-stat="'+r.key+'">'+inventoryIcon(r.icon)+'<span>'+r.name+'</span><b>'+ (Number.isFinite(r.value)?r.percent?r.value.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':fmt(r.value):'<span title="Informação indisponível">—</span>')+'</b></div>').join('')+'</div>':'';
  }
  function inventoryComparisonData(item){
    if(!item||!MareForge.isGear(item,itemDefs))return null;
    const def=itemBase(item),equipped=hasEquipped(item),compatible=isWeaponCompatible(item),reference=game.equipment[def.slot];
    // Evaluate permanent power with the shared game calculation and identical runtime inputs.
    const before=getDerived(game,null),after=equipped||!compatible?null:getDerived({...game,equipment:{...game.equipment,[def.slot]:item}},null);
    return {...MareUI.inventoryPowerState({equipped:equipped&&compatible,compatible,hasReference:!!reference,beforePower:before.power,afterPower:after?.power}),slot:def.slot,reference:reference?.id||null,deltas:after?[['attack','Ataque'],['defense','Defesa'],['maxHP','Vida']].map(([k,name])=>({name,value:after[k]-before[k]})).filter(r=>r.value!==0):[]};
  }
  function refreshInventoryComparison(){
    refreshInventorySets();
    const node=$('invPowerComparison');if(currentPanel!=='inventory'||!node)return;
    const selected=invSelected(),data=selected?.kind==='gear'?inventoryComparisonData(selected.item):null;if(!data)return;
    const signature=JSON.stringify(data);if(node.dataset.signature===signature)return;
    const states={better:['MAIOR PODER QUE O EQUIPADO','up','Diferença de poder: +'+fmt(data.delta)],worse:['MENOR PODER QUE O EQUIPADO','down','Diferença de poder: '+fmt(data.delta)],equal:['MESMO PODER QUE O EQUIPADO','equal','Nenhuma alteração de poder.'],empty:['SLOT LIVRE','equipment','Sem item equipado neste slot.'],equipped:['EQUIPAMENTO EM USO','equipment','Este item já está equipado.'],incompatible:['ITEM INCOMPATÍVEL','lock','Requisitos de equipamento não atendidos.'],unavailable:['COMPARAÇÃO INDISPONÍVEL','equal','Aguarde as informações do equipamento.']};
    const [title,icon,detail]=states[data.state];node.dataset.state=data.state;node.dataset.signature=signature;
    node.innerHTML='<div class="op-comparison-plate">'+inventoryIcon(icon)+'<div><strong>'+title+'</strong><small>'+detail+'</small></div></div>'+(data.delta!==null&&data.deltas.length?'<div class="op-comparison-deltas">'+data.deltas.map(r=>'<span>'+r.name+' <b>'+(Number.isFinite(r.value)?(r.value>0?'+':'')+fmt(r.value):'—')+'</b></span>').join('')+'</div>':'');
  }

  function refreshInventorySets(){
    const host=$('inventorySetSummary'),ui=window.MareEquipmentSetsUI;
    if(currentPanel!=='inventory'||!host||!ui)return;
    const equipment=MareForge.equipmentForLevel(game.equipment,itemDefs,game.level);
    const signature=game.level+'|'+Object.entries(equipment).map(([slot,item])=>slot+':'+(item?.def??'')+':'+(item?.id??'')).join('|');
    if(host.dataset.equipment===signature)return;
    const summaryOpen=host.querySelector('details')?.open,summaryFocused=document.activeElement===host.querySelector('summary');
    host.innerHTML=ui.summary(equipment,itemDefs);host.dataset.equipment=signature;
    if(summaryOpen&&host.querySelector('details'))host.querySelector('details').open=true;
    if(summaryFocused)host.querySelector('summary')?.focus({preventScroll:true});
    const block=$('inventory-detail')?.querySelector('[data-equipment-set]'),selected=invSelected();
    if(block&&selected?.item){
      const piecesOpen=block.querySelector('details')?.open;
      block.outerHTML=ui.itemHTML(selected.item,equipment,itemDefs);
      const pieces=$('inventory-detail')?.querySelector('.equipment-set-pieces');if(piecesOpen&&pieces)pieces.open=true;
    }
    gameTooltip.refresh();
  }

  function inventoryGearActions(item){
    const def=itemBase(item),eq=hasEquipped(item),classCompatible=def.slot!=='weapon'||def.type===game.classId,levelAllowed=MareForge.meetsLevelRequirement(item,itemDefs,game.level),requiredLevel=MareForge.requiredLevel(item,itemDefs),compatible=classCompatible&&levelAllowed,id=escapeHTML(item.id),saleDisabled=eq||item.locked||!!MareInventoryBatch.reason(item,itemDefs,game.equipment);
    const blockedReason=!levelAllowed?'Requer nível '+requiredLevel+'.':'Essa arma não pertence ao seu estilo de combate.';
    const primary=eq?'<button type="button" class="op-action primary" data-unequip="'+def.slot+'" '+(game.inventory.length>=BAG_CAPACITY?'disabled title="Mochila cheia"':'')+'>'+inventoryIcon('remove')+'<span class="op-action-copy">RETIRAR</span></button>':'<button type="button" class="op-action primary" data-equip="'+id+'" '+(compatible?'':'disabled title="'+escapeHTML(blockedReason)+'"')+'>'+inventoryIcon('equip')+'<span class="op-action-copy">'+(compatible?'EQUIPAR':!levelAllowed?'REQUER NV. '+requiredLevel:'INCOMPATÍVEL')+'</span></button>';
    return (eq&&!levelAllowed?'<p class="op-level-requirement" role="status">Inativo até o nível '+requiredLevel+'.</p>':'')+'<div class="op-item-actions">'+primary+'<button type="button" class="op-action secondary" data-inv-lock="'+id+'" aria-pressed="'+Boolean(item.locked)+'">'+inventoryIcon(item.locked?'unlock':'lock')+'<span class="op-action-copy">'+(item.locked?'DESBLOQUEAR':'BLOQUEAR')+'</span></button><button type="button" class="op-action secondary" data-sell="'+id+'" '+(saleDisabled?'disabled title="'+escapeHTML(MareInventoryBatch.reason(item,itemDefs,game.equipment))+'"':'')+'>'+inventoryIcon('berry')+'<span class="op-action-copy"><strong>VENDER</strong><small>'+fmt(sellPrice(item))+' Berry</small></span></button><button type="button" class="op-action secondary" data-inventory-forge="'+id+'">'+inventoryIcon('forge')+'<span class="op-action-copy">FORJA</span></button></div>';
  }
  function visualItemDetail(item){
    const def=itemBase(item),eq=hasEquipped(item),id=escapeHTML(item.id),classLabel=['visual_completo_luffy','visual_completo_coby'].includes(def.id)?'Todas as classes':'Exclusivo de Espadachim';
    return '<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon">'+itemIcon(item.def,def.name)+'</div><div><h3>'+escapeHTML(def.name)+'</h3><small>Visual Completo · '+classLabel+'</small></div></div><p class="op-cosmetic-scope">Cosmético — altera apenas a aparência</p><div class="op-detail-box"><p>'+escapeHTML(def.description)+'</p></div><div class="op-item-actions">'+(eq?'<button type="button" class="op-action primary" data-unequip="visual_completo" '+(game.inventory.length>=BAG_CAPACITY?'disabled':'')+'>RETIRAR</button>':'<button type="button" class="op-action primary" data-equip="'+id+'" '+(MareVisualCompleto.canEquip(game,def)?'':'disabled')+'>EQUIPAR</button>')+'<button type="button" class="op-action secondary" data-inv-lock="'+id+'">'+(item.locked?'DESBLOQUEAR':'BLOQUEAR')+'</button></div></div>';
  }
  function pointResetStatus(itemId){
    const inPort=scene==='lobby'&&(!ONLINE_GAME||ONLINE_GAME.data?.online.world?.mapId==='lobby'&&ONLINE_GAME.data?.online.world?.area===null);
    const plan=MarePointReset.inspect(game,itemId,itemDefs,{inPort});
    let message=plan.message;
    if(!message&&ONLINE_GAME&&(!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending))message='Aguarde a sincronização do personagem.';
    if(!message&&!ONLINE_GAME&&(suppressSave||!saveWriter.owner||!saveWriter.exclusive))message='Esta janela não pode salvar alterações no personagem.';
    return {...plan,inPort,ok:!message,message,fingerprint:JSON.stringify([plan.fingerprint,message])};
  }
  function pointResetDetail(item){
    const def=itemBase(item),plan=pointResetStatus(item.id),id=escapeHTML(item.id);
    const effect=plan.talents?'PT a devolver':'Pontos a devolver';
    return `<div class="op-detail-wrap op-point-reset-detail"><div class="op-detail-head"><div class="op-detail-icon rarity-${def.rarity}">${itemIcon(item.def,def.name)}</div><div><h3>${escapeHTML(def.name)}</h3><small>Consumível · Quantidade: ${MareInventoryBatch.quantity(item)}</small></div></div><div class="op-detail-box"><p>${escapeHTML(def.description)}</p></div><div class="op-effect-list"><div><span>${effect}</span><b>${fmt(plan.refund||0)}</b></div><div><span>Consumo</span><b>1 item</b></div></div><p>Use no Lobby. Não negociável.</p>${plan.talents?'':'<p>A distribuição automática será desligada para você escolher a nova distribuição.</p>'}<div data-reset-notice="${escapeHTML(plan.message||'')}" ${plan.message?'':'hidden'}>${plan.message?MareUI.notice({text:plan.message,tone:'info'}):''}</div><div class="op-item-actions"><button type="button" class="op-action primary" data-use-point-reset="${id}" ${plan.ok?'':'disabled'}>USAR ITEM</button><button type="button" class="op-action secondary" data-inv-lock="${id}" aria-pressed="${Boolean(item.locked)}">${item.locked?'DESBLOQUEAR':'BLOQUEAR'}</button></div></div>`;
  }
  function pointResetSummary(itemId){
    const plan=pointResetStatus(itemId);
    return {title:plan.definition?.name||'Redistribuir pontos',acceptLabel:'USAR 1 ITEM',
      subject:{name:plan.definition?.name||'Item indisponível',icon:MareItemArt.path(null,plan.definition)||plan.definition?.icon_path},
      costs:[{name:plan.definition?.name||'Consumível',icon:MareItemArt.path(null,plan.definition)||plan.definition?.icon_path,needed:1,available:plan.quantity||0,remaining:Math.max(0,(plan.quantity||0)-1)}],
      changes:[{name:'Pontos investidos',before:plan.refund||0,after:0},{name:'Pontos disponíveis',before:plan.available||0,after:plan.total||0}],
      result:plan.talents?'Todos os PT investidos nesta classe voltarão a ficar disponíveis.':'Todos os pontos de atributos investidos voltarão a ficar disponíveis.',
      notice:plan.talents?'Consome uma unidade do item.':'Consome uma unidade do item e desliga a distribuição automática.',
      error:plan.message,fingerprint:plan.fingerprint};
  }
  async function consumePointReset(itemId,fingerprint){
    const plan=pointResetStatus(itemId);
    if(!plan.ok||plan.fingerprint!==fingerprint){toast(plan.message||'Os dados mudaram. Confira novamente antes de usar.','danger');return false;}
    if(ONLINE_GAME){if(!await onlineItemCommand(plan.action,{itemId}))return false;}
    else{
      const result=MarePointReset.consume(game,itemId,itemDefs,{inPort:plan.inPort,persist:next=>{
        const derived=getDerived(next,null);next.hp=Math.min(next.hp,derived.maxHP);next.energy=Math.min(next.energy,derived.maxEnergy);
        return persistDungeonState(next);
      }});
      if(!result.ok){toast(result.message,'danger');return false;}
      game=result.state;
    }
    if(plan.talents){session.talents=MareTalentCombat.create();talentDraft=null;talentSelection=null;talentDraftSeq=game.talentSeq;}
    else{attributeDraft=MareCharacters.empty();attributeBuildPreview=null;allocationMessage='Todos os pontos de atributos estão disponíveis para redistribuição.';}
    updateUI();renderPanel();toast(plan.refund+(plan.talents?' PT devolvidos.':' pontos de atributos devolvidos.'),'good');return true;
  }
  function requestPointReset(itemId){
    let quote=pointResetSummary(itemId);
    if(quote.error){toast(quote.error,'danger');return;}
    showConfirmation(quote.title,'Confira os pontos que serão devolvidos e o item consumido.',()=>consumePointReset(itemId,quote.fingerprint),'USAR 1 ITEM',false,()=>{quote=pointResetSummary(itemId);return quote;});
  }
  function inventoryDetail(sel){
    if(!sel)return `<div class="op-detail-wrap op-detail-empty"><div class="op-detail-icon empty">${inventoryIcon('search')}</div><div><h3>Nenhum item selecionado</h3><small>Escolha um item da mochila ou um slot equipado.</small></div><p>Use os filtros centrais para localizar armas, armaduras, consumíveis e materiais.</p></div>`;
    if(sel.kind==='ingredient'){
      const s=MareItemCatalog.professionMaterials[sel.key];
      return '<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon rarity-uncommon">'+materialIcon(sel.key)+'</div><div><h3>'+s.name+'</h3><small>Quantidade '+fmt(game.services[sel.key])+'</small></div></div><div class="op-detail-box"><p>'+s.description+'</p></div></div>';
    }
    if(sel.kind==='potion'||sel.kind==='material'){
      const potion=sel.potion,qty=potion?potionQuantity(potion):game.materials;
      const icon=itemIcon(potion?.iconId||'material',potion?.name||MareForge.itemFragment.name);
      const stats=getDerived(),full=potion&&(sel.potionKind==='mana'?game.energy>=stats.maxEnergy:game.hp>=stats.maxHP);
      return `<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon rarity-${potion?'uncommon':'common'}">${icon}</div><div><h3>${potion?.name||MareForge.itemFragment.name}</h3><small>${potion?'Incomum · Consumível':'Comum · Material vinculado'} · Quantidade: ${qty}</small></div></div>
        <div class="op-detail-box"><p>${potion?potionDescription(potion):MareForge.itemFragment.description}</p></div>
        <div class="op-effect-list"><div><span>Origem</span><b>${potion?.tier>1?'Loja da Tripulação':sel.potionKind==='mana'?'Mercador Donquixote':potion?'Caçada ou mercador':'Ruínas e contratos'}</b></div></div>
        ${potion&&potion.id!==selectedPotion(sel.potionKind)?.id?`<p>Fora da prioridade atual. Altere em Minha Profissão → Serviços.</p>`:potion?`<button type="button" class="op-action primary" data-inv-use-potion="${sel.potionKind}" ${full?'disabled':''}>USAR (${potion.key})</button>`:`<button type="button" class="op-action primary" data-panel="forge">ABRIR FORJA</button>`}</div>`;
    }
    if(['poneglyph','guardian-material'].includes(itemBase(sel.item).kind))return MareChroniclesUI.itemDetail({item:sel.item,def:itemBase(sel.item),icon:itemIcon(sel.item.def,itemBase(sel.item).name),available:!!(ONLINE_GAME?.available&&ONLINE_GAME?.controlled)});
    if(MareVisualCompleto.isVisual(sel.item,itemDefs))return visualItemDetail(sel.item);
    if(itemBase(sel.item).kind==='commander-coin'){
      const item=sel.item,def=itemBase(item);
      return '<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon rarity-'+def.rarity+'">'+itemIcon(item.def,def.name)+'</div><div><h3>'+escapeHTML(def.name)+'</h3><small>Material negociável · '+MareInventoryBatch.quantity(item)+'</small></div></div><p>'+escapeHTML(def.description)+'</p><button type="button" class="op-action secondary" data-inv-lock="'+escapeHTML(item.id)+'">'+(item.locked?'DESBLOQUEAR':'BLOQUEAR')+'</button></div>';
    }
    if(itemBase(sel.item).kind==='weapon-fragment'){
      const def=itemBase(sel.item),type=def.id===MareForge.legendaryWeaponFragment.id?'formLegendaryWeapon':'formEpicWeapon';
      const recipe=MareForge.weaponRecipe(type),count=MareForge.weaponFragmentCount(game,recipe);
      return '<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon rarity-'+def.rarity+'">'+itemIcon(sel.item.def,def.name)+'</div><h3>'+escapeHTML(def.name)+'</h3></div><p>'+MareBossDungeons.quantity(sel.item)+' nesta pilha · '+count+' disponíveis.</p><p>'+escapeHTML(def.description)+'</p><button type="button" class="op-action primary" data-form-weapon="'+type+'" '+(type==='formEpicWeapon'?'data-form-epic-weapon ':'')+(count<recipe.quantity?'disabled':'')+'>FORMAR ARMA '+recipe.label.toLocaleUpperCase('pt-BR')+'</button><button type="button" class="op-action secondary" data-inv-lock="'+escapeHTML(sel.item.id)+'">'+(sel.item.locked?'DESBLOQUEAR':'BLOQUEAR')+'</button></div>';
    }
    if(['sword-fragment','sword-collection'].includes(itemBase(sel.item).kind)){
      const {item}=sel,def=itemBase(item),complete=def.kind==='sword-collection',active=game.swords?.[def.swordId]?.active;
      const details=complete&&active?'Espada já ativada. Esta cópia pode ser negociada.':def.description;
      return '<div class="op-detail-wrap op-fragment-detail"><div class="op-detail-head"><div class="op-detail-icon rarity-'+def.rarity+'">'+itemIcon(item.def,def.name)+'</div><div><h3>'+escapeHTML(def.name)+'</h3><small>Rank '+def.rank+' · '+rarityNames[def.rarity]+'</small></div></div><p>Quantidade: '+(complete?1:item.qty)+' · '+(item.locked?'Bloqueado':'Negociável')+'</p><p>'+escapeHTML(details)+'</p>'+(complete?'<button type="button" class="op-action primary" data-open-sword-rank="'+def.rank+'">ABRIR COMPÊNDIO</button>':'')+'<button type="button" class="op-action secondary" data-inv-lock="'+escapeHTML(item.id)+'">'+(item.locked?'Desbloquear':'Bloquear')+'</button></div>';
    }
    if(itemBase(sel.item).kind==='akuma-fragment'){
      const def=itemBase(sel.item),recipe=MareBossDungeons.recipes[def.rank],formation=MareBossDungeons.formationPlan(game,def.rank),count=MareBossDungeons.count(game,def.rank),own=MareBossDungeons.owner(sel.item,game),canForm=!!recipe&&own&&count>=recipe.quantity&&(ONLINE_GAME?ONLINE_GAME.controlled&&!!ONLINE_GAME.data?.online.dungeons:saveWriter.exclusive)&&!game.bossDungeons.reveal;
      return '<div class="op-detail-wrap op-fragment-detail"><div class="op-detail-head"><div class="op-detail-icon rarity-'+def.rarity+'">'+itemIcon(sel.item.def,def.name)+'</div><div><h3>'+escapeHTML(def.name)+'</h3><small>Material · Rank '+def.rank+' · '+rarityNames[def.rarity]+'</small></div></div><dl class="op-fragment-facts"><div><dt>Quantidade nesta pilha</dt><dd>'+MareBossDungeons.quantity(sel.item)+'</dd></div><div><dt>Vínculo</dt><dd>'+(MareBossDungeons.bound(sel.item)?(own?'Este personagem':'Outro personagem'):'Sem vínculo')+'</dd></div></dl><p>Material de formação de Akuma no Mi.</p>'+(recipe?'<section class="op-detail-box"><h4>FORMAÇÃO · RANK '+recipe.rank+'</h4><dl class="op-fragment-facts"><div><dt>Fragmentos necessários</dt><dd>'+recipe.quantity+'</dd></div><div><dt>Disponíveis para consumo</dt><dd>'+count+'</dd></div></dl><p>Uma Akuma aleatória Rank '+recipe.resultRank+'. O resultado '+(formation.remaining?'será vinculado se algum fragmento consumido for vinculado.':formation.bound?'será vinculado ao personagem.':'será negociável.')+'</p><small>Pilhas bloqueadas ou de outro personagem não entram no consumo.</small></section>':'<p>Receita ainda não disponível para este rank.</p>')+(!own?'<p role="status">Este material não pode ser utilizado por este personagem.</p>':'')+'<div class="op-actions">'+(recipe?'<button type="button" class="op-action primary" data-form-rank="'+def.rank+'" data-form-akuma="'+game.bossDungeons.seq+'" '+(canForm?'':'disabled')+'>'+itemIcon(sel.item.def,def.name)+'<span>FORMAR AKUMA</span></button>':'')+(game.bossDungeons.reveal?'<button type="button" class="op-action" data-akuma-reveal-open>CONFERIR FRUTA FORMADA</button>':'')+'<button type="button" class="op-action secondary" data-inv-lock="'+escapeHTML(sel.item.id)+'">'+inventoryIcon(sel.item.locked?'unlock':'lock')+'<span>'+(sel.item.locked?'DESBLOQUEAR':'BLOQUEAR')+'</span></button></div></div>';
    }
    if(itemBase(sel.item).kind==='haki-fragment'){const def=itemBase(sel.item);return '<div class="op-detail-wrap"><h3>'+escapeHTML(def.name)+'</h3>'+MareHakiUI.icon('fragment-'+def.branch)+'<p>Material · Quantidade: '+MareHakiProgression.qty(sel.item)+'</p><p>'+escapeHTML(def.description)+'</p><button type="button" data-panel="haki">ABRIR HAKI</button><button type="button" data-inv-lock="'+escapeHTML(sel.item.id)+'">'+(sel.item.locked?'Desbloquear':'Bloquear')+'</button></div>';}
    if(MarePointReset.isReset(itemBase(sel.item)))return pointResetDetail(sel.item);
    if(itemBase(sel.item).kind==='change-profession'){
      const item=sel.item,def=itemBase(item);
      return '<div class="op-detail-wrap"><div class="op-detail-icon rarity-epic">'+itemIcon(item.def)+'</div><h3>'+def.name+'</h3><small>Vinculado · '+MareInventoryBatch.quantity(item)+' un.</small><p>'+def.description+'</p><button type="button" class="op-action primary" data-change-profession '+(item.locked?'disabled':'')+'>Escolher profissão</button><button type="button" data-inv-lock="'+escapeHTML(item.id)+'">'+(item.locked?'Desbloquear':'Bloquear')+'</button></div>';
    }
    if(['change-class','change-faction'].includes(itemBase(sel.item).kind)){
      const {item}=sel,def=itemBase(item),byClass=def.kind==='change-class';
      const options=byClass?classes:factions,key=byClass?'classId':'factionId',current=game[key];
      const unavailable=!ONLINE_GAME?.controlled?'Disponível no modo online.':scene!=='lobby'?'Use no Lobby, fora de combate.':item.locked?'Desbloqueie o item para usá-lo.':'';
      return `<div class="op-detail-wrap"><div class="op-detail-icon rarity-epic">${itemIcon(item.def)}</div><h3>${def.name}</h3><small>Quantidade: ${MareInventoryBatch.quantity(item)}</small><p>${def.description}</p><small>Não negociável · Atual: ${byClass?escapeHTML(classes[current].name):MareUI.factionLabel(current)}</small>${unavailable?MareUI.notice({text:unavailable,tone:'info'}):`<form class="identity-consumable" data-profile-consumable="${escapeHTML(item.id)}" data-kind="${def.kind}"><label>${byClass?'Nova classe':'Nova facção'}<select name="identity" required><option value="">Selecione</option>${Object.entries(options).filter(([id])=>id!==current).map(([id,entry])=>`<option value="${id}" ${byClass?'':'class="faction-label" data-faction="'+id+'"'}>${escapeHTML(byClass?entry.name:MareUI.factionText(id).toLocaleUpperCase('pt-BR'))}</option>`).join('')}</select></label><button type="submit" class="op-action primary">Confirmar mudança</button></form>`}</div>`;
    }
    if(['xp-boost','drop-boost'].includes(itemBase(sel.item).kind)){
      const definition=itemBase(sel.item),drop=definition.kind==='drop-boost',shop=kairosekiStatus();
      const until=drop?shop?.dropBoostUntil:ONLINE_GAME?.data?.online.contracts?.xpBoostUntil??game.xpBoostUntil;
      const active=until>(shop?.now??(Date.parse(ONLINE_GAME?.data?.online.world?.serverNow||'')||Date.now()));
      const incompatible=active&&!drop&&(definition.boostPercent??100)!==((ONLINE_GAME?ONLINE_GAME.data?.online.contracts?.xpBoostPercent:game.xpBoostPercent)??100);
      const use=drop?'data-use-drop-boost':'data-use-xp-boost';
      return `<div class="op-detail-wrap"><div class="op-detail-icon rarity-epic">${itemIcon(sel.item.def)}</div><h3>${definition.name}</h3><small>Quantidade: ${MareInventoryBatch.quantity(sel.item)}</small><p>${definition.description}</p>${!incompatible&&(!drop||ONLINE_GAME)?stackQuantityField(sel.item,'Quantos usar'):''}${sel.item.binding==='account'?'<small>Vinculado à conta · Não negociável</small>':definition.tradable===false?'<small>Não negociável</small>':''}<button type="button" class="op-action primary" ${use}="${escapeHTML(sel.item.id)}" ${incompatible||sel.item.locked||drop&&!ONLINE_GAME?'disabled':''}>${incompatible?'OUTRA INTENSIDADE ATIVA':active?'ACRESCENTAR TEMPO':'ATIVAR BOOST'}</button></div>`;
    }
    if(itemBase(sel.item).kind==='haki-book')return hakiBookDetail(sel.item);
    if(MareAkuma.isFruit(sel.item,itemDefs)){
      const fruit=MareAkuma.itemData(sel.item,itemDefs),eq=hasEquipped(sel.item),stats=MareAkuma.bonusStats(sel.item,itemDefs);
      return `<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon rarity-${itemRarity(sel.item)}">${itemIcon(sel.item.def,fruit?.name||'Akuma no Mi')}</div><div><h3>${escapeHTML(fruit?.name||'Akuma no Mi')}</h3><small>Rank ${escapeHTML(fruit?.rank||'?')} · ${rarityNames[itemRarity(sel.item)]} · ${fruit?.subtype|| (fruit?.family==='paramecia'?'Paramecia':'Akuma no Mi')}</small></div></div><div class="op-detail-box"><p>Fruta equipável por qualquer classe e rank.</p>${MareBossDungeons.bound(sel.item)?'<p>Vinculada a este personagem · Não negociável</p>':''}${fruit?.description&&fruit.description!==fruit.name+' Rank '+fruit.rank?`<p>${escapeHTML(MareTooltips.describe(fruit.description))}</p>`:''}${fruit?.physicalDamageReduction?'<p>Intangibilidade Logia: −30% de dano físico. Haki anula essa redução.</p>':''}${MareAkuma.activeSkills(fruit?.id).length?`<section class="op-active-skills"><h4>HABILIDADES ATIVAS</h4>${MareAkuma.activeSkills(fruit.id).map(skill=>`<article class="op-skill-row">${skill.icon_path?`<img src="${escapeHTML(skill.icon_path)}" alt="" loading="lazy">`:''}<div><strong>${escapeHTML(skill.name)}</strong><small>${skill.cost} Energia · ${MareTooltips.cooldownLabel(skill.cooldown)}</small>${skill.description&&skill.description!==skill.name?`<p>${escapeHTML(MareTooltips.describe(skill.description))}</p>`:''}</div></article>`).join('')}</section>`:''}${Object.values(stats).some(value=>value!==0)?'<h4>PASSIVAS</h4>':''}<div class="op-effect-list">${Object.entries(stats).filter(([,value])=>value!==0).map(([key,value])=>{const labels={...MareAkumaPassives.labels,healing_received_percent:'Cura recebida',max_hp_percent:'Vida máxima',impact_resistance_percent:'Resistência a impacto',move_speed_percent:'Velocidade de movimento',evasion_percent:'Esquiva',physical_defense_percent:'Defesa física'};return `<div><span>${escapeHTML(labels[key]||key.replace('bonus_','').replaceAll('_',' '))}</span><b>${Number.isFinite(value)?(value>0?'+':'')+((key.endsWith('_percent')||(key in MareAkumaPassives.labels&&MareAkumaPassives.percent(key)))?Math.round(value*100)+'%':value):'—'}</b></div>`;}).join('')}</div></div>${eq?`<button type="button" class="op-action primary" data-unequip="akuma_no_mi">RETIRAR</button>`:`<button type="button" class="op-action primary" data-equip="${escapeHTML(sel.item.id)}">EQUIPAR</button>`}</div>`;
    }
    if(['forge-booster','forge-transfer','berry-box','equipment-box'].includes(itemBase(sel.item).kind))return rewardConsumableDetail(sel.item);
    if(itemBase(sel.item).kind==='pearl-box')return pearlBoxDetail(sel.item);
    if(itemBase(sel.item).kind==='epic-equipment-box')return `<h3>${escapeHTML(MareBossDungeons.epicBox.name)}</h3><p>Um equipamento Épico · ${MareBossDungeons.bound(sel.item)?'Vinculado ao personagem':'Negociável'} · Nível ${sel.item.level} · Potencial ${MareBossDungeons.epicBoxPotential}%</p><button type="button" class="op-action primary" data-open-epic-box="${escapeHTML(sel.item.id)}" ${sel.item.locked?'disabled':''}>ABRIR CAIXA</button>`;
    if(MareForge.isPearl(sel.item,itemDefs))return pearlInventoryDetail(sel.item);
    const item=sel.item,def=itemBase(item),a=itemStats(item),eq=hasEquipped(item),price=sellPrice(item),compatible=isWeaponCompatible(item);
    const category = ({weapon:'Arma',head:'Armadura',necklace:'Acessório',coat:'Armadura',legs:'Armadura',boots:'Armadura',cloak:'Visual',gloves:'Armadura',ring:'Acessório',belt:'Acessório',charm:'Acessório'})[def.slot]||'Item';
    const comparison='<section id="invPowerComparison" class="op-comparison" role="status" aria-live="polite" aria-atomic="true"></section>';
    const information=`<details class="op-secondary-details"><summary>Pérolas, refino e origem</summary><div class="op-secondary-content">${MareTooltips.pearlsHTML(item)}${forgeItemDetails(item)}<div class="op-origin-row"><div><span>Valor de venda</span><b>${fmt(price)} Berry</b></div><div><span>Origem</span><b>${escapeHTML(item.origin||'Espólio de aventura')}</b></div></div></div></details>`;
    const setDetails=window.MareEquipmentSetsUI?.itemHTML(item,MareForge.equipmentForLevel(game.equipment,itemDefs,game.level),itemDefs)||'';
    return `<div class="op-detail-wrap"><div class="op-detail-head"><div class="op-detail-icon rarity-${itemRarity(item)}">${itemIcon(item.def,def.name)}</div><div><h3>${escapeHTML(MareForge.gearName(item,itemDefs))}</h3><small>${rarityNames[itemRarity(item)]} · ${category}${item.generation?.family==='basic'?' · Básico':''} · <span class="op-quantity">Quantidade: 1</span></small></div></div>${MareTooltips.potentialHTML({...item,gear:true})}<div class="op-detail-box">${inventoryItemStatRows(item)}</div>${setDetails}${comparison}${inventoryGearActions(item)}${information}</div>`;
  }
  async function equipBest(){
    if(ONLINE_GAME){
      for(const slot of [...inventorySlotsLeft,...inventorySlotsRight]){
        const options=game.inventory.filter(i=>MareForge.isGear(i,itemDefs)&&itemBase(i).slot===slot&&isWeaponCompatible(i)).sort((a,b)=>itemPower(b)-itemPower(a));
        const best=options[0],old=game.equipment[slot];
        if(best&&(!old||!isWeaponCompatible(old)||itemPower(best)>itemPower(old))&&!await onlineItemCommand('items.equip',{itemId:best.id}))return;
      }
      return;
    }
    if(!game)return;
    const was=getDerived(),fraction=was.maxHP?game.hp/was.maxHP:1;
    let count=0,changedSlots=[];
    for(const slot of [...inventorySlotsLeft,...inventorySlotsRight]){
      const options=game.inventory.filter(i=>itemBase(i).slot===slot&&isWeaponCompatible(i));
      if(!options.length)continue;
      options.sort((a,b)=>itemPower(b)-itemPower(a));
      const best=options[0],old=game.equipment[slot];
      if(old&&isWeaponCompatible(old)&&itemPower(old)>=itemPower(best))continue;
      game.inventory=game.inventory.filter(i=>i.id!==best.id);
      game.equipment[slot]=best;
      if(old)game.inventory.push(old);
      count++;changedSlots.push(slot);
    }
    if(count){game.hp=Math.max(1,Math.min(getDerived().maxHP,Math.round(getDerived().maxHP*fraction)));selectedItem=game.equipment[changedSlots[0]]?.id||null;recordEquipmentChange(was,changedSlots,'Melhores equipamentos aplicados');saveGame();updateUI();toast(count+' equipamento(s) melhorado(s)!','good');}
    else toast('Os melhores itens já estão equipados.');
    renderPanel();
  }
  let attributeBuildPreview=null;
  async function saveAttributeBuild(profile,automatic){if(ONLINE_GAME){if(!await onlineItemCommand('attributes.build',{profile,automatic}))return false;}else{const next=structuredClone(game),previous=next.attributeBuild;next.attributeBuild={profile,automatic,credits:previous?.profile===profile?previous.credits:MareAttributeRules.empty()};if(suppressSave||!saveWriter.owner)return false;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{return false;}game=next;}attributeBuildPreview=null;attributeDraft=MareCharacters.empty();renderPanel();return true;}
  function attributeBuildHTML(open=false){const build=game.attributeBuild,active=!!MareAttributeRules.profiles[build?.profile],profile=MareAttributeRules.profiles[active?build.profile:game.classId];return '<details class="attribute-build" '+(open?'open':'')+'><summary>Build recomendada</summary><label>Perfil <select id="attributeBuildProfile"><option value="">Escolha uma recomendação</option>'+Object.values(MareAttributeRules.profiles).filter(p=>classes[p.id]).map(p=>'<option value="'+p.id+'" '+(active&&build.profile===p.id?'selected':'')+'>'+escapeHTML(p.name)+(p.id===game.classId?' (sua classe)':'')+'</option>').join('')+'</select></label><p>Recomendação inicial para PvE e progressão. Distribui somente pontos livres; investimentos anteriores são preservados.</p><p>'+MareCharacters.keys.map(k=>MareCharacters.attributes[k].name+': '+profile.weights[k]+'%').join(' · ')+'</p><button type="button" class="dialog-button" data-build-preview '+(!active||game.attributePoints<1?'disabled':'')+'>Distribuir conforme a build</button><label><input type="checkbox" id="attributeAuto" '+(active&&build.automatic?'checked':'')+' '+(!active?'disabled':'')+'> Distribuir automaticamente novos pontos</label><p>O botão prepara uma prévia. Confirme abaixo para aplicar.</p></details>';}
  function prepareAttributeBuild(){const build=game.attributeBuild;if(!build||!MareAttributeRules.profiles[build.profile])return;const count=game.attributePoints,preview=MareAttributeRules.distribute(count,build.profile,build.credits);attributeDraft=preview.allocation;attributeBuildPreview={profile:build.profile,count,credits:preview.credits,fingerprint:JSON.stringify([game.attributes,game.attributePoints,build])};allocationMessage='Prévia da build: '+count+' pontos. Confirme para aplicar.';renderPanel();}
  function renderCharacter(body){
    const buildExpanded=!!body.querySelector('.attribute-build')?.open;
    const d=getDerived(ONLINE_GAME?{...game}:game),c=classes[game.classId],r=MareCharacters.roles[game.classId];
    const available=MareCharacters.earned(game.level)-MareCharacters.spent(game.attributes);
    const pending=MareCharacters.spent(attributeDraft),remaining=available-pending;
    const projected={...game,attributes:Object.fromEntries(MareCharacters.keys.map(k=>[k,game.attributes[k]+attributeDraft[k]]))};
    const next=getDerived(projected,session?.talents);
    const value=(key,n)=>['crit','evasion','accuracy','protection','damageCooldownReduction'].includes(key)?(n*100).toFixed(1)+'%':['speed','energyRegen','healthRegen','regenBuff'].includes(key)?n.toFixed(2):fmt(n);
    body.innerHTML=MareCharacterStudio.status({game:{...game,factionName:factions[game.factionId].name},c,r,d,next,remaining,pending,draft:attributeDraft,quantity:attributeQuantity,message:allocationMessage,confirmed:performance.now()<attributeSuccessUntil,attributes:MareCharacters.attributes,birth:MareCharacters.birth[game.classId],keys:MareCharacters.keys,value,fmt,skillCooldown:skill=>MareTooltips.cooldownLabel(MareAttributeRules.classCooldown(skill,d,game.factionId)),skillCost:skill=>MareUltimates.selected(game)==='archmage'?0:Math.ceil(skill.cost*(1-d.energyEfficiency))});
    body.querySelector('.studio-allocation-status')?.insertAdjacentHTML('beforebegin',attributeBuildHTML(buildExpanded));
    drawCharacterStatusPreview();
  }
  function hierarchySelf(){return {player_id:game.hierarchyPlayerId,name:game.name,faction:game.factionId,class_id:game.classId,portrait:portrait.canvas.toDataURL('image/png'),level:game.level,power:getDerived().power,tier:game.hierarchyTier};}
  async function hierarchyPost(route,payload){
    const response=await fetch('/api/hierarchy/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(8000)});
    if(!response.headers.get('content-type')?.includes('application/json'))throw Error('API indisponível');
    const result=await response.json();if(!response.ok)throw Error(result.error||'Falha na hierarquia');return result;
  }
  function resetHierarchyView(){
    hierarchyRankingAbort?.abort();hierarchyRequest++;
    hierarchyView={faction:game.factionId,tier:game.hierarchyTier,scope:'faction',status:STATIC_DEMO?'local':'loading',board:[],busy:hierarchyPromoting};hierarchyMessage='';
  }
  async function loadHierarchyRanking(background=false){
    hierarchyRankingNextAt=performance.now()+15000;
    if(!game||!hierarchyView)return;
    if(STATIC_DEMO){
      hierarchyView.status='local';
      hierarchyView.board=[];
      if(currentPanel==='character'&&characterTab==='hierarchy')renderPanel();
      return;
    }
    hierarchyRankingAbort?.abort();hierarchyRankingAbort=new AbortController();
    const request=++hierarchyRequest,selected=hierarchyView.faction,scope=hierarchyView.scope,signal=AbortSignal.any([hierarchyRankingAbort.signal,AbortSignal.timeout(8000)]);
    let changed=!background;
    if(!background){hierarchyView.status='loading';hierarchyView.board=[];if(currentPanel==='character'&&characterTab==='hierarchy')renderPanel();}
    try{
      if(scope==='crews'){const data=await ONLINE_GAME.api('/v1/crews/ranking');if(!Array.isArray(data.leaderboard))throw Error('Consulta incompatível');if(request!==hierarchyRequest)return;hierarchyView.status='ready';hierarchyView.board=data.leaderboard;return;}
      const query=scope==='all'?'':'?faction='+encodeURIComponent(selected),response=await fetch((ONLINE_GAME?'/v1/hierarchy/ranking':'/api/hierarchy/ranking')+query,{signal,credentials:'same-origin',cache:'no-store'});
      if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('Ranking indisponível');
      const data=await response.json();
      if(!Array.isArray(data.leaderboard)||data.faction!==(scope==='all'?null:selected)||scope!=='all'&&data.leaderboard.some(p=>p.faction!==selected))throw Error('Consulta incompatível');
      if(request!==hierarchyRequest)return;
      changed ||= JSON.stringify(hierarchyView.board)!==JSON.stringify(data.leaderboard);
      hierarchyView.status='ready';hierarchyView.board=data.leaderboard;
    }catch(error){if(request!==hierarchyRequest)return;if(!background){hierarchyView.status='error';hierarchyView.board=[];}}
    finally{if(changed&&request===hierarchyRequest&&currentPanel==='character'&&characterTab==='hierarchy')renderPanel();}
  }
  function consultHierarchy(faction){
    if(!Object.hasOwn(MareHierarchy.titles,faction))return;
    hierarchyView={faction,tier:faction===game.factionId?game.hierarchyTier:1,scope:'faction',status:'loading',board:[],busy:hierarchyPromoting};hierarchyMessage='';void loadHierarchyRanking();
  }
  async function syncHierarchy(){
    if(ONLINE_GAME)return;
    if(!game)return;
    MareHierarchy.migrate(game);
    if(STATIC_DEMO)return;
    const sync=++hierarchySyncSeq;hierarchySyncing=true;renderPortrait();if(currentPanel==='character'&&characterTab==='hierarchy')renderPanel();
    const id=game.hierarchyPlayerId,faction=game.factionId,mutation=hierarchyMutation,priorTier=game.hierarchyTier;
    try{
      const result=await hierarchyPost('sync',hierarchySelf());
      if(sync!==hierarchySyncSeq||game?.hierarchyPlayerId!==id||game.factionId!==faction||mutation!==hierarchyMutation)return;
      hierarchyBackend=true;game.hierarchyTier=result.player.tier;saveGame();updateUI();
    }catch(error){if(sync===hierarchySyncSeq)hierarchyBackend=false;}finally{if(sync===hierarchySyncSeq)hierarchySyncing=false;}
    if(sync!==hierarchySyncSeq)return;
    if(currentPanel==='character'&&characterTab==='hierarchy'){if(hierarchyView.faction===game.factionId&&hierarchyView.tier===priorTier)hierarchyView.tier=game.hierarchyTier;void loadHierarchyRanking();}
  }
  function refreshHierarchyPortraits(){
    if(currentPanel!=='character'||characterTab!=='hierarchy'||hierarchyView?.scope==='crews')return;
    const players=new Map(hierarchyView?.board?.map(person=>[person.id,person]));
    for(const canvas of document.querySelectorAll('#dialogBody [data-hierarchy-portrait]')){
      const person=players.get(canvas.dataset.hierarchyPortrait);
      if(person)drawContactPortrait(canvas,person);
    }
  }
  function renderHierarchy(body){
    if(!hierarchyView)resetHierarchyView();
    const focused=document.activeElement;let restore=null;if(body.contains(focused)){if(focused.hasAttribute('data-hierarchy-crews'))restore='[data-hierarchy-crews]';else if(focused.hasAttribute('data-hierarchy-faction'))restore='[data-hierarchy-faction="'+focused.dataset.hierarchyFaction+'"]';else if(focused.hasAttribute('data-hierarchy-tier'))restore='[aria-label="'+focused.getAttribute('aria-label')+'"]';else for(const attr of ['data-hierarchy-scope','data-hierarchy-tier-select','data-hierarchy-promote','data-hierarchy-retry','data-hierarchy-current'])if(focused.hasAttribute(attr))restore='['+attr+']';}
    body.innerHTML=MareHierarchyUI.render({game,view:{...hierarchyView,promotion:hierarchyPromotion(),...(hierarchyView.scope==='crews'?{scope:'all',board:[],status:'loading'}:{}),busy:hierarchyPromoting||!!(ONLINE_GAME&&(!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending)),syncing:hierarchySyncing},message:hierarchyMessage});
    if(crewAvailable()){
      const panel=body.querySelector('.hierarchy-board'),active=hierarchyView.scope==='crews';
      if(panel){
        const button=document.createElement('button');button.type='button';button.dataset.hierarchyCrews='';button.setAttribute('aria-pressed',String(active));button.textContent=active?'Ver jogadores':'Tripulações';panel.querySelector('header').append(button);
        if(active){panel.querySelector('h2').textContent='RANKING — TRIPULAÇÕES';panel.querySelector('[data-hierarchy-scope]')?.remove();for(const child of [...panel.children].slice(1))child.remove();const list=document.createElement('div');list.className='crew-hierarchy-ranking';list.innerHTML=hierarchyView.status==='ready'?MareCrewUI.ranking(hierarchyView.board):hierarchyView.status==='error'?'<p>Ranking de tripulações indisponível.</p><button type="button" class="crew-button" data-hierarchy-retry>Tentar novamente</button>':'<p role="status">Consultando o ranking…</p>';panel.append(list);}
      }
    }
    refreshHierarchyPortraits();
    if(restore)body.querySelector(restore)?.focus({preventScroll:true});
  }
  async function promoteHierarchy(expectedTier=game.hierarchyTier){
    if(ONLINE_GAME){if(await onlineItemCommand('hierarchy.promote',{expectedTier})){if(hierarchyView&&hierarchyView.faction===game.factionId)hierarchyView.tier=game.hierarchyTier;void loadHierarchyRanking();}return;}
    if(hierarchySyncing||hierarchyPromoting||expectedTier!==game.hierarchyTier||hierarchyView&&hierarchyView.faction!==game.factionId)return;
    const state=MareHierarchy.next(game.hierarchyTier,game.level);
    if(state.state!=='ready'){hierarchyMessage=state.message||'Nível necessário para esta promoção.';renderPanel();return;}
    const ownerId=game.hierarchyPlayerId,ownerFaction=game.factionId;hierarchyPromoting=true;hierarchyMutation++;renderPanel();
    try{
      let tier=state.target;
      if(hierarchyBackend){const result=await hierarchyPost('promote',{player_id:game.hierarchyPlayerId,expected_tier:expectedTier});tier=result.player.tier;}
      if(game.hierarchyPlayerId!==ownerId||game.factionId!==ownerFaction)throw Error('O personagem mudou durante a confirmação. Consulte sua hierarquia novamente.');
      const next={...game,hierarchyTier:tier};
      try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{throw Error('Não foi possível salvar a promoção. Confira o armazenamento e tente novamente.');}
      game=next;if(hierarchyView?.faction===game.factionId)hierarchyView.tier=tier;
      hierarchyMessage='Promoção concluída: '+MareHierarchy.title(game.factionId,tier)+'!';updateUI();toast(hierarchyMessage,'good');void loadHierarchyRanking();
    }catch(error){hierarchyMessage=error.message;toast(hierarchyMessage,'danger');}
    finally{hierarchyPromoting=false;if(currentPanel==='character'&&characterTab==='hierarchy')renderPanel();}
  }
  function hierarchyPromotion(){return ONLINE_GAME?.data?.online.hierarchy?.next??MareHierarchy.next(game.hierarchyTier,game.level);}
  function confirmHierarchy(){
    if(hierarchySyncing||hierarchyPromoting||hierarchyView?.faction!==game.factionId||hierarchyView.tier!==game.hierarchyTier)return;
    const state=hierarchyPromotion();if(state.state!=='ready')return;
    const faction=game.factionId,old=game.hierarchyTier;
    showConfirmation('Confirmar promoção','Confira o título da sua facção.',()=>promoteHierarchy(old),'AVANÇAR DE CARGO',false,()=>{const current=hierarchyPromotion();return {title:'Promoção na Hierarquia',subject:{name:MareHierarchy.title(faction,old)},changes:[{name:'Patamar',before:old,after:state.target},...(state.cost?[{name:MareHierarchy.coin.name,before:state.owned,after:state.owned-state.cost}]:[])],result:MareHierarchy.title(faction,state.target),success:'Bônus permanente de atributos: +'+MareHierarchy.bonus(state.target)+'%.',error:game.factionId!==faction||game.hierarchyTier!==old||current.state!=='ready'?'Os requisitos ou o personagem mudaram. Consulte a hierarquia novamente.':'',fingerprint:JSON.stringify([game.factionId,game.hierarchyTier,current.state,current.target,current.owned,current.cost])};});
  }
  document.addEventListener('change',event=>{const el=event.target.closest?.('[data-hierarchy-tier-select]');if(el&&hierarchyView){const tier=Number(el.value);if(tier>=1&&tier<=8){hierarchyView.tier=tier;renderPanel();$('dialogBody').querySelector('[data-hierarchy-tier-select]')?.focus({preventScroll:true});}}});
  function clearAchievementHelp(){
    const help=$('achievementContextHelp');if(help){globalThis.MareHudHelp?.close(help);help.remove();}
  }
  function honorsHeader(kind){
    const header=$('dialogTitle').parentElement.parentElement;header.querySelector('small').textContent='KAIZOKU IDLE — MENU';
    $('honorsHeaderNote')?.remove();
    if(kind==='achievements'){
      if(!$('achievementContextHelp'))$('closePanel').insertAdjacentHTML('afterend','<span id="achievementContextHelp"><button type="button" class="hud-help-trigger" data-hud-help="achievement-help" aria-label="Ajuda: Conquistas e resgates" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="achievement-help" data-hud-help-title="Conquistas e resgates"><p>Conquistas permanentes, recompensas únicas e pontos de talento. Cada recompensa só pode ser resgatada uma vez.</p></template></span>');
    }else{clearAchievementHelp();header.insertAdjacentHTML('beforeend','<p id="honorsHeaderNote">Consulte as quatro facções, conheça seus patamares e acompanhe o ranking dos mares.</p>');}
  }
  let swordRank='E';
  function renderCharacterHub(body){
    if(characterTab!=='talents')MareTalentUI.unmount();
    $('characterTabs')?.remove();
    $('panelOverlay').classList.toggle('character-studio-mode',['status','appearance'].includes(characterTab));
    if(!['status','talents','achievements','haki','akuma','swords','hierarchy','profession','appearance'].includes(characterTab))characterTab='status';
    $('dialogTitle').textContent=({status:'Personagem',talents:'Talentos',achievements:'Conquistas',haki:'Haki',akuma:'Akuma no Mi',swords:'Compêndio de Espadas',hierarchy:'Hierarquia dos Mares',profession:'Minha Profissão',appearance:'Aparência'})[characterTab];
    if(characterTab==='profession'){getProfessionPanel().open(body);return;}
    if(characterTab==='appearance'){
      if(lobby96.snapshot().enabled){
        const blocked=appearanceAccess();
        if(blocked){body.innerHTML='<section id="profileAppearanceBlocked">'+MareUI.notice({text:blocked,tone:'info'})+'</section>';return;}
        appearanceDraft=appearanceDraft||MareCharacterAppearance.read(game);
        body.innerHTML='<section id="profileAppearance">'+MareCharacterStudio.appearance({value:appearanceDraft,savedGender:MareCharacterAppearance.read(game).gender,prefix:'profile',direction:profileDirection,factionId:game.factionId,factionName:factions[game.factionId].name})+'<p class="studio-save-status" role="status">'+escapeHTML(dollLookMessage)+'</p><div class="creation-actions">'+MareUI.button({label:'← Descartar alterações',attributes:{'data-appearance-cancel':''}})+MareUI.button({label:'Salvar aparência ✓',variant:'primary',disabled:MareCharacterAppearance.lockedGender(MareCharacterAppearance.read(game).gender),attributes:{'data-appearance-apply':''}})+'</div></section>';return;
      }

    }
    if(characterTab==='hierarchy'){honorsHeader('hierarchy');renderHierarchy(body);return;}
    if(characterTab==='status'){renderCharacter(body);return;}
    if(characterTab==='talents'){
      renderTalentPanel(body);return;
    }
    if(characterTab==='swords'){
      const complete=new Set(game.inventory.filter(i=>!i.locked&&itemBase(i).kind==='sword-collection').map(i=>itemBase(i).swordId));
      body.innerHTML=MareSwordCompendiumUI.render(game.swords||{},swordRank,{complete,online:!!ONLINE_GAME,
        ready:ONLINE_GAME?!!ONLINE_GAME.available&&ONLINE_GAME.controlled&&!ONLINE_GAME.pending&&!ONLINE_GAME.busy:saveWriter.exclusive});
      return;
    }
    if(characterTab==='akuma'){MareCompendium.mount(body,{getGame:()=>game,state:compendiumUI,register:registerFruit,hideTooltip:()=>gameTooltip.hide(),capacity:BAG_CAPACITY});return;}
    if(characterTab==='achievements'){honorsHeader('achievements');body.innerHTML=MareTalentUI.renderAchievements({game,escapeHTML,message:talentMessage,category:achievementCategory,busy:achievementClaimPending||!!(ONLINE_GAME&&(!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending)),claimingAll:achievementClaimPending});return;}
    renderCharacter(body); // Acesso direto ao perfil, sem tela intermediária.
  }
  async function claimOnlineAchievement(achievementId){
    if(!await onlineItemCommand('achievement.claim',{achievementId}))return false;
    talentDraft=null;talentDraftSeq=game.talentSeq;talentMessage='Recompensa registrada pelo servidor. Os pontos já estão disponíveis nos talentos.';renderPanel();return true;
  }
  async function claimAllAchievements(){
    if(!game||achievementClaimPending||ONLINE_GAME&&(!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending))return;
    if(!ONLINE_GAME&&(suppressSave||!saveWriter.owner))return;
    const ids=MareAchievementUI.summary(game).all.filter(a=>a.ready).map(a=>a.id);
    if(!ids.length)return;
    achievementClaimPending=true;talentMessage='Resgatando recompensas de todas as categorias…';renderPanel();
    let count=0,stopped=false;
    const owner=ONLINE_GAME?.data?.character?.id;
    try{
      if(ONLINE_GAME){
        for(const id of ids){
          if(ONLINE_GAME.data?.character?.id!==owner||!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending){stopped=true;break;}
          if(!MareAchievementUI.summary(game).all.some(a=>a.id===id&&a.ready))continue;
          if(!await claimOnlineAchievement(id)||!MareAchievementUI.summary(game).all.some(a=>a.id===id&&a.claimed)){stopped=true;break;}
          count++;
        }
        if(ONLINE_GAME.data?.character?.id===owner)talentMessage=(count?count+' conquista(s) resgatada(s). ':'')+(stopped?'O resgate foi interrompido. Confira a conexão e tente novamente para receber as restantes.':'Todos os pontos foram registrados nos talentos.');
      }else{
        const result=MareAchievements.claimAll(game,{power:getDerived(game,null).power});
        if(!result.ok){talentMessage=result.message;return;}
        if(!storeTalentChange(result.state))return;
        count=result.count;talentDraft=null;talentDraftSeq=game.talentSeq;
        talentMessage=count+' conquista(s) resgatada(s). +'+result.points+' PT disponíveis nos talentos.';
      }
    }finally{
      achievementClaimPending=false;
      if(currentPanel==='character'&&characterTab==='achievements'){renderPanel();$('dialogBody').querySelector('[data-achievement-claim-all]:not(:disabled),.achievement-list')?.focus({preventScroll:true});}
      updateNotifications();
    }
  }
  function talentPreviewIdentity(){
    const saved=MareTalents.buildFor(game);
    return JSON.stringify([game.characterId,game.classId,game.talentSeq,MareTalents.totalEarned(game),MareTalents.nodes(game.classId).map(n=>saved.nodes[n.id]||0),saved.keystone,saved.ultimate]);
  }
  function ensureTalentDraft(){
    const key=talentPreviewIdentity(),stale=!!talentDraft&&(talentDraftKey!==key||talentDraftSeq!==game.talentSeq);
    if(!talentDraft||stale){
      talentDraft=JSON.parse(JSON.stringify(MareTalents.buildFor(game)));talentDraftSeq=game.talentSeq;talentDraftKey=key;talentSelection=null;
      if(stale){selectedTalent=null;talentMessage='O personagem, os talentos ou os pontos mudaram. A prévia foi atualizada; revise os pontos antes de confirmar.';}
    }
    return !stale;
  }
  function talentEditingBlocked(){
    return talentCommitPending||!!(ONLINE_GAME?(!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending):(suppressSave||!saveWriter.owner));
  }
  function renderTalentPanel(body){
    ensureTalentDraft();
    body.innerHTML=MareTalentUI.render({game,draft:talentDraft,selected:selectedTalent,armed:talentSelection?.nodeId,busy:talentEditingBlocked(),message:talentMessage,escapeHTML});MareTalentUI.mount(body);
  }
  function storeTalentChange(next){
    if(ONLINE_GAME)return false;
    next=observeAchievements(next);const derived=getDerived(next,session?.talents);next.hp=Math.min(next.hp,derived.maxHP);next.energy=Math.min(next.energy,derived.maxEnergy);
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{talentMessage='Não foi possível salvar. Nenhum ponto foi consumido.';renderPanel();return false;}
    game=next;updateUI();return true;
  }
  async function confirmTalents(command){
    if(ONLINE_GAME)return !!await onlineItemCommand('talents.commit',{build:command.build});
    const result=MareTalents.commit(game,command);
    if(!result.ok){talentMessage=result.message;renderPanel();return false;}
    return storeTalentChange(result.state);
  }
  function activateTalent(nodeId,inspectOnly=false){
    if(talentEditingBlocked()){talentSelection=null;return false;}
    ensureTalentDraft();
    const plan=MareTalents.invest(game,talentDraft,nodeId);
    const armed=selectedTalent===nodeId&&talentSelection?.nodeId===nodeId&&talentSelection.classId===game.classId&&talentSelection.seq===game.talentSeq;
    selectedTalent=nodeId;
    if(!plan.ok){talentSelection=null;talentMessage=plan.message;renderPanel();return false;}
    const cost=MareTalents.spent(plan.build)-MareTalents.spent(talentDraft);
    if(inspectOnly||!armed){
      talentSelection={nodeId,classId:game.classId,seq:game.talentSeq};
      talentMessage='Confira o benefício. Clique novamente neste talento ou em Adicionar '+cost+' PT à prévia.';
      renderPanel();return false;
    }
    talentDraft=plan.build;talentSelection=null;talentMessage='+'+cost+' PT na prévia. Os bônus serão aplicados ao apertar Confirmar prévia.';renderPanel();return true;
  }
  function removeTalentPreviewPoint(nodeId){
    if(talentEditingBlocked())return false;
    if(!ensureTalentDraft()){renderPanel();return false;}
    const result=MareTalentUI.removePreviewPoint(game,talentDraft,nodeId);talentSelection=null;selectedTalent=nodeId;
    if(!result.ok){talentMessage=result.message;renderPanel();return false;}
    talentDraft=result.build;talentMessage='Pontos removidos apenas da prévia. Os talentos aplicados foram preservados.';renderPanel();return true;
  }
  function discardTalentPreview(){
    if(talentCommitPending)return false;
    talentDraft=null;talentSelection=null;ensureTalentDraft();talentMessage='Prévia descartada. Nenhum ponto foi aplicado.';renderPanel();return true;
  }
  async function confirmTalentPreview(){
    if(talentEditingBlocked())return false;
    if(!ensureTalentDraft()){renderPanel();return false;}
    const command={classId:game.classId,expectedSeq:game.talentSeq,build:JSON.parse(JSON.stringify(talentDraft))},validation=MareTalents.commit(game,command);
    if(!validation.ok){talentMessage=MareTalents.spent(talentDraft)===MareTalents.spent(MareTalents.buildFor(game))?'Adicione pontos à prévia antes de confirmar.':validation.message;renderPanel();return false;}
    const owner=game.characterId;
    talentSelection=null;talentCommitPending=true;talentMessage='Confirmando prévia…';renderPanel();
    try{
      const applied=await confirmTalents(command);
      if(game.characterId!==owner||game.classId!==command.classId)return false;
      if(applied){talentDraft=null;talentMessage='Prévia confirmada. Os bônus passivos já estão ativos.';}
      else if(talentMessage==='Confirmando prévia…')talentMessage='Confirmação não concluída. A prévia foi preservada; aguarde a sincronização antes de tentar novamente.';
      return applied;
    }catch{
      if(game.characterId===owner&&game.classId===command.classId)talentMessage='Não foi possível concluir a confirmação. Aguarde a sincronização e revise a prévia.';return false;
    }finally{
      talentCommitPending=false;talentSelection=null;renderPanel();
      if(currentPanel==='character'&&characterTab==='talents')$('dialogBody').querySelector('[data-talent-confirm]:not(:disabled),[data-talent-add]:not(:disabled),[data-talent-select]:not(:disabled)')?.focus({preventScroll:true});
    }
  }
  function showConfirmation(title,message,accept,acceptLabel='RECOMEÇAR',danger=true,describe=null,styleClass=''){
    if(document.querySelector('.confirmation-overlay'))return;
    const prior=document.activeElement,overlay=document.createElement('div');overlay.className='confirmation-overlay';if(styleClass)overlay.classList.add(styleClass);
    if(currentPanel==='kairoseki')overlay.classList.add('kairoseki-confirmation');
    for(const el of document.querySelectorAll('.toast.acquisition')){if(el.receipt)acquisitionBuffer.push({gains:[el.receipt]});el.remove();}
    let model=describe?.()||{result:message},busy=false,closed=false;
    const close=()=>{if(busy||closed)return;closed=true;MareUI.destroy(overlay);MareUI.syncModals();if(acquisitionBuffer.size&&!rewardTimer)rewardTimer=setTimeout(flushAcquisitionNotices,0);
      // Resizing or a confirmed inventory delta may replace the initiating button.
      const action=prior?.dataset?.forgeAction;
      const focus=prior?.isConnected?prior:currentPanel==='forge'&&action?
        [...$('dialogBody').querySelectorAll('[data-forge-action]')].find(b=>b.dataset.forgeAction===action):null;
      if(focus&&!focus.disabled&&!focus.closest('[inert],.hidden'))focus.focus({preventScroll:true});
    };
    function paint(note=''){
      overlay.innerHTML=MareUI.confirmation({title,message:describe?message:'Confira as informações antes de continuar.',acceptLabel,cancelLabel:acceptLabel==='RECOMEÇAR'?'VOLTAR':'CANCELAR',danger,model:model?{...model,notice:[note,model.notice].filter(Boolean).join(' ')}:null});MareUI.upgrade(overlay);
      overlay.querySelector('[data-confirm-cancel]').onclick=close;
      overlay.querySelector('[data-confirm-accept]').onclick=async()=>{
        if(busy||closed)return;
        // Revalidate the current operation once; ordinary background updates do not
        // require another confirmation. Actual eligibility errors still stop it.
        if(describe){model=describe();if(model.error){paint();overlay.querySelector('[data-confirm-cancel]').focus();return;}}
        busy=true;const card=overlay.querySelector('.confirmation-card');card.setAttribute('aria-busy','true');for(const b of card.querySelectorAll('button'))b.disabled=true;overlay.querySelector('[data-confirm-accept]').textContent='PROCESSANDO…';
        try{const result=await accept();busy=false;if(result===false){if(describe)model=describe();paint('A operação não foi concluída. Confira o aviso e revise os dados.');overlay.querySelector('[data-confirm-cancel]').focus();}else close();}
        catch(error){busy=false;paint('Não foi possível concluir a operação. Confira o estado antes de tentar novamente.');overlay.querySelector('[data-confirm-cancel]').focus();console.error('Falha na operação confirmada:',error);}
      };
    }
    overlay.addEventListener('click',event=>event.stopPropagation());
    overlay.addEventListener('keydown',event=>{event.stopPropagation();if(event.key==='Escape'){event.preventDefault();close();}if(event.key==='Enter'&&(event.repeat||!event.target.matches('button'))){event.preventDefault();}if(event.key==='Tab'){const xs=[...overlay.querySelectorAll('button:not(:disabled),summary,[tabindex="0"]')],first=xs[0],last=xs.at(-1);if(!xs.length){event.preventDefault();return;}if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});
    MareUI.bindModal(overlay,close);overlay.addEventListener('pointerdown',event=>{if(event.target===overlay)event.preventDefault();});
    paint();document.body.append(overlay);MareUI.syncModals();overlay.querySelector('[data-confirm-cancel]').focus();
  }
  async function confirmAttributes(){
    if(attributeBuildPreview){const p=attributeBuildPreview;if(p.fingerprint!==JSON.stringify([game.attributes,game.attributePoints,game.attributeBuild])){prepareAttributeBuild();toast('Os pontos mudaram. Confira a nova prévia.');return;}if(ONLINE_GAME){if(!await onlineItemCommand('attributes.distribute',{profile:p.profile,count:p.count}))return;}else{const next=structuredClone(game);if(!MareCharacters.commit(next,attributeDraft)||suppressSave||!saveWriter.owner)return;next.attributeBuild.credits=p.credits;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{toast('Não foi possível salvar. Pontos preservados.','danger');return;}game=next;}attributeBuildPreview=null;attributeDraft=MareCharacters.empty();allocationMessage='Build aplicada.';updateUI();renderPanel();return;}

    if(ONLINE_GAME){
      const allocation={...attributeDraft};
      if(await onlineItemCommand('attributes.allocate',{allocation})){
        attributeDraft=MareCharacters.empty();allocationMessage='';attributeSuccessUntil=performance.now()+1600;renderPanel();toast('Atributos confirmados.','good');
      }
      return;
    }
    const next=structuredClone(game);if(suppressSave||!saveWriter.owner)return;
    if(!MareCharacters.commit(next,attributeDraft)){toast('Pontos insuficientes ou distribuição inválida.','danger');return;}
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{toast('Não foi possível salvar. Pontos preservados.','danger');return;}game=next;
    attributeDraft=MareCharacters.empty();allocationMessage="";attributeSuccessUntil=performance.now()+1600;updateUI();renderPanel();toast('Atributos aplicados ao combate.','good');
  }
  let mapReturnFocus=null;
  let voyageUI={region:'east-blue',selected:null};
  let prisonFloor=1;
  const monsterUnavailable=()=>'<span class="dungeon-silhouette" aria-hidden="true">?</span><strong>Indisponível</strong>';
  function selectVoyageRegion(id){
    const region=MareArchipelago.regions.find(r=>r.id===id);if(!region||region.locked)return;
    voyageUI={region:id,selected:null};renderPanel();$('voyageRegionTabs').querySelector('[data-voyage-region="'+id+'"]')?.focus({preventScroll:true});
  }
  const expeditionPreviewBitmaps=new Map();
  function fitExpeditionBitmap(c,key,im,w,h){
    let cached=expeditionPreviewBitmaps.get(key);
    if(!cached){
      const source=document.createElement('canvas');source.width=im.width||im.naturalWidth;source.height=im.height||im.naturalHeight;
      const d=source.getContext('2d',{willReadFrequently:true});d.drawImage(im,0,0);
      const pixels=d.getImageData(0,0,source.width,source.height).data;
      let x0=source.width,y0=source.height,x1=-1,y1=-1;
      for(let y=0;y<source.height;y++)for(let x=0;x<source.width;x++)if(pixels[(y*source.width+x)*4+3]>16){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
      if(x1<0)return 'unavailable';
      cached={source,x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};expeditionPreviewBitmaps.set(key,cached);
    }
    const f=Math.min(w*.8/cached.w,h*.79/cached.h),dw=Math.round(cached.w*f),dh=Math.round(cached.h*f);
    c.drawImage(cached.source,cached.x,cached.y,cached.w,cached.h,Math.round((w-dw)/2),Math.round(h*.94-dh),dw,dh);return 'ready';
  }
  function drawExpeditionMonster(c,type,w,h){
    c.clearRect(0,0,w,h);c.imageSmoothingEnabled=false;
    if(MareSpriteCombatV2.resolve(type,'idle','south')?.entry?.monster){
      const state=MareSpriteCombatV2.status(type,'idle','south');
      if(state!=='ready')return state==='loading'?'loading':'unavailable';
      return MareSpriteCombatV2.draw(c,type,w/2,h*.94,{action:'idle',direction:'south',time:0,height:h*.79,fit:w*.85})?'ready':'unavailable';
    }
    if(type==='cesar'){
      const cached=expeditionPreviewBitmaps.get(type);
      if(cached)return fitExpeditionBitmap(c,type,cached.source,w,h);
      void MareEmberRenderer.prepareMonsters(['cesar']);
      const source=document.createElement('canvas');source.width=source.height=256;
      const drawn=MareEmberRenderer.monster(source.getContext('2d'),{type:'cesar',skin:'cesar',x:128,y:240,emberFacing:'south',attackAnim:0,moving:0},0);
      return drawn?fitExpeditionBitmap(c,type,source,w,h):'loading';
    }
    const im=staticMobImage(type);if(!im)return 'unavailable';
    if(!im.complete)return 'loading';if(!im.naturalWidth)return 'unavailable';
    return fitExpeditionBitmap(c,type,im,w,h);
  }

  function expeditionHeader(tabs=''){
    $('voyageRegionTabs')?.remove();$('expeditionBack')?.remove();
    const header=$('dialogTitle').parentElement;
    header.querySelector('small').textContent='KAIZOKU IDLE — MENU';
    if(tabs)header.insertAdjacentHTML('beforeend',tabs);
    $('closePanel').insertAdjacentHTML('beforebegin','<button type="button" id="expeditionBack" data-mode="modes">← Modos de jogo</button>');
  }
  let voyageTravelAvailable=false,voyageLevel=0;
  function voyageTravelReady(){return !ONLINE_GAME||Boolean(ONLINE_GAME.data?.online.world&&ONLINE_GAME.available&&ONLINE_GAME.controlled);}
  async function saveHuntLootPreferences(settings){
    if(!game||!MareLootAutomation.valid(settings))return false;
    if(ONLINE_GAME){
      if(!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending)return false;
      try{await ONLINE_GAME.command('profile.preferences',{huntLoot:settings});syncOnlineGame();return true;}
      catch(error){onlineUI?.error(error);return false;}
    }
    const before=game.preferences;
    game.preferences={...before,huntLoot:MareLootAutomation.normalize(settings)};
    if(saveGame()===true)return true;
    game.preferences=before;return false;
  }
  function renderVoyages(body){
    voyageTravelAvailable=voyageTravelReady();voyageLevel=game.level;
    let region=MareArchipelago.regions.find(r=>r.id===voyageUI.region);
    if(!region||region.locked){voyageUI={region:'east-blue',selected:null};region=MareArchipelago.regions[0];}
    const islands=MareArchipelago.list(voyageUI.region),selected=islands.find(i=>i.id===voyageUI.selected)||null;
    const ui=MareVoyageUI.voyage({region,regions:MareArchipelago.regions,islands,selected,game,scene,canTravel:selected&&MareArchipelago.canTravel(selected.id,game.level),travelReady:voyageTravelAvailable,chroniclesDrop:(()=>{const guardian=MareChroniclesRules.guardianForRegion(region.id),summary=ONLINE_GAME?.data?.online.chronicles?.catalog?.find(g=>g.id===guardian?.id);return guardian?{guardian,definition:itemDefs[guardian.poneglyphDef],chance:summary?.effectivePoneglyphChance}:null;})(),huntXpMultiplier:selected?.area?MareHunt.mapXpMultiplier(selected.area,game.level):null});
    expeditionHeader(ui.tabs);body.innerHTML=ui.body;MareVoyageUI.hydrate(body,drawExpeditionMonster);
    MareLootAutomationUI.bind(body,{getSettings:()=>game.preferences?.huntLoot,canSave:()=>!ONLINE_GAME||Boolean(ONLINE_GAME.available&&ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending),onSave:saveHuntLootPreferences});
    $('voyageRegionTabs').querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  let prisonPreparedDraft=null;
  function ensurePrisonEncounter(floor){
    const existing=MarePrison.resolveEncounter(game.impelDown.encounter,monsterTypes);
    if(existing?.floor===floor)return existing;
    if(ONLINE_GAME)return null;
    const result=prisonPreparedDraft?.enemy?.floor===floor&&floor===MarePrison.progress(game.impelDown)+1?prisonPreparedDraft:MarePrison.prepareEncounter(game,floor,monsterTypes);
    if(!result.ok)return null;
    // Retry the same unsaved identity; never replace current inventory/progression with an old snapshot.
    prisonPreparedDraft=result;
    const next={...game,impelDown:{...game.impelDown,encounter:{...result.state.impelDown.encounter}}};
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{return null;}
    game=next;prisonPreparedDraft=null;return result.enemy;
  }
  function renderPrison(body){
    if(!ONLINE_GAME){
      const next=MarePrison.refreshDaily(game,Date.now(),{active:!!impelRun});
      if(next.impelDown.day!==game.impelDown.day){
        try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));game=next;prisonPreparedDraft=null;prisonFloor=Math.min(100,MarePrison.progress(game.impelDown)+1);}catch{toast('Não foi possível salvar o reinício diário. Tente novamente.','danger');}
      }
    }
    prisonFloor=Math.min(prisonFloor,MarePrison.unlockedThrough(game));
    const floor=prisonFloor;
    let enemy=impelRun?.currentFloor===floor?impelRun.enemy:null,preparationFailed=false;
    if(!enemy&&MarePrison.canEnter(game,floor)&&!impelRun){enemy=ensurePrisonEncounter(floor);preparationFailed=!enemy;}
    if(!enemy&&game.impelDown.lastEncounter?.floor===floor)enemy=MarePrison.resolveEncounter(game.impelDown.lastEncounter,monsterTypes);
    expeditionHeader();
    body.innerHTML=MareVoyageUI.prison({system:MarePrison,game,floor,enemy,activeFloor:impelRun?.currentFloor,active:!!impelRun,pending:!!impelRun?.pending,preparationFailed:preparationFailed||!!impelRun?.preparationPending,rewardsBusy:impelRewardsClaiming,canClaim:impelRewardsWritable()});
    MareVoyageUI.hydrate(body,drawExpeditionMonster);
    const list=body.querySelector('.prison-floor-scroll'),button=list?.querySelector('[aria-pressed=true]');
    if(button)list.scrollTop=Math.max(0,button.offsetTop-list.offsetTop-list.clientHeight*.35);
  }
  function profileClassIcon(id){return MareItemArt.classPath(id);}
  const warehouseUI=MareUtilitiesUI.createState();
  function renderUtilities(body){
    MareUtilitiesUI.renderHub(body,{game,inventoryCapacity:BAG_CAPACITY,warehouseCapacity:MareWarehouse.capacity,potionIcon:MareItemArt.path('potion'),onOpen:openPanel});
  }
  function renderWarehouse(body){
    const available=!ONLINE_GAME||Array.isArray(ONLINE_GAME.data?.online.originalInventory?.warehouse);
    const canTransfer=!ONLINE_GAME||Boolean(ONLINE_GAME.available&&ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending);
    MareUtilitiesUI.renderWarehouse(body,{game,ui:warehouseUI,icon:itemIcon,name:item=>MareForge.gearName(item,itemDefs),rarity:itemRarity,inventoryCapacity:BAG_CAPACITY,warehouseCapacity:MareWarehouse.capacity,available,canTransfer,busy:warehouseTransferBusy,transferNotice:ONLINE_GAME&&!ONLINE_GAME.controlled?'Assuma o controle do personagem para movimentar seus itens.':'Aguarde a sincronização para movimentar seus itens.',
      onTransfer:async(direction,id)=>{try{await transferWarehouseItem(direction,id);}finally{if(currentPanel==='warehouse')renderPanel();}}
    });
  }
  function renderUtilitiesNavigation(){
    const overlay=$('panelOverlay');
    overlay.classList.toggle('utilities-mode',['utilities','warehouse','shop'].includes(currentPanel));
    if(!['forge','shop','warehouse'].includes(currentPanel)){$('utilitiesBack')?.remove();return;}
    const button=$('utilitiesBack')||document.createElement('button');button.type='button';button.id='utilitiesBack';button.textContent='← Utilidades';button.setAttribute('aria-label','Voltar para Utilidades');
    button.onclick=()=>openPanel('utilities');
    if(!button.isConnected)$('closePanel').insertAdjacentElement('beforebegin',button);
    if(currentPanel==='shop'){const brand=$('dialogTitle').parentElement.querySelector('small');brand.dataset.originalBrand ||= brand.textContent;brand.textContent='Donquixote';}
  }
  function renderPanel(){onlinePanelWaiting=false;if(currentPanel!=='character'||characterTab!=='achievements')clearAchievementHelp();const professionOpen=currentPanel==='character'&&characterTab==='profession';if(!professionOpen)professionPanel?.close();$('panelOverlay').classList.toggle('profession-mode',professionOpen);if(currentPanel==='lobby-channels'){void renderLobbyChannels();return;}if(currentPanel==='kairoseki'){renderKairosekiStore();return;}if(currentPanel==='market'){renderMarketPanel();return;}if(['friends','messages','mail','trade'].includes(currentPanel)){renderSocialPanel();return;}if(currentPanel==='crew'){renderCrewPanel();return;}if(currentPanel==='party'){renderPartyPanel();return;}if(ONLINE_GAME){if(currentPanel==='map'||currentPanel==='journal'||currentPanel==='settings'||currentPanel==='character'&&characterTab==='profession'||ONLINE_GAME.data?.online.originalInventory&&(['inventory','utilities','warehouse','forge','shop'].includes(currentPanel)||(ONLINE_GAME.data.online.profile&&['myprofile','settings','help'].includes(currentPanel))||(ONLINE_GAME.data.online.battle&&currentPanel==='hunt')||(ONLINE_GAME.data.online.contracts&&currentPanel==='contracts')||(ONLINE_GAME.data.online.prison&&currentPanel==='prison')||(ONLINE_GAME.data.online.dungeons&&['dungeons','akuma-reveal'].includes(currentPanel))||(ONLINE_GAME.data.online.haki&&currentPanel==='haki')||(currentPanel==='character'&&((characterTab==='status'&&ONLINE_GAME.data.online.combatPreview?.rulesetId==='original-character-v1')||(characterTab==='talents'&&ONLINE_GAME.data.online.talents)||(characterTab==='achievements'&&ONLINE_GAME.data.online.achievements)||(characterTab==='hierarchy'&&ONLINE_GAME.data.online.hierarchy)||(characterTab==='akuma'&&ONLINE_GAME.data.online.fruits)||characterTab==='swords'||(characterTab==='appearance'&&ONLINE_GAME.data.online.profile))))){onlineUI?.close();}else{onlineUI?.open(currentPanel,characterTab);return;}}if(!currentPanel||!game)return;MareHakiUI.unmount();$('panelOverlay').classList.toggle('haki-mastery-mode',currentPanel==='haki');MarePlayerHub.unmount();$('panelOverlay').classList.toggle('captain-hd-mode',['journal','myprofile','settings'].includes(currentPanel));$('panelOverlay').dataset.uiPanel=currentPanel;$('panelOverlay').classList.toggle('honors-hd-mode',currentPanel==='character'&&['achievements','hierarchy'].includes(characterTab));$('panelOverlay').classList.toggle('achievements-hd-mode',currentPanel==='character'&&characterTab==='achievements');$('panelOverlay').classList.toggle('hierarchy-hd-mode',currentPanel==='character'&&characterTab==='hierarchy');if(!['achievements','hierarchy'].includes(characterTab)||currentPanel!=='character')$('honorsHeaderNote')?.remove();const body=$('dialogBody');$('panelOverlay').classList.toggle('boss-dungeons-mode',['dungeons','akuma-reveal'].includes(currentPanel));$('panelOverlay').classList.toggle('akuma-reveal-mode',currentPanel==='akuma-reveal');MareVoyageUI.unmount();$('panelOverlay').classList.toggle('voyage-hd-mode',['map','prison'].includes(currentPanel));if(!['map','prison'].includes(currentPanel)){$('expeditionBack')?.remove();}const isSwordCompendium=currentPanel==='character'&&characterTab==='swords';const isCompendium=currentPanel==='character'&&(characterTab==='akuma'||isSwordCompendium);$('panelOverlay').classList.toggle('sword-compendium-mode',isSwordCompendium);$('panelOverlay').classList.toggle('compendium-hd-mode',isCompendium);MareCompendium.unmount();const isTalents=currentPanel==='character'&&characterTab==='talents';$('panelOverlay').classList.toggle('talents-hd-mode',isTalents);if(!isTalents)MareTalentUI.unmount();$('panelOverlay').classList.toggle('forge-hd-mode',currentPanel==='forge');if(currentPanel!=='character')$('panelOverlay').classList.remove('character-studio-mode');$('panelOverlay').classList.toggle('contracts-mode',currentPanel==='contracts');$('panelOverlay').classList.toggle('character-mode',currentPanel==='character');$('panelOverlay').classList.toggle('voyage-mode',['map','prison'].includes(currentPanel));if(currentPanel!=='inventory'){$('panelOverlay').classList.remove('inventory-mode','pirate-hd');$('inventoryHeadMeta')?.classList.add('hidden');}const titles={haki:'Haki',journal:'Jornal do Morgan',myprofile:'Meu Perfil',settings:'Configurações',hunt:'Rota da caçada',dev:'Laboratório DEV',inventory:'Inventário',utilities:'Utilidades',warehouse:'Armazém',forge:'Forja das Correntes',character:'Personagem',modes:'Modos de jogo',prison:'Impel Down',dungeons:'Masmorra de Chefes','akuma-reveal':'Akuma formada',map:'Mapa do Arquipélago',contracts:'Quadro de Contratos',shop:'Loja de Poções',help:'Guia do Navegante'};$('dialogTitle').textContent=titles[currentPanel]||currentPanel;const forgeBrand=$('dialogTitle').parentElement.querySelector('small');if(forgeBrand){if(currentPanel==='forge'){forgeBrand.dataset.originalBrand ||= forgeBrand.textContent;forgeBrand.textContent=forgeNpcName;}else if(forgeBrand.dataset.originalBrand)forgeBrand.textContent=forgeBrand.dataset.originalBrand;}if(currentPanel!=='map')$('voyageRegionTabs')?.remove();body.dataset.view=currentPanel;document.querySelectorAll('.bottom-nav [data-panel]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.panel===currentPanel||(b.dataset.panel==='utilities'&&['forge','shop','warehouse'].includes(currentPanel))||(b.dataset.panel==='modes'&&['map','prison'].includes(currentPanel)))));
    if(['journal','myprofile','settings'].includes(currentPanel)){
      gameTooltip.hide();
      const g=game,s=getDerived(),className=classes[game.classId]?.name||game.classId;
      const equipment=game.preferences?.hideItems?[]:[...inventorySlotsLeft,...inventorySlotsRight].map(key=>{
        const item=game.equipment?.[key],def=item?itemBase(item):null,rarity=item?itemRarity(item):null;
        return {key,slot:slotNames[key]||key,item:!!item,name:item?MareForge.gearName(item,itemDefs):'Vazio',gear:item&&MareForge.isGear(item,itemDefs),icon:item?(MareItemArt.path(item.def,def)||def.icon_path):null,rarity,rarityName:rarityNames[rarity],level:item?.level,plus:item?.plus};
      });
      body.innerHTML=MarePlayerHub.render(currentPanel,{online:!!ONLINE_GAME,crewIdentity,game:g,stats:s,bounty:playerBounty(),className,factionName:factions[g.factionId]?.name,title:selectedDisplayTitle(g)?.label||MareHierarchy.title(g.factionId,g.hierarchyTier),classIcon:profileClassIcon(g.classId),factionIcon:'assets/ui/faction-emblems/'+(factions[g.factionId]?g.factionId:'pirate')+'.png',equipment});
      MarePlayerHub.hydrate(currentPanel);
    }
    if(currentPanel==='haki'){$('characterTabs')?.remove();body.innerHTML=MareHakiUI.render(game,session.haki,{inHunt:scene==='hunt',alive:game.hp>0&&session.respawn<=0,defs:itemDefs,selected:hakiSelected});MareHakiUI.refresh(body,game,session.haki,{inHunt:scene==='hunt',alive:game.hp>0&&session.respawn<=0,defs:itemDefs});}
    if(currentPanel==='shop'){renderMerchantShop(body);if(marketAvailable())body.insertAdjacentHTML('beforeend','<aside class="merchant-market-link"><span><b>Mercado dos Mares</b><small>Comércio entre jogadores</small></span><button type="button" class="dialog-button" data-market-open>ABRIR MERCADO DOS MARES</button></aside>');}
    renderUtilitiesNavigation();
    if(currentPanel==='utilities')renderUtilities(body);
    if(currentPanel==='warehouse')renderWarehouse(body);
    if(currentPanel==='contracts')renderContractsPanel(body);
    if(currentPanel==='inventory'){renderInventory(body);}
    if(currentPanel==='forge')renderForge(body);
    if(currentPanel!=='character'){MareTalentUI.unmount();$('characterTabs')?.remove();}
    if(currentPanel==='character')renderCharacterHub(body);
    if(currentPanel==='map')renderVoyages(body);
    if(currentPanel==='prison')renderPrison(body);
    if(currentPanel==='dungeons')renderBossDungeons(body);
    if(currentPanel==='akuma-reveal'){
      const record=game.bossDungeons?.reveal,fruit=record&&MareAkuma.byId(record.fruitId);body.innerHTML=fruit?MareBossDungeonUI.reveal(record,fruit):'<p>Você já conferiu esta fruta.</p>';
    }
    if(currentPanel==='hunt')renderHuntRoute(body);
    if(currentPanel==='dev')body.innerHTML=MareDev.render({g:game,on:DEV_ACTIVE,classes,defs:itemDefs,E:escapeHTML,status:devMessage,review:{...lobby96.snapshot(),debugEnabled:paperDollDebug}});
    if(currentPanel==='help'){body.innerHTML=`<div class="help-copy"><p><strong>Bem-vindo a Kaizoku Idle.</strong> Esta é uma demonstração jogável offline de um futuro RPG Idle online, em um universo marítimo original.</p><ul><li><strong>Lobby:</strong> clique no chão para caminhar e nos NPCs para abrir seus serviços. Abra Modos de jogo (M) e escolha Arquipélago para viajar ou Impel Down para enfrentar os andares da prisão.</li><li><strong>Auto-caçada:</strong> seu personagem procura monstros, anda até eles e ataca sozinho. O botão AUTO-CAÇADA pausa ou retoma.</li><li><strong>Teclas 1–3 e 4–5:</strong> ativam, respectivamente, habilidades de Akuma e da classe; se a caçada estiver ligada, o personagem também usa habilidades automaticamente quando apropriado.</li><li><strong>Tecla Q:</strong> usa uma poção de vida. É possível comprar mais por ${potions.health.price} Berry.</li><li><strong>Contratos:</strong> conclua as caçadas listadas à direita e resgate as recompensas.</li><li><strong>Inventário:</strong> equipe os itens encontrados. Equipamentos alteram atributos reais.</li><li><strong>Utilidades (F):</strong> reúne a Forja das Correntes, a Loja de Poções do Donquixote e o Armazém de 300 espaços. O inventário comporta 250 espaços.</li><li><strong>Mapa:</strong> a Cidade das Conchas é desbloqueada no nível 6.</li><li><strong>Salvamento:</strong> seu progresso é salvo automaticamente neste navegador, com LocalStorage. Não existe conta online, chat real ou progresso com a página fechada nesta versão.</li></ul><p>Este é um protótipo gratuito de desenvolvimento. O MMORPG, o servidor multiplayer, o banco de dados e as relíquias estão planejados para fases posteriores.</p><button class="dialog-button secondary" data-export="1">EXPORTAR SAVE (JSON)</button><button class="dialog-button secondary" data-import="1">IMPORTAR SAVE</button><button class="dialog-button secondary" data-reset="1">RECOMEÇAR JOGO</button></div><input type="file" id="saveImport" accept=".json,application/json" style="display:none"/>`;}
    if(currentPanel==='help'){
      const list=body.querySelector('.help-copy ul'),items=[...list.children],sections=document.createElement('div');sections.className='help-sections';
      for(const [title,start,end] of [['Exploração e combate',0,4],['Progressão e equipamentos',4,8],['Seu progresso salvo',8,9]]){
        const section=document.createElement('section'),heading=document.createElement('h3'),group=document.createElement('ul');heading.textContent=title;items.slice(start,end).forEach(item=>group.append(item));section.append(heading,group);sections.append(section);
      }
      list.replaceWith(sections);
      const attributes=document.createElement('p');attributes.className='help-attributes';attributes.textContent='Atributos: cada classe nasce com 50 pontos fixos. A partir do nível 2, você ganha 5 pontos livres por nível. Em Personagem, escolha +1, +5, +10, +25 ou MÁX, confira a prévia e confirme para aplicar. Cancelar preserva seus pontos.';sections.children[1].append(attributes);
    }
    if(ONLINE_GAME?.data?.online.originalInventory){
      const blocked=!ONLINE_GAME.available||!ONLINE_GAME.controlled||ONLINE_GAME.busy||!!ONLINE_GAME.pending;
      onlinePanelWaiting=!!(ONLINE_GAME.busy||ONLINE_GAME.pending);
      if(blocked)for(const b of body.querySelectorAll('[data-equip],[data-unequip],[data-sell],[data-inv-lock],[data-auto-equip],[data-buy-potion],[data-forge-action],[data-forge],[data-inv-use-potion],[data-batch=sell],[data-batch=lock],[data-batch=unlock],[data-build-preview],#attributeBuildProfile,#attributeAuto,[data-attribute-add],#confirmAttributes,[data-claim],[data-contract-claim-all],[data-talent-add],[data-talent-confirm],[data-talent-reset],[data-achievement-claim],[data-achievement-claim-all],[data-prison-prepare],[data-prison-enter],[data-prison-claim],[data-prison-claim-all],[data-open-pearl-box],[data-open-reward-box],[data-open-forge-booster],[data-dungeon-enter],[data-form-akuma],[data-akuma-reveal-continue]'))b.disabled=true;
      if(!ONLINE_GAME.available||!ONLINE_GAME.controlled){
        const note=document.createElement('p');note.className='online-state-note';note.setAttribute('role','status');
        note.textContent=!ONLINE_GAME.available?'Conexão interrompida. As ações estão pausadas.':'Este personagem está sob controle de outra aba.';
        const b=document.createElement('button');b.type='button';b.className='dialog-button';b.dataset.onlineAction='control';b.textContent='Assumir controle';b.disabled=ONLINE_GAME.busy;if(ONLINE_GAME.available)note.append(' ',b);body.prepend(note);
      }
    }
  }
  function devApply(command){
    const result=MareDev.execute(game,command,{active:DEV_ACTIVE,defs:itemDefs,makeItem:(def,level,rarity)=>newItem(def,level,false,rarity),starterWeapon});
    if(!result.ok){devMessage=result.message;renderPanel();return;}
    const next=result.state,d=getDerived(next,null);
    if(['restore','level','class','build','haki-kit','haki-unlock'].includes(command.type)){next.hp=d.maxHP;next.energy=d.maxEnergy;if(command.type==='restore')next.haki.current=100;}
    next.hp=Math.min(next.hp,d.maxHP);next.energy=Math.min(next.energy,d.maxEnergy);
    if(command.type==='low-hp')next.hp=Math.max(1,Math.round(d.maxHP*.2));
    if(command.type==='cooldowns'){next.talentCooldowns={};next.haki.kingReadyAt=0;}
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{devMessage='Não foi possível salvar. Comando cancelado.';renderPanel();return;}
    game=next;
    if(['class','build','talents-reset','attributes-reset','level','restore'].includes(command.type)){session.talents=MareTalentCombat.create();session.respawn=0;world.hero.combat=null;}
    if(command.type==='cooldowns')session.cooldowns=[0,0,0];
    if(command.type==='haki-lock'||game.haki.current<=0)MareHaki.stop(session.haki);
    attributeDraft=MareCharacters.empty();talentDraft=null;devMessage=result.message;updateUI();renderPanel();
  }
  function devSpawn(type){
    if(!DEV_ACTIVE||scene!=='hunt'){toast('Entre em uma expedição antes de criar inimigos.');return;}
    if(type==='boss'&&!MareHunt.get(game.area)?.boss){toast('Esta ilha ainda não tem chefe.');return;}
    if(type==='cocox'&&game.area!=='rare'){toast('Cocox só habita a Ilha dos Animais Raros.');return;}
    if(livingMobs().length>=15){toast('Limpe os inimigos antes de criar mais.');return;}
    const nav=navigator();let point=null;
    for(const r of [100,150,200]){for(let a=0;a<Math.PI*2;a+=Math.PI/8){const p={x:world.hero.x+Math.cos(a)*r,y:world.hero.y+Math.sin(a)*r};if(nav.walkable(p.x,p.y)&&nav.clear(world.hero,p)&&!livingMobs().some(m=>distance(m,p)<55)){point=p;break;}}if(point)break;}
    if(!point){toast('Não há espaço livre próximo. Mova o personagem.');return;}
    const sector=MareHunt.sectorAt(game.area,point,huntAnchors()),profile=MareHunt.profile(game.area,sector.id,type,Math.random()),skin=activeMap().id==='dawn'?MareEmber.skins.cesar:activeMap().id==='embers'?MareEmber.skins[type]:null;
    world.mobs.push({id:world.nextID++,level:profile.level,area:game.area,source:'world',type,name:type==='boss'?MareHunt.get(game.area).boss:skin?.name,skin:skin?.id,district:sector.id,...point,anchorX:point.x,anchorY:point.y,...profile,hp:profile.maxHP,attackClock:2,attackCount:2,bob:0,alive:true,hit:0,slow:0,telegraph:null,emberFacing:'south',emberElapsed:0,attackAnim:0,moving:0});
    toast('Inimigo de teste criado. Feche o laboratório para combater.');
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-headgear-visibility]')){
      if(currentPanel!=='inventory'||!MareHeadgear.equippedHead(game)||MareHeadgear.alwaysHidden(game))return;
      if(ONLINE_GAME){void onlineItemCommand('profile.preferences',{hideHeadgear:!MareHeadgear.hidden(game)});return;}
      const next=MareHeadgear.withPreference(game,!MareHeadgear.hidden(game));
      try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));game=next;$('saveDot').style.background='#65c9bc';}
      catch{toast('Não foi possível salvar a preferência. O visual anterior foi preservado.','danger');return;}
      renderPortrait();renderPanel();document.querySelector('[data-headgear-visibility]')?.focus({preventScroll:true});return;
    }
    if(e.target.closest('[data-appearance-cancel]')){appearanceDraft=MareCharacterAppearance.read(game);dollLookMessage='Alterações descartadas.';renderPanel();return;}
    if(e.target.closest('[data-appearance-apply]')){
      if(currentPanel!=='character'||characterTab!=='appearance')return;
      const blocked=appearanceAccess();
      if(blocked){toast(blocked,'danger');renderPanel();return;}
      const saved=MareCharacterAppearance.read(game);
      if(MareCharacterAppearance.lockedGender(saved.gender)||!MareCharacterAppearance.canSaveAppearance(appearanceDraft,saved)){dollLookMessage=MareCharacterAppearance.unavailableMessage;renderPanel();return;}
      if(ONLINE_GAME)void onlineItemCommand('profile.appearance',{appearance:appearanceDraft});
      return;
    }
    const sector=e.target.closest('[data-hunt-sector]');if(sector){followHuntSector(sector.dataset.huntSector);return;}const first=e.target.closest('[data-hunt-first]');if(first&&!first.disabled){claimHuntFirst(first.dataset.huntFirst);return;}
    if(e.target.closest('[data-dev-open]')&&MareDev.ENABLED){openPanel('dev');return;}
    if(currentPanel!=='dev')return;
    if(e.target.closest('[data-dev-doll-debug]')&&DEV_ACTIVE){paperDollDebug=!paperDollDebug;renderPanel();return;}
    if(e.target.closest('[data-dev-enter]')){const r=MareDev.seed(localStorage,game);if(r.ok)location.assign(MareDev.targetURL(location.href,true));else toast(r.message,'danger');return;}
    if(!DEV_ACTIVE)return;
    if(e.target.closest('[data-dev-exit]')){saveGame();location.assign(MareDev.targetURL(location.href,false));return;}
    if(e.target.closest('[data-dev-recopy]')){showConfirmation('Recriar laboratório?','Substitui somente o save de teste por uma nova cópia da aventura normal.',()=>{try{const normal=JSON.parse(localStorage.getItem(MareDev.NORMAL_KEY));const r=MareDev.seed(localStorage,normal,{replace:true});if(!r.ok){toast(r.message,'danger');return;}suppressSave=true;location.reload();}catch{toast('Save normal indisponível.','danger');}},'RECRIAR CÓPIA');return;}
    if(e.target.closest('[data-dev-close]')){closePanel();return;}
    const go=e.target.closest('[data-dev-go]');if(go){if(go.dataset.devGo==='haki'&&!game.has_haki_unlocked){showHakiRequirements();return;}if(go.dataset.devGo==='haki'){openPanel('haki');return;}openPanel('character');characterTab=go.dataset.devGo;renderPanel();return;}
    const travel=e.target.closest('[data-dev-travel]');if(travel){if(travel.dataset.devTravel==='lobby')returnLobby();else worldChange(travel.dataset.devTravel);return;}
    const spawn=e.target.closest('[data-dev-spawn]');if(spawn){devSpawn(spawn.dataset.devSpawn);return;}
    if(e.target.closest('[data-dev-clear]')){world.mobs=[];world.target=null;world.spawnClock=60;autoPlay=false;MareHaki.stop(session.haki);updateUI();toast('Inimigos removidos. Novos spawns em 60 segundos.');return;}
    const button=e.target.closest('[data-dev-command]');if(!button)return;
    const type=button.dataset.devCommand,value=id=>$(id).value,num=id=>Number(value(id)),command={type};
    if(type==='level')command.level=button.dataset.value?Number(button.dataset.value):num('devLevel');
    if(type==='class')command.classId=value('devClass');
    if(type==='will')command.amount=Number(button.dataset.value);
    if(type==='build'){command.keystone=value('devKeystone');command.ultimate=value('devUltimate');}
    if(type==='achievement')command.id=value('devAchievement');
    if(type==='prison-preview')command.floor=num('devFloor');
    if(type==='item')Object.assign(command,{index:num('devItem'),count:num('devCount'),level:num('devItemLevel'),plus:num('devPlus'),rarity:value('devRarity')});
    devApply(command);
  });
  $('dialogBody').addEventListener('submit',e=>{
    const form=e.target.closest('[data-merchant-order]');if(!form||currentPanel!=='shop')return;
    e.preventDefault();
    void purchasePotion(form.dataset.merchantOrder,form.querySelector('[data-merchant-quantity]').valueAsNumber);
  });
  $('dialogBody').addEventListener('input',e=>{
    if(!e.target.matches('[data-merchant-quantity]'))return;
    const form=e.target.closest('[data-merchant-order]'),kind=form.dataset.merchantOrder,quantity=e.target.valueAsNumber;
    const valid=e.target.validity.valid,cost=potions[kind].price*quantity;
    if(valid)merchantQuantity[kind]=quantity;
    form.querySelector('[data-merchant-total]').textContent=valid?fmt(cost)+' Berry':'—';
    form.querySelector('[data-buy-potion]').disabled=!valid||merchantPurchaseBusy||game.gold<cost||!!(ONLINE_GAME&&(!ONLINE_GAME.controlled||ONLINE_GAME.busy||ONLINE_GAME.pending));
  });
  $('dialogBody').addEventListener('change',e=>{if(currentPanel==='dev'&&e.target.dataset.devOption)devApply({type:'option',name:e.target.dataset.devOption,enabled:e.target.checked});});
  function closeCharacterMenu(restoreFocus=false){
    const menu=$('characterQuickMenu'),trigger=$('characterMenuTrigger');
    if(!menu||!trigger)return;
    menu.classList.add('hidden');
    trigger.setAttribute('aria-expanded','false');
    if(restoreFocus)trigger.focus({preventScroll:true});
  }
  window.addEventListener('mare-open-patch',()=>{if(ONLINE_GAME&&game)openMorganJournal('news');});
  function openMorganJournal(section){
    if(section)MarePlayerHub.selectJournalPage(section);
    MareUI.rememberFocus($('panelOverlay'));
    openPanel('journal');
    $('closePanel')?.focus({preventScroll:true});
  }
  function closeCaptainMenu(restoreFocus=false){
    const menu=$('captainQuickMenu'),trigger=$('captainMenuTrigger');
    if(!menu||!trigger)return;
    menu.classList.add('hidden');trigger.setAttribute('aria-expanded','false');
    if(restoreFocus)trigger.focus({preventScroll:true});
  }
  function toggleCaptainMenu(){
    const menu=$('captainQuickMenu'),trigger=$('captainMenuTrigger');
    if(!game||!menu||!trigger||!$('panelOverlay').classList.contains('hidden')||document.querySelector('.confirmation-overlay'))return;
    const opening=menu.classList.contains('hidden');
    closeModesMenu();closeCharacterMenu();
    menu.classList.toggle('hidden',!opening);
    trigger.setAttribute('aria-expanded',String(opening));
    if(opening){MareUI.positionQuickMenu(trigger);menu.querySelector('[role="menuitem"]')?.focus({preventScroll:true});}
    else trigger.focus({preventScroll:true});
  }
  function closeModesMenu(restoreFocus=false){
    const menu=$('modesQuickMenu'),trigger=$('modesMenuTrigger');
    if(!menu||!trigger)return;
    menu.classList.add('hidden');
    trigger.setAttribute('aria-expanded','false');
    if(restoreFocus)trigger.focus({preventScroll:true});
  }
  function toggleModesMenu(){
    const menu=$('modesQuickMenu'),trigger=$('modesMenuTrigger');
    if(!game||!menu||!trigger||!$('panelOverlay').classList.contains('hidden')||document.querySelector('.confirmation-overlay'))return;
    const opening=menu.classList.contains('hidden');
    closeCharacterMenu();closeCaptainMenu();
    menu.classList.toggle('hidden',!opening);
    trigger.setAttribute('aria-expanded',String(opening));
    if(opening){MareUI.positionQuickMenu(trigger);menu.querySelector('[role="menuitem"]')?.focus({preventScroll:true});}
    else trigger.focus({preventScroll:true});
  }
  function toggleCharacterMenu(){
    const menu=$('characterQuickMenu'),trigger=$('characterMenuTrigger');
    if(!game||!menu||!trigger||!$('panelOverlay').classList.contains('hidden')||document.querySelector('.confirmation-overlay'))return;
    const opening=menu.classList.contains('hidden');
    updateNotifications();
    closeModesMenu();closeCaptainMenu();
    menu.classList.toggle('hidden',!opening);
    trigger.setAttribute('aria-expanded',String(opening));
    const haki=menu.querySelector('[data-character-section="haki"]');
    const locked=!game.has_haki_unlocked;
    haki.classList.toggle('is-locked',locked);
    notificationLabels.set(haki,locked?'Haki · bloqueado':'Haki');
    renderNotificationBadges(notificationManager.state,menu);
    if(opening){MareUI.positionQuickMenu(trigger);menu.querySelector('[role="menuitem"]')?.focus({preventScroll:true});}
    else trigger.focus({preventScroll:true});
  }
  function openPanel(panel,characterSection=null){
    if(panel==='kairoseki'){
      if(!game||!kairosekiStatus()||currentPanel===panel)return;
      const atVip=document.activeElement?.id==='hudVip';
      closePanel();
      $(atVip?'hudVip':'socialMenuTrigger')?.focus({preventScroll:true});
      MareUI.rememberFocus($('panelOverlay'));
      currentPanel=panel;$('panelOverlay').classList.remove('hidden');renderKairosekiStore(true);$('closePanel')?.focus({preventScroll:true});
      return;
    }
    if(currentPanel==='kairoseki')closePanel();
    if(panel==='market'){if(!game||currentPanel==='market')return;closePanel();$('socialMenuTrigger')?.focus({preventScroll:true});MareUI.rememberFocus($('panelOverlay'));currentPanel='market';$('panelOverlay').classList.remove('hidden');renderPanel();$('closePanel')?.focus({preventScroll:true});return;}
    if(currentPanel==='market')closePanel();
    if(['friends','messages','mail','trade'].includes(panel)){if(!game)return;if(!['friends','messages','mail','trade'].includes(currentPanel)){closePanel();$('socialMenuTrigger').focus({preventScroll:true});MareUI.rememberFocus($('panelOverlay'));}currentPanel=panel;$('panelOverlay').classList.remove('hidden');renderPanel();if(!document.activeElement?.closest('.social-mode'))$('closePanel')?.focus({preventScroll:true});return;}
    if(['friends','messages','mail','trade'].includes(currentPanel))closePanel();
    if(panel==='party'||panel==='crew'){if(!game)return;closePanel();$('socialMenuTrigger')?.focus({preventScroll:true});MareUI.rememberFocus($('panelOverlay'));currentPanel=panel;$('panelOverlay').classList.remove('hidden');renderPanel();$('closePanel')?.focus({preventScroll:true});return;}
    if(currentPanel==='crew')closePanel();
    $('panelOverlay').classList.remove('party-mode');
    if(panel==='character'&&characterSection==='haki')panel='haki';
    if(panel==='haki'&&!game?.has_haki_unlocked){showHakiRequirements();return;}
    if(!game)return;
    if(panel==='hunts')panel='modes';
    if(panel==='modes'){
      if(currentPanel)closePanel();
      toggleModesMenu();
      return;
    }
    const navigation=['map','prison','dungeons'];
    if(navigation.includes(panel)&&!navigation.includes(currentPanel)){const active=document.activeElement;mapReturnFocus=active?.closest('#modesQuickMenu')?$('modesMenuTrigger'):(active?.matches('button,a[href],input,select,[tabindex]')?active:$('modesMenuTrigger'));}
    if(panel==='map'&&currentPanel!=='map')voyageUI={region:'east-blue',selected:null};
    if(['utilities','warehouse','shop','forge'].includes(panel))MareUI.rememberFocus($('panelOverlay'));
    if(ONLINE_GAME){closeCharacterMenu();closeModesMenu();closeCaptainMenu();if(panel==='character'){attributeDraft=MareCharacters.empty();talentDraft=null;selectedTalent=null;talentMessage='';talentDraftSeq=game.talentSeq;}currentPanel=panel;characterTab=characterSection||(panel==='character'?'status':null);if(panel==='character'&&characterTab==='hierarchy'){resetHierarchyView();void loadHierarchyRanking();}if(panel==='prison')prisonFloor=Math.min(100,MarePrison.progress(game.impelDown)+1);$('panelOverlay').classList.remove('hidden');renderPanel();if(['utilities','warehouse'].includes(panel))$('dialogBody').querySelector('button:not(:disabled),input:not(:disabled)')?.focus({preventScroll:true});if(panel==='map')$('voyageRegionTabs')?.querySelector('[aria-selected=true]')?.focus({preventScroll:true});if(panel==='prison'&&!impelRun&&MarePrison.canEnter(game,prisonFloor)&&!game.impelDown.encounter&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending)void onlineItemCommand('prison.prepare',{floor:prisonFloor});return;}
    const returning=panel==='inventory'?inventoryForgeReturn:null;
    if(panel!=='inventory'&&panel!=='forge')inventoryForgeReturn=null;
    MareUI.rememberFocus($('panelOverlay'));
    closeCharacterMenu();
    closeModesMenu();
    closeCaptainMenu();
    if(currentPanel==='character'&&panel==='dev'){MareTalentUI.unmount();$('characterTabs')?.remove();}
    if(panel==='prison'&&currentPanel!=='prison')prisonFloor=Math.min(100,MarePrison.progress(game.impelDown)+1);
    if(panel==='inventory'){if(returning){Object.assign(inventoryUI,returning.ui);selectedItem=returning.selected;inventoryForgeReturn=null;}else inventoryUI.page=0;}
    if(panel==='character'&&currentPanel!=='character'){attributeDraft=MareCharacters.empty();characterTab='status';talentDraft=null;selectedTalent=null;talentMessage='';talentDraftSeq=game.talentSeq;}
    if(panel==='character'&&['status','talents','achievements','haki','akuma','swords','hierarchy','profession','appearance'].includes(characterSection)){if(characterTab!==characterSection){attributeDraft=MareCharacters.empty();talentDraft=null;selectedTalent=null;talentMessage='';talentDraftSeq=game.talentSeq;}characterTab=characterSection;}
    if(panel==='character'&&characterSection==='achievements'&&notificationManager.state.achievements>0)achievementCategory='all';
    if(panel==='character'&&characterTab==='hierarchy')resetHierarchyView();currentPanel=panel;$('panelOverlay').classList.remove('hidden');renderPanel();if(panel==='character'&&characterTab==='hierarchy')void syncHierarchy();$('dialogBody').scrollTop=0;
    if(returning)for(const [selector,top] of returning.scroll){const node=$('dialogBody').querySelector(selector);if(node)node.scrollTop=top;}
    if(panel==='map')$('voyageRegionTabs').querySelector('[aria-selected=true]')?.focus({preventScroll:true});
    else if(panel==='character'){const attention=characterTab==='status'&&notificationManager.state.status>0?$('dialogBody').querySelector('[data-attribute-add]:not(:disabled)'):null;(attention||$('dialogBody').querySelector('button:not(:disabled),input:not(:disabled)'))?.focus({preventScroll:true});if(attention)attention.scrollIntoView({block:'nearest'});}
    else if(navigation.includes(panel)||['dev','hunt','utilities','warehouse'].includes(panel))$('dialogBody').querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  function closePanel(){
    if(currentPanel==='inventory'){inventoryHudAfter=0;renderUIClock=.28;}
    itemControls?.reset();globalThis.MareHudHelp?.close();clearAchievementHelp();professionPanel?.close();$('panelOverlay').classList.remove('profession-mode');$('utilitiesBack')?.remove();$('panelOverlay').classList.remove('utilities-mode');marketUI?.close();$('panelOverlay').classList.remove('market-mode','compact-channel-picker');channelPickerRead++;socialUI?.close();crewController?.close();$('panelOverlay').classList.remove('party-mode','crew-mode','social-mode');onlineUI?.close();MareHakiUI.unmount();gameTooltip.hide();MarePlayerHub.unmount();$('panelOverlay').classList.remove('captain-hd-mode');hierarchyRankingAbort?.abort();hierarchyRequest++;$('honorsHeaderNote')?.remove();$('panelOverlay').classList.remove('honors-hd-mode','achievements-hd-mode','hierarchy-hd-mode');MareVoyageUI.unmount();$('expeditionBack')?.remove();$('panelOverlay').classList.remove('voyage-hd-mode');MareCompendium.unmount();$('panelOverlay').classList.remove('compendium-hd-mode','sword-compendium-mode');appearanceDraft=null;dollLookMessage='';closeCharacterMenu();closeModesMenu();closeCaptainMenu();MareTalentUI.unmount();$('characterTabs')?.remove();talentDraft=null;const wasNavigation=['modes','map','prison'].includes(currentPanel);$('voyageRegionTabs')?.remove();attributeDraft=MareCharacters.empty();allocationMessage="";currentPanel=null;document.querySelectorAll('.bottom-nav [aria-pressed]').forEach(b=>b.setAttribute('aria-pressed','false'));$('panelOverlay').classList.add('hidden');$('panelOverlay').classList.remove('inventory-mode','character-mode','voyage-mode','modes-mode','contracts-mode','forge-hd-mode','character-studio-mode','talents-hd-mode');$('inventoryHeadMeta')?.classList.add('hidden');MareUI.restoreFocus($('panelOverlay'));if(wasNavigation)(mapReturnFocus?.isConnected&&!mapReturnFocus.closest('.hidden,[inert]')?mapReturnFocus:$('modesMenuTrigger'))?.focus({preventScroll:true});}
  function exportSave(){saveGame();const blob=new Blob([JSON.stringify(game,null,2)],{type:'application/json'});let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=DEV_ACTIVE?'mare-partida-DEV-save.json':'mare-partida-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
  function importSave(file){let reader=new FileReader();reader.onload=()=>{try{let d=JSON.parse(reader.result);if(!classes[d.classId]||!Number.isInteger(d.level)||!d.equipment||typeof d.name!=='string')throw Error('Save inválido');if(d.level<1)throw Error('Nível inválido');if(!MareDev.canImport(d,DEV_ACTIVE)){toast('Save de laboratório só pode ser importado no modo DEV.','danger');return;}if(DEV_ACTIVE)d.devSandbox=true;preserveSave(localStorage.getItem(STORAGE_KEY),STORAGE_KEY+'-before-import');preserveSave(JSON.stringify(d),STORAGE_KEY+'-import-source');localStorage.setItem(STORAGE_KEY,JSON.stringify(MareAkuma.migrate(MareHaki.migrate(MareTalents.migrate(MarePrison.migrate(MareForge.migrate(MareCharacters.migrate(MareHunt.migrate(d)),itemDefs)))))));suppressSave=true;location.reload();}catch(err){toast('Arquivo de salvamento inválido.','danger');}};reader.readAsText(file);}

  async function setProfileBanner(id){
    if(!game||!['ocean','ember','forest'].includes(id))return false;
    const owner=game.characterId||game;
    if(ONLINE_GAME){
      const saved=await onlineItemCommand('profile.preferences',{profileBanner:id});
      return !!saved&&(game?.characterId||game)===owner;
    }
    const previous=game.preferences;
    game.preferences={...previous,profileBanner:id};
    const saved=saveGame()===true;
    if(!saved&&(game?.characterId||game)===owner)game.preferences=previous;
    return saved;
  }
  MareUI.bindModal($('panelOverlay'),closePanel);
  MarePlayerHub.configure({redraw:()=>{if(['journal','myprofile','settings'].includes(currentPanel))renderPanel();},setReducedFX:on=>{reducedFX=!!on;},drawPortrait:drawProfilePortrait,setProfileBanner});
  for(const query of ['(max-width:1180px)','(max-width:760px)'])matchMedia(query).addEventListener('change',()=>{if(currentPanel==='inventory')renderPanel();});

  // Cenas 0.3: cenários originais proceduralmente desenhados e armazenados em cache.
  const sceneAtlas = {};
  function sceneCanvas(kind){
    if(sceneAtlas[kind])return sceneAtlas[kind];
    let cvs=document.createElement('canvas');const W=960,H=570;cvs.width=W;cvs.height=H;
    let c=cvs.getContext('2d');c.imageSmoothingEnabled=false;
    const fill=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
    const disc=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
    const line=(pts,color,width=2)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();};
    const stone=(x,y,size,col,i)=>{
      fill(x,y,size-1,size-1,col);
      fill(x,y,size-1,2,'#dfc7ac10');fill(x,y+size-3,size-1,2,'#070b1599');fill(x+size-3,y,2,size-2,'#06091288');
      for(let j=0;j<6;j++){let rx=seeded(i,j,2),ry=seeded(j,i,3);fill(x+3+rx*(size-7),y+3+ry*(size-7),1+Math.floor(seeded(i,j,6)*3),1,i%2?'#9aabc01c':'#060c1f32');}
    };
    const light=(x,y,r,clr)=>{let g=c.createRadialGradient(x,y,2,x,y,r);g.addColorStop(0,clr);g.addColorStop(1,'#00000000');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);};
    if(kind==='lobby'){
      fill(0,0,W,H,'#222737');
      // porto oceânico com espuma na margem ocidental
      fill(0,0,205,H,'#173950');
      for(let y=0;y<H;y+=13)for(let x=0;x<212;x+=14){let z=seeded(x,y,4);fill(x,y,13,12,['#15334a','#1b3e58','#214963','#24536b'][Math.floor(z*4)]);if(z>.83)fill(x+3,y+5,7,1,'#6bb8b7a2');}
      for(let y=0;y<H;y+=32)for(let x=206;x<W;x+=32){const j=x/32+y*31;const palette=['#343b50','#3c4559','#454b60','#30384b','#485065'];stone(x,y,32,palette[Math.floor(seeded(j,9)*5)],j);}
      // faixas de calçamento
      fill(207,0,13,H,'#697081');fill(221,0,3,H,'#1a2437');fill(228,0,5,H,'#70788c');
      for(let y=0;y<H;y+=27){fill(206,y,14,3,'#252e40');fill(222,y+9,9,2,'#29344a');}
      // cais e degraus de madeira
      fill(68,385,218,78,'#1b2535');fill(76,394,209,58,'#765641');
      for(let x=79;x<283;x+=22){fill(x,395,19,56,['#7c5c46','#836249','#6e513e'][Math.floor(seeded(x,2)*3)]);fill(x,393,2,62,'#a47b5a');fill(x+16,399,1,48,'#302821');}
      for(let x=80;x<290;x+=48){fill(x,393,12,69,'#433225');fill(x,387,12,8,'#aa8057');}
      // travessia central / praça iluminada
      c.save();c.translate(511,284);c.rotate(Math.PI/4);fill(-142,-142,284,284,'#6a6978');fill(-130,-130,260,260,'#373c50');
      for(let y=-128;y<128;y+=27)for(let x=-128;x<128;x+=27){let n=Math.floor(seeded(x,y,6)*4);fill(x+1,y+1,25,25,['#444b63','#53576a','#5a5d75','#3a425b'][n]);fill(x+2,y+1,23,2,'#a7a5ae16');}
      c.restore();
      // rosa dos ventos, dourado fosco
      disc(511,284,70,'#111b2a90');disc(511,284,65,'#97876d');disc(511,284,60,'#323c50');disc(511,284,53,'#6b6e7b');
      line([[511,230],[523,283],[511,337],[500,283],[511,230]],'#d0b782',2);line([[461,284],[511,274],[560,284],[511,296],[461,284]],'#bba77f',2);
      disc(511,284,9,'#d2b778');disc(511,284,4,'#2a3449');
      // canteiros, bancos, faixas, arandelas
      for(let n=0;n<15;n++){let x=250+n*43;fill(x,60,34,9,'#1e2a3c');fill(x,508,35,11,'#202b3d');}
      // bancas dos mercadores
      function booth(x,y,roof){fill(x-33,y-10,72,51,'#382d34');fill(x-29,y+17,65,23,'#876349');fill(x-35,y-29,76,21,roof);fill(x-29,y-27,12,18,'#dfc9a0');fill(x-6,y-27,12,18,'#dfc9a0');fill(x+18,y-27,12,18,'#dfc9a0');fill(x-32,y-10,5,49,'#493a31');fill(x+34,y-10,5,49,'#493a31');}
      booth(294,280,'#67546e');booth(688,265,'#7f584c');
      // fachadas de edifícios com telhado e janelas
      function hall(x,y,w,h,roof){fill(x+7,y+10,w,h,'#242436');fill(x,y+19,w,h-20,'#6b5c59');fill(x+12,y+24,w-24,h-32,'#403749');fill(x-11,y+5,w+22,22,roof);fill(x-6,y,w+12,12,'#55516a');for(let p=x+20;p<x+w-10;p+=46){fill(p,y+34,23,23,'#121e30');fill(p+4,y+38,15,15,'#e4bb72');fill(p+6,y+41,10,11,'#67533f');}fill(x+w/2-16,y+h-42,32,40,'#192c3b');fill(x+w/2-12,y+h-36,24,33,'#4f6471');}
      hall(302,-66,205,158,'#555771');hall(677,-65,210,162,'#55495f');hall(310,495,220,140,'#524a61');hall(697,501,230,135,'#5a4c65');
      // monumentos e braseiros
      const statues=[[330,174],[747,170],[340,460],[745,459]];
      for(const [x,y] of statues){fill(x-13,y-4,26,12,'#242e42');fill(x-9,y-19,18,16,'#7a7e83');fill(x-6,y-32,12,14,'#494c62');fill(x-12,y-6,24,4,'#b2a38d');}
      for(const [x,y] of [[260,112],[814,113],[256,490],[811,490]]){fill(x-7,y-6,15,12,'#343743');fill(x-4,y-16,9,11,'#e8a866');fill(x-2,y-25,5,12,'#fce1a0');light(x,y-19,38,'#d9a25e48');}
      // partículas fixas leves sobre a cidade
      for(let i=0;i<420;i++){let x=215+seeded(i,7)*742,y=seeded(i,8)*570;fill(x,y,1,1,i%3?'#aab9c016':'#dbcfb535');}
    } else {
      fill(0,0,W,H,'#211923');
      // basalto em padrão de tijolo e rachaduras
      for(let y=0;y<H;y+=25)for(let x=0;x<W;x+=31){let off=(Math.floor(y/25)%2)*15,n=Math.floor(seeded(x,y,11)*5);stone(x+off-15,y,31,['#242330','#2d2933','#343039','#302a33','#38323b'][n],x*3+y);}
      // regiões rochosas, cinzas e cristais
      for(let i=0;i<550;i++){let x=seeded(i,6)*W,y=seeded(i,9)*H,size=1+Math.floor(seeded(i,12)*4);fill(x,y,size,size,i%5?'#78676937':'#ad755035');}
      // braços de lava nas laterais sem invadir o caminho central
      const lavaPath=(pts)=>{line(pts,'#0d0c18',95);line(pts,'#4d1a21',80);line(pts,'#a33e20',61);line(pts,'#f15c20',44);line(pts,'#ff9733',26);line(pts,'#ffc653',9);};
      lavaPath([[-70,63],[50,73],[108,117],[166,123],[175,32]]);
      lavaPath([[900,4],[836,119],[872,174],[965,204],[1034,250]]);
      lavaPath([[1012,533],[895,500],[850,546],[835,610]]);
      lavaPath([[-35,458],[58,477],[82,555]]);
      // linhas quebradas no magma
      for(let i=0;i<150;i++){let x=seeded(i,22)*W,y=seeded(i,24)*H;if(x<180||x>815){let col=i%2?'#f9b548aa':'#521f2b';fill(x,y,5+seeded(i,25)*20,2,col);}}
      // calçada / travessia central
      for(let y=0;y<570;y+=33)for(let x=276;x<781;x+=35){let dx=(Math.floor(y/33)%2)*17;fill(x+dx,y,33,31,['#49404a','#514650','#57474d','#403946'][Math.floor(seeded(x,y,3)*4)]);fill(x+dx,y,32,2,'#9d88833b');fill(x+dx,y+28,32,3,'#171822a8');}
      for(let x=255;x<806;x+=27){fill(x,12,10,13,'#4b404a');fill(x,550,10,13,'#50454b');}
      // ossuário antigo, runas, altares
      function obelisk(x,y){fill(x-17,y-4,38,19,'#15141f');fill(x-11,y-36,24,36,'#5b4e5f');fill(x-7,y-41,16,9,'#857582');fill(x-3,y-30,7,22,'#4dd1d5');fill(x-1,y-26,3,16,'#b4ffff');light(x,y-19,54,'#3be9d02d');}
      obelisk(247,291);obelisk(791,373);obelisk(758,125);
      // portão / portal central de retorno
      fill(509,448,84,96,'#14141e');fill(502,440,99,13,'#5d4850');fill(508,450,14,92,'#5a474d');fill(581,450,14,92,'#5a474d');fill(512,440,77,13,'#936259');
      disc(549,496,36,'#246c9b');disc(549,496,28,'#4ac3d3');disc(548,496,22,'#3268a6');disc(556,489,9,'#ccf5f5');light(549,493,92,'#36a9db23');
      // cristais ígneos e aranhas de pedra
      for(let i=0;i<38;i++){let x=120+seeded(i,30)*730,y=55+seeded(i,34)*455;if(x>270&&x<740&&y>75&&y<460)continue;fill(x-7,y,15,6,'#251820');fill(x-3,y-14,7,15,i%3?'#b04a41':'#6a97aa');fill(x,y-18,2,8,'#e4a78e');}
      for(let i=0;i<65;i++){let x=210+seeded(i,19)*670,y=seeded(i,23)*570;fill(x,y,3,2,'#ba5d4488');}
      // tochas, suportes de metal, luz
      for(const [x,y] of [[249,195],[766,217],[260,469],[777,478],[547,89]]){fill(x-5,y,12,25,'#221c25');fill(x-6,y-6,15,8,'#9f6b4d');fill(x-3,y-18,9,16,'#ec6f29');fill(x-1,y-22,5,14,'#ffd275');light(x,y-10,44,'#ff7b283f');}
      // relevo escuro nas bordas
      let mask=c.createRadialGradient(510,290,140,510,290,630);mask.addColorStop(0,'#00000000');mask.addColorStop(1,'#090713a9');c.fillStyle=mask;c.fillRect(0,0,W,H);
    }
    // Camada de ruído de terreno em escala pequena para casar melhor com os sprites detalhados.
    // Elementos desenhados uma vez no canvas em cache; nenhuma textura externa é necessária.
    for(let i=0;i<1550;i++){
      const x=Math.floor(seeded(i,73,9)*W), y=Math.floor(seeded(i,77,10)*H);
      if(kind==='lobby'&&x<230)continue;
      const n=seeded(i,81,11);let col=kind==='lobby'?(n>.66?'#c8c0ab13':'#101c2a26'):(n>.64?'#d5a27d1c':'#100f202d');
      fill(x,y,1+Math.floor(n*3),1+Math.floor(n*2),col);
      if(i%57===0&&x>230){
        fill(x,y,7,1,kind==='lobby'?'#a9abb227':'#a17c7824');
        fill(x+6,y-2,1,3,kind==='lobby'?'#a9abb21b':'#ca745125');
      }
    }
    sceneAtlas[kind]=cvs;return cvs;
  }
  function drawCityWorld(){
    const t=world.time;
    for(let i=0;i<35;i++){const x=24+(i*61)%250,y=(i*83)%2000;ctx.fillStyle='rgba(153,214,228,'+(.15+.16*Math.sin(t*1.2+i))+')';ctx.fillRect(x,y,10,2);}
  }
  function drawAshWorld(){ctx.save();ctx.translate(activeMap().origin.x,activeMap().origin.y);const t=world.time;
    for(let i=0;i<60;i++){let x=seeded(i,44)*960,y=(seeded(i,46)*570-t*(8+i%5*4))%570;if(y<0)y+=570;ctx.fillStyle=i%4?'#ff9a514d':'#fff0ae88';ctx.fillRect(Math.round(x),Math.round(y),1+i%3,2+i%2);}
    let g=ctx.createRadialGradient(547,494,4,547,494,65);g.addColorStop(0,'#69d8f94d');g.addColorStop(1,'#2d61a400');ctx.fillStyle=g;ctx.fillRect(482,429,130,130);
    ctx.strokeStyle='#a1efffc3';ctx.lineWidth=2;ctx.beginPath();ctx.arc(549,494,25+Math.sin(t*2)*3,t*.5,t*.5+Math.PI*1.4);ctx.stroke();ctx.restore();
  }
  function npcSpriteBounds(npc){
    return {left:Math.round(npc.x-npc.visualWidth/2),top:Math.round(npc.y-npc.visualHeight),
      width:npc.visualWidth,height:npc.visualHeight};
  }
  function npcPointerHit(npc,x,y,pointerType){
    const {left,top,width,height}=npcSpriteBounds(npc);
    const padding=pointerType==='touch'?5:0;
    return x>=left-padding&&x<=left+width+padding&&y>=top-padding&&y<=top+height+padding;
  }
  function drawNPC(npc){
    if(npc.x+100<camera.x||npc.x-100>camera.x+W||npc.y<camera.y||npc.y-150>camera.y+H)return;
    const sprite=npcArt[npc.art];
    const bounds=npcSpriteBounds(npc),{left,top,width,height}=bounds;
    if(!livingWorld.drawNPC(ctx,npc,sprite,bounds)&&sprite?.complete&&sprite.naturalWidth){
      ctx.save();
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(sprite,left,top,width,height);
      ctx.restore();
    }
    MareMapPlayerHud.drawNPCName(ctx,npc.x,top-7,npc.name);
  }
  function drawTravelMarker(c,point,label,time,reduced,layer='front'){
    if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return;
    const {x,y}=point,front=layer==='front',start=front?0:Math.PI;
    c.save();c.translate(Math.round(x),Math.round(y));
    if(!front){
      const glow=c.createRadialGradient(0,0,3,0,0,36);
      glow.addColorStop(0,'rgba(69,159,255,.22)');
      glow.addColorStop(.65,'rgba(56,149,247,.14)');
      glow.addColorStop(1,'rgba(40,130,235,0)');
      c.save();c.scale(1,.51);c.fillStyle=glow;c.fillRect(-36,-36,72,72);c.restore();
    }
    // Each wall starts on the original ground rim, then rises; no floating ring.
    const rim=(theta,height)=>{
      const wave=reduced?0:1.25*Math.sin(theta*4-time*1.9)+.45*Math.sin(theta*6+time);
      const s=height/29;
      return [Math.cos(theta)*(27.5+s*1.3),Math.sin(theta)*11.5-height+wave*s];
    };
    const path=(lo,hi,height,move)=>{
      for(let i=0;i<=20;i++){
        const p=rim(lo+(hi-lo)*i/20,height);
        if(i===0&&move)c.moveTo(...p);else c.lineTo(...p);
      }
    };
    const wall=c.createLinearGradient(0,-41,0,13);
    wall.addColorStop(0,'rgba(109,186,255,0)');
    wall.addColorStop(.27,front?'rgba(109,186,255,.095)':'rgba(109,186,255,.14)');
    wall.addColorStop(.73,front?'rgba(63,155,252,.165)':'rgba(63,155,252,.19)');
    wall.addColorStop(1,'rgba(87,184,255,.10)');
    c.beginPath();path(start,start+Math.PI,29,true);path(start+Math.PI,start,0,false);c.closePath();
    c.fillStyle=wall;c.fill();
    // Small moving wavelets in the wall, never another detached course.
    for(let i=0;i<3;i++){
      const phase=reduced?.58:(time*.25+i*.29)%1;
      const lo=start+.12+i*.82,hi=Math.min(start+Math.PI-.07,lo+.86),height=5+phase*23;
      c.beginPath();path(lo,hi,height,true);
      c.lineWidth=.9;c.strokeStyle='rgba(153,220,255,'+(.12+.16*Math.sin(phase*Math.PI))+')';c.stroke();
    }
    c.beginPath();path(start+.14,start+Math.PI-.14,0,true);
    c.lineWidth=4;c.strokeStyle='#55a7f635';c.stroke();
    c.lineWidth=1.25;c.strokeStyle='#a3e1fc';c.stroke();
    if(!front){c.restore();return;}
    c.globalAlpha=1;
    c.font='700 13px "Alegreya Sans", "Segoe UI", sans-serif';
    c.textAlign='center';c.textBaseline='middle';
    const w=Math.ceil(c.measureText(label).width/2)+10,top=17,h=20;
    c.beginPath();c.moveTo(-w+4,top);c.lineTo(w-4,top);c.lineTo(w,top+4);c.lineTo(w,top+h-4);
    c.lineTo(w-4,top+h);c.lineTo(-w+4,top+h);c.lineTo(-w,top+h-4);c.lineTo(-w,top+4);c.closePath();
    c.fillStyle='#101f32e8';c.fill();c.lineWidth=1;c.strokeStyle='#70b7edb0';c.stroke();
    c.fillStyle='#eefaff';c.fillText(label,0,top+h/2+1);
    c.restore();
  }
  function drawMapTravelMarkers(layer){
    const map=activeMap(),reduced=ambientReduced();
    const draw=(point,label)=>{
      if(!point||point.x+104<camera.x||point.x-104>camera.x+W||point.y+40<camera.y||point.y-56>camera.y+H)return;
      drawTravelMarker(ctx,point,label,world.time,reduced,layer);
    };
    if(scene==='lobby'){
      for(const p of globalThis.MareLobby?.portals||[])draw(p,'Mapa do Mundo');
      return;
    }
    const back=map.returnPoint||map.interactions?.find(p=>p.id==='return');
    draw(back,map.id==='embers'?'Cais de retorno':'Voltar ao porto');
  }
  function drawTownActors(){
    if(lobbyDestination){ctx.strokeStyle='#e5c47bbb';ctx.lineWidth=2;ctx.beginPath();ctx.arc(lobbyDestination.x,lobbyDestination.y,9+Math.sin(world.time*7)*2,0,Math.PI*2);ctx.stroke();}
  }

  // Construção procedural do mundo: todas as formas são desenhadas, sem assets externos.
  const px=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),w,h);};
  const expandedAtlas={};
  function drawIslandTerrain(){
    const map=activeMap(),terrain=document.createElement('canvas');terrain.width=map.width;terrain.height=map.height;
    const c=terrain.getContext('2d');c.imageSmoothingEnabled=false;
    const coastData=MareIslandAssets['ocean-sand'],grassData=MareIslandAssets['sand-grass'];
    const coastImage=islandImages['ocean-sand'],grassImage=islandImages['sand-grass'];
    const coastLookup=Object.fromEntries(coastData.tiles.map(t=>[t.mask,t]));
    const grassLookup=grassData?Object.fromEntries(grassData.tiles.map(t=>[t.mask,t])):null;
    const maskAt=(fn,x,y)=>(fn(x,y)?8:0)|(fn(x+32,y)?4:0)|(fn(x,y+32)?2:0)|(fn(x+32,y+32)?1:0);
    for(let y=0;y<map.height;y+=32)for(let x=0;x<map.width;x+=32){
      const coast=maskAt(MareIsland.land,x,y);
      const green=coast===15&&grassImage?.complete&&grassImage.naturalWidth;
      const tile=green?grassLookup[maskAt(MareIsland.grass,x,y)]:coastLookup[coast];
      c.drawImage(green?grassImage:coastImage,tile.x,tile.y,tile.width,tile.height,x,y,32,32);
    }
    // Preserve the original user's wooden pier pixels rather than repainting them.
    const source=sceneCanvas('lobby'),plank=document.createElement('canvas');plank.width=22;plank.height=56;
    plank.getContext('2d').drawImage(source,79,395,22,56,0,0,22,56);
    for(const dock of MareIsland.docks){
      c.save();c.beginPath();c.rect(dock.x,dock.y,dock.w,dock.h);c.clip();
      c.translate(dock.x,dock.y);
      const vertical=dock.h>dock.w;
      if(vertical){c.translate(dock.w,0);c.rotate(Math.PI/2);}
      const width=vertical?dock.h:dock.w,height=vertical?dock.w:dock.h;
      for(let y=0;y<height;y+=56)for(let x=0;x<width;x+=22)c.drawImage(plank,x,y);
      c.restore();
      if(dock.w>=dock.h){
        for(let x=dock.x;x<dock.x+dock.w;x+=64){c.drawImage(source,80,387,12,14,x,dock.y-7,12,14);c.drawImage(source,80,387,12,14,x,dock.y+dock.h-7,12,14);}
      }else{
        for(let y=dock.y;y<dock.y+dock.h;y+=64){c.drawImage(source,80,387,12,14,dock.x-6,y,12,14);c.drawImage(source,80,387,12,14,dock.x+dock.w-6,y,12,14);}
      }
    }
    return terrain;
  }
  function drawIslandBuilding(b){
    if(!islandBuildings.complete||!islandBuildings.naturalWidth)return;
    ctx.drawImage(islandBuildings,(b.cell%2)*256,Math.floor(b.cell/2)*256,256,256,b.x-128,b.y-256,256,256);
  }
  function drawIslandDecoration(d){
    if(d.kind==='harbor'){
      if(!harborArt.complete||!harborArt.naturalWidth)return;
      const bob=d.cell<2?Math.round(Math.sin(world.time*1.1+d.cell)*1):0;
      ctx.drawImage(harborArt,(d.cell%2)*256,Math.floor(d.cell/2)*256,256,256,d.x-128,d.y-256+bob,256,256);
    }
    else if(d.kind==='palm')drawPalm(d.x,d.y,1.4,world.time);
    else if(d.kind==='crate')drawCrate(d.x,d.y);
    else drawRock(d.x,d.y,1);
  }
  function expandedTerrain(){
    const map=activeMap();if(expandedAtlas[map.id])return expandedAtlas[map.id];
    if(scene==='lobby'&&islandImages['ocean-sand']?.complete&&islandImages['ocean-sand'].naturalWidth){expandedAtlas.lobby=drawIslandTerrain();return expandedAtlas.lobby;}
    const terrain=document.createElement('canvas');terrain.width=map.width;terrain.height=map.height;
    const c=terrain.getContext('2d');c.imageSmoothingEnabled=false;
    const source=sceneCanvas(map.id),tile=document.createElement('canvas');tile.width=32;tile.height=32;
    const tc=tile.getContext('2d');tc.drawImage(source,scene==='lobby'?900:320,scene==='lobby'?300:250,32,32,0,0,32,32);
    c.fillStyle=c.createPattern(tile,'repeat');c.fillRect(0,0,map.width,map.height);
    if(scene==='lobby'){
      const water=document.createElement('canvas');water.width=28;water.height=26;
      water.getContext('2d').drawImage(source,14,13,28,26,0,0,28,26);
      c.fillStyle=c.createPattern(water,'repeat');c.fillRect(0,0,1105,map.height);
      c.fillStyle='#697081';c.fillRect(1105,0,13,map.height);
    }
    c.drawImage(source,map.origin.x,map.origin.y);
    expandedAtlas[map.id]=terrain;return terrain;
  }
  function drawBackground(){
    if(activeMap().id===MareChroniclesWorld.MAP_ID){MareChroniclesWorld.ground(ctx,camera,W,H);return;}
    if(activeMap().id==='dressrosa-colosseum'){globalThis.MareDuelArena?.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(globalThis.MareEastBlueLiving?.has(activeMap().id)){MareEastBlueLiving.get(activeMap().id).ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(activeMap().id==='quest-dungeons'&&globalThis.MareBossArenaLiving){MareBossArenaLiving.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(activeMap().id==='good-valley'&&globalThis.MareGoodValley){MareGoodValley.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(activeMap().id==='lobby'&&globalThis.MareLobbyHarbor){MareLobbyHarbor.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(/^enies-lobby(?:-0[1-5])?$/.test(activeMap().id)&&globalThis.MareEniesLiving){MareEniesLiving.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(globalThis.MareSkypieaLiving&&MareSkypiea.has(activeMap().id)){MareSkypieaLiving.ground(ctx,camera,W,H,world.time,ambientReduced()||document.hidden);return;}
    if(activeMap().id==='baratie'&&globalThis.MareBaratieLiving){MareBaratieLiving.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(activeMap().id==='syrup'&&globalThis.MareSyrupModular){MareSyrupModular.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(globalThis.MareMarinefordLiving?.has(activeMap().id)){MareMarinefordLiving.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(activeMap().id==='arlong'&&globalThis.MareArlongPark?.state()==='ready'){MareArlongPark.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(activeMap().id==='loguetown'&&globalThis.MareLoguetownLiving){MareLoguetownLiving.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(globalThis.MareThrillerLiving?.has(activeMap().id)){MareThrillerLiving.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(activeMap().id==='alabasta'&&globalThis.MareAlabastaLiving){MareAlabastaLiving.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(/^alubarna-0[1-5]$/.test(activeMap().id)&&globalThis.MareAlubarnaLiving?.state()==='ready'){MareAlubarnaLiving.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(activeMap().id==='arena-espadachins'&&globalThis.MareSevenBlades){MareSevenBlades.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(activeMap().id==='impel-down'&&globalThis.MareImpelLiving?.state()==='ready'){MareImpelLiving.ground(ctx,camera,W,H,world.time,ambientReduced());return;}
    if(globalThis.MareSabaodyLiving?.has(activeMap().id)&&MareSabaodyLiving.state()==='ready'){MareSabaodyLiving.ground(ctx,camera,W,H,world.time,ambientReduced()||document.hidden);return;}
    if(MareMapExports.get(activeMap().id)){MareMapExports.ground(ctx,activeMap().id,camera,W,H);return;}
    if(activeMap().id==='quest-dungeons'){MareQuestDungeonWorld.ground(ctx,camera,W,H);return;}
    if(MareSkypiea.has(activeMap().id)){MareSkypiea.ground(ctx,camera,W,H);return;}
    if(MareAlubarna.worlds[activeMap().id]){MareAlubarna.ground(ctx,camera,W,H);return;}
    if(activeMap().id==='alabasta'){MareAlabasta.ground(ctx,camera,W,H);return;}
    if(activeMap().id==='impel-down'){MareImpel.ground(ctx,camera,W,H);return;}
    if(activeMap().id==='lobby'&&globalThis.MareLobby){MareLobby.ground(ctx,camera,W,H);return;}
    if(MareNewIslands[activeMap().id]){MareNewIslands.ground(ctx,activeMap().id,camera,W,H);return;}
    if(activeMap().id==='dawn'){MareDawnRenderer.ground(ctx,camera,W,H);return;}
    if(activeMap().id==='conchas'){MarePixelMapRenderer.ground(ctx,'conchas',camera,W,H);return;}
    if(['orange','loguetown'].includes(activeMap().id)){MarePixelMapRenderer.ground(ctx,activeMap().id,camera,W,H);return;}
    if(activeMap().id==='embers'){MareEmberRenderer.setFallback(sceneCanvas('hunt'),sceneCanvas('lobby'));MareEmberRenderer.ground(ctx,camera,W,H,world.time);for(const p of MareEmber.props.filter(p=>p.ground))MareEmberRenderer.prop(ctx,p);return;}
    ctx.drawImage(expandedTerrain(),0,0);
    if(scene==='lobby')drawCityWorld();else drawAshWorld();
  }

  function drawDock(t){let x=207,y=363;px(ctx,190,343,205,100,'#344c49');px(ctx,197,345,195,85,'#77684f');for(let i=0;i<8;i++){px(ctx,197+i*24,345,2,85,'#554934');px(ctx,200+i*24,351,1,70,'#b9a177');}px(ctx,180,336,18,115,'#624f3a');px(ctx,385,336,18,115,'#675039');px(ctx,180,334,18,8,'#c7a875');px(ctx,385,334,18,8,'#c7a875');drawBoat(120,252,t);}
  function drawBoat(x,y,t){ctx.save();ctx.translate(x,y+Math.sin(t*1.2)*2);px(ctx,-48,9,96,16,'#593e33');px(ctx,-34,25,69,10,'#4c302b');px(ctx,-19,-54,5,73,'#4b4434');px(ctx,-14,-48,46,47,'#e7d6ad');px(ctx,-12,-45,39,40,'#c8c2a2');px(ctx,-13,-48,4,50,'#f7e4bd');px(ctx,13,-37,3,30,'#a19275');px(ctx,-28,6,17,5,'#8f6c4d');px(ctx,22,3,15,5,'#8f6c4d');ctx.restore();}
  function drawSwamp(t){for(let i=0;i<7;i++){let x=75+i*30,y=68+seeded(i,7)*460;px(ctx,x,y,12,70,'#425946');px(ctx,x+2,y-16,5,19,'#667b4a');px(ctx,x-17,y+1,48,6,'#405b43');px(ctx,x+15,y-8,5,30,'#546e4d');}for(let i=0;i<14;i++){let x=30+seeded(i,7)*270,y=seeded(i,9)*H;ctx.fillStyle='#b7d4b0b0';ctx.fillRect(x+Math.sin(t+i)*5,y,3,3);}}
  function drawPalm(x,y,s,t){ctx.save();ctx.translate(x,y);ctx.scale(s,s);const sway=Math.sin(t*.9+x)*3;px(ctx,-5,0,12,39,'#604e35');px(ctx,-3,-17,11,32,'#8b7147');px(ctx,3,-27,11,18,'#967b4c');px(ctx,-4,-38+sway,10,15,'#8e7342');const leaves=[[-50,-31,60,11],[-38,-50,44,10],[5,-52,49,10],[-2,-70,13,48],[-34,-21,43,11],[4,-24,48,11]];for(let i=0;i<leaves.length;i++){let [lx,ly,lw,lh]=leaves[i];px(ctx,lx+sway,ly,lw,lh,i%2?'#325e42':'#3b744c');px(ctx,lx+sway,ly,lw-9,3,'#659764');}px(ctx,-6,-38,12,12,'#668347');ctx.restore();}
  function drawRock(x,y,s){ctx.save();ctx.translate(x,y);ctx.scale(s,s);px(ctx,-22,-5,45,19,'#40534e');px(ctx,-17,-17,33,14,'#728377');px(ctx,-11,-21,22,6,'#93a397');px(ctx,-15,-4,25,3,'#536e68');ctx.restore();}
  function drawCoral(x,y){px(ctx,x-4,y-18,8,28,'#c78375');px(ctx,x-15,y-19,7,12,'#de9b82');px(ctx,x+12,y-28,7,31,'#d3857c');px(ctx,x-20,y-20,17,6,'#e4a190');px(ctx,x+4,y-23,20,7,'#e7aa93');px(ctx,x-11,y+2,28,8,'#92735f');}
  function drawCrate(x,y){px(ctx,x-13,y-17,30,26,'#634e38');px(ctx,x-10,y-13,24,20,'#9f8158');px(ctx,x-10,y-12,24,3,'#c29b66');px(ctx,x-2,y-13,3,20,'#5f4938');px(ctx,x-10,y+3,24,3,'#614b36');}
  function drawRuin(x,y){px(ctx,x-10,y-18,23,24,'#52635c');px(ctx,x-12,y-25,27,9,'#859385');px(ctx,x-8,y-19,5,25,'#98a18a');px(ctx,x+8,y-19,5,25,'#3e594d');px(ctx,x-18,y+6,39,9,'#53695e');}
  function drawPaperDoll(c,x,y,action,direction,time,scale=null,progress=null,timing=null,worldView=false,mapSilhouette=false){
    const unarmed=!!fruitPunchPose(),canShowSkill=!['hurt','death'].includes(action);let skillIndex=null;
    if((worldView||mapSilhouette)&&MareVisualCompletoRenderer.equipped(game)){
      const classVisual=['visual_completo_luffy','visual_completo_coby'].includes(MareVisualCompletoRenderer.skinId?.(game));
      const visualClock=world.hero.combat?.locked()?world.hero.combat:session.basicAttack?.clock?.locked()?session.basicAttack:null;
      const visualClip=visualClock?.visualClip;
      if(action==='hurt'){const reaction=MareSpriteCombatV2.hurtProgress(world.hero,world.time);action=reaction===null?'idle':'hurt';progress=reaction??0;}
      else if(!classVisual&&!unarmed&&timing?.locked&&visualClip&&!['hurt','death'].includes(action))action=visualClip;
      else if(!timing?.locked&&!session.fruitAction&&game.hp>0&&!session.zoanTransition?.effect){const reaction=MareSpriteCombatV2.hurtProgress(world.hero,world.time);if(reaction!==null){action='hurt';progress=reaction;}}
      if(classVisual){
        const self=session.classSkillPose;
        if(self&&((scene!=='hunt'&&!isOnlinePvpCombat())||self.area!==game.area||self.classId!==game.classId||world.time<self.started||world.time>=self.started+self.duration||game.hp<=0||unarmed||session.zoanTransition?.effect))session.classSkillPose=null;
        if(canShowSkill&&!unarmed&&!['hurt','death'].includes(action)&&game.hp>0&&!session.zoanTransition?.effect){
          const presentation=session.classSkillPose;
          if(presentation){
            skillIndex=presentation.index;action='skill';direction=presentation.direction;time=world.time-presentation.started;progress=time/presentation.duration;
            timing={action,locked:true,direction,elapsed:time,duration:presentation.duration,progress,hitFrameRatio:.5};
          }else if(timing?.locked&&visualClock?.visualClassId===game.classId&&(visualClock.visualSkillIndex===0||visualClock.visualSkillIndex===1)){
            skillIndex=visualClock.visualSkillIndex;direction=visualClock.visualDirection||direction;
          }
        }
      }
    }
    const options={scene,classId:game.classId,skillIndex,action:unarmed&&!['hurt','death'].includes(action)?'attack-unarmed':action,direction,time,progress,timing,x,y,scale,worldView,walkPhase:action==='walk'?lobby96.walkPose(world.hero).phase:undefined,weaponless:unarmed,freeHandPower:unarmed,consumer:mapSilhouette?'world-silhouette':worldView?'world':c.canvas.id||'preview'};
    return lobby96.draw(c,game,options);
  }
  function drawPlayerSprite(c,x,y,mapSilhouette=false){
    if(c===ctx&&horuBuffActive()){c.save();c.translate(x,y);c.scale(MareRankC.rules.horu.scale,MareRankC.rules.horu.scale);const ok=drawPlayerSpriteBase(c,0,0,mapSilhouette);c.restore();return ok;}return drawPlayerSpriteBase(c,x,y,mapSilhouette);}
  function zoanVisualScale(key){return key==='tori'?104/64:['uma','inu'].includes(key)?74/48:key==='neko'?MareNeko.visuals.worldScale:key==='ushi'?MareUshi.visuals.worldScale:key==='wolf'?MareWolf.visuals.worldScale:key==='bison'?MareRankCExpansion.rules.bison.visuals.worldSize/64:1;}
  function drawUpdatedZoan(c,zoan,x,y,moving){
    const S=MareSpriteCombatV2,key=S.fruits[zoan.id],entry=MareSpriteCombatV2Data[key];if(!entry){S.reportMissing('player-transformation',zoan.id);return false;}
    const hero=world.hero,basic=basicAttackPose(),now=world.time;
    const scale=zoanVisualScale(key);
    const options={action:basic?'attack':moving?'walk':'idle',direction:basic?.direction||hero.direction,time:now,scale:scale*(entry.world_scale??1),height:key==='ryu'?entry.worldHeight:null,progress:basic?.progress??null,hitRatio:basic?.hitFrameRatio??null};
    const collisionProgress=(start,end,hit)=>Number.isFinite(hit)?.5+.5*(now-hit)/Math.max(.01,end-hit):Math.min(.49,(now-start)/Math.max(.01,end-start)*.5);
    const ryu=session.ryuAction,ushi=session.ushiAction,wolf=session.wolfAction,neko=session.nekoAction,bison=session.bisonAction;
    const onlineSkill=session.onlineZoanSkill;
    const playingOnlineSkill=onlineSkill&&now<onlineSkill.started+onlineSkill.duration;
    if(playingOnlineSkill)Object.assign(options,{action:onlineSkill.action,direction:onlineSkill.direction,
      progress:(now-onlineSkill.started)/onlineSkill.duration,hitRatio:.5});
    else if(key==='ryu'&&ryu){const t=MareRyu.timing(ryu.key,ryu.direction);Object.assign(options,{action:MareRyu.action(ryu.key),direction:ryu.direction,progress:(now-ryu.started)/t.duration,hitRatio:t.impact/t.duration});}
    else if(key==='ushi'&&ushi)Object.assign(options,{action:'headbutt',progress:(now-ushi.started)/MareUshi.rules.headbuttDuration,hitRatio:MareUshi.rules.impactAt/MareUshi.rules.headbuttDuration});
    else if(key==='wolf'&&wolf)Object.assign(options,{action:'charge',progress:wolf.phase==='finish'?.5+.5*(now-wolf.finished)/(4/12):Math.min(.49,wolf.travel/MareWolf.rules.range*.5),hitRatio:.5});
    else if(key==='neko'&&neko)Object.assign(options,{action:neko.kind==='dash'?'dash':'attack',progress:neko.kind==='dash'?collisionProgress(neko.started,neko.started+.75,neko.visualHitAt):((now-neko.started)%.5)/.5,hitRatio:.5});
    else if(key==='phoenix'){const dash=session.rankA?.rankS?.jobs.find(j=>j.kind==='phoenixDash'&&now<j.until);if(dash)Object.assign(options,{action:'dash',progress:Math.min(1,(now-dash.started)/dash.duration),hitRatio:.7});}
    else if(key==='bison'&&bison)Object.assign(options,{action:'dash',progress:collisionProgress(bison.started,bison.started+.67,bison.visualHitAt),hitRatio:.5});
    else if(now<(session.zoanActionUntil||0))Object.assign(options,{action:key==='uma'?'special':'attack',progress:key==='uma'?collisionProgress(session.zoanActionUntil-.75,session.zoanActionUntil,session.zoanVisualHitAt):1-(session.zoanActionUntil-now)/.75,hitRatio:.5});
    const protectedAction=playingOnlineSkill||ryuSkillActive()||wolfSkillActive()||ushiSkillActive()||nekoSkillActive()||bisonSkillActive()||now<(session.zoanActionUntil||0)||!!session.zoanTransition?.effect||game.hp<=0;
    const reaction=protectedAction?null:S.hurtProgress(hero,now);
    if(reaction!==null)Object.assign(options,{action:'hurt',progress:reaction,hitRatio:null,flash:!S.resolve(key,'hurt',hero.direction).requested});
    if(key==='ryu')return MareRyu.drawActor(c,x,y,options);
    if(key==='bison')return MareRankCExpansion.drawActor(c,x,y,{...options,height:MareRankCExpansion.rules.bison.visuals.worldSize});
    if(key==='neko')return MareNeko.drawActor(c,x,y,options);
    if(key==='ushi')return MareUshi.drawActor(c,x,y,options);
    if(key==='wolf')return MareWolf.drawActor(c,x,y,options);
    return S.draw(c,key,x,y,options)||options.action!=='idle'&&S.draw(c,key,x,y,{...options,action:'idle',progress:null});
  }
  let worldActionPlanKey=null,worldActionPlan=[];
  function playerWorldActions(player){
    const equipped=player.equipment?.akuma_no_mi,key=JSON.stringify([player.classId,player.factionId,equipped?.fruitId,equipped?.def]);
    if(key===worldActionPlanKey)return worldActionPlan;
    const sequence=classCombat.asset(player)?.meta.basic_sequence||[];
    const fruit=MareAkuma.itemData(equipped,itemDefs);
    worldActionPlan=[];
    if(fruit&&!MareAkuma.isZoan(fruit)&&MareAkuma.activeSkills(fruit.id).length){
      worldActionPlan.push({action:'attack-unarmed',weaponless:true,essential:true});
    }
    worldActionPlan.push(...[...new Set(['attack',...sequence])].map(action=>({action,essential:true})));
    worldActionPlanKey=key;
    return worldActionPlan;
  }
  let appearanceWarm=null;
  function beginAppearanceWarm(){
    const panel=$('appearanceAnimationStatus');
    if(!panel)return;
    appearanceWarm={nextAt:0,readyAt:0};
    panel.hidden=false;
    primePlayerWorldVisual();
    updateAppearanceWarm(performance.now());
  }
  function updateAppearanceWarm(now){
    if(!appearanceWarm||now<appearanceWarm.nextAt)return;
    appearanceWarm.nextAt=now+250;
    const progress=lobby96.preparationFor(game),panel=$('appearanceAnimationStatus');
    const state=progress?.state??'loading';
    panel.dataset.state=state;
    const button=$('appearanceAnimationButton'),bar=$('appearanceAnimationProgress'),label=$('appearanceAnimationLabel');
    const loading=state==='loading',count=loading&&progress?.total?' '+progress.prepared+'/'+progress.total:'';
    const title=state==='ready'?'Animações prontas':state==='degraded'?'Tentar novamente':'Carregando animações…';
    bar.hidden=!loading;label.hidden=loading;
    button.setAttribute('aria-label',title+count);button.title=state==='degraded'?'Algumas animações ficaram indisponíveis.':title+count;
    if(label.textContent!==title)label.textContent=title;
    if(loading&&progress?.total){bar.max=progress.total;bar.value=progress.prepared;}
    else bar.removeAttribute('value');
    if(state==='ready'){
      appearanceWarm.readyAt||=now;
      if(now-appearanceWarm.readyAt>6500){panel.hidden=true;appearanceWarm=null;}
    }else appearanceWarm.readyAt=0;
  }
  $('appearanceAnimationButton')?.addEventListener('click',()=>{
    const panel=$('appearanceAnimationStatus');
    if(panel.dataset.state==='degraded'){
      lobby96.retryWorldVisual();primePlayerWorldVisual();appearanceWarm.nextAt=0;updateAppearanceWarm(performance.now());
    }else if(panel.dataset.state==='ready'){panel.hidden=true;appearanceWarm=null;}
  });
  function primePlayerWorldVisual(){
    if(game)lobby96.primeWorldVisual(game,{direction:world.hero.direction,actions:playerWorldActions(game)});
  }
  function combatArtReady(options){
    return lobby96.combatVisualState(game,options)==='ready';
  }
  function drawPlayerSpriteBase(c,x,y,mapSilhouette=false){
    const hero=world.hero,attack=hero.attackAnim>0&&(scene==='hunt'||isOnlinePvpCombat()),moving=hero.walking>0&&!betaEquipped();
    const zoan=game.zoanTransformed?equippedZoan():null;
    if(zoan)return drawUpdatedZoan(c,zoan,x,y,moving);
    const combat=classCombatController(),classPose=combat?.snapshot(),pose=fruitPunchPose()||(classPose?.locked?classPose:basicAttackPose()||classPose),requested=pose?.locked?pose.action:attack?'attack':moving?'walk':'idle';
    const gait=lobby96.walkPose(hero);
    const dollAction=requested==='walk'&&gait&&!gait.moving?'idle':requested,dollTime=dollAction==='walk'&&gait?gait.time:pose?.locked?pose.elapsed:world.time;
    // Some melee identities have no skill controller; reuse their real attack clip
    // over their existing visual window without changing damage or cooldowns.
    const instantMelee=(!DEV_ACTIVE||['sword','brawler'].includes(game.classId))&&attack&&!pose?.locked;
    const dollProgress=pose?.locked?pose.progress:instantMelee?Math.min(1,Math.max(0,1-hero.attackAnim/.22)):null;
    return drawPaperDoll(c,x,y,dollAction,pose?.locked?pose.direction:hero.direction,dollTime,null,dollProgress,pose,c===ctx,mapSilhouette);
  }
  function drawFactionShowcase(actor){
    const a=MareFactionSprites.assets[actor.id];
    ctx.fillStyle='#08131f8c';ctx.beginPath();ctx.ellipse(actor.x,actor.y,18,5,0,0,Math.PI*2);ctx.fill();
    if(!MareFactionSprites.draw(ctx,actor.id,actor.x,actor.y,{action:showcaseAction,direction:showcaseDirection,time:world.time})){const state=MareFactionSprites.status(actor.id,showcaseAction);if(state==='failed'||state==='missing'||state==='unsupported')drawMissingSprite(ctx,actor.x,actor.y);}
    ctx.font='bold 10px Trebuchet MS';ctx.textAlign='center';ctx.fillStyle='#10242c';ctx.fillRect(actor.x-38,actor.y+12,76,26);
    ctx.fillStyle='#ffe4a2';ctx.fillText(a.meta.display_name.split(' ')[0],actor.x,actor.y+23);
    ctx.font='8px Trebuchet MS';ctx.fillText(({revolutionary:'Revolucionária',pirate:'Pirata',marine:'Marinheira',government:'Governo'})[actor.id],actor.x,actor.y+33);
  }
  // Os PNGs estáticos são próprios destes tipos e só carregam quando utilizados.
  const staticMobArt=new Set(['crab','bandit','spirit','boss']),mobSprites=new Map();
  function staticMobImage(type){
    if(!staticMobArt.has(type))return null;
    if(!mobSprites.has(type)){
      const image=new Image();image.src='assets/monsters/'+type+'.png';mobSprites.set(type,image);
    }
    return mobSprites.get(type);
  }
  function drawMobArt(m){
    if(m.source==='chronicles'){MareChroniclesArt.draw(ctx,m,m.emberElapsed||world.time);return true;}
    if(m.source==='weekly-boss'){
      if(m.type.startsWith('daily-')){MareSwordEventArt.draw(ctx,m,world.time);return true;}
      if(!globalThis.MareWeeklyAdmiralArt?.draw(ctx,m))globalThis.KaizokuAkainuArt?.draw(ctx,m);return true;
    }
    if(m.source==='boss-dungeon'){MareSpriteCombatV2.monster(ctx,m,world.time);return true;}
    if(MareSpriteCombatV2.hasMonster(m.type))return MareSpriteCombatV2.monster(ctx,m,world.time);
    if(MareNewIslandArt.monster(ctx,m,world.time))return true;
    if((m.type==='cesar'||['embers','dawn'].includes(activeMap().id))&&MareEmberRenderer.monster(ctx,m,world.time))return true;
    const img=staticMobImage(m.type);if(!img?.complete||!img.naturalWidth)return false;
    const t=world.time, size=m.type==='boss'?98:m.type==='crab'?56:m.type==='spirit'?64:66;
    const width=size*(img.naturalWidth/img.naturalHeight),bob=Math.sin(t*2.7+m.bob)*1.5;
    ctx.save();ctx.imageSmoothingEnabled=false;
    if(m.hit>0)ctx.filter='brightness(1.55)';
    ctx.drawImage(img,Math.round(m.x-width/2),Math.round(m.y-size+bob),Math.round(width),Math.round(size));
    ctx.restore();return true;
  }
  function drawMonster(m){
    livingWorld.drawMonster(ctx,m,world.time,drawMobArt);
    if(!m.alive)return;
    const {nameY,name,width,boss}=enemyHudBox(m);
    MareMapPlayerHud.drawEnemy(ctx,m.x,nameY,name,{hp:session.onlineImpacts?.hp(m.id,m.hp)??m.hp,maxHP:m.maxHP,width,boss,targeted:world.target===m});
    if(m.source==='chronicles')MareChroniclesArt.pressure(ctx,m,{y:nameY-19});
  }
  function drawTalentFields(){
    if(scene!=='hunt'||!session)return;ctx.save();
    for(const f of session.talents.ultimate.fields){
      if(f.kind==='gravity'){ctx.strokeStyle='#a895d099';ctx.fillStyle='#16102655';ctx.beginPath();ctx.ellipse(f.x,f.y,Math.max(15,f.remaining/2*80),Math.max(8,f.remaining/2*40),0,0,Math.PI*2);ctx.fill();ctx.stroke();}
      else{ctx.strokeStyle='#d35c3866';ctx.lineWidth=55;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(f.from.x,f.from.y);ctx.lineTo(f.to.x,f.to.y);ctx.stroke();ctx.strokeStyle='#efac4c66';ctx.lineWidth=13;ctx.stroke();}
    }ctx.restore();
  }
  function showEnemyShot(m,target,w=m.telegraph){
    if(!['world','impel-down','boss-dungeon'].includes(m.source)||!m.alive)return;
    if(!w&&!m.boss&&m.type!=='boss'&&m.source!=='boss-dungeon'&&!MareCombatVfx.rangedTypes.has(m.type)&&!(m.reach>=80))return;
    const end=w?.to||target;
    m.flight={key:w?m.type+'-'+w.name:m.type,start:world.time,duration:w?.remaining||m.dungeonAttack?.impact||.32,
      from:{x:m.x,y:m.y-52},to:{x:end.x,y:end.y-38}};
  }
  function drawHuntWarnings(){
    if(scene!=='hunt')return;ctx.save();
    for(const m of livingMobs()){
      if(m.source==='chronicles'){MareChroniclesArt.ground(ctx,m);continue;}
      if(m.source==='weekly-boss'){
        if(m.type.startsWith('daily-'))MareSwordEventArt.ground(ctx,m);
        else if(globalThis.MareWeeklyAdmiralArt?.is(m))globalThis.MareWeeklyAdmiralArt.vfx(ctx,m,'back',undefined,reducedFX);
        else globalThis.KaizokuAkainuArt?.ground(ctx,m);
        continue;
      }
      const shot=m.flight;
      if(shot){
        const u=(world.time-shot.start)/Math.max(.18,shot.duration/.76);
        if(u>1)delete m.flight;
        else MareCombatVfx.enemyFlight(ctx,shot.key,shot.from,shot.to,u,reducedFX);
      }
      const w=m.telegraph;if(!w)continue;const fill=Math.max(0,1-w.remaining/w.total);
      ctx.strokeStyle='#ffb85c';ctx.fillStyle='#c833433b';ctx.lineWidth=3;
      ctx.beginPath();if(w.shape==='circle')ctx.arc(w.x,w.y,w.radius,0,Math.PI*2);else{const a=Math.atan2(w.to.y-w.y,w.to.x-w.x),dx=Math.sin(a)*w.width/2,dy=-Math.cos(a)*w.width/2;ctx.moveTo(w.x+dx,w.y+dy);ctx.lineTo(w.to.x+dx,w.to.y+dy);ctx.lineTo(w.to.x-dx,w.to.y-dy);ctx.lineTo(w.x-dx,w.y-dy);ctx.closePath();}ctx.fill();ctx.stroke();
      ctx.strokeStyle='#ff5b69';ctx.lineWidth=5;ctx.beginPath();if(w.shape==='circle')ctx.arc(w.x,w.y,w.radius-6,-Math.PI/2,-Math.PI/2+Math.PI*2*fill);else{ctx.moveTo(w.x,w.y);ctx.lineTo(w.x+(w.to.x-w.x)*fill,w.y+(w.to.y-w.y)*fill);}ctx.stroke();
    }
    ctx.restore();
  }
  function drawBisonShell(foreground,x,y){
    if(!bisonShellActive())return;
    MareZoanArt.drawRework(ctx,foreground?'bison-front':'bison-back',x,y,(Date.now()-session.bisonShellStarted)/1000);
  }
  function drawHoruHealFx(foreground){
    for(const f of session.horuHealFx||[]){
      const member=f.member||world.hero,scale=member===world.hero&&horuBuffActive()?MareRankC.rules.horu.scale:1;
      ctx.save();
      // Keep the head above the ring; the lower arc still wraps around the body.
      if(foreground){ctx.beginPath();ctx.rect(member.x-120*scale,member.y-52*scale,240*scale,160*scale);ctx.clip();}
      MareRankC.draw(ctx,'heal',member.x,member.y-36*scale,(Date.now()-f.started)*MareRankC.rules.horu.healPlaybackRate,{width:120*scale,height:120*scale,loop:false});
      ctx.restore();
    }
  }
  function hakiVisualScale(){
    const entry=game.zoanTransformed?MareSpriteCombatV2Data[MareSpriteCombatV2.fruits[equippedZoan()?.id]]:null;
    const height=entry?(entry.world_header_height||entry.worldHeight*(entry.world_scale||1))*(MareUltimates.selected(game)==='titan'?1.35:1):combatVisualHeight(world.hero);
    return Math.max(.65,Math.min(2.5,(height||96)/96));
  }
  function presentHaki(){return MareHakiArt.presentation(session.haki,ONLINE_GAME?world.time-(session.hakiVisualReceived??world.time):0);}
  function drawTalentedHero(x,y){
    const visualPlayer=game;
    const visualFruit=MareAkuma.itemData(visualPlayer?.equipment?.akuma_no_mi,itemDefs);
    if(ushiBuffActive())MareZoanArt.drawRework(ctx,'giraffe-back',x,y,(Date.now()-session.ushiBuffStartedAt)/1000);
    if(session.ushiAction)MareZoanArt.drawRework(ctx,'giraffe-sweep',x,y,world.time-session.ushiAction.started,{direction:world.hero.direction});
    if(session.wolfAction?.phase==='charge')MareZoanArt.drawRework(ctx,'wolf-trail',x,y,world.time-session.wolfAction.started,{direction:world.hero.direction});
    if(session.bisonAction)MareZoanArt.drawRework(ctx,'bison-dust',x,y,world.time-session.bisonAction.started,{direction:world.hero.direction});
    for(const f of world.fx)if(['akuma_tori_albatroz','akuma_uma_uma'].includes(f.zoanVfx))MareZoanArt.drawVfx(ctx,f.zoanVfx,f.followHero?x:f.x,f.followHero?y:f.y,{time:f.max-f.life,direction:world.hero.direction});
    if(wolfAuraActive())MareWolf.drawEffect(ctx,'aura',x,y,Date.now()-session.wolfAuraStartedAt);
    if(supaShieldActive())MareSupaArt.draw(ctx,null,'shield',x,y-32,Date.now()-session.supaShieldStartedAt,{loop:true,scale:120/MareSupaArt.animations.shield.frames[0].w});
    const u=MareUltimates.selected(game),rt=session.talents.ultimate;
    if(u==='shadowClone'){ctx.save();ctx.globalAlpha=.3;drawPlayerSprite(ctx,x-38,y+16);ctx.restore();}
    drawHoruHealFx(false);
    drawBisonShell(false,x,y);
    const tide=(session.combatHits||[]).some(f=>f.kind==='mareRestauradora'&&f.actor===world.hero)?healingTideState():null;
    const tideHeight=tide?combatVisualHeight(world.hero):0;
    const haki=presentHaki(),hakiScale=hakiVisualScale(),hakiHero={x,y,direction:world.hero.direction};
    if(world.hero.visible!==false)MareHakiArt.drawBack(ctx,haki,hakiHero,reducedFX,hakiScale,(c,x,y)=>{c.save();c.translate(x,y);if(u==='titan')c.scale(1.35,1.35);drawPlayerSprite(c,0,0,true);c.restore();});
    drawHealingTide(ctx,tide,0,x,y,tideHeight);
    const drawSubject=(c,x,y,silhouette=false)=>{
      if(u!=='titan')return drawPlayerSprite(c,x,y,silhouette);
      c.save();try{c.translate(x,y);c.scale(1.35,1.35);return drawPlayerSprite(c,0,0,silhouette);}finally{c.restore();}
    };
    ctx.save();
    if(rt.hidden)ctx.globalAlpha*=.2;
    if(world.hero.visible===false)drawBeriSeparation(ctx,x,y,1-session.fruitBurst/1.5);
    else if(drawSubject(ctx,x,y)!==false){
      // The committed body frame is now available to the shared HD silhouette route.
      if(!duelBlocks('akuma'))MareFruitBodyAura.draw(ctx,visualFruit?.id,x,y,world.time,hakiScale,(c,x,y)=>drawSubject(c,x,y,true),{reduced:reducedFX});
    }
    ctx.restore();
    drawHealingTide(ctx,tide,1,x,y,tideHeight);
    if(horuBuffActive()){const aura=MareRankC.rules.horu.mutationVfx;MareRankC.draw(ctx,'mutation',x,y+aura.offsetY,Date.now()-session.horuBuffStarted,{width:aura.width,height:aura.height});}
    drawBisonShell(true,x,y);
    drawHoruHealFx(true);
    if(ushiBuffActive())MareZoanArt.drawRework(ctx,'giraffe-front',x,y,(Date.now()-session.ushiBuffStartedAt)/1000);
    if(world.hero.visible!==false)MareHakiArt.draw(ctx,haki,hakiHero,world.time,reducedFX,null,hakiScale);
    if(u==='armamentSkin'&&rt.vigor>0){px(ctx,x-30,y-94,60,6,'#10222a');px(ctx,x-29,y-93,58*rt.vigor/rt.vigorMax,4,'#e4c77b');}
  }
  function playerMapHudBox(){
    const {x,y}=world.hero;
    const box=MareCombatVfx.layout(x,y,{height:combatVisualHeight(world.hero),nameWidth:MareMapPlayerHud.measure(ctx,game.name)});
    // The stacked menu can cover a name at the default offset on phones.
    const nameY=box.nameY+(innerWidth<=640?23:12);
    return {...box,nameY,iconY:nameY+10,ccY:nameY-51};
  }
  function selectedDisplayTitle(player){return player.displayTitle||player.displayTitles?.options?.find(title=>title.id===player.displayTitles.selected);}
  function mapPlayerIdentity(player,crew,self=false){
    const faction=player.factionId,tier=player.hierarchyTier;
    const insignia=MareHierarchy.art(faction,tier);
    return {self,level:player.level,crewTag:crew?.tag,insignia,
      title:selectedDisplayTitle(player)?.label||(insignia?MareHierarchy.title(faction,tier):null),
      goldenTitle:selectedDisplayTitle(player)?.gold===true,
      titleColor:{pirate:'#f6d180',marine:'#83d7f0',revolutionary:'#ffac92',government:'#cab4ff'}[faction]};
  }
  let lobbySilhouetteMask=null,lobbySilhouetteCover=null;
  function drawLobbyHarborSilhouette(harbor,regions,height){
    lobbySilhouetteMask ||= document.createElement('canvas');
    lobbySilhouetteCover ||= document.createElement('canvas');
    const w=Math.ceil(Math.max(160,height*1.8)),h=Math.ceil(height+64);
    for(const surface of [lobbySilhouetteMask,lobbySilhouetteCover])if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
    const left=Math.floor(world.hero.x-w/2),top=Math.floor(world.hero.y-height-32);
    const mask=lobbySilhouetteMask.getContext('2d'),cover=lobbySilhouetteCover.getContext('2d');
    mask.clearRect(0,0,w,h);mask.save();mask.translate(-left,-top);drawPlayerSprite(mask,world.hero.x,world.hero.y,true);mask.restore();
    mask.save();mask.globalCompositeOperation='source-in';mask.fillStyle='#edfff6';mask.fillRect(0,0,w,h);mask.restore();
    cover.clearRect(0,0,w,h);cover.save();cover.translate(-left,-top);
    for(const p of regions)if(MareWorld.occluded(world.hero,[p],height+32,w))harbor.prop(cover,p,world.time,ambientReduced()||((harbor===globalThis.MareSabaodyLiving||harbor===globalThis.MareSkypieaLiving)&&document.hidden));
    cover.restore();mask.save();mask.globalCompositeOperation='destination-in';mask.drawImage(lobbySilhouetteCover,0,0);mask.restore();
    ctx.save();ctx.globalAlpha*=.48;ctx.imageSmoothingEnabled=false;ctx.drawImage(lobbySilhouetteMask,left,top);ctx.restore();
  }
  function drawForegroundLayer(actors){
    const id=activeMap().id,modular=globalThis.MareEastBlueLiving?.get(id)||(id==='dressrosa-colosseum'?globalThis.MareDuelArena:id==='good-valley'?globalThis.MareGoodValley:id==='quest-dungeons'?globalThis.MareBossArenaLiving:id==='lobby'?globalThis.MareLobbyHarbor:/^enies-lobby(?:-0[1-5])?$/.test(id)?globalThis.MareEniesLiving:globalThis.MareSkypieaLiving&&MareSkypiea.has(id)?MareSkypieaLiving:id==='baratie'?globalThis.MareBaratieLiving:id==='syrup'?globalThis.MareSyrupModular:globalThis.MareMarinefordLiving?.has(id)?MareMarinefordLiving:id==='arlong'&&globalThis.MareArlongPark?.state()==='ready'?MareArlongPark:/^alubarna-0[1-5]$/.test(id)&&globalThis.MareAlubarnaLiving?.state()==='ready'?MareAlubarnaLiving:id==='arena-espadachins'?globalThis.MareSevenBlades:id==='impel-down'&&globalThis.MareImpelLiving?.state()==='ready'?MareImpelLiving:globalThis.MareSabaodyLiving?.has(id)&&MareSabaodyLiving.state()==='ready'?MareSabaodyLiving:null);
    const height=combatVisualHeight(world.hero),regions=modular?modular.props():MareWorldDepth.regions(activeMap().id);
    if(world.hero.visible!==false&&session.respawn<=0&&MareWorld.occluded(world.hero,regions,height,Math.max(48,height))){
      if(modular)drawLobbyHarborSilhouette(modular,regions,height);
      else MareWorldDepth.silhouette(ctx,world.hero,(c,x,y)=>drawPlayerSprite(c,x,y,true),{height:height+32,width:Math.max(160,height*1.8),occluders:regions});
    }
    const box=playerMapHudBox();
    const {maxHP,maxEnergy}=getDerived();
    MareMapPlayerHud.draw(ctx,world.hero.x,box.nameY,game.name,{hp:game.hp,maxHP,energy:game.energy,maxEnergy},mapPlayerIdentity(game,crewIdentity,true));
  }

  let channelPickerRead=0;
  function openLobbyChannelPicker(){
    if(!ONLINE_GAME?.available||scene!=='lobby')return;
    closePanel();
    const overlay=$('panelOverlay');
    MareUI.rememberFocus(overlay);
    currentPanel='lobby-channels';
    overlay.classList.add('compact-channel-picker');
    MareUI.open(overlay);
    void renderLobbyChannels();
    $('closePanel').focus({preventScroll:true});
  }
  async function renderLobbyChannels(){
    const read=++channelPickerRead,id=ONLINE_GAME.data.character.id,body=$('dialogBody');
    body.dataset.view='lobby-channels';$('dialogTitle').textContent='Canais do porto';
    const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Consultando canais…';
    const list=document.createElement('div');list.className='lobby-channel-list';
    const refresh=document.createElement('button');refresh.type='button';refresh.className='dialog-button lobby-channel-refresh';
    refresh.textContent='Atualizar canais';refresh.onclick=renderLobbyChannels;
    body.replaceChildren(status,list,refresh);
    const valid=()=>currentPanel==='lobby-channels'&&read===channelPickerRead&&ONLINE_GAME.data.character.id===id;
    try{
      const data=await ONLINE_GAME.api('/v1/characters/'+encodeURIComponent(id)+'/lobby-channels');
      if(!valid())return;
      status.textContent=data.channels.length?'':'Nenhum canal disponível.';
      status.hidden=!!data.channels.length;
      for(const channel of data.channels){
        const row=document.createElement('article');row.className='lobby-channel-row';
        const info=document.createElement('div'),label=document.createElement('strong'),capacity=document.createElement('small');
        label.textContent='Canal '+channel.id;
        capacity.textContent=channel.occupancy+'/'+channel.capacity;
        const meter=document.createElement('progress');meter.max=channel.capacity;meter.value=channel.occupancy;
        meter.setAttribute('aria-label','Ocupação do canal '+channel.id);
        info.append(label,capacity,meter);
        const action=document.createElement('button');action.type='button';action.className='dialog-button';
        action.dataset.lobbyChannel=String(channel.id);
        action.textContent=channel.current?'Atual':channel.available===0?'Lotado':'Entrar';
        action.setAttribute('aria-label','Canal '+channel.id+' · '+action.textContent);
        if(channel.current){row.classList.add('is-current');action.setAttribute('aria-current','true');}
        action.disabled=channel.current||channel.available===0||!ONLINE_GAME.controlled;
        row.append(info,action);
        action.onclick=async()=>{
          const buttons=[...list.querySelectorAll('button')],prior=buttons.map(b=>b.disabled);
          buttons.forEach(b=>{b.disabled=true;});refresh.disabled=true;
          try{
            await ONLINE_GAME.command('lobby.channel',{channelId:channel.id});
            syncOnlineGame();
            if(valid()){closePanel();toast('Você entrou no Canal '+channel.id+'.');}
          }catch(error){
            if(valid()){
              status.textContent=({lobby_channel_full:'Canal lotado. Atualize a lista.',lobby_channel_not_found:'Canal encerrado. Atualize a lista.',lobby_channel_cooldown:'Aguarde cinco segundos para trocar.',lobby_required:'Volte ao porto para trocar.'})[error.code]||'Não foi possível trocar de canal.';
              status.hidden=false;buttons.forEach((b,i)=>{b.disabled=prior[i];});refresh.disabled=false;
            }
          }
        };
        list.append(row);
      }
    }catch{if(valid())status.textContent='Não foi possível consultar os canais.';}
  }

  let playerMenu,playerMenuAnchor,playerMenuRead=0;
  function closePlayerMenu({restore=false}={}){
    playerMenuRead++;
    playerMenu?.remove();playerMenu=null;
    if(restore&&playerMenuAnchor?.isConnected)playerMenuAnchor.focus({preventScroll:true});
    playerMenuAnchor=null;
  }
  function positionPlayerMenu(menu,point){
    const rect=menu.getBoundingClientRect(),scale=globalThis.MareUI?.hudScaleFor?.(menu)||rect.width/menu.offsetWidth||1;
    const x=Math.max(8,Math.min(point.x-rect.width/2,innerWidth-rect.width-8));
    const y=point.y-rect.height>=8?point.y-rect.height-6:Math.min(point.below+6,innerHeight-rect.height-8);
    menu.style.left=x/scale+'px';menu.style.top=Math.max(8,y)/scale+'px';
  }
  async function openPlayerMenu(target,point,anchor=null){
    const self=ONLINE_GAME?.data?.character?.id;
    if(!socialAvailable()||!target.id||self===target.id)return;
    closePlayerMenu();
    const read=playerMenuRead,menu=document.createElement('section'),host=anchor?.closest('dialog[open]');
    playerMenu=menu;playerMenuAnchor=anchor;
    menu.className='player-social-popover';menu.setAttribute('aria-label','Ações de '+target.name);menu.setAttribute('role','dialog');menu.setAttribute('popover','manual');menu.tabIndex=-1;
    const heading=document.createElement('strong');heading.className='player-social-heading';heading.textContent=target.name;
    const status=document.createElement('small');status.setAttribute('role','status');status.textContent='Consultando ações…';
    menu.append(heading,status);(host||$('app')).append(menu);menu.showPopover?.();positionPlayerMenu(menu,point);menu.focus({preventScroll:true});
    host?.addEventListener('close',()=>{if(playerMenu===menu)closePlayerMenu();},{once:true});
    const valid=()=>playerMenu===menu&&read===playerMenuRead&&ONLINE_GAME.data?.character?.id===self;
    const controls=[['Ver Perfil','profile'],['Convidar para trocar','trade.invite'],['Convidar para tripulação','crew.invite'],['Convidar para party','party.invite'],['Convidar para duelo','duel'],['Adicionar amigo','friend.request'],['Mandar mensagem','message'],['Bloquear','contact.block']];
    let person;
    try{
      const data=await ONLINE_GAME.api('/v1/characters/'+encodeURIComponent(self)+'/social?view=profile&target='+encodeURIComponent(target.id));
      if(!valid()||data.character?.id!==target.id)return;
      person=data.character;
    }catch(error){
      if(!valid())return;
      status.textContent=MareSocialUI.errorMessage(error);
      for(const [label] of controls){const button=document.createElement('button');button.type='button';button.disabled=true;button.textContent=label;menu.append(button);}
      positionPlayerMenu(menu,point);return;
    }
    status.textContent='';
    const reasons={
      'trade.invite':person.blockedByYou?'contact_blocked':!person.online?'contact_offline':null,
      'crew.invite':person.actions?.crew,'party.invite':person.actions?.party,'friend.request':person.actions?.friend,'message':person.actions?.message,
      duel:person.blockedByYou?'contact_blocked':!person.online?'duel_player_offline':!globalThis.GameDuel?.invite?'duel_unavailable':null
    };
    let busy=false;
    for(const [label,action] of controls){
      const reason=reasons[action];
      const button=document.createElement('button');button.type='button';button.textContent=label;
      if(reason||!['message','profile'].includes(action)&&!ONLINE_GAME.controlled){
        button.disabled=true;const hint=document.createElement('small');hint.textContent=reason?(globalThis.GameDuel?.errors?.[reason]||MareSocialUI.errorMessage({code:reason})):'Controle do personagem indisponível.';button.append(hint);
      }
      button.onclick=async()=>{
        if(busy||!valid())return;
        if(action==='message'||action==='profile'){closePlayerMenu();if(host?.open)host.close();socialUI.openContact(person,action==='profile'?'profile':'private');return;}
        if(action==='duel'){closePlayerMenu();if(host?.open)host.close();globalThis.GameDuel?.invite(person);return;}
        busy=true;const buttons=[...menu.querySelectorAll('button:not(:disabled)')];buttons.forEach(b=>{b.disabled=true;});
        try{
          await ONLINE_GAME.command(action,action==='contact.block'?{targetId:person.id,blocked:true}:{targetId:person.id});
          syncOnlineGame();void socialUI.refreshBadge();
          if(valid())closePlayerMenu({restore:true});
          toast(({ 'trade.invite':'Convite de troca enviado.', 'crew.invite':'Convite de tripulação enviado.', 'party.invite':'Convite de party enviado.', 'friend.request':'Pedido de amizade enviado.', 'contact.block':'Jogador bloqueado.'})[action],'good');
        }catch(error){if(valid()){status.textContent=MareSocialUI.errorMessage(error);positionPlayerMenu(menu,point);buttons.forEach(b=>{b.disabled=false;});}}
        finally{busy=false;}
      };
      menu.append(button);
    }
    positionPlayerMenu(menu,point);menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  document.addEventListener('contextmenu',event=>{
    if(!event.target.closest('#app,#betaAnnouncementDialog,#titlePicker'))return;
    event.preventDefault();
    if(event.target!==canvas||!game)return;
    const rect=canvas.getBoundingClientRect();
    const point=camera.screenToWorld((event.clientX-rect.left)*W/rect.width,(event.clientY-rect.top)*H/rect.height);
    const peer=sharedLobbyPlayers().filter(p=>Math.abs(p.x-point.x)<=35&&point.y<=p.y+6&&point.y>=p.y-112).sort((a,b)=>b.y-a.y)[0];
    if(peer)void openPlayerMenu(peer,{x:event.clientX,y:event.clientY,below:event.clientY});
    else closePlayerMenu();
  });
  document.addEventListener('mare-player-menu',({detail})=>{
    const rect=detail.anchor.getBoundingClientRect();
    void openPlayerMenu(detail,{x:rect.x+rect.width/2,y:rect.top,below:rect.bottom},detail.anchor);
  });
  document.addEventListener('pointerdown',event=>{if(playerMenu&&!playerMenu.contains(event.target))closePlayerMenu();},true);
  window.addEventListener('keydown',event=>{
    if(playerMenu&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();closePlayerMenu({restore:true});}
  },true);
  window.addEventListener('resize',()=>{if(playerMenu)closePlayerMenu();});


  async function chooseDisplayTitle(){
    const titles=game?.displayTitles;
    if(!titles||!ONLINE_GAME?.controlled||document.getElementById('titlePicker'))return;
    const dialog=document.createElement('dialog');dialog.id='titlePicker';dialog.className='compact-glass-dialog';dialog.setAttribute('aria-label','Trocar título');
    const header=document.createElement('header'),heading=document.createElement('h2'),dismiss=document.createElement('button');
    heading.textContent='Trocar título';dismiss.type='button';dismiss.textContent='×';dismiss.setAttribute('aria-label','Fechar');dismiss.onclick=()=>dialog.close();
    header.append(heading,dismiss);
    const list=document.createElement('div');list.className='title-picker-options';
    const groups=new Map();
    const status=document.createElement('p');status.setAttribute('role','status');
    for(const title of titles.options){
      const groupName=title.id.startsWith('hierarchy-')?'Hierarquia dos Mares':'Especiais';
      if(!groups.has(groupName)){
        const section=document.createElement('section'),heading=document.createElement('h3'),entries=document.createElement('ul');
        heading.textContent=groupName;section.append(heading,entries);list.append(section);groups.set(groupName,entries);
      }
      const row=document.createElement('li'),button=document.createElement('button');
      button.type='button';button.className='title-picker-row';
      const label=document.createElement('span'),action=document.createElement('small'),selected=title.id===titles.selected;
      label.textContent=title.label;action.textContent=selected?'Em uso':'Usar';
      if(title.gold)label.classList.add('golden-display-title');
      const titleIcon=globalThis.MareDisplayTitleUI?.icon(title,game.factionId);
      if(titleIcon)button.insertAdjacentHTML('afterbegin',titleIcon);
      button.append(label,action);button.setAttribute('aria-label',title.label);
      button.setAttribute('aria-pressed',String(selected));
      row.append(button);groups.get(groupName).append(row);
      button.onclick=async()=>{
        if(title.id===titles.selected){dialog.close();return;}
        const buttons=[...list.querySelectorAll('button')];buttons.forEach(b=>{b.disabled=true;});
        const saved=await onlineItemCommand('profile.title',{titleId:title.id});
        if(saved){dialog.close();renderPanel();updateUI();}
        else {status.textContent='Não foi possível trocar o título.';buttons.forEach(b=>{b.disabled=false;});}
      };
    }
    dialog.append(header,list,status);document.body.append(dialog);
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    keys.clear();dialog.showModal();list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }

  function sharedLobbyPlayers(){
    const duel=ONLINE_GAME?.data?.online.duel,valley=ONLINE_GAME?.data?.online.godValley,group=ONLINE_GAME?.data?.online.party?.group,weekly=ONLINE_GAME?.data?.online.weeklyBoss,chronicles=ONLINE_GAME?.data?.online.chronicles,instance=ONLINE_GAME?.data?.online.battle?.duelInstanceId||ONLINE_GAME?.data?.online.battle?.chroniclesInstanceId||ONLINE_GAME?.data?.online.battle?.godValleyInstanceId||ONLINE_GAME?.data?.online.battle?.weeklyBossInstanceId||ONLINE_GAME?.data?.online.battle?.partyInstanceId;
    const snapshot=scene==='lobby'?ONLINE_GAME?.data?.online?.lobby:scene==='battlefield'?(duel?.arena?.id===instance?duel:valley?.arena?.id===instance?valley:null):instance&&chronicles?.encounter?.id===instance?chronicles:weekly?.current?.id===instance?weekly:instance&&group?.activity?.id===instance?group:null;
    if(!ONLINE_GAME?.available||!snapshot){if(sharedLobbyFrame)lobby96.retainPeers(noSharedPlayers);sharedLobbyFrame=null;return [];}
    if(sharedLobbyFrame?.snapshot!==snapshot){
      const map=mapKey(),prior=sharedLobbyFrame?.instance===instance&&sharedLobbyFrame?.map===map?sharedLobbyFrame:null;
      const previous=new Map(prior?.players.map(p=>[p.id,p])||[]),received=performance.now();
      const limit=snapshot===chronicles?3:snapshot===weekly&&weekly.current?.mapId==='arena-espadachins'&&weekly.current.maxPlayers===null?Infinity:snapshot.limit??(scene==='battlefield'?20:16);
      sharedLobbyFrame={snapshot,map,instance,received,players:(snapshot===chronicles?MareOnlineGameUI.chroniclesPeers(ONLINE_GAME.data.online,ONLINE_GAME.data.character.id):snapshot.players||(snapshot.peers||snapshot.members).filter(p=>p.id!==ONLINE_GAME.data.character.id&&p.connected&&p.instanceId===instance&&p.world?.mapId===map)).slice(0,limit).map(p=>{
        const previousPlayer=previous.get(p.id),old=previousPlayer&&(previousPlayer.hp>0)===(p.hp>0)?previousPlayer:null,gait=old?.gait||{};
        const attackTimeline=instance&&Array.isArray(p.attackPoses)?old?.attackTimeline||MareOnlineGameUI.createPeerAttackPresentation():null;
        attackTimeline?.update(p.attackPoses,p.world.serverNow,received,p.impacts);
        const duelShots=instance?old?.duelShots||globalThis.MareDuelPeerCombat?.create():null;
        duelShots?.update(snapshot===duel?p:{...p,combatEvents:(p.impacts||[]).filter(e=>e.type==='skillEffect'),projectiles:[]},received);
        const fruitPresentation=instance?old?.fruitPresentation||MareOnlineGameUI.createPeerFruitPresentation():null;
        fruitPresentation?.update(p.hp>0?p.fruitVisual:null,p.world.serverNow,received);
        const presentation=old?.presentation||MareOnlineGameUI.createWorldPresentation({walk:true,route:(from,to)=>navigator().path(from,to)});presentation.update(p.world,received);
        const visualServerNow=Date.parse(p.world.serverNow);
        const bariVisual=p.bariBarriers?.length?{...MareRankA.create(),expansion:{
          jobs:MareOnlineGameUI.fruitTimeline(p.bariBarriers,visualServerNow,world.time),fields:[],dots:[]
        }}:null;
        return {...p,presentation,gait,attackTimeline,duelShots,fruitPresentation,visualServerNow,bariVisual};
      })};
      const impactArtKey=sharedLobbyFrame.players.map(p=>p.classId+':'+(p.fruitId||'')).sort().join('|');
      sharedLobbyFrame.impactArtKey=impactArtKey;
      if(prior?.impactArtKey!==impactArtKey)warmCombatImpactArt(sharedLobbyFrame.players);
      lobby96.retainPeers(new Set(sharedLobbyFrame.players.map(p=>p.id)));
      if(snapshot===duel)for(const peer of sharedLobbyFrame.players)if(!previous.has(peer.id))warmDuelPeerClips(peer);
    }
    const at=performance.now(),elapsed=at-sharedLobbyFrame.received;
    if(elapsed>5000){lobby96.retainPeers(noSharedPlayers);return [];} // Never keep ghosts indefinitely after connection loss.
    // Tick, ambient density and both draw layers share one frame. Re-sampling
    // every reader advances the same walking/fruit clock and allocates its full
    // history repeatedly. A new snapshot creates a fresh frame object above.
    const frameId=typeof lastTime==='number'&&lastTime>0?lastTime:at;
    if(sharedLobbyFrame.sampledFrame===frameId)return sharedLobbyFrame.players;
    sharedLobbyFrame.sampledFrame=frameId;
    for(const peer of sharedLobbyFrame.players)Object.assign(peer,peer.presentation.sample(at),{visualHeight:96,visualWidth:96,hakiVisualAge:elapsed/1000,sampledAttack:peer.attackTimeline?.sample(at),nextAttack:peer.attackTimeline?.upcoming(at),sampledFruit:peer.fruitPresentation?.sample(at)});
    return sharedLobbyFrame.players;
  }
  function drawSharedLobbyPlayer(peer){
    ctx.save();if(isOnlinePvpCombat()&&peer.hp<=0)ctx.globalAlpha*=.35;ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.ellipse(peer.x,peer.y,18,6,0,0,Math.PI*2);ctx.fill();
    const fruit=MareAkuma.byId(peer.fruitId),key=peer.zoanTransformed&&MareSpriteCombatV2.fruits[peer.fruitId],entry=key&&MareSpriteCombatV2Data[key];
    const clock=peer.attackTimeline?peer.sampledAttack:peer.attackPose,elapsed=clock?(clock.elapsed??(peer.visualServerNow+peer.hakiVisualAge*1000-clock.startedAt)/1000):null;
    const classVisual=['visual_completo_luffy','visual_completo_coby'].includes(MareVisualCompletoRenderer.skinId?.(peer));
    const attacking=!(Number.isFinite(peer.hp)&&peer.hp<=0)&&(clock?elapsed>=0&&elapsed<clock.duration&&(!clock.self||classVisual):!peer.attackTimeline&&peer.action==='attack');
    const weaponless=attacking&&clock?.weaponless===true,direction=attacking&&clock?.direction||peer.direction;
    Object.assign(peer.gait,{x:peer.x,y:peer.y});
    const gait=lobby96.stepWalk(peer.gait,world.time,!attacking&&peer.moving,{context:scene+':'+mapKey()});
    const action=attacking?(weaponless?'attack-unarmed':'attack'):gait.moving?'walk':'idle';
    const time=attacking&&elapsed!=null?elapsed:action==='walk'?gait.time:world.time;
    const progress=attacking&&clock?Math.min(.999,elapsed/clock.duration):null;
    const skillIndex=attacking?clock?.skillIndex:null;
    const skillClip=skillIndex==null?null:classVisual?'skill':peer.classId==='sword'&&MareVisualCompletoRenderer.equipped(peer)?({'Corte de Maré':'specialTide','Arco do Horizonte':'specialHorizon'})[classes.sword.skills[skillIndex]?.name]:null;
    const baseBody=(c,x,y)=>entry?drawPeerForm(c,x,y):lobby96.drawPeer(c,peer,{scene,action:skillClip||action,direction,time,progress,walkPhase:action==='walk'?gait.phase:undefined,weaponless,freeHandPower:weaponless,skillIndex,classId:peer.classId,upcoming:peer.nextAttack,clipStartedAt:clock?.startedAt,x,y});
    const body=(c,x,y)=>globalThis.MarePeerFruitArt?MarePeerFruitArt.drawBody(c,peer.sampledFruit,peer,baseBody,x,y):baseBody(c,x,y);
    function drawPeerForm(c,x,y){
      const visual={action:attacking?(clock?.action||(key==='uma'&&clock?.special?'special':'attack')):action,direction,time,progress,scale:zoanVisualScale(key)*(entry.world_scale??1),height:key==='ryu'?entry.worldHeight:null};
      return MareSpriteCombatV2.draw(c,key,x,y,visual)||visual.action!=='idle'&&
        MareSpriteCombatV2.draw(c,key,x,y,{...visual,action:'idle',progress:null});
    }
    const hakiScale=entry?Math.max(.65,Math.min(2.5,(entry.world_header_height||entry.worldHeight*(entry.world_scale||1)||96)/96)):1;
    const haki=MareHakiArt.presentation(peer.haki,peer.hakiVisualAge);
    MareHakiArt.drawBack(ctx,haki,peer,reducedFX,hakiScale,body);
    if(body(ctx,peer.x,peer.y)!==false)MareFruitBodyAura.draw(ctx,fruit?.id,peer.x,peer.y,world.time,hakiScale,body,{reduced:reducedFX});
    MareHakiArt.draw(ctx,haki,peer,world.time,reducedFX,null,hakiScale);
    if(scene==='hunt'&&peer.frozenUntil)globalThis.MareWeeklyAdmiralArt?.frozen(ctx,peer,96,peer.frozenUntil);
    const resources=isOnlinePvpCombat()?{hp:peer.hp,maxHP:peer.maxHp,energy:peer.energy??0,maxEnergy:peer.maxEnergy??1}:null;
    const identity=mapPlayerIdentity(peer,peer.crew||peer.crewIdentity);
    identity.targeted=!!resources&&world.target?.id===peer.id&&peer.hp>0;
    MareMapPlayerHud.draw(ctx,peer.x,peer.y-(resources?124:102),peer.name,resources,identity);
    ctx.restore();
  }
  function warmDuelPeerClips(peer){
    const instance=peer.instanceId;
    void lobby96.ready.then(()=>{
      if(!isDuelCombat()||ONLINE_GAME.data.online.battle.duelInstanceId!==instance)return;
      const full=globalThis.MareVisualCompletoRenderer?.equipped(peer);
      const facing=MarePlayerVisual.directionOf(peer.world?.direction||peer.direction||'south');
      const directions=[facing,...['south','north','west','east'].filter(direction=>direction!==facing)];
      const variants=[{action:'attack'},...(peer.fruitId?[{action:'attack-unarmed',weaponless:true}]:[])];
      if(full)variants.push({action:'skill',skillIndex:0},{action:'skill',skillIndex:1});
      for(const variant of variants)for(const direction of directions){
        const options={...variant,direction,consumer:full?'shared-lobby':'world'};
        lobby96.requestWorldVisual(peer,options,{publish:false,peer:true});
      }
    });
  }
  function duelPeerTargets(peers){
    const targets=new Map([...world.mobs,...peers].map(p=>[p.id,p]));
    targets.set(ONLINE_GAME.data.character.id,world.hero);return targets;
  }
  function drawDuelPeerEffects(peers,layer){
    if(!peers.some(p=>p.duelShots))return;
    const targets=duelPeerTargets(peers);
    for(const peer of peers)peer.duelShots?.drawEffects(ctx,peer,peer.attackTimeline?.serverTime(performance.now()),targets,{
      layer,drawClassSkillArt,targetPoint:combatChest,actorHeight:combatVisualHeight,
      weaponStyle:actor=>MareClassWeaponVfx.style(itemDefs[actor.equipment?.weapon?.def])
    });
  }
  function drawDuelPeerProjectiles(peers){
    if(!isDuelCombat())return;
    const targets=duelPeerTargets(peers);
    for(const peer of peers)peer.duelShots?.draw(ctx,peer,peer.attackTimeline?.serverTime(performance.now()),targets,{
      targetPoint:combatChest,
      origin:(actor,event)=>{
        const target=targets.get(event.id),dx=(target?.x??event.x)-event.x,dy=(target?.y??event.y)-event.y;
        const direction=peer.sampledAttack?.direction||(Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front'));
        const muzzle=lobby96.projectileOrigin(actor,{...actor,x:event.x,y:event.y},{direction},1);
        return muzzle||{x:event.x+(dx<0?-1:dx>0?1:actor.facing||1)*13,y:event.y-27};
      },
      weaponStyle:actor=>MareClassWeaponVfx.style(itemDefs[actor.equipment?.weapon?.def])
    });
  }
  function drawSharedFruitEffects(peers,layer){
    if(!peers.some(p=>p.sampledFruit||p.bariVisual))return;
    const self={...world.hero,id:ONLINE_GAME?.data?.character?.id,hp:game.hp,alive:game.hp>0};
    const targets=[...new Map([...world.mobs,...peers.map(p=>({...p,alive:p.hp>0})),self].map(p=>[p.id,p])).values()];
    for(const peer of peers){
      const visual=peer.sampledFruit;
      if(visual&&peer.hp>0){
        if(visual.advanced)MareRankA.draw(ctx,visual.advanced,visual.now,targets,layer,peer);
        globalThis.MarePeerFruitArt?.draw(ctx,visual,peer,targets,layer);
      }
      else if(layer==='front'&&peer.bariVisual)MareRankA.draw(ctx,peer.bariVisual,world.time,targets,layer,peer,combatLine);
    }
  }
  function drawEntityLayer(peers){
    const id=activeMap().id,modular=globalThis.MareEastBlueLiving?.get(id)||(id==='dressrosa-colosseum'?globalThis.MareDuelArena:id==='good-valley'?globalThis.MareGoodValley:id==='quest-dungeons'?globalThis.MareBossArenaLiving:id==='lobby'?globalThis.MareLobbyHarbor:/^enies-lobby(?:-0[1-5])?$/.test(id)?globalThis.MareEniesLiving:globalThis.MareSkypieaLiving&&MareSkypiea.has(id)?MareSkypieaLiving:id==='baratie'?globalThis.MareBaratieLiving:id==='syrup'?globalThis.MareSyrupModular:globalThis.MareMarinefordLiving?.has(id)?MareMarinefordLiving:id==='arlong'&&globalThis.MareArlongPark?.state()==='ready'?MareArlongPark:/^alubarna-0[1-5]$/.test(id)&&globalThis.MareAlubarnaLiving?.state()==='ready'?MareAlubarnaLiving:id==='arena-espadachins'?globalThis.MareSevenBlades:id==='impel-down'&&globalThis.MareImpelLiving?.state()==='ready'?MareImpelLiving:globalThis.MareSabaodyLiving?.has(id)&&MareSabaodyLiving.state()==='ready'?MareSabaodyLiving:null);
    if(id==='rare')void globalThis.MareWorldWildlife?.prepare(activeMap());
    const actors=[world.hero,...peers,...world.mobs.filter(m=>scene==='hunt'&&m.alive),...(scene==='lobby'?npcs:[])].map(a=>({...a,visualHeight:a.visualHeight||(a===world.hero?combatVisualHeight(a):combatActorHeight(a)),visualWidth:a.visualWidth||Math.max(48,a===world.hero?combatVisualHeight(a):combatActorHeight(a))}));
    const toDraw=MareWorld.sortDepth([
      {kind:'hero',y:world.hero.y,obj:world.hero},
      ...peers.map(p=>({kind:'online-peer',y:p.y,obj:p})),
      ...(globalThis.MareWorldWildlife?.actors(activeMap(),world.time,ambientReduced()||document.hidden,{hero:world.hero,camera,width:W,height:H,density:livingWorld.conditions()?.density??1})||[]).map(p=>({kind:'wildlife',y:p.base,obj:p})),
      ...livingWorld.actors().map(p=>({kind:'ambient-actor',y:p.base,obj:p})),
      ...(hoyaActive()?[{kind:'hoya',y:session.genie.y,obj:session.genie}]:[]),
      ...(dungeonRun&&!MareMapExports.get(activeMap().id)?MareQuestDungeonWorld.props.map(p=>({kind:'quest-prop',y:p.foot.y+p.foot.h,obj:p})):[]),
      ...(modular?modular.props():MareWorldDepth.regions(activeMap().id)).map(p=>({kind:modular?'modular-prop':'scenery',y:p.base,obj:p})),
      ...world.mobs.filter(m=>scene==='hunt'&&(m.alive||m.source==='weekly-boss'&&m.defeatedAt&&globalThis.KaizokuAkainuArt?.now()<m.defeatedAt+1200)).map(m=>({kind:'mob',y:m.y,obj:m})),
      ...(scene==='lobby'?npcs.map(n=>({kind:'npc',y:n.y,obj:n})):[]),
      ...((scene==='lobby'&&factionShowcase&&globalThis.MareFactionSprites)?Object.keys(MareFactionSprites.assets).filter(id=>!MareFactionSprites.assets[id].meta.class_id).map((id,index)=>({kind:'faction',y:800,obj:{id,x:1240+index*80,y:800}})):[])
    ]);
    for(const item of toDraw){
      if(item.kind==='hero'){drawHeroLayer();if(ONLINE_GAME?.data?.online.battle?.weeklyBossInstanceId)globalThis.MareWeeklyAdmiralArt?.frozen(ctx,world.hero,combatVisualHeight(world.hero),ONLINE_GAME.data.online.battle.weeklyFrozenUntil);}
      else if(item.kind==='online-peer')drawSharedLobbyPlayer(item.obj);
      else if(item.kind==='ambient-actor')livingWorld.drawActor(ctx,item.obj,camera,W,H);
      else if(item.kind==='wildlife')MareWorldWildlife.drawActor(ctx,item.obj,camera,W,H);
      else if(item.kind==='quest-prop')MareQuestDungeonWorld.prop(ctx,item.obj,actors);
      else if(item.kind==='modular-prop')modular.prop(ctx,item.obj,world.time,ambientReduced()||((modular===globalThis.MareSabaodyLiving||modular===globalThis.MareSkypieaLiving)&&document.hidden));
      else if(item.kind==='scenery')MareWorldDepth.draw(ctx,item.obj,actors);
      else if(item.kind==='hoya')drawHoyaGenie(item.obj);
      else if(item.kind==='npc')drawNPC(item.obj);
      else if(item.kind==='faction')drawFactionShowcase(item.obj);
      else{drawMonster(item.obj);}
    }
  }
  function drawHeroLayer(){if(session?.respawn>0&&!classCombatController()){ctx.globalAlpha=.5+Math.sin(world.time*8)*.25;}syncZoanTransition();ctx.save();ctx.globalAlpha*=MareZoanTransition.bodyAlpha(session.zoanTransition,world.time);drawTalentedHero(world.hero.x,world.hero.y);ctx.restore();MareZoanTransition.draw(ctx,session.zoanTransition,world.hero.x,world.hero.y,world.time);if(hoyaActive())MareHoya.drawEffect(ctx,'summoner',world.hero.x,world.hero.y-38,(world.time-session.genie.started)*1000,{width:128,height:128});ctx.globalAlpha=1;}
  function drawPaperDollDiagnostics(){
    let panel=$('paperDollDebugReadout');if(!DEV_ACTIVE||!paperDollDebug||!game){if(panel)panel.hidden=true;return;}
    if(!panel){panel=document.createElement('pre');panel.id='paperDollDebugReadout';panel.className='doll-debug-readout';panel.setAttribute('aria-label','Diagnóstico do personagem atual');document.body.append(panel);}
    panel.hidden=false;panel.textContent=JSON.stringify(lobby96.snapshot(),null,2);
  }
  function mapImageState(){
    const id=mapKey();let image=null;
    if(id===MareChroniclesWorld.MAP_ID){
      const guardian=ONLINE_GAME?.data?.online.chronicles?.encounter?.guardianId||ONLINE_GAME?.data?.online.battle?.mobs?.find(m=>m.source==='chronicles')?.guardianId;
      if(MareChroniclesWorld.state()==='idle')void MareChroniclesWorld.prepare().catch(()=>{});
      if(guardian&&MareChroniclesArt.state(guardian)==='idle')void MareChroniclesArt.prepare(guardian).catch(()=>{});
      const states=[MareChroniclesWorld.state(),guardian?MareChroniclesArt.state(guardian):'loading'];
      return states.includes('failed')?'failed':states.every(state=>state==='ready')?'ready':'loading';
    }
    if(id==='dressrosa-colosseum'){void globalThis.MareDuelArena?.prepare().catch(()=>{});return globalThis.MareDuelArena?.state()||'failed';}
    if(globalThis.MareEastBlueLiving?.has(id)){const renderer=MareEastBlueLiving.get(id);void renderer.prepare().catch(()=>{});return renderer.state();}
    if(id==='quest-dungeons'&&globalThis.MareBossArenaLiving){void MareBossArenaLiving.prepare().catch(()=>{});return MareBossArenaLiving.state();}
    if(id==='good-valley'&&globalThis.MareGoodValley){void MareGoodValley.prepare().catch(()=>{});return MareGoodValley.state();}
    if(id==='lobby'&&globalThis.MareLobbyHarbor){void MareLobbyHarbor.prepare().catch(()=>{});return MareLobbyHarbor.state();}
    if(/^enies-lobby(?:-0[1-5])?$/.test(id)&&globalThis.MareEniesLiving){void MareEniesLiving.prepare().catch(()=>{});return MareEniesLiving.state();}
    if(globalThis.MareSkypieaLiving&&MareSkypiea.has(id)){void MareSkypieaLiving.prepare().catch(()=>{});return MareSkypieaLiving.state();}
    if(id==='baratie'&&globalThis.MareBaratieLiving){void MareBaratieLiving.prepare().catch(()=>{});return MareBaratieLiving.state();}
    if(id==='syrup'&&globalThis.MareSyrupModular){void MareSyrupModular.prepare().catch(()=>{});return MareSyrupModular.state();}
    if(globalThis.MareMarinefordLiving?.has(id)){void MareMarinefordLiving.prepare().catch(()=>{});return MareMarinefordLiving.state();}
    if(id==='arlong'&&globalThis.MareArlongPark){
      // Keep the established scene available until every modular layer is ready.
      void MareArlongPark.prepare().catch(()=>{});
      if(MareArlongPark.state()==='ready')return 'ready';
    }
    if(globalThis.MareSabaodyLiving?.has(id)){
      void MareSabaodyLiving.prepare().catch(()=>{});
      if(MareSabaodyLiving.state()==='ready')return 'ready';
    }
    if(id==='loguetown'&&globalThis.MareLoguetownLiving){MareLoguetownLiving.prepare();return MareLoguetownLiving.state();}
    if(globalThis.MareThrillerLiving?.has(id)){MareThrillerLiving.prepare();return MareThrillerLiving.state();}
    if(id==='alabasta'&&globalThis.MareAlabastaLiving){void MareAlabastaLiving.prepare().catch(()=>{});return MareAlabastaLiving.state();}
    if(/^alubarna-0[1-5]$/.test(id)&&globalThis.MareAlubarnaLiving){
      void MareAlubarnaLiving.prepare().catch(()=>{});
      return MareAlubarnaLiving.state();
    }
    if(id==='arena-espadachins'&&globalThis.MareSevenBlades){void MareSevenBlades.prepare().catch(()=>{});return MareSevenBlades.state();}
    if(id==='impel-down'&&globalThis.MareImpelLiving){
      // The prison is entered outside region travel, including online reloads.
      // Keep its old scene usable until every independent layer is available.
      void MareImpelLiving.prepare().catch(()=>{});
      const state=MareImpelLiving.state();
      if(state==='ready')return 'ready';
      image=MareImpel.image;
      if(image?.complete&&image.naturalWidth)return 'ready';
      return state==='failed'&&image?.complete?'failed':'loading';
    }
    if(MareMapExports.get(id)){
      image=MareMapExports.prepare(id);
      const depth=MareWorldDepth.state(id),ground=id==='marineford'||id.startsWith('marineford-')?MareMarineford.state():id==='quest-dungeons'?MareBossArena.state():id.startsWith('alubarna-')?MareAlubarnaCity.state():id==='alabasta'?MareAlabastaDesert.state():id==='orange'?MareOrangeTown.state():id==='conchas'?MareConchasMarine.state():id==='dawn'?MareDawnVillage.state():id==='rare'?MareRareAnimals.state():id==='syrup'?MareSyrup.state():id==='baratie'?MareBaratie.state():id==='arlong'?MareArlong.state():id==='loguetown'?MareLoguetown.state():'ready';
      if(depth==='failed'||ground==='failed'||image.complete&&!image.naturalWidth)return 'failed';
      return image.complete&&depth==='ready'&&ground==='ready'?'ready':'loading';
    }
    if(id==='quest-dungeons'){MareQuestDungeonWorld.prepare();return MareQuestDungeonWorld.state();}
    if(id==='lobby')image=MareLobby.image;
    else if(id==='dawn'){const s=MareDawnRenderer.stats();return s.ready?'ready':s.missing.length?'failed':'loading';}
    else if(MareSkypiea.has(id))image=MareSkypiea.prepare();
    else if(id==='alabasta')image=MareAlabasta.prepare();
    else if(MareAlubarna.worlds[id])image=MareAlubarna.prepare();
    else if(MareNewIslands[id])image=MareNewIslands.prepare(id);
    else if(MarePixelWorldMaps[id])image=MarePixelWorldMaps.prepare(id);
    else if(id==='impel-down')image=MareImpel.image;
    else if(id==='embers'){MareEmberRenderer.prepare();return MareEmberRenderer.state();}
    else return 'ready';
    return image?.complete?(image.naturalWidth?'ready':'failed'):'loading';
  }
  let navigationStepAt=-1;
  function mapArtState(){
    const imageState=mapImageState(),nav=navigator();
    if(!nav.ready&&navigationStepAt!==lastTime){navigationStepAt=lastTime;const until=performance.now()+2;do{nav.buildCells(24);}while(!nav.ready&&performance.now()<until);}
    return imageState==='failed'?'failed':imageState==='ready'&&nav.ready?'ready':'loading';
  }
  const recoveryNotice=$('worldRecovery');
  const recoveryTitle=recoveryNotice.querySelector('strong'), recoveryTimer=recoveryNotice.querySelector('[role=timer]');
  function updateRecoveryNotice(mapReady){
    const seconds=mapReady && (scene==='hunt'||isOnlinePvpCombat()) ? Math.ceil(session?.respawn||0) : 0;
    if(seconds<=0){
      if(!recoveryNotice.hidden)recoveryNotice.hidden=true;
      return;
    }
    const mode=isOnlinePvpCombat()||classCombatController()?'respawn':'return';
    if(recoveryNotice.hidden || recoveryNotice.dataset.mode!==mode){
      recoveryNotice.dataset.mode=mode;
      recoveryTitle.textContent=mode==='respawn'?'Renascendo em':'Retornando ao porto';
      recoveryNotice.hidden=false;
    }
    const label=seconds+' s';
    if(recoveryTimer.textContent!==label)recoveryTimer.textContent=label;
  }
  // Yield time to the inventory after each covered map paint. Simulation,
  // camera, networking and HUD keep running on every animation frame.
  function presentGameWorld(){
    const covered=game&&currentPanel==='inventory'&&(scene==='lobby'||scene==='hunt')&&
      !isOnlinePvpCombat()&&!$('panelOverlay').classList.contains('hidden');
    if(!covered){inventoryPaintAfter=0;inventoryYieldFrame=false;presentWorld();return;}
    // On slow devices a single draw can outlast the budget. Give input and
    // inventory a turn between draws, unless returning from a suspended tab.
    const late=performance.now()-inventoryPaintAfter;
    const skip=late<0||(inventoryYieldFrame&&late<250);
    presentWorld(skip);
    inventoryYieldFrame=!skip;
    if(!skip)inventoryPaintAfter=performance.now()+1000/15;
  }
  function presentWorld(skipMap=false){
    const state=game?mapArtState():'ready',loading=$('worldLoading');
    updateRecoveryNotice(state==='ready');
    if(loading&&loading.dataset.state!==state){
      skipMap=false;
      loading.dataset.state=state;
      loading.classList.toggle('hidden',state==='ready');
      loading.querySelector('span').textContent=state==='failed'?'Não foi possível carregar este mapa. Recarregue para tentar novamente.':'Preparando o mapa…';
    }
    if(state!=='ready'){ctx.fillStyle='#151217';ctx.fillRect(0,0,W,H);return;}
    if(skipMap)return;
    drawWorld();drawPaperDollDiagnostics();if(game)livingWorld.presented();
  }
  function drawSkillRemakeLighting(peers,fruitState,fruitTime,lowerVisual,presentationNow){
    const light=globalThis.MareSkillRemakeScene;if(!light)return;
    const view={x:camera.x,y:camera.y,width:W,height:H},self={...world.hero,id:'self',hp:game.hp},targets=[...world.mobs,...peers,self];
    light.begin({frameId:presentationNow,viewport:view,quality:reducedFX?'economico':(canvas.clientWidth||W)<720?'mobile':'desktop'});
    light.advanced(fruitState,fruitTime,self,targets,'self');
    if(lowerVisual)light.peer(lowerVisual,self,targets,'self:lower');
    else if(game.hp>0)light.local(world,session,Date.now(),'self:local');
    light.combat(session.combatHits||[],session.combatProjectiles||[],world.time,'self');
    light.haki(presentHaki(),self,world.time,'self:haki');
    for(const peer of peers){
      if(peer.sampledFruit)light.peer(peer.sampledFruit,peer,targets,'peer:'+peer.id);
      light.haki(globalThis.MareHakiArt?.presentation(peer.haki,peer.hakiVisualAge),peer,world.time,'peer:'+peer.id+':haki');
    }
    if(isDuelCombat()){
      const lookup=duelPeerTargets(peers);
      for(const peer of peers)peer.duelShots?.collectLights?.(peer,peer.attackTimeline?.serverTime(presentationNow),lookup,{targetPoint:combatChest,actorHeight:combatVisualHeight});
    }
    for(const actor of livingMobs()){
      if(actor.source==='chronicles')globalThis.MareChroniclesArt?.collectLights?.(actor,undefined,'chronicles:'+actor.id);
      else if(actor.type?.startsWith('daily-'))globalThis.MareSwordEventArt?.collectLights?.(actor,undefined,'daily:'+actor.id);
      else globalThis.MareWeeklyAdmiralArt?.collectLights?.(actor,undefined,'weekly:'+actor.id);
    }
    light.draw(ctx,targets,view);
  }
  function drawWorld(){if(!game){ctx.fillStyle='#123740';ctx.fillRect(0,0,W,H);return;}const peers=sharedLobbyPlayers(),presentationNow=(globalThis.performance?.now()??Date.now()),fruitVisual=ONLINE_GAME&&session.onlineAdvancedFruit?.sample(presentationNow),lowerVisual=session.onlineFruitShots?.sample(presentationNow),fruitState=fruitVisual?.advanced||session.rankA,fruitTime=fruitVisual?.now??world.time;camera.begin(ctx,activeMap());MareMapPlayerHud.beginFrame(ctx);drawBackground();globalThis.MareWorldSurface?.draw(ctx,activeMap(),camera,W,H);livingWorld.ground(ctx,activeMap(),camera,W,H);if(globalThis.MareSkillRemakeScene)drawSkillRemakeLighting(peers,fruitState,fruitTime,lowerVisual,presentationNow);drawMapTravelMarkers('back');if(scene==='lobby')drawTownActors();if(fruitState)MareRankA.draw(ctx,fruitState,fruitTime,world.mobs,'back',world.hero);drawCombatVfx('back');if(scene==='hunt'||isOnlinePvpCombat()){const nav=navigator();MareHakiArt.drawKing(ctx,presentHaki(),nav,combatLine,reducedFX);for(const peer of peers)if(peer.haki?.kingFX>0)MareHakiArt.drawKing(ctx,MareHakiArt.presentation(peer.haki,peer.hakiVisualAge),nav,combatLine,reducedFX);}drawSharedFruitEffects(peers,'back');drawDuelPeerEffects(peers,'back');drawEntityLayer(peers);if(scene==='hunt'&&ONLINE_GAME?.data?.online.battle?.weeklyBossInstanceId)for(const m of livingMobs())globalThis.MareWeeklyAdmiralArt?.vfx(ctx,m,'front',undefined,reducedFX);
    if(fruitState)MareRankA.draw(ctx,fruitState,fruitTime,world.mobs,'front',world.hero,combatLine);
    drawSharedFruitEffects(peers,'front');drawDuelPeerEffects(peers,'front');
    if(ONLINE_GAME?.data?.online.battle?.chroniclesInstanceId)for(const m of livingMobs())MareChroniclesArt.vfx(ctx,m,'front',reducedFX);
    drawRankB();
    drawExpansion();
    drawJiki();
    if(session.onlineFruitShots){
      if(lowerVisual)globalThis.MarePeerFruitArt?.draw(ctx,lowerVisual,world.hero,world.mobs,'front');
    }else{
      for(const shot of session.doruProjectiles||[])MareDoru.draw(ctx,shot);
      for(const shot of session.rankCProjectiles||[])MareRankC.draw(ctx,'axe',shot.x,shot.y-32,shot.elapsed*1000,{width:56});
    }
    for(const mob of world.mobs)if(MareRankC.marked(mob))MareRankC.draw(ctx,'mark',mob.x,mob.y-32,Date.now()-mob.matoMarkedAt,{width:72,charges:mob.matoCharges});
    drawForegroundLayer([world.hero,...peers,...world.mobs.filter(m=>scene==='hunt'&&m.alive),...(scene==='lobby'?npcs:[])]);
    for(const food of world.food){if(world.time<(food.readyAt||0))continue;if(drawFruitFrame(ctx,food.x,food.y,'akuma_kuku_kuku',MareAkuma.byId('akuma_kuku_kuku').skill_frames-1))continue;ctx.save();ctx.imageSmoothingEnabled=false;ctx.fillStyle='#9c552c';ctx.fillRect(Math.round(food.x-8),Math.round(food.y-9),16,11);ctx.fillStyle='#ffd579';ctx.fillRect(Math.round(food.x-6),Math.round(food.y-11),12,5);ctx.restore();}
    if(activeMap().id==='embers')MareEmberRenderer.environment(ctx,camera,W,H,world.time,reducedFX,false);
    drawDuelPeerProjectiles(peers);
    if(globalThis.MareEastBlueLiving?.has(activeMap().id))MareEastBlueLiving.get(activeMap().id).foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='quest-dungeons'&&globalThis.MareBossArenaLiving)MareBossArenaLiving.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(MareSkypiea.has(activeMap().id))(globalThis.MareSkypieaLiving||MareSkypiea).foreground(ctx,camera,W,H,world.time,ambientReduced()||document.hidden);
    if(activeMap().id==='dressrosa-colosseum')globalThis.MareDuelArena?.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='good-valley'&&globalThis.MareGoodValley)MareGoodValley.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='lobby'&&globalThis.MareLobbyHarbor)MareLobbyHarbor.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(/^enies-lobby(?:-0[1-5])?$/.test(activeMap().id)&&globalThis.MareEniesLiving)MareEniesLiving.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='baratie'&&globalThis.MareBaratieLiving)MareBaratieLiving.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='syrup'&&globalThis.MareSyrupModular)MareSyrupModular.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(globalThis.MareMarinefordLiving?.has(activeMap().id))MareMarinefordLiving.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='arlong'&&globalThis.MareArlongPark?.state()==='ready')MareArlongPark.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='loguetown'&&globalThis.MareLoguetownLiving)MareLoguetownLiving.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(globalThis.MareThrillerLiving?.has(activeMap().id))MareThrillerLiving.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='alabasta'&&globalThis.MareAlabastaLiving)MareAlabastaLiving.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(/^alubarna-0[1-5]$/.test(activeMap().id)&&globalThis.MareAlubarnaLiving?.state()==='ready')MareAlubarnaLiving.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='arena-espadachins'&&globalThis.MareSevenBlades)MareSevenBlades.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(activeMap().id==='impel-down'&&globalThis.MareImpelLiving?.state()==='ready')MareImpelLiving.foreground(ctx,camera,W,H,world.time,ambientReduced());
    if(globalThis.MareSabaodyLiving?.has(activeMap().id)&&MareSabaodyLiving.state()==='ready')MareSabaodyLiving.foreground(ctx,camera,W,H,world.time,ambientReduced()||document.hidden);
    globalThis.MareWorldWildlife?.foreground(ctx,activeMap(),camera,W,H,world.time,ambientReduced()||document.hidden);
    ambientWeather.draw(ctx,camera,W,H);
    livingWorld.lighting(ctx,activeMap(),camera,W,H);
    livingWorld.foreground(ctx,activeMap(),camera,W,H);
    drawHuntWarnings();drawTalentFields();drawDungeonChestLabel();
    for(let p of world.projectiles){let x=p.x+(p.tx-p.x)*p.progress,y=p.y+(p.ty-p.y)*p.progress;ctx.fillStyle=p.color;ctx.fillRect(x-3,y-3,11,6);ctx.fillStyle='#fff7db';ctx.fillRect(x+1,y-2,4,3);}
    // Neko skill impacts use the approved claws at each actual damage event.
    for(let f of world.fx){if(['akuma_tori_albatroz','akuma_uma_uma'].includes(f.zoanVfx))continue;ctx.globalAlpha=f.fruit||f.zoanVfx||f.supaVfx?1:clamp(f.life/f.max,0,1);if(f.wolfImpact){MareWolf.drawEffect(ctx,'bleed',f.x,f.y,(world.time-f.started)*1000);}else if(f.supaVfx){MareSupaArt.draw(ctx,null,f.supaVfx,f.x,f.y,Date.now()-f.startedAt,{scale:MareAkuma.supaRules.radius*2/MareSupaArt.animations.slash.frames[0].w});}else if(f.zoanVfx){MareZoanArt.drawVfx(ctx,f.zoanVfx,f.followHero?world.hero.x:f.x,f.followHero?world.hero.y:f.y,{time:f.max-f.life,scale:74/48,loop:!!f.loop});}else if(f.fruit){drawFruitBurst(ctx,f.x,f.y,f.fruit,f.max-f.life);}else if(f.slash){ctx.strokeStyle=f.color;ctx.lineWidth=5;ctx.beginPath();ctx.arc(f.x,f.y-17,29,-2.35,.2);ctx.stroke();}else if(f.ring){ctx.strokeStyle=f.color;ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(f.x,f.y-4,(1-f.life/f.max)*61+6,(1-f.life/f.max)*26+5,0,0,Math.PI*2);ctx.stroke();}else {ctx.textAlign='center';ctx.font='bold '+f.size+'px Trebuchet MS';ctx.lineWidth=3;ctx.strokeStyle='#0b2323';ctx.strokeText(f.text,f.x,f.y);ctx.fillStyle=f.color;ctx.fillText(f.text,f.x,f.y);}}ctx.globalAlpha=1;
    drawCombatVfx();
    if(peers.some(p=>p.impacts?.some(e=>e.type==='projectile'))){
      const self={...world.hero,id:ONLINE_GAME.data.character.id,classId:game.classId};
      const actors=new Map([...world.mobs,...peers,self].map(a=>[a.id,a]));
      for(const p of peers){
        const at=p.attackTimeline?.serverTime(lastTime||performance.now());
        if(at!=null)for(const shot of MareOnlineGameUI.recordedProjectiles(p.impacts,actors,at,{sourceId:p.id}))
          MareCombatVfx.drawProjectile(ctx,shot);
      }
    }
    drawMapTravelMarkers('front');
    MareMapPlayerHud.flush(ctx);
    ctx.restore();

  }
  function drawVfxPanels(){
    if(!game||document.hidden)return;
    renderPortrait();
    if(currentPanel==='inventory'){const canvas=$('inventorySprite');if(canvas)drawInventoryAvatar(canvas);}
    if(currentPanel==='character'&&characterTab==='status')drawCharacterStatusPreview();
    if(currentPanel==='character'&&characterTab==='appearance'){
      const appearance=$('profileAppearanceCanvas');if(appearance){const c=appearance.getContext('2d');c.clearRect(0,0,appearance.width,appearance.height);const ok=lobby96.preview(c,game,{action:'idle',direction:profileDirection,time:0,appearance:appearanceDraft||MareCharacterAppearance.read(game),consumer:'appearance-editor'});$('profileAppearanceState').textContent=ok?'Prévia atualizada':lobby96.snapshot().previewMessage||lobby96.snapshot().message||'Carregando personagem…';}

    }

    if(currentPanel==='character'&&characterTab==='akuma')for(const canvas of document.querySelectorAll('canvas[data-akuma-aura]')){const fruit=MareAkuma.byId(canvas.dataset.akumaAura),c=canvas.getContext('2d');c.clearRect(0,0,48,48);c.imageSmoothingEnabled=false;vfx_aura.draw(c,24,48,world.time,1,fruit);}
  }
  function frame(t){
    if(document.hidden){if(game)livingWorld.update(activeMap(),0,{seconds:world.time,hidden:true,reduced:ambientReduced(),hero:world.hero});requestAnimationFrame(frame);return;}
    // Skip floating-point leftovers that are too small to move the actor.
    onlineUI?.frame(t);if(ONLINE_GAME&&!ONLINE_GAME.data){requestAnimationFrame(frame);return;}if(!lastTime)lastTime=t;const dt=Math.min(.25,Math.max(0,(t-lastTime)/1000));lastTime=t;if(game){primePlayerWorldVisual();updateAppearanceWarm(t);}if(game&&saveWriter.owner&&mapArtState()==='ready'){for(let remaining=dt;remaining>1e-9;remaining-=.05)tick(Math.min(.05,remaining));renderUIClock+=dt;saveClock+=dt;if(renderUIClock>.27){renderUIClock=0;if(currentPanel==='inventory')refreshCoveredHUD();else updateUI();if(characterTab==='appearance'&&currentPanel==='character'&&($('profileAppearanceBlocked')?.textContent.trim()||'')!==appearanceAccess())renderPanel();}if(saveClock>(game.has_haki_unlocked?1:7)){saveClock=0;saveGame();}if(viewportMapId!==mapKey())resizeViewport();camera.update(nameplateCameraFocus(),activeMap(),dt,false,world.hero);}if(game)livingWorld.update(activeMap(),dt,{seconds:world.time,frameMs:dt*1000,reduced:ambientReduced(),hidden:document.hidden,width:W,height:H,camera,hero:world.hero,npcs:scene==='lobby'?npcs:[],actorCount:world.mobs.length+sharedLobbyPlayers().length,combat:!!world.target||isGodValleyCombat()});else livingWorld.update(null,dt,{paused:true});ambientWeather.update(game?mapKey():'',dt,{reduced:ambientReduced(),hidden:document.hidden,width:W,height:H,frameMs:dt*1000,environment:livingWorld.conditions()});presentGameWorld();drawVfxPanels();drawCreationAppearance(t/1000);requestAnimationFrame(frame);}


const targetHud=document.createElement('div');
targetHud.className='target-hud hidden';
targetHud.id='targetHud';
targetHud.innerHTML=`
  <div class="target-hud-top">
    <strong class="target-hud-name" id="targetHudName">Sem alvo</strong>
    <span id="targetHudLevel">—</span>
  </div>
  <div id="targetHudBar" class="target-hud-bar" role="meter" aria-label="Vida do alvo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="targetHudFill"></i></div>
  <div class="target-hud-meta">
    <span class="target-hud-status"><b id="targetHudBoss" hidden>Chefe</b><span id="targetHudState">No porto</span></span>
    <span id="targetHudHPText">—</span>
  </div>
  <span id="targetHudHint">Aguardando combate</span>`;
$('gameFrame').appendChild(targetHud);

  // Janelas flutuantes: nada é fixado nas laterais do mapa.
  const floating={status:document.querySelector('.left-panel'),expedition:document.querySelector('.right-panel'),chat:null};
  const journal=document.querySelector('.journal-block');
  const chatWindow=document.createElement('section');chatWindow.className='floating-chat';chatWindow.id='floatingChat';
  chatWindow.setAttribute('aria-label','Chat');
  chatWindow.innerHTML='<div class="floating-title"><span aria-hidden="true"></span><button type="button" data-close-window="chat" aria-label="Fechar chat">×</button></div>';
  journal.parentNode.removeChild(journal);chatWindow.appendChild(journal);
  document.querySelector('.dashboard').appendChild(chatWindow);floating.chat=chatWindow;
  if(!ONLINE_GAME){
    const logNode=$('gameLog'),latest=document.createElement('button');
    latest.type='button';latest.className='port-chat-latest';latest.textContent='Voltar às recentes';latest.hidden=true;
    logNode.before(latest);
    logNode.addEventListener('scroll',()=>{latest.hidden=logNode.scrollHeight-logNode.clientHeight-logNode.scrollTop<=32;},{passive:true});
    latest.addEventListener('click',()=>{logNode.scrollTop=logNode.scrollHeight;});
  }
  floating.status.id='floatingStatus';floating.expedition.id='floatingExpedition';
  const journey=document.createElement('section');journey.id='journeyHud';journey.className='journey-hud';
  journey.innerHTML='<button class="journey-heading" id="journeyToggle" aria-expanded="false">⌖ <span>Expedição</span><span class="journey-chevron">O</span></button>';
  document.querySelector('.dashboard').appendChild(journey);
  // The hunt meter follows the skill bar, without moving the controls.
  const tracker=document.createElement('section');
  tracker.id='huntXpTracker';tracker.className='hunt-xp-tracker';tracker.hidden=true;
  tracker.setAttribute('role','status');tracker.setAttribute('aria-live','off');
  tracker.innerHTML='<div class="hunt-xp-top"><span>✦ XP POR HORA</span><strong id="huntXpRate">Calculando…</strong></div><div class="hunt-xp-metrics"><span>Tempo <b id="huntXpTime">00:00</b></span><span id="huntXpEarned">0 XP</span></div><div class="hunt-xp-track" role="presentation"><i id="huntXpProgress"></i></div><span class="hunt-xp-level" title="Progresso para o próximo nível" id="huntXpLevel">Próximo nível</span>';
  const skillBar=$('hudActionBlock');
  skillBar.appendChild(tracker);
  // Measure only on HUD/viewport resize. No pointer handling or game-loop reads.
  let shift=0;
  function dockHuntMeter(){
    if(tracker.hidden){if(shift){shift=0;skillBar.style.removeProperty('--hunt-skill-offset');}return;}
    const bar=skillBar.getBoundingClientRect(),meter=tracker.getBoundingClientRect(),scale=Number(getComputedStyle(skillBar).zoom)||1;
    const left=bar.left+shift*scale,right=bar.right+shift*scale;
    const gap=7*scale,edge=8,exp=journey.getBoundingClientRect();
    const limit=exp.width&&exp.left>=right&&exp.top<bar.bottom&&exp.bottom>bar.bottom-meter.height
      ?Math.min(innerWidth-edge,exp.left-gap):innerWidth-edge;
    const sideWidth=parseFloat(getComputedStyle(tracker).getPropertyValue('--hunt-meter-width'))*scale||meter.width;
    const needed=Math.max(0,Math.ceil((right+gap+sideWidth-limit)/scale));
    const above=needed>0&&left-needed*scale<edge;
    const next=above?0:needed;
    if(next!==shift){shift=next;skillBar.style.setProperty('--hunt-skill-offset',-next+'px');}
    tracker.toggleAttribute('data-above',above);
  }
  const huntDockResize=new ResizeObserver(dockHuntMeter);
  for(const surface of [skillBar,tracker,journey])huntDockResize.observe(surface);
  window.addEventListener('resize',dockHuntMeter,{passive:true});
  let wheelDelta=0;
  canvas.addEventListener('wheel',event=>{
    // Never let Ctrl/Meta+wheel zoom the browser while playing.
    event.preventDefault();
    if(event.ctrlKey||event.metaKey)return;
    const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
    wheelDelta=Math.max(-135,Math.min(135,wheelDelta+pixels));
    if(Math.abs(wheelDelta)>=55){
      const direction=wheelDelta<0?1:-1;
      wheelDelta-=Math.sign(wheelDelta)*55;
      worldZoom.step(direction);
    }
  },{passive:false});
  // Block native page zoom from Ctrl/Meta + scroll anywhere in the game.
  document.addEventListener('wheel',event=>{
    if(event.ctrlKey||event.metaKey)event.preventDefault();
  },{passive:false,capture:true});
  MareUI.mountHUD();
  const socialAnchor=document.createElement('div');socialAnchor.className='character-menu-anchor';
  socialAnchor.innerHTML='<button type="button" id="socialMenuTrigger" aria-label="Social" aria-expanded="false" aria-haspopup="menu" aria-controls="socialQuickMenu"><img src="assets/ui/nav-menu/social.png" alt="" draggable="false"><span class="party-invite-badge" hidden></span><span class="social-attention" data-social-attention hidden aria-hidden="true"></span><span class="menu-tooltip">SOCIAL</span></button><div id="socialQuickMenu" class="character-quick-menu hidden" role="menu" aria-label="Social"><button type="button" role="menuitem" data-party-open>'+MarePartyUI.icon+'<span><b>Grupo / Party</b></span></button><button type="button" role="menuitem" data-crew-open>'+MareCrewUI.icon+'<span><b>Tripulação</b></span></button>'+MareSocialUI.menu()+MareMarketUI.menu()+'<button type="button" role="menuitem" id="kairosekiShopMenu" data-kairoseki-open hidden><img src="'+kairosekiIcon+'" alt=""><span><b>Loja de Kairoseki</b></span></button></div>';
  $('mainMenu').insertBefore(socialAnchor,$('characterMenuTrigger')?.closest('.character-menu-anchor')||$('mainMenu').firstChild);
  marketUI=MareMarketUI.create({
    root:$('dialogBody'),available:marketAvailable,controlled:()=>!!ONLINE_GAME?.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending,
    selfId:()=>ONLINE_GAME?.data?.character?.id,className:id=>classes[id]?.name,
    itemPresentation:item=>{
      const def=itemDefs[item.catalogId];
      const pearl=def?.kind==='pearl'?MareForge.pearlOf({def:item.catalogId},itemDefs):null;
      return {definition:def,classId:game?.classId,
        icon:MareItemArt.path(Number(item.catalogId),def)||def?.icon_path,
        description:def?.description||(pearl?`Concede +${Math.round(pearl.percent*100)}% de ${MareForge.names[pearl.attribute]} ao ser instalada.`:def?.kind==='pearl-box'?'Contém uma pérola para usar na forja.':def?.kind==='haki-book'?'Livro necessário para despertar a Vontade.':''),
        equipmentSet:window.MareEquipmentSetsUI?.itemModel(item,game?.equipment,itemDefs)};
    },
    onRender:()=>gameTooltip.hide(),
    officialOffer:renderTransferMedalOffer,
    setDetails:item=>window.MareEquipmentSetsUI?.itemHTML(item,game?.equipment,itemDefs)||'',
    icon:(id,item)=>{const def=itemDefs[id];if(!def)return '';const src=MareItemArt.path(Number(id),def)||def.icon_path;return src?'<img src="'+escapeHTML(src)+'" alt="" draggable="false" loading="lazy">':itemIcon(def.slot,item.name);},
    fetch:(view,params)=>ONLINE_GAME.api('/v1/characters/'+encodeURIComponent(ONLINE_GAME.data.character.id)+'/market?'+new URLSearchParams(Object.entries({view,...params}).filter(([,value])=>value!==undefined&&value!==null&&value!==''))),
    command:async payload=>{const result=await ONLINE_GAME.command('market.execute',payload);syncOnlineGame();void socialUI?.refreshBadge();return result;},
    confirm:({title,message,acceptLabel,danger,model},execute)=>showConfirmation(title,message,execute,acceptLabel,danger,()=>model),
    openMail:()=>openPanel('mail'),alert:message=>toast(message,'danger'),
  });
  socialUI=MareSocialUI.create({
    marketBadge:count=>marketUI.setBadge(count),
    body:$('dialogBody'),chat:chatWindow,available:socialAvailable,selfId:()=>ONLINE_GAME?.data?.character?.id,selfName:()=>game?.name,
    canWrite:()=>socialAvailable()&&ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending,
    chatObscured:()=>!$('panelOverlay').classList.contains('hidden')||!!document.querySelector('.confirmation-overlay'),
    className:id=>classes[id]?.name||'Classe desconhecida',faction:id=>MareUI.factionText(id),identity:MareCrewUI.identity,
    profileMode:active=>{
      const heading=$('dialogTitle'),title=active?'Perfil do personagem':'Amigos';
      if(heading.textContent!==title)heading.textContent=title;
    },
    category:itemCategory,item:tooltipItem,profileClassIcon,
    profileEquipment:(equipment,items,classId)=>Object.entries(equipment||{}).flatMap(([key,item])=>{
      const def=itemDefs[item?.def];
      if(!def)return [];
      const publicItem=items?.[key];
      // Public appearance omits some equipment slots, so it cannot establish set progress.
      const detail=publicItem?.def===item.def?tooltipItem(publicItem,{classId,power:publicItem.power,bound:publicItem.bound}):null;
      return [{key,slot:slotNames[key]||key,name:detail?.name||def.name,icon:detail?.icon||MareItemArt.path(item.def,def)||def.icon_path,detail}];
    }),
    draw:drawContactPortrait,
    read:params=>ONLINE_GAME.api('/v1/characters/'+encodeURIComponent(ONLINE_GAME.data.character.id)+'/social?'+new URLSearchParams(Object.entries(params).filter(([,value])=>value!==undefined&&value!==''))),
    command:async(action,payload)=>{const result=await ONLINE_GAME.command(action,payload);syncOnlineGame();return result;},
    mailReceived:ids=>{if(ids.length){log(ids.length===1?'Itens do Correio recebidos.':'Itens de '+ids.length+' entregas recebidos.','good');}},
    openPanel,openChat:()=>{if(currentPanel)closePanel();toggleFloating('chat',true);},alert:message=>toast(message,'danger'),
  });
  document.addEventListener('click',e=>{const b=e.target.closest('[data-social-open],[data-market-open]');if(!b)return;
    $('socialQuickMenu').classList.add('hidden');$('socialMenuTrigger').setAttribute('aria-expanded','false');openPanel(b.hasAttribute('data-market-open')?'market':b.dataset.socialOpen);
  });
  document.addEventListener('click',handleKairosekiStoreClick);
  const compactParty=document.createElement('section');compactParty.id='partyCompact';compactParty.hidden=true;compactParty.setAttribute('aria-label','Membros do grupo');$('app').append(compactParty);
  $('socialMenuTrigger').addEventListener('click',e=>{e.stopPropagation();const open=$('socialQuickMenu').classList.contains('hidden');closeCharacterMenu();closeModesMenu();closeCaptainMenu();$('socialQuickMenu').classList.toggle('hidden',!open);e.currentTarget.setAttribute('aria-expanded',String(open));if(open){MareUI.positionQuickMenu(e.currentTarget);$('socialQuickMenu').querySelector('button').focus({preventScroll:true});}});
  document.addEventListener('click',e=>{if(!socialAnchor.contains(e.target)){$('socialQuickMenu').classList.add('hidden');$('socialMenuTrigger').setAttribute('aria-expanded','false');}if(e.target.closest('[data-party-open],[data-crew-open]')){$('socialQuickMenu').classList.add('hidden');$('socialMenuTrigger').setAttribute('aria-expanded','false');openPanel(e.target.closest('[data-crew-open]')?'crew':'party');}if(e.target.closest('[data-party-collapse]')){partyCollapsed=!partyCollapsed;partyCompactStamp=null;updatePartyUI();}const view=e.target.closest('[data-party-view]');if(view&&currentPanel==='party'&&['members','invites','adventure','management'].includes(view.dataset.partyView)){partyDestination.view=view.dataset.partyView;renderPartyPanel();$('dialogBody').querySelector('[data-party-view="'+partyDestination.view+'"]')?.focus({preventScroll:true});}const choice=e.target.closest('[data-party-kind],[data-party-region],[data-party-destination]');if(choice&&!choice.disabled&&currentPanel==='party'){if(choice.dataset.partyKind)partyDestination.kind=choice.dataset.partyKind;if(choice.dataset.partyRegion){partyDestination.region=choice.dataset.partyRegion;const first=MareArchipelago.islands.find(i=>i.region===partyDestination.region);if(first)partyDestination.huntId=first.id;}if(choice.dataset.partyDestination){partyDestination.kind=choice.dataset.kind;partyDestination[choice.dataset.kind==='hunt'?'huntId':'dungeonId']=choice.dataset.partyDestination;}const scroll=$('dialogBody').querySelector('.party-destination-grid')?.scrollTop||0;renderPartyPanel();const grid=$('dialogBody').querySelector('.party-destination-grid');if(grid)grid.scrollTop=scroll;const focus=$('dialogBody').querySelector('[data-party-destination="'+choice.dataset.partyDestination+'"], [data-party-kind="'+choice.dataset.partyKind+'"], [data-party-region="'+choice.dataset.partyRegion+'"]');focus?.focus({preventScroll:true});}const b=e.target.closest('[data-party-action],[data-party-respond]');if(b&&!b.disabled)void handlePartyAction(b);});
  document.addEventListener('change',e=>{const control=e.target.closest('[data-party-setting]');if(control&&currentPanel==='party')void handlePartySetting(control);});
  $('journeyToggle').addEventListener('click',()=>toggleFloating('expedition'));
  let expeditionReturnFocus=null;

  function syncExpeditionLauncher(){
    const open=floating.expedition.classList.contains('hud-open');
    $('journeyToggle').setAttribute('aria-expanded',String(open));
    $('journeyToggle').classList.toggle('selected',open);
  }

  function toggleFloating(kind,force){let el=floating[kind];if(!el)return;const open=force===undefined?!el.classList.contains('hud-open'):!!force;
    if(kind==='expedition'&&open&&scene==='battlefield')return;
    if(open&&innerWidth<=760)for(const other of Object.keys(floating))if(other!==kind)toggleFloating(other,false);
    const wasOpen=el.classList.contains('hud-open');
    if(kind==='expedition'&&open&&!wasOpen){
      expeditionReturnFocus=document.activeElement?.closest('#modesQuickMenu')?$('modesMenuTrigger'):document.activeElement;
      closeCharacterMenu();closeModesMenu();closeCaptainMenu();
    }
    el.classList.toggle('hud-open',open);
    if(kind==='expedition'&&open&&!wasOpen)el.querySelector('[data-close-window]').focus({preventScroll:true});
    if(kind==='expedition'&&!open&&wasOpen&&el.contains(document.activeElement))expeditionReturnFocus?.focus({preventScroll:true});
    document.querySelectorAll('[data-hud]').forEach(btn=>{if(btn.dataset.hud===kind){btn.classList.toggle('selected',open);btn.setAttribute('aria-expanded',String(open));}});
    syncExpeditionLauncher();
    const chatOpen=floating.chat.classList.contains('hud-open'),chatButton=$('chatCornerToggle');
    if(chatButton){
      chatButton.classList.toggle('is-open',chatOpen);
      chatButton.setAttribute('aria-expanded',String(chatOpen));
      chatButton.setAttribute('aria-label',chatOpen?'Recolher canal (L)':'Abrir canal (L)');
      if(kind==='chat'&&mobileHud.matches&&!open&&wasOpen&&el.contains(document.activeElement))chatButton.focus({preventScroll:true});
    }
    document.body.classList.toggle('chat-open',chatOpen);
    if(open&&!wasOpen)MareUI.restoreWindows();
    if(kind==='chat'&&open&&!wasOpen){if(innerWidth<=640)window.MareCharacterHUD?.close();socialUI?.chatOpened();}
  }

function applySceneHudLayout(){
  if(scene!=='hunt'||!/^alubarna-0[1-5]$/.test(activeMap()?.id))globalThis.MareAlubarnaLiving?.releaseTerrain?.();
  const inHunt=scene==='hunt';
  window.MareCharacterHUD?.close();
  toggleFloating('status', false);
  toggleFloating('expedition', false);
  toggleFloating('chat',MarePlayerHub.getPreferences().chatExpanded??window.innerWidth>=1000);
  document.body.classList.toggle('hunt-hud-layout', inHunt);
  $('journeyHud').classList.toggle('hidden',scene==='battlefield');
  syncExpeditionLauncher();
  queueMicrotask(()=>{if(guideReady)showGuideWhenReady();});
}

  // Hand off to the requested window; closing it must reveal the playfield.
  floating.expedition.addEventListener('click',e=>{if(e.target.closest('[data-panel],#huntRoute'))toggleFloating('expedition',false);},true);
  let guideReady=false;
  const guide=MareKaizokuGuide.mount({
    preferences:MarePlayerHub.getPreferences,
    save:MarePlayerHub.saveInterface,
    helpDescription:(id,description)=>id==='haki'&&!game.has_haki_unlocked
      ?'Alcance o nível '+MareHaki.rules.level+' e consuma um Livro da Vontade. O painel mostra Armamento, Observação e Haki do Rei.'
      :description,
    syncModals:MareUI.syncModals,
    clearKeys:()=>keys.clear(),
    close:entry=>{if(currentPanel&&currentPanel===entry?.panel)closePanel();},
    autoOffer:()=>guideReady&&!!game&&scene==='lobby'&&!currentPanel&&!dungeonRun&&!impelRun&&
      !document.querySelector('.confirmation-overlay')&&!window.MareColiseuUI?.combatLocked?.()&&
      (!ONLINE_GAME||(ONLINE_GAME.controlled&&ONLINE_GAME.data?.online.world?.mapId==='lobby'&&ONLINE_GAME.data?.online.combat?.status!=='active')),
    helpVisible:id=>{
      if(['friends','messages','mail','trade'].includes(id))return socialAvailable();
      if(id==='market')return marketAvailable();
      if(id==='premium')return !!kairosekiStatus();
      if(id==='crew'||id==='professional')return crewAvailable();
      if(id==='party')return partyContext().available;
      if(id==='weekly'||id==='blades')return !$(id==='weekly'?'weeklyBossMenu':'swordEventMenu').hidden;
      if(['valley','kingdom','coliseu','referral'].includes(id))return !!ONLINE_GAME;
      return true;
    },
    steps:()=>{
      const island=MareKaizokuGuide.recommend(MareArchipelago,game.level);
      const canShowHunt=scene==='hunt'&&!impelRun&&!dungeonRun;
      return [
        {id:'map',panel:'map',island,target:island?'[data-island="'+island.id+'"]':'#voyageRegionTabs',title:'Comece por aqui',
          copy:'Use o **Mapa do Arquipélago** para encontrar XP e itens.'+(island?' Para seu nível, procure **'+island.name+'**.':' Confira os níveis de entrada das ilhas.')},
        {id:'travel',panel:'map',island,target:'[data-travel-island]|#voyageRegionTabs',title:'Escolha seu destino',
          copy:island?'Veja o nível de entrada, os inimigos e os drops. Quando estiver pronto, escolha **Viajar para '+island.name+'**.':'Selecione uma ilha para conferir os requisitos de viagem.'},
        {panel:canShowHunt?null:'map',target:canShowHunt?'#autoToggle':'#dialogTitle',title:'Sua caçada',
          copy:'Em uma ilha de caçada, use **AUTO-CAÇADA** para buscar inimigos. Acompanhe sua vida na barra de **HP**.'},
        {panel:'inventory',target:'#inventory-bag [data-item]|#inventory-bag|#dialogTitle',title:'Equipe suas melhorias',
          copy:'Selecione um item na **Mochila** para abrir **Detalhes**. Compare o poder e os atributos com o equipamento atual antes de escolher **Equipar**.'},
        {panel:'myprofile',target:'[data-profile-tab="gear"]|#dialogTitle',title:'Conheça seu personagem',
          copy:'Consulte seus equipamentos em **Meu Perfil**. Em **Personagem**, distribua os pontos de atributos disponíveis e confira a prévia antes de confirmar.'},
        {panel:'forge',target:'.forge2-tabs button|#dialogTitle',title:'Fortaleça seus equipamentos',
          copy:'Na **Forja das Correntes**, escolha o equipamento que quer melhorar. Confira os materiais e o custo antes de confirmar.'},
        {panel:'contracts',target:'.contracts-tabs button|#dialogTitle',title:'Acompanhe seus objetivos',
          copy:'Use o **Quadro de Contratos** para conferir metas, acompanhar o progresso e resgatar recompensas.'},
        {panel:'settings',target:'[data-captain-hud-visible]|#dialogTitle',title:'Organize sua tela',
          copy:'Em **Configurações → Interface e controles**, use **Mostrar HUD**. O **Canal** tem seu próprio controle de abertura.'},
      ];
    },
    navigate:entry=>{
      if(!entry.panel){if(currentPanel)closePanel();return;}
      if(entry.panel==='settings')MarePlayerHub.selectInterfaceSettings();
      if(currentPanel!==entry.panel||entry.panel==='settings')openPanel(entry.panel);
      if(entry.island&&currentPanel==='map'){
        voyageUI={region:entry.island.region,selected:entry.id==='travel'?entry.island.id:null};
        renderPanel();
      }
      if(currentPanel==='inventory'&&inventoryUI.tab!=='visual')showInventorySection('bag');
    },
  });
  const hudApp=$('app');
  const hudOrganizer=$('hudLayoutDone');
  for(const [id,label] of [['hudProfileBlock','perfil'],['mainMenu','menu principal'],['hudActionBlock','habilidades e consumíveis']]){
    const handle=document.createElement('button');
    handle.type='button';handle.className='hud-move-handle';handle.textContent='↕';
    handle.setAttribute('aria-label','Mover '+label);
    handle.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight');
    $(id).append(handle);
  }
  function finishHudOrganization(){
    delete hudApp.dataset.hudOrganizing;$('captainMenuTrigger').focus({preventScroll:true});
  }
  hudOrganizer.addEventListener('click',finishHudOrganization);
  $('hudSettingsShortcut').addEventListener('click',()=>{
    if(!game||!guide.minimized())return;
    MarePlayerHub.selectInterfaceSettings();
    openPanel('settings');
    $('dialogBody').querySelector('[data-captain-hud-visible]')?.focus({preventScroll:true});
  });
  $('dialogBody').addEventListener('change',event=>{
    if(!event.target.matches('[data-captain-hud-visible]'))return;
    delete hudApp.dataset.hudOrganizing;
    guide.setMinimized(!event.target.checked);
  });
  document.addEventListener('click',event=>{
    const action=event.target.closest('[data-guide-open],[data-guide-replay],[data-hud-organize],[data-hud-reset]');
    if(!action||!game)return;
    if(action.hasAttribute('data-guide-replay')){closePanel();guide.start();}
    if(action.hasAttribute('data-guide-open'))guide.directory(currentPanel==='character'?(characterTab==='status'?'character':characterTab):currentPanel);
    if(action.hasAttribute('data-hud-reset')){MareUI.resetWindowPositions();toast('Posições da HUD restauradas.');}
    if(action.hasAttribute('data-hud-organize')){closePanel();hudApp.dataset.hudOrganizing='';hudOrganizer.focus({preventScroll:true});}
  });
  const saveChatState=()=>MarePlayerHub.saveInterface({chatExpanded:floating.chat.classList.contains('hud-open')});
  $('chatCornerToggle').addEventListener('click',()=>{toggleFloating('chat');saveChatState();});
  document.querySelectorAll('[data-hud]').forEach(btn=>btn.addEventListener('click',()=>btn.dataset.hud==='status'?openPanel('character'):toggleFloating(btn.dataset.hud)));
  document.addEventListener('click',e=>{const b=e.target.closest('[data-close-window]');if(b){toggleFloating(b.dataset.closeWindow,false);if(b.dataset.closeWindow==='chat')saveChatState();}});
  // Indicadores compactos mantêm informações críticas legíveis com as janelas fechadas.
  function updateBoostHud(premium){
    const online=ONLINE_GAME?.data?.online,contract=online?.contracts;
    const now=premium?.now??Date.now();
    const services=online?.originalInventory?.services??game.services;
    const food=services?.food,weapon=game.equipment?.weapon;
    const adjustment=weapon&&services?.adjustments?.[weapon.id];
    const foodLabel=food&&({strength:'For',dexterity:'Des',vitality:'Vit',intelligence:'Int',spirit:'Esp'})[food.attribute];
    const xpUntil=ONLINE_GAME?contract?.xpBoostUntil:game.xpBoostUntil;
    const xpPercent=(ONLINE_GAME?contract?.xpBoostPercent:game.xpBoostPercent)??100;
    const effects=[
      ['hudBoostXp',xpUntil,xpPercent===100?'2×':'+'+xpPercent+'%'],
      ['hudBoostDrop',premium?.dropBoostUntil,'Drop 2×'],
      ['hudBoostFood',food?.end,foodLabel+' +'+food?.power+'%'],
      ['hudBoostWeapon',adjustment?.end,adjustment?.kind==='slot'?'Encaixe':'Arma +'+adjustment?.power+'%'],
      ['hudBoostChange',services?.change?.end,'Troca'],
    ];
    let active=false;
    for(const [id,until,label] of effects){
      const badge=$(id),seconds=Math.ceil(((until||0)-now)/1000);
      const visible=seconds>0;
      if(badge.hidden===visible)badge.hidden=!visible;
      if(!visible)continue;
      active=true;
      const hours=Math.floor(seconds/3600),time=hours>=24?Math.floor(hours/24)+'d '+hours%24+'h '+Math.floor(seconds%3600/60)+'m':(hours?hours+':':'')+elapsedString(seconds%3600);
      const effect=badge.querySelector('b'),clock=badge.querySelector('time');
      if(effect.textContent!==label)effect.textContent=label;
      if(clock.textContent!==time){clock.textContent=time;clock.dateTime='PT'+seconds+'S';}
    }
    const group=$('hudActiveBoosts');
    if(group.hidden===active)group.hidden=!active;
  }
  function updateMiniHud(derived){if(!game)return;const s=derived||getDerived();
    const premium=kairosekiStatus(),vip=$('hudVip');
    updateBoostHud(premium);
    vip.hidden=!premium;
    $('kairosekiShopMenu').hidden=!premium;
    if(premium){
      const state=String(premium.active);
      if(vip.dataset.active!==state){
        vip.dataset.active=state;
        vip.setAttribute('aria-label',(premium.active?'VIP ativo':'VIP inativo')+'. Abrir Loja de Kairoseki.');
      }
    }
    setHudText($('attributePointsHud'),game.attributePoints+' ponto'+(game.attributePoints===1?'':'s'));$('attributePointsHud').classList.toggle('has-points',game.attributePoints>0);
    setHudText($('miniLevel'),String(game.level));
    if($('miniHP'))$('miniHP').style.width=(100*clamp(game.hp/s.maxHP,0,1)).toFixed(1)+'%';
    if($('miniEnergy'))$('miniEnergy').style.width=(100*clamp(game.energy/s.maxEnergy,0,1)).toFixed(1)+'%';
    if($('miniGold'))setHudText($('miniGold'),fmt(game.gold));
    const kairoseki=ONLINE_GAME?.data?.online?.kairoseki;
    const showKairoseki=typeof kairoseki==='string'&&/^(0|[1-9]\d{0,18})$/.test(kairoseki);
    $('hudKairoseki').hidden=!showKairoseki;
    if(showKairoseki){
      const balance=$('miniKairoseki');
      if(balance.dataset.balance!==kairoseki){
        balance.dataset.balance=kairoseki;
        balance.textContent=BigInt(kairoseki).toLocaleString('pt-BR');
        balance.title=balance.textContent;
      }
    }

    setHudText($('miniPower'),fmt(s.power));
    setHudText($('miniHPText'),fmt(game.hp)+' / '+fmt(s.maxHP));
    setHudText($('miniEnergyText'),fmt(game.energy)+' / '+fmt(s.maxEnergy));
    setHudText($('miniXPText'),fmt(game.xp)+' / '+fmt(xpNeeded(game.level)));
    $('miniXP').style.width=(100*clamp(game.xp/xpNeeded(game.level),0,1)).toFixed(1)+'%';
    window.MareCharacterHUD?.update({name:game.name,className:classes[game.classId].name,factionId:game.factionId,hierarchyTier:game.hierarchyTier,hp:game.hp,maxHP:s.maxHP,energy:game.energy,maxEnergy:s.maxEnergy,xp:game.xp,neededXP:xpNeeded(game.level),bounty:playerBounty()});
  }
  // Eventos de interface
  function renderCreationClass(){
    const icons=Object.fromEntries(Object.keys(classes).map(id=>[id,profileClassIcon(id)]));
    const list=document.querySelector('#classStep .class-choices');if(!list.children.length)list.innerHTML=MareCreationSelection.list(classes,icons,selectedClass);
    for(const button of list.querySelectorAll('[data-class]')){const selected=button.dataset.class===selectedClass;button.classList.toggle('chosen',selected);button.setAttribute('aria-pressed',String(selected));}
    $('creationClassDetail').innerHTML=MareCreationSelection.detail(selectedClass,classes,icons);
  }
  function renderCreationFaction(){
    for(const button of document.querySelectorAll('#factionStep [data-faction]')){const id=button.dataset.faction;if(!button.dataset.creationArt){button.innerHTML=MareCreationSelection.factionCard(id,factions[id]);button.dataset.creationArt=id;}button.classList.toggle('chosen',id===selectedFaction);button.setAttribute('aria-pressed',String(id===selectedFaction));}
    $('creationFactionSummary').innerHTML=MareCreationSelection.factionSummary(selectedFaction,factions[selectedFaction]);
  }
  function showCreationStep(step){
    creationStep=step;
    if(step===1)renderCreationFaction();if(step===2)renderCreationClass();
    for(const [i,id]of ['factionStep','classStep','appearanceStep'].entries())$(id).classList.toggle('hidden',step!==i+1);
    for(const [i,id]of ['stepFaction','stepClass','stepAppearance'].entries()){const active=step===i+1;$(id).classList.toggle('active',active);if(active)$(id).setAttribute('aria-current','step');else $(id).removeAttribute('aria-current');}
    $('creationError').textContent='';
    if(step===3)$('creationAppearanceStudio').innerHTML=MareCharacterStudio.appearance({value:creationAppearanceDraft,prefix:'creation',direction:creationDirection,factionId:selectedFaction,factionName:factions[selectedFaction].name});
    const heading=$(['factionStep','classStep','appearanceStep'][step-1]).querySelector('h2');heading.tabIndex=-1;heading.focus({preventScroll:true});
    $('startOverlay').querySelector('.creation-dialog').scrollTop=0;
  }
  function drawCreationAppearance(time){
    const canvas=$('creationLookCanvas');if(!canvas||creationStep!==3||$('startOverlay').classList.contains('hidden'))return;
    const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);c.imageSmoothingEnabled=false;
    const player={classId:selectedClass,factionId:selectedFaction,paperDollLook:creationLookDraft,equipment:{}};
    const drawn=lobby96.preview(c,player,{action:'idle',direction:creationDirection,time:0,appearance:creationAppearanceDraft,consumer:'character-creation'});
    const nativeState=drawn?null:lobby96.snapshot().runtime;
    const unavailable=nativeState?.state==='failed'||['failed','uncovered'].includes(nativeState?.last?.state);
    $('creationLookState').textContent=drawn?'Prévia atualizada · '+({north:'Norte',south:'Sul',east:'Leste',west:'Oeste'})[creationDirection]:
      unavailable?'Prévia indisponível para esta aparência.':'Carregando personagem…';
  }
  function appearanceControl(event){
    const creation=!!event.target.closest('#appearanceStep'),profile=!!event.target.closest('#profileAppearance');
    if(!creation&&!profile||(profile&&appearanceAccess()))return;
    let key=event.target.dataset.appearance,value=event.target.value;
    const cycle=event.target.closest('[data-appearance-cycle]'),swatch=event.target.closest('[data-appearance-color]'),direction=event.target.closest('[data-appearance-direction]');
    if(direction){(creation?$('creationLookState'):$('profileAppearanceState')).textContent='Carregando personagem…';if(creation)creationDirection=direction.dataset.appearanceDirection;else profileDirection=direction.dataset.appearanceDirection;direction.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===direction)));return;}
    const draft=creation?creationAppearanceDraft:(appearanceDraft||MareCharacterAppearance.read(game));
    const saved=creation?undefined:MareCharacterAppearance.read(game);
    if(MareCharacterAppearance.lockedGender(saved?.gender))return;
    if(cycle){key=cycle.dataset.appearanceCycle;const ids=Object.keys(MareCharacterAppearance.choicesFor(key,draft)).filter(id=>key!=='gender'||MareCharacterAppearance.genderAvailable(id,saved?.gender)),i=ids.indexOf(draft[key]);value=ids[(i+Number(cycle.dataset.step)+ids.length)%ids.length];}
    if(swatch){key=swatch.dataset.appearanceColor;value=swatch.dataset.value;}
    if(!Object.hasOwn(MareCharacterAppearance.choices[key]||{},value))return;
    if(key==='gender'&&!MareCharacterAppearance.genderAvailable(value,saved?.gender)){event.target.value=draft.gender;return;}
    const next=MareCharacterAppearance.normalize({...draft,[key]:value});if(creation)creationAppearanceDraft=next;else appearanceDraft=next;
    const fields=creation?$('creationAppearanceFields'):$('profileAppearanceFields');
    if(key==='gender')fields.innerHTML=MareCharacterAppearance.fields(next,creation?'creation':'profile',saved?.gender);
    else fields.querySelector('[data-appearance="'+key+'"]').value=value;
    for(const b of fields.querySelectorAll('[data-appearance-color="'+key+'"]'))b.setAttribute('aria-pressed',String(b.dataset.value===value));
    if(creation)$('creationLookState').textContent='Carregando personagem…';else $('profileAppearanceState').textContent='Carregando personagem…';
  }
  document.addEventListener('change',appearanceControl);
  document.addEventListener('click',e=>{if(e.target.closest('[data-appearance-cycle],[data-appearance-color],[data-appearance-direction]'))appearanceControl(e);});
  function openCreation(){
    creationLookDraft=MareCharacterAppearance.legacyLook(null);creationAppearanceDraft=MareCharacterAppearance.read(null);creationDirection='south';
    $('appearanceStep').querySelectorAll('[data-appearance-direction]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.appearanceDirection==='south')));
    document.querySelectorAll('[data-faction]').forEach(btn=>btn.classList.toggle('chosen',btn.dataset.faction===selectedFaction));
    document.querySelectorAll('[data-class]').forEach(btn=>btn.classList.toggle('chosen',btn.dataset.class===selectedClass));
    $('createCharacter').innerHTML='CONFIRMAR E CONTINUAR <span>→</span>';
    syncNameCount();showCreationStep(1);$('startOverlay').classList.remove('hidden');
  }
  document.addEventListener('click',e=>{
    const faction=e.target.closest('#factionStep [data-faction]');if(faction&&factions[faction.dataset.faction]){selectedFaction=faction.dataset.faction;renderCreationFaction();return;}
    const choice=e.target.closest('#classStep [data-class]');if(choice&&classes[choice.dataset.class]){selectedClass=choice.dataset.class;renderCreationClass();}
  });
  const nameSegmenter=new Intl.Segmenter('pt-BR',{granularity:'grapheme'});
  const creationName=()=>$('characterName').value.normalize('NFC').trim().replace(/\s+/g,' ');
  function syncNameCount(){
    const field=$('characterName'),name=creationName(),length=[...nameSegmenter.segment(name)].length,limit=12;
    $('characterNameCount').value=length+'/'+limit;field.setAttribute('aria-invalid',String(length>limit));
    return length;
  }
  function validateCreationName(){
    const name=creationName(),length=syncNameCount(),limit=12;
    $('creationError').textContent=length<3||length>limit?'Use um nome de 3 a '+limit+' caracteres.':'';
    return !$('creationError').textContent;
  }
  $('characterName').addEventListener('input',validateCreationName);
  $('nextToClass').addEventListener('click',()=>{if(validateCreationName())showCreationStep(2);});
  $('backToFaction').addEventListener('click',()=>showCreationStep(1));
  $('nextToAppearance').addEventListener('click',()=>showCreationStep(3));
  $('backToClass').addEventListener('click',()=>showCreationStep(2));
  let onlineCreationBusy=false;
  async function finishCreation(){
    if(!validateCreationName())return;
    if(!MareCharacterAppearance.canSaveAppearance(creationAppearanceDraft)){toast(MareCharacterAppearance.unavailableMessage,'danger');return;}
    const name=creationName();
    if(ONLINE_GAME){
      if(onlineCreationBusy)return;onlineCreationBusy=true;
      try{const payload={name,classId:selectedClass,factionId:selectedFaction,appearance:creationAppearanceDraft};
        await ONLINE_GAME.createCharacter(payload);location.reload();
      }catch(error){$('creationError').textContent=MareOnlineGameUI.message(error);toast(MareOnlineGameUI.message(error),'danger');}
      finally{onlineCreationBusy=false;}return;
    }
    let candidate=createGame(name,selectedClass);
    candidate.factionId=selectedFaction;
    candidate=MareHierarchy.migrate(candidate);candidate.paperDollLook={...creationLookDraft,hair:creationAppearanceDraft.hairStyle==='none'?'bald':'short-black'};
    const d=getDerived(candidate,null);candidate.hp=Math.min(d.maxHP,Math.max(1,candidate.hp));candidate.energy=Math.min(d.maxEnergy,Math.max(0,candidate.energy));
    try{const saved=MareCharacterAppearance.commit(candidate,creationAppearanceDraft,next=>{if(DEV_ACTIVE)next.devSandbox=true;localStorage.setItem(STORAGE_KEY,JSON.stringify(next));return true;});if(!saved)return;game=saved;}
    catch{$('creationError').textContent='Não foi possível salvar. Suas escolhas continuam aqui; tente novamente.';return;}
    startGame();
    // The creation confirmation is dismissed after this async action resolves.
    setTimeout(showGuideWhenReady,0);
  }
  $('createCharacter').addEventListener('click',()=>{if(creationStep!==3)return;showConfirmation('Pronto para partir?',$('characterName').value.trim()+' · '+classes[selectedClass].name+' · '+MareCharacterAppearance.choices.gender[creationAppearanceDraft.gender]+'. Sua aparência será salva com o personagem.',finishCreation,'COMEÇAR AVENTURA',false);});
  $('characterName').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(creationStep===1)$('nextToClass').click();else if(creationStep===2)$('nextToAppearance').click();else $('createCharacter').click();}});
  $('dialogBody').addEventListener('submit',event=>{
    const form=event.target.closest('[data-profile-consumable]');if(!form)return;
    event.preventDefault();
    const byClass=form.dataset.kind==='change-class',key=byClass?'classId':'factionId';
    const value=new FormData(form).get('identity'),options=byClass?classes:factions;
    if(typeof value!=='string'||!Object.hasOwn(options,value)||value===game[key])return;
    const label=byClass?options[value].name:MareUI.factionText(value);
    showConfirmation('Mudar para '+label+'?','Uma unidade será consumida após confirmar a mudança.',async()=>{
      if(!await onlineItemCommand('profile.'+form.dataset.kind,{itemId:form.dataset.profileConsumable,[key]:value}))return false;
      selectedItem=null;talentDraft=null;configureFactionVisual();renderPortrait();updateUI();renderPanel();toast('Personagem atualizado.','good');return true;
    },'Confirmar',false);
  });
  $('autoToggle').addEventListener('click',()=>{if(isDuelCombat()||window.MareColiseuUI?.combatLocked?.()||scene!=='hunt'||!game)return;if(ONLINE_GAME?.data?.online.battle){void onlineWorldCommand('battle.auto',{enabled:!ONLINE_GAME.data.online.battle.auto});return;}autoPlay=!autoPlay;if(isArchipelagoHunt())archipelagoAutoPlay=autoPlay;if(autoPlay){travelPath=[];lobbyDestination=null;lobbyAction=null;pursuit.delete(world.hero);}toast(autoPlay?'Auto-caçada retomada.':'Auto-caçada pausada.');updateUI();});
  $('hakiKing').addEventListener('click',castHakiKing);
  for(const key of ['1','2','3'])$('skill'+key).addEventListener('click',()=>void useFruitSkill(true,key));for(const i of [0,1])$('classSkill'+(i+1)).addEventListener('click',()=>useSkill(i,true));$('zoanTransform').addEventListener('click',()=>void toggleZoanTransform());$('usePotion').addEventListener('click',()=>usePotion(true));$('useManaPotion').addEventListener('click',()=>usePotion(true,'mana'));
  document.addEventListener('keydown',e=>{
    if(e.repeat&&['Enter',' '].includes(e.key)&&e.target.closest('[data-talent-select],[data-talent-add],[data-talent-remove],[data-talent-confirm]')){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  document.addEventListener('click',e=>{
    const captainTrigger=e.target.closest('[data-captain-menu-trigger]');
    if(captainTrigger){toggleCaptainMenu();return;}
    const captainSection=e.target.closest('[data-captain-section]');
    if(captainSection){
      const section=captainSection.dataset.captainSection;
      if(section==='journal')openMorganJournal();
      else {closeCaptainMenu();openPanel(section);}
      return;
    }
    if(!$('captainQuickMenu')?.contains(e.target))closeCaptainMenu();
    const modesTrigger=e.target.closest('[data-modes-menu-trigger]');
    if(modesTrigger){toggleModesMenu();return;}
    if(e.target.closest('[data-good-valley-enter]')){enterGoodValley();return;}
    const quickMode=e.target.closest('[data-quick-mode]');
    if(quickMode){closeModesMenu();openPanel(quickMode.dataset.quickMode);return;}
    if(!$('modesQuickMenu')?.contains(e.target))closeModesMenu();
    const menuTrigger=e.target.closest('[data-character-menu-trigger]');
    if(menuTrigger){toggleCharacterMenu();return;}
    const section=e.target.closest('[data-character-section]');
    if(section){
      closeCharacterMenu();
      if(section.dataset.characterSection==='haki'&&!game.has_haki_unlocked){showHakiRequirements();return;}
      openPanel('character',section.dataset.characterSection);
      return;
    }
    if(!$('characterQuickMenu')?.contains(e.target))closeCharacterMenu();
    const openSword=e.target.closest('[data-open-sword-rank]');
    if(openSword){swordRank=openSword.dataset.openSwordRank;openPanel('character','swords');return;}
    const swordOption=e.target.closest('[data-sword-rank],[data-sword-activate]');
    if(swordOption&&characterTab==='swords'){
      if(swordOption.dataset.swordRank){swordRank=swordOption.dataset.swordRank;renderPanel();document.querySelector('[data-sword-rank="'+swordRank+'"]')?.focus();}
      else if(!swordOption.disabled&&ONLINE_GAME)void onlineItemCommand('swords.activate',{swordId:swordOption.dataset.swordActivate}).then(ok=>{if(ok){toast('Espada ativada no Compêndio.');renderPanel();}});
      else if(!swordOption.disabled)activateOfflineCompleteSword(swordOption.dataset.swordActivate);
      return;
    }
    let b=e.target.closest('[data-attribute-add]');
    if(b&&game&&!b.disabled){const key=b.dataset.attributeAdd,remaining=MareCharacters.earned(game.level)-MareCharacters.spent(game.attributes)-MareCharacters.spent(attributeDraft),amount=attributeQuantity==='max'?remaining:attributeQuantity;
      if(!MareCharacters.keys.includes(key))return;
      if(amount>remaining||amount<=0){allocationMessage=`Pontos insuficientes: ${remaining} disponíveis para +${amount}. Escolha uma quantidade menor.`;renderPanel();return;}
      allocationMessage='';attributeDraft[key]+=amount;renderPanel();return;}
    b=e.target.closest('[data-attribute-quantity]');if(b){attributeQuantity=b.dataset.attributeQuantity==='max'?'max':Number(b.dataset.attributeQuantity);allocationMessage='';renderPanel();return;}
    if(e.target.closest('#cancelAttributes')){closePanel();return;}
    b=e.target.closest('[data-attribute-remove]');if(b&&!b.disabled){const key=b.dataset.attributeRemove;if(MareCharacters.keys.includes(key)){attributeDraft[key]=Math.max(0,attributeDraft[key]-(attributeQuantity==='max'?attributeDraft[key]:attributeQuantity));allocationMessage='';renderPanel();}return;}
    if(e.target.closest('#showFactionPreview')){
      if(scene!=='lobby')returnLobby();closePanel();factionShowcase=true;document.body.classList.add('faction-showcase-open');$('factionInspection').classList.remove('hidden');return;
    }
    if(e.target.closest('#closeFactionPreview')){factionShowcase=false;document.body.classList.remove('faction-showcase-open');$('factionInspection').classList.add('hidden');return;}
    b=e.target.closest('[data-faction-action]');if(b){showcaseAction=b.dataset.factionAction;return;}
    if(e.target.closest('[data-build-preview]')){prepareAttributeBuild();return;}
    if(e.target.closest('[data-attribute-add],[data-attribute-remove],#resetAttributeDraft,#cancelAttributes'))attributeBuildPreview=null;
    if(e.target.closest('#confirmAttributes')){confirmAttributes();return;}
    if(e.target.closest('#resetAttributeDraft')){attributeDraft=MareCharacters.empty();allocationMessage='';renderPanel();return;}
    b=e.target.closest('[data-inv-section]');if(b&&mobileHud.matches){
      e.preventDefault();
      showInventorySection(b.dataset.invSection,true);
      return;
    }
    b=e.target.closest('[data-inv-tab]');if(b){
      const tab=b.dataset.invTab;
      if(['equipment','visual','style'].includes(tab)&&inventoryUI.tab!==tab){
        inventoryUI.tab=tab;renderPanel();$('dialogBody').querySelector('[data-inv-tab="'+tab+'"]')?.focus({preventScroll:true});
      }
      return;
    }
    b=e.target.closest('[data-inv-visual-kind]');if(b&&currentPanel==='inventory'&&inventoryUI.tab==='visual'){
      selectVisualInventory(b.dataset.invVisualKind,b.dataset.invVisualId);if(mobileHud.matches)showInventorySection('detail',true);return;
    }
    b=e.target.closest('[data-inv-cosmetic-action]');if(b&&currentPanel==='inventory'&&inventoryUI.tab==='visual'){
      const action=b.dataset.invCosmeticAction;
      if(!b.disabled){
        if(action==='equip')void changeCosmetic(action,{cosmeticId:b.dataset.cosmeticId});
        if(action==='unequip')void changeCosmetic(action,{slot:b.dataset.cosmeticSlot});
      }
      return;
    }
    b=e.target.closest('[data-inv-page]');if(b&&!b.disabled){inventoryUI.page=Number(b.dataset.invPage);renderPanel();return;}
    b=e.target.closest('[data-inv-slot]');if(b){const it=game.equipment[b.dataset.invSlot];selectInventoryItem(it?.id||null);if(mobileHud.matches&&it)showInventorySection('detail',true);return;}
    b=e.target.closest('[data-auto-equip]');if(b){equipBest();return;}
    b=e.target.closest('[data-inv-lock]');if(b){const it=getInventoryItem(b.dataset.invLock);if(it){if(ONLINE_GAME){void onlineItemCommand('items.lock',{itemId:it.id,locked:!it.locked});return;}it.locked=!it.locked;saveGame();renderPanel();}return;}
    if(e.target.closest('[data-change-profession]')){
      openPanel('character','profession');
      void getProfessionPanel().openServices();
      return;
    }
    b=e.target.closest('[data-inv-use-potion]');if(b){if(usePotion(true,b.dataset.invUsePotion))renderPanel();return;}
    b=e.target.closest('[data-hierarchy-faction]');if(b){consultHierarchy(b.dataset.hierarchyFaction);return;}
    b=e.target.closest('[data-hierarchy-tier]');if(b&&!b.disabled){const tier=Number(b.dataset.hierarchyTier);if(tier>=1&&tier<=8){hierarchyView.tier=tier;renderPanel();}return;}
    if(e.target.closest('[data-hierarchy-current]')){
      if(hierarchyView.faction!==game.factionId)consultHierarchy(game.factionId);
      else{hierarchyView.tier=game.hierarchyTier;renderPanel();}
      const currentTier=$('dialogBody').querySelector('[data-hierarchy-tier][aria-current="step"]');
      (currentTier?.getClientRects().length?currentTier:$('dialogBody').querySelector('[data-hierarchy-faction="'+game.factionId+'"]'))?.focus({preventScroll:true});
      return;
    }
    b=e.target.closest('[data-hierarchy-crews]');if(b&&hierarchyView&&ONLINE_GAME){hierarchyView.scope=hierarchyView.scope==='crews'?'faction':'crews';void loadHierarchyRanking();return;}
    b=e.target.closest('[data-hierarchy-scope]');if(b){hierarchyView.scope=b.dataset.hierarchyScope;void loadHierarchyRanking();return;}
    if(e.target.closest('[data-hierarchy-retry]')){void loadHierarchyRanking();return;}
    if(e.target.closest('[data-hierarchy-promote]')){confirmHierarchy();return;}
    b=e.target.closest('[data-character-tab]');if(b){if(b.dataset.characterTab==='haki'){openPanel('haki');return;}characterTab=b.dataset.characterTab;attributeDraft=MareCharacters.empty();talentDraft=null;selectedTalent=null;talentMessage='';talentDraftSeq=game.talentSeq;renderPanel();$('characterTabs')?.querySelector('[data-character-tab="'+characterTab+'"]')?.focus({preventScroll:true});return;}
    b=e.target.closest('[data-achievement-category]');if(b){achievementCategory=b.dataset.achievementCategory;renderPanel();$('dialogBody').querySelector('[data-achievement-category="'+achievementCategory+'"]')?.focus({preventScroll:true});return;}
    b=e.target.closest('[data-achievement-claim-all]');if(b&&!b.disabled){void claimAllAchievements();return;}
    b=e.target.closest('[data-achievement-claim]');if(b&&!b.disabled&&!achievementClaimPending){if(ONLINE_GAME){void claimOnlineAchievement(b.dataset.achievementClaim);return;}const result=MareAchievements.claim(game,b.dataset.achievementClaim,{power:getDerived(game,null).power});if(!result.ok){talentMessage=result.message;renderPanel();return;}if(storeTalentChange(result.state)){talentMessage='+'+result.points+' PT resgatados. A recompensa foi registrada no diário.';talentDraft=null;talentDraftSeq=game.talentSeq;MareTalentUI.refreshAchievements($('dialogBody'),game,talentMessage);const card=$('dialogBody').querySelector('[data-achievement-id="'+b.dataset.achievementClaim+'"]');if(card){card.tabIndex=-1;card.focus({preventScroll:true});}}return;}
    b=e.target.closest('[data-talent-select]');if(b&&!b.disabled){void activateTalent(b.dataset.talentSelect,e.shiftKey);if(matchMedia('(max-width:760px)').matches)$('dialogBody').querySelector('.talent-inspector')?.scrollIntoView({block:'nearest'});else $('dialogBody').querySelector('[data-talent-select="'+selectedTalent+'"]')?.focus({preventScroll:true});return;}
    b=e.target.closest('[data-talent-add]');if(b&&!b.disabled){void activateTalent(b.dataset.talentAdd);$('dialogBody').querySelector('[data-talent-add="'+b.dataset.talentAdd+'"]:not(:disabled)')?.focus({preventScroll:true});return;}
    b=e.target.closest('[data-talent-remove]');if(b&&!b.disabled){removeTalentPreviewPoint(b.dataset.talentRemove);$('dialogBody').querySelector('[data-talent-remove="'+b.dataset.talentRemove+'"]:not(:disabled),[data-talent-add="'+b.dataset.talentRemove+'"]:not(:disabled)')?.focus({preventScroll:true});return;}
    b=e.target.closest('[data-talent-discard]');if(b&&!b.disabled){discardTalentPreview();$('dialogBody').querySelector('[data-talent-add]:not(:disabled),[data-talent-select]:not(:disabled)')?.focus({preventScroll:true});return;}
    b=e.target.closest('[data-talent-confirm]');if(b&&!b.disabled){void confirmTalentPreview();return;}
    b=e.target.closest('[data-inventory-forge]');if(b&&!b.disabled){const item=getInventoryItem(b.dataset.inventoryForge);if(!MareForge.isGear(item,itemDefs))return;inventoryForgeReturn={ui:{...inventoryUI},selected:currentPanel==='inventory'?selectedItem:item.id,scroll:['.op-grid-wrap','.op-detail-content','.op-character-panel','.op-body-grid'].map(selector=>[selector,$('dialogBody').querySelector(selector)?.scrollTop||0])};forgeUI.itemId=item.id;forgeSlot=itemBase(item).slot;forgeUI.tab='upgrade';forgeUI.socket=0;forgeUI.filters={};forgeUI.page=0;forgeOutcome=null;openPanel('forge');return;}
    b=e.target.closest('[data-panel]');if(b){if(b.hasAttribute('data-modes-menu-trigger')||b.hasAttribute('data-character-menu-trigger'))return;openPanel(b.dataset.panel);if(b.id==='attributePointsHud'){characterTab='status';renderPanel();}return;}
    b=e.target.closest('[data-close-panel]');if(b){closePanel();return;}

    b=e.target.closest('[data-profession-retry]');if(b){void loadProfessionalContracts();return;}
    b=e.target.closest('[data-contract-period]');if(b){const period=b.dataset.contractPeriod;if(ONLINE_GAME&&(period==='professional'||contractPeriod==='professional')){contractPeriod=period;renderContractsPanel($('dialogBody'));$('dialogBody').querySelector('[data-contract-period="'+period+'"]')?.focus({preventScroll:true});if(period==='professional'&&crewProfessionStatus!=='loading')void loadProfessionalContracts();}else if(MareContractsBoard.periodConfig[period]){contractPeriod=period;refreshContractsBoard();}return;}
    b=e.target.closest('[data-contract-claim-all]');if(b){if(!b.disabled)void claimAllContracts();return;}
    b=e.target.closest('[data-claim]');if(b){if(!b.disabled)void claimQuest(b.dataset.claim);return;}
    b=e.target.closest('[data-batch]');
    if(b){
      if(b.disabled)return;
      const action=b.dataset.batch;
      const ids=inventorySelection.ids;
      if(action==='toggle'){
        inventorySelection.active=!inventorySelection.active;
        ids.clear();
      }else if(action==='clear'){
        ids.clear();
      }else if(action==='page'){
        const size=inventoryUI.pageSize,start=inventoryUI.page*size;
        for(const entry of inventoryEntries().slice(start,start+size))if(entry.item)ids.add(entry.id);
      }else if(action==='all'){
        selectInventoryBatch('all');
      }else if(action==='dismantle'){
        const selected=game.inventory.filter(i=>ids.has(i.id)&&MareForge.dismantleReturn(i,game,itemDefs)>0);
        if(!selected.length||selected.length!==ids.size){toast('Confira a seleção antes de desmontar.','danger');return;}
        forgeUI.tab='dismantle';forgeUI.dismantleIds=selected.map(i=>i.id);
        forgeUI.dismantlePruned=false;forgeUI.filters={};forgeUI.page=0;forgeOutcome=null;
        inventorySelection.active=false;ids.clear();openPanel('forge');return;
      }else if(action==='details'){
        selectedItem=ids.has(selectedItem)?selectedItem:[...ids].at(-1);
        renderPanel();
        $('inventory-detail')?.focus();
        return;
      }else if(action==='sell'){
        showConfirmation('Vender selecionados?','Confira itens, quantidades e valores.',()=>runBatch('sell'),'VENDER LOTE',true,batchSummary);
        return;
      }else{
        void runBatch(action);
        return;
      }
      renderPanel();
      const control=$(b.id);
      (control&&!control.disabled?control:$('inventory-batch-toggle'))?.focus({preventScroll:true});
      return;
    }
    b=e.target.closest('[data-item]');
    if(b){
      if(inventorySelection.active){
        if(b.getAttribute('aria-disabled')==='true')return;
        const id=b.dataset.item,ids=inventorySelection.ids;
        if(ids.has(id))ids.delete(id);
        else ids.add(id);
        selectedItem=id;
        renderPanel();
        ($(b.id)||$('inventory-batch-toggle'))?.focus({preventScroll:true});
      }else{selectInventoryItem(b.dataset.item);if(mobileHud.matches)showInventorySection('detail',true);}
      return;
    }
    b=e.target.closest('[data-fruit-register]');if(b){registerFruit(b.dataset.fruitRegister);return;}
    b=e.target.closest('[data-equip]');if(b){if(!b.disabled)void equipSelectedItem(b.dataset.equip);return;}
    b=e.target.closest('[data-unequip]');if(b){unequip(b.dataset.unequip);return;}
    b=e.target.closest('[data-sell]');if(b){sellItem(b.dataset.sell);return;}
    b=e.target.closest('[data-buy-transfer-medal]');if(b&&!b.disabled){confirmTransferMedalPurchase();return;}
    b=e.target.closest('[data-transfer-medal-store]');if(b){openPanel(marketAvailable()?'market':'shop');return;}
    b=e.target.closest('[data-forge-booster]');if(b&&!b.disabled){
      const effect=b.dataset.forgeBooster;if(!['success','protection'].includes(effect))return;
      const key=effect+'ItemId',items=MareForge.boosterItems(game,effect,itemDefs);
      forgeUI[key]=forgeUI[key]?'':(items.find(i=>i.binding==='character')||items[0])?.id||'';
      forgeOutcome=null;renderPanel();$('dialogBody').querySelector('[data-forge-booster="'+effect+'"]')?.focus({preventScroll:true});return;
    }
    b=e.target.closest('[data-forge-tab]');if(b){forgeUI.tab=b.dataset.forgeTab;forgeUI.page=0;renderPanel();return;}
    b=e.target.closest('[data-forge-transfer-slot]');if(b){
      forgeUI.transferSlot=b.dataset.forgeTransferSlot;forgeUI.selectionOpen=true;forgeUI.filters={};forgeUI.page=0;
      forgeOutcome=null;renderPanel();$('dialogBody').querySelector('.forge2-selection')?.scrollIntoView({block:'nearest'});return;
    }
    b=e.target.closest('[data-forge-selection]');if(b){forgeUI.selectionOpen=!forgeUI.selectionOpen;renderPanel();$('dialogBody').querySelector('[data-forge-selection]')?.focus({preventScroll:true});return;}
    b=e.target.closest('[data-forge-fusion-mode]');if(b){forgeUI.fusionMode=b.dataset.forgeFusionMode;forgeOutcome=null;renderPanel();return;}
    b=e.target.closest('[data-forge-reforge-mode]');if(b){forgeUI.reforgeMode=b.dataset.forgeReforgeMode;forgeUI.reforgePage=0;forgeOutcome=null;renderPanel();return;}
    b=e.target.closest('[data-forge-item]');if(b){
      if(b.getAttribute('aria-disabled')==='true')return;
      const id=b.dataset.forgeItem,closePicker=['upgrade','imbue','reforge','repair'].includes(forgeUI.tab)&&forgeUI.selectionOpen;
      if(forgeUI.tab==='transfer'){
        if(MareForgeUI.selectTransferItem(game,itemDefs,forgeUI,id)){
          forgeOutcome=null;renderPanel();
          if(forgeUI.transferTargetId)$('dialogBody').querySelector('[data-forge-action=transfer]')?.focus({preventScroll:true});
        }
        return;
      }
      if(forgeUI.tab==='dismantle'){
        const item=game.inventory.find(entry=>entry.id===id);
        if(!MareForge.dismantleReturn(item,game,itemDefs))return;
        forgeUI.dismantleIds=forgeUI.dismantleIds.includes(id)?forgeUI.dismantleIds.filter(i=>i!==id):[...forgeUI.dismantleIds,id];
        forgeOutcome=null;renderPanel();
        document.querySelector('[data-forge-item="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
        return;
      }
      if(forgeUI.tab==='fusion'&&forgeUI.fusionMode==='equipment'){addFusionMaterial(id);return;}
      else{forgeUI.itemId=id;forgeUI.socket=0;forgeUI.reforgePage=0;forgeUI.selectionOpen=false;}
      forgeOutcome=null;renderPanel();if(closePicker)$('dialogBody').querySelector('[data-forge-selection]')?.focus({preventScroll:true});return;
    }
    b=e.target.closest('[data-forge-select-rarity]');if(b&&!b.disabled&&forgeUI.tab==='dismantle'){
      forgeUI.filters.rarity=b.dataset.forgeSelectRarity;
      const hits=MareForgeUI.dismantleCandidates(game,itemDefs,forgeUI.filters);
      forgeUI.dismantleIds=[...new Set([...forgeUI.dismantleIds,...hits.map(i=>i.id)])];
      forgeUI.page=0;forgeUI.dismantlePruned=false;renderPanel();
      $('dialogBody').querySelector('.forge-dismantle-all summary')?.focus({preventScroll:true});return;
    }
    b=e.target.closest('[data-forge-deselect]');if(b){
      forgeUI.dismantleIds=forgeUI.dismantleIds.filter(id=>id!==b.dataset.forgeDeselect);
      forgeUI.dismantlePruned=false;renderPanel();return;
    }
    b=e.target.closest('[data-forge-dismantle-page]');if(b&&!b.disabled){forgeUI.dismantlePage+=Number(b.dataset.forgeDismantlePage);renderPanel();return;}
    b=e.target.closest('[data-forge-reforge-page]');if(b&&!b.disabled){forgeUI.reforgePage=(forgeUI.reforgePage||0)+Number(b.dataset.forgeReforgePage);renderPanel();$('dialogBody').querySelector('[data-forge-reforge-page]:not([disabled])')?.focus({preventScroll:true});return;}
    b=e.target.closest('[data-forge-page]');if(b&&!b.disabled){forgeUI.page+=Number(b.dataset.forgePage);renderPanel();return;}
    b=e.target.closest('[data-forge-list]');if(b){forgeUI.list=!forgeUI.list;forgeUI.page=0;forgeUI.pearlPage=0;renderPanel();return;}
    b=e.target.closest('[data-forge-pearl-page]');if(b&&!b.disabled){
      const kind=b.dataset.forgePearlKind,key=kind==='imbue'?'imbuePage':'pearlPage';
      forgeUI[key]=(forgeUI[key]||0)+Number(b.dataset.forgePearlPage);renderPanel();
      $('dialogBody').querySelector('[data-forge-pearl-kind="'+kind+'"]:not([disabled])')?.focus({preventScroll:true});return;
    }
    b=e.target.closest('[data-forge-clear]');if(b){forgeUI[fusionSlotKey()]=Array(5).fill(null);forgeOutcome=null;renderPanel();return;}
    b=e.target.closest('[data-fusion-slot-index]');if(b){forgeUI[fusionSlotKey()][Number(b.dataset.fusionSlotIndex)]=null;forgeOutcome=null;renderPanel();return;}
    b=e.target.closest('[data-forge-auto]');if(b){
      const f=forgeUI.filters;const candidates=game.inventory.filter(i=>MareForge.isGear(i,itemDefs)&&!i.locked&&!i.binding&&!i.boundToCharacter&&!i.sockets.some(Boolean)&&!['legendary','supreme'].includes(i.rarity)&&(!f.rarity||i.rarity===f.rarity)&&(!f.slot||itemBase(i).slot===f.slot)&&(!f.search||itemBase(i).name.toLocaleLowerCase('pt-BR').includes(f.search.toLocaleLowerCase('pt-BR'))));
      const rarity=candidates.find(i=>candidates.filter(x=>x.rarity===i.rarity).length>=(i.rarity==='epic'?5:MareForge.equipmentFusionCount))?.rarity;
      forgeUI.fusionIds=rarity?candidates.filter(i=>i.rarity===rarity).sort((a,b)=>a.plus-b.plus||a.level-b.level).slice(0,rarity==='epic'?5:MareForge.equipmentFusionCount).map(i=>i.id):Array(MareForge.equipmentFusionCount).fill(null);forgeOutcome=rarity?null:{type:'fuseEquipment',success:false,message:'Não há equipamentos suficientes da mesma raridade nos filtros atuais.'};renderPanel();return;
    }
    b=e.target.closest('[data-forge-pearl]');if(b){forgeUI.pearlItemId=b.dataset.forgePearl;renderPanel();return;}
    b=e.target.closest('[data-forge-fusion-pearl]');if(b){if(b.getAttribute('aria-disabled')!=='true')addFusionMaterial(b.dataset.forgeFusionPearl);return;}
    b=e.target.closest('[data-forge-socket]');if(b){forgeUI.socket=Number(b.dataset.forgeSocket);renderPanel();return;}
    b=e.target.closest('[data-forge-action]');if(b&&!b.disabled){
      const item=forgeTarget(),command={type:b.dataset.forgeAction,itemId:b.dataset.forgeAction==='dismantle'?undefined:item?.id,expectedSeq:Number(b.dataset.forgeSeq),pearlItemId:forgeUI.pearlItemId,pearlId:forgeUI.fusionId,socket:b.dataset.forgeRemove!==undefined?Number(b.dataset.forgeRemove):forgeUI.socket,line:Number(b.dataset.forgeLine),itemIds:[...(b.dataset.forgeAction==='dismantle'?forgeUI.dismantleIds:b.dataset.forgeAction==='fuse'?forgeUI.pearlFusionIds:forgeUI.fusionIds.filter(Boolean))],slot:forgeUI.outputSlot};
      if(command.type==='transfer'){command.itemId=forgeUI.transferSourceId;command.targetItemId=forgeUI.transferTargetId;command.medalItemId=MareForge.transferPlan(game,command.itemId,command.targetItemId,itemDefs).medal?.id;}
      if(command.type==='upgrade')for(const key of ['successItemId','protectionItemId'])if(forgeUI[key])command[key]=forgeUI[key];
      const ownerId=ONLINE_GAME?.data?.character?.id||game.characterId;
      let transferTerms=null;
      const describe=()=>{
        if(command.type!=='transfer')command.expectedSeq=game.forgeSeq;
        const m=MareOperationSummary.forge(game,command,itemDefs);
        if(command.type==='transfer'){
          if(transferTerms!==null&&m.termsFingerprint!==transferTerms)m.error='A origem, o destino ou o custo mudou. Feche esta confirmação e revise a transferência.';
          transferTerms??=m.termsFingerprint;
        }
        if(ownerId!==(ONLINE_GAME?.data?.character?.id||game.characterId))m.error='O personagem mudou. Abra a Forja deste personagem para continuar.';
        else if(ONLINE_GAME){if(!ONLINE_GAME.available)m.error='Conexão interrompida. Aguardando reconexão.';else if(!ONLINE_GAME.controlled)m.error='Assuma o controle deste personagem antes de continuar.';else if(ONLINE_GAME.busy||ONLINE_GAME.pending)m.error='Aguardando a confirmação do servidor.';else if(ONLINE_GAME.data?.online.combat.status==='active')m.error='Conclua o combate antes de usar a Forja.';}
        return m;
      },summary=describe();
      showConfirmation(summary.title,command.type==='dismantle'?'Confira os equipamentos que serão destruídos e os fragmentos que você vai receber.':'Confira o equipamento e os recursos desta operação.',()=>{
        if(['repair','repairAll'].includes(command.type))command.quote=MareForge.repairPlan(game,command.type,command.itemId,itemDefs).items.map(({item,cost})=>({id:item.id,cost}));
        return runForgeOperation(command);
      },summary.acceptLabel,false,describe);return;
    }
    b=e.target.closest('[data-open-imbue]');if(b){forgeUI.tab='imbue';forgeUI.pearlItemId=b.dataset.openImbue;openPanel('forge');return;}
    b=e.target.closest('[data-forge-slot]');if(b){forgeSlot=b.dataset.forgeSlot;renderPanel();return;}
    b=e.target.closest('[data-forge]');if(b){forgeItem(b.dataset.forge);return;}
    b=e.target.closest('[data-mode]');if(b){if(['modes','map','prison','dungeons'].includes(b.dataset.mode))openPanel(b.dataset.mode);return;}
    b=e.target.closest('[data-dungeon-select]');if(b&&currentPanel==='dungeons'){selectedDungeon=b.dataset.dungeonSelect;renderPanel();return;}
    b=e.target.closest('[data-dungeon-enter]');if(b&&!b.disabled){enterBossDungeon(b.dataset.dungeonEnter);return;}
    b=e.target.closest('[data-form-weapon]');if(b&&!b.disabled){
      const type=b.dataset.formWeapon,recipe=MareForge.weaponRecipe(type);
      if(recipe){
        const command={type,expectedSeq:game.forgeSeq},title='Formar arma '+recipe.label;
        showConfirmation(title,'Confira os materiais e o resultado.',()=>runForgeOperation(command),title.toLocaleUpperCase('pt-BR'),false,()=>MareOperationSummary.forge(game,command,itemDefs));
      }
      return;
    }
    b=e.target.closest('[data-form-akuma]');if(b&&!b.disabled){const seq=Number(b.dataset.formAkuma),rank=b.dataset.formRank,plan=MareBossDungeons.formationPlan(game,rank);if(!plan||plan.remaining)return;showConfirmation('Formar Akuma Rank '+rank,plan.recipe.quantity+' fragmentos serão consumidos. A fruta será '+(plan.bound?'vinculada a este personagem.':'negociável.'),()=>formDungeonAkuma(seq,rank),'FORMAR AKUMA');return;}
    b=e.target.closest('[data-akuma-reveal-open]');if(b){openPanel('akuma-reveal');return;}
    b=e.target.closest('[data-akuma-reveal-continue]');if(b){if(ONLINE_GAME){void onlineItemCommand('dungeon.acknowledge',{itemId:b.dataset.akumaRevealContinue}).then(ok=>{if(ok)openPanel('inventory');});return;}const r=MareBossDungeons.acknowledge(game,b.dataset.akumaRevealContinue,persistDungeonState);if(r.ok){game=r.state;openPanel('inventory');}else toast(r.message,'danger');return;}
    if(e.target.closest('[data-prison-prepare]')){if(ONLINE_GAME){void onlineItemCommand('prison.prepare',{floor:prisonFloor});return;}if(impelRun?.preparationPending)startImpelFloor();else ensurePrisonEncounter(prisonFloor);renderPanel();return;}
    b=e.target.closest('[data-prison-floor]');if(b&&currentPanel==='prison'&&!b.disabled){const f=Number(b.dataset.prisonFloor);if(MarePrison.canInspect(game,f)){prisonFloor=f;renderPanel();$('dialogBody').querySelector('[data-prison-floor="'+f+'"]')?.focus({preventScroll:true});}return;}
    if(e.target.closest('[data-prison-continue]')){if(currentPanel==='prison'&&impelRun)closePanel();return;}
    if(e.target.closest('[data-prison-enter]')){enterImpelDown(prisonFloor);return;}
    if(e.target.closest('[data-prison-retry]')){persistImpelVictory();return;}
    if(e.target.closest('[data-prison-exit]')){returnLobby();return;}
    b=e.target.closest('[data-prison-claim-all]');if(b&&!b.disabled){void claimAllImpelRewards();return;}
    b=e.target.closest('[data-prison-claim]');if(b&&!b.disabled){void claimImpelMilestone(Number(b.dataset.prisonClaim));return;}
    b=e.target.closest('[data-prison-step]');if(b&&currentPanel==='prison'&&!b.disabled){const floor=prisonFloor+Number(b.dataset.prisonStep);if(MarePrison.canInspect(game,floor)){prisonFloor=floor;renderPanel();$('dialogBody').querySelector('[data-prison-step="'+b.dataset.prisonStep+'"]:not(:disabled)')?.focus({preventScroll:true});}return;}
    b=e.target.closest('[data-voyage-region]');if(b){selectVoyageRegion(b.dataset.voyageRegion);return;}
    b=e.target.closest('[data-island]');if(b){const island=MareArchipelago.get(b.dataset.island);if(island&&island.region===voyageUI.region){voyageUI.selected=island.id;renderPanel();const card=$('dialogBody').querySelector('[data-island="'+island.id+'"]');if(matchMedia('(max-width:760px)').matches)$('dungeonName')?.focus();else card?.focus({preventScroll:true});}return;}
    b=e.target.closest('[data-voyage-back]');if(b){const previous=voyageUI.selected;voyageUI.selected=null;renderPanel();$('dialogBody').querySelector('[data-island="'+previous+'"]')?.focus();return;}
    b=e.target.closest('[data-travel-island]');if(b){const island=MareArchipelago.get(b.dataset.travelIsland);if(currentPanel==='map'&&!b.disabled&&island&&island.id===voyageUI.selected&&MareArchipelago.canTravel(island.id,game.level)){b.disabled=true;requestWorldTravel(island.area);}return;}

    b=e.target.closest('[data-haki-node]');if(b){hakiSelected=b.dataset.hakiNode;renderPanel();return;}
    b=e.target.closest('[data-haki-invest]');if(b&&!b.disabled&&!hakiInvesting){const id=b.dataset.hakiInvest,seq=Number(b.dataset.hakiSeq),node=MareHakiProgression.byId[id];showConfirmation('Confirmar graduação','Confira a graduação e os fragmentos deste ramo.',async()=>{if(hakiInvesting)return;hakiInvesting=true;try{if(ONLINE_GAME)return await onlineItemCommand('haki.invest',{nodeId:id,expectedSeq:seq});const r=MareHakiProgression.invest(game,id,seq,itemDefs,next=>{if(node.final)Object.assign(next,MareAchievements.record(next,'hakiUnlocked',node.branch));localStorage.setItem(STORAGE_KEY,JSON.stringify(next));return true;});if(r.ok){game=r.state;toast(r.message,'good');}else toast(r.message,'danger');renderPanel();updateUI();return r.ok;}finally{hakiInvesting=false;}},'INVESTIR',false,()=>MareOperationSummary.haki(game,id,seq,itemDefs));return;}
    b=e.target.closest('[data-use-point-reset]');if(b){if(!b.disabled)requestPointReset(b.dataset.usePointReset);return;}
    b=e.target.closest('[data-use-xp-boost],[data-use-drop-boost]');
    if(b){
      if(b.disabled)return;
      const drop=!!b.dataset.useDropBoost,id=b.dataset.useDropBoost||b.dataset.useXpBoost,quantity=selectedStackQuantity(b);
      if(quantity===null)return;
      if(ONLINE_GAME){void onlineItemCommand(drop?'items.use-drop-boost':'items.use-xp-boost',{itemId:id,quantity});return;}
      const item=game.inventory.find(i=>i.id===id),def=item&&itemBase(item);
      if(drop||!item||item.locked||def.kind!=='xp-boost'||suppressSave||!saveWriter.owner)return;
      const now=Date.now(),percent=def.boostPercent??100;
      if(game.xpBoostUntil>now&&percent!==(game.xpBoostPercent??100))return;
      const inventory=MareInventoryBatch.consume(game.inventory,id,quantity);
      if(!inventory)return;
      const next={...game,xpBoostUntil:Math.max(now,game.xpBoostUntil||0)+quantity*MareContracts.dailyRules.boostMs,xpBoostPercent:percent,inventory};
      if(persistDungeonState(next)){game=next;updateUI();renderPanel();}
      return;
    }
    b=e.target.closest('[data-use-haki-book]');if(b){const id=b.dataset.useHakiBook;showConfirmation('Despertar o Haki?','O Livro da Vontade será consumido e o acesso às árvores de Haki será liberado. Cada habilidade ativa exige concluir seu ramo.',()=>consumeHakiBook(id),'DESPERTAR',false,()=>MareOperationSummary.consumable(game,id,itemDefs,'haki-book'));return;}
    b=e.target.closest('[data-haki-toggle]');if(b){toggleHaki(b.dataset.hakiToggle);return;}
    b=e.target.closest('[data-haki-cast]');if(b){castHakiKing();return;}
    b=e.target.closest('[data-open-epic-box]');if(b&&!b.disabled){const id=b.dataset.openEpicBox;showConfirmation('Abrir Caixa de Equipamento Épico?','A caixa concede um equipamento Épico vinculado com potencial 70%.',async()=>{if(ONLINE_GAME)return onlineItemCommand('items.open-box',{itemId:id});const result=MareBossDungeons.openEpicBox(game,id,itemDefs);if(!result.ok)return toast(result.message,'danger');if(!persistDungeonState(result.state))return;game=result.state;selectedItem=result.item.id;updateUI();renderPanel();},'ABRIR CAIXA');return;}
    b=e.target.closest('[data-open-forge-transfer]');if(b&&!b.disabled){resetTransferSelection();forgeUI.tab='transfer';forgeUI.selectionOpen=true;openPanel('forge');return;}
    b=e.target.closest('[data-open-forge-booster]');if(b&&!b.disabled){const item=game.inventory.find(i=>i.id===b.dataset.openForgeBooster),def=item&&itemBase(item);if(def?.kind==='forge-booster'&&!item.locked&&MareBossDungeons.owner(item,game)){forgeUI.tab='upgrade';forgeUI[def.forgeEffect+'ItemId']=item.id;openPanel('forge');}return;}
    b=e.target.closest('[data-open-reward-box]');if(b&&!b.disabled){
      const id=b.dataset.openRewardBox,item=game.inventory.find(i=>i.id===id),def=item&&itemBase(item),quantity=selectedStackQuantity(b);
      if(quantity!==null&&item&&!item.locked&&['berry-box','equipment-box'].includes(def.kind))showConfirmation(quantity===1?'Abrir '+def.name+'?':'Abrir '+quantity+' caixas?',def.description,()=>openRewardBox(id,quantity),'ABRIR',false);
      return;
    }
    b=e.target.closest('[data-open-pearl-box]');
    if(b&&!b.disabled){
      const id=b.dataset.openPearlBox,item=game.inventory.find(i=>i.id===id);
      const quantity=selectedStackQuantity(b);
      if(quantity===null)return;
      if(item&&itemBase(item).kind==='pearl-box'&&!item.locked){
        showConfirmation(quantity===1?'Abrir caixa de pérolas?':'Abrir '+quantity+' caixas de pérolas?',
          'Você recebe uma pérola sorteada por caixa aberta.',()=>openPearlBox(id,quantity),'CONFIRMAR',false);
      }
      return;
    }
    b=e.target.closest('[data-export]');if(b){exportSave();return;}
    b=e.target.closest('[data-import]');if(b){let input=$('saveImport');input.addEventListener('change',()=>{if(input.files[0])importSave(input.files[0]);},{once:true});input.click();return;}
    b=e.target.closest('[data-reset]');if(b){showConfirmation('Recomeçar aventura?','Seu personagem salvo neste navegador será apagado. Exporte o save em Configurações antes de continuar.',()=>{localStorage.removeItem(STORAGE_KEY);suppressSave=true;location.reload();});return;}
  });
  $('dialogBody').addEventListener('change',e=>{if(currentPanel!=='dungeons'||!e.target.matches('[data-dungeon-picker]')||!Object.hasOwn(MareBossDungeons.byId,e.target.value))return;selectedDungeon=e.target.value;renderPanel();});
  $('dialogBody').addEventListener('change',e=>{if(ONLINE_GAME)return;const key=e.target.dataset.prisonOption;if(currentPanel!=='prison'||!['autoAdvance','pauseBeforeBoss'].includes(key))return;const next=MarePrison.migrate(game);next.impelDown.options[key]=e.target.checked;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));game=next;}catch{e.target.checked=game.impelDown.options[key];toast('Não foi possível salvar a preferência.','danger');}});
  $('dialogBody').addEventListener('error',e=>{if(e.target.matches('[data-monster-preview]')){const frame=e.target.closest('.dungeon-monster');frame.dataset.state='unavailable';frame.innerHTML=monsterUnavailable();}},true);
  let fusionDragToken='';
  $('dialogBody').addEventListener('dragstart',e=>{const fruit=e.target.closest('[data-fruit-drag]');if(fruit){e.dataTransfer.setData('application/x-mare-fruit',fruit.dataset.fruitDrag);e.dataTransfer.effectAllowed='move';return;}const tile=e.target.closest('[data-fusion-drag]');if(!tile)return;fusionDragToken=tile.dataset.fusionDrag;e.dataTransfer.setData('application/x-mare-fusion',fusionDragToken);e.dataTransfer.effectAllowed='copy';});
  $('dialogBody').addEventListener('dragover',e=>{const fruitSlot=e.target.closest('[data-inv-slot="akuma_no_mi"]');if(fruitSlot){e.preventDefault();fruitSlot.classList.add('fruit-drop-target');e.dataTransfer.dropEffect='move';return;}const slot=e.target.closest('[data-fusion-slot-index]');if(!slot)return;e.preventDefault();const valid=!!fusionAddition(fusionDragToken,Number(slot.dataset.fusionSlotIndex));slot.classList.toggle('drop-valid',valid);slot.classList.toggle('drop-invalid',!valid);e.dataTransfer.dropEffect=valid?'copy':'none';});
  $('dialogBody').addEventListener('dragleave',e=>{e.target.closest('[data-inv-slot="akuma_no_mi"]')?.classList.remove('fruit-drop-target');e.target.closest('[data-fusion-slot-index]')?.classList.remove('drop-valid','drop-invalid');});
  $('dialogBody').addEventListener('drop',e=>{const fruitSlot=e.target.closest('[data-inv-slot="akuma_no_mi"]');if(fruitSlot){e.preventDefault();fruitSlot.classList.remove('fruit-drop-target');const id=e.dataTransfer.getData('application/x-mare-fruit');if(id)equipItem(id);return;}const slot=e.target.closest('[data-fusion-slot-index]');if(!slot)return;e.preventDefault();slot.classList.remove('drop-valid','drop-invalid');const token=e.dataTransfer.getData('application/x-mare-fusion');addFusionMaterial(token,Number(slot.dataset.fusionSlotIndex));fusionDragToken='';});
  $('dialogBody').addEventListener('dragend',()=>{fusionDragToken='';document.querySelectorAll('.drop-valid,.drop-invalid').forEach(el=>el.classList.remove('drop-valid','drop-invalid'));});
  $('dialogBody').addEventListener('change',e=>{if(e.target.id==='attributeBuildProfile'){if(e.target.value)void saveAttributeBuild(e.target.value,false);return;}if(e.target.id==='attributeAuto'){void saveAttributeBuild(game.attributeBuild.profile,e.target.checked);return;}if(e.target.matches('[data-forge-filter]')){forgeUI.filters[e.target.dataset.forgeFilter]=e.target.value;forgeUI.page=0;renderPanel();}if(e.target.matches('[data-forge-pearl-filter]')){forgeUI.pearlFilters[e.target.dataset.forgePearlFilter]=e.target.value;forgeUI.pearlPage=0;renderPanel();}if(e.target.id==='forgeOutputSlot'){forgeUI.outputSlot=e.target.value;renderPanel();}});
  $('dialogBody').addEventListener('input',e=>{if(['forgeSearch','forgePearlSearch'].includes(e.target.id)){const id=e.target.id,pos=e.target.selectionStart;(id==='forgeSearch'?forgeUI.filters:forgeUI.pearlFilters).search=e.target.value;forgeUI.page=0;forgeUI.pearlPage=0;renderPanel();const input=$(id);input.focus();input.setSelectionRange(pos,pos);}});
  $('returnLobby').addEventListener('click',returnLobby);
  $('navLobby').addEventListener('click',()=>{if(scene!=='lobby')returnLobby();});
  $('navHunt').addEventListener('click',()=>openPanel('modes'));
  $('chatForm').addEventListener('submit',e=>{e.preventDefault();if(socialUI?.submitChat())return;let msg=$('chatInput').value.trim();if(!msg)return;log('Anotação local: '+msg,'local-note');$('chatInput').value='';});
  // Controles de inventário: preservam o foco ao filtrar a mochila.
  $('dialogBody').addEventListener('input',e=>{
    if(e.target.id!=='invSearch'||currentPanel!=='inventory')return;
    const pos=e.target.selectionStart??e.target.value.length;
    inventoryUI.query=e.target.value;inventoryUI.page=0;renderPanel();
    const next=$('invSearch');if(next){next.focus();next.setSelectionRange(pos,pos);}
  });
  document.addEventListener('change',e=>{if(e.target.id==='factionInspectionDirection')showcaseDirection=e.target.value;});
  $('dialogBody').addEventListener('change',e=>{
    if(currentPanel==='character'&&e.target.id==='healThreshold'){if(ONLINE_GAME){void onlineItemCommand('profile.preferences',{healThreshold:Number(e.target.value)});return;}game.preferences.healThreshold=clamp(Number(e.target.value),.25,.90);saveGame();return;}
    if(currentPanel!=='inventory')return;
    if(e.target.id==='inventory-batch-rarity'){
      if(inventorySelection.active&&selectInventoryBatch(e.target.value)){
        renderPanel();$('inventory-batch-rarity')?.focus({preventScroll:true});
      }
      return;
    }
    if(e.target.id==='invCategory'){inventoryUI.category=e.target.value;inventoryUI.page=0;renderPanel();}
    if(e.target.id==='invSort'){inventoryUI.sort=e.target.value;inventoryUI.page=0;renderPanel();}
    if(e.target.id==='invRarity'){inventoryUI.rarity=e.target.value;inventoryUI.page=0;renderPanel();}
    if(e.target.id==='invHideProfile'){if(ONLINE_GAME){void onlineItemCommand('profile.preferences',{hideItems:e.target.checked});return;}game.preferences=game.preferences||{};game.preferences.hideItems=e.target.checked;saveGame();renderPanel();}
  });
  document.addEventListener('click',event=>{if(event.target.closest('[data-profile-title]'))void chooseDisplayTitle();});
  const cobyDialog=$('cobyOfferDialog'),cobyTrigger=$('cobyOfferOpen'),cobyArt=$('cobyOfferArt');
  const cobyBuy=$('cobyOfferBuy'),cobyStatus=$('cobyOfferStatus');
  const vipBadge=$('hudVip'),vipLevelGroup=vipBadge?.parentElement;
  if(vipLevelGroup){
    const mobileWallet=vipLevelGroup.closest('.nautical-profile').querySelector('.hud-resources');
    const placeVip=()=>{if(mobileHud.matches)mobileWallet.append(vipBadge);else vipLevelGroup.prepend(vipBadge);};
    mobileHud.addEventListener('change',placeVip);
    placeVip();
  }
  const cobyOffer=MareVisualCompleto.cobyOffer;
  let cobyBuying=false;
  const cobyPriceLabel=cobyOffer.price.toLocaleString('pt-BR')+' Berry';
  $('cobyOfferPrice').textContent=cobyPriceLabel;
  cobyBuy.setAttribute('aria-label','Comprar Coby por '+cobyPriceLabel);
  function cobyFeedback(text,error=false){
    cobyStatus.textContent=text;cobyStatus.dataset.error=String(error);
  }
  cobyArt.addEventListener('load',()=>{if(!cobyBuying){cobyFeedback('');cobyBuy.disabled=false;}});
  cobyArt.addEventListener('error',()=>{cobyBuy.disabled=true;cobyFeedback('Não foi possível carregar a oferta. Reabra a janela para tentar de novo.',true);});
  cobyTrigger.addEventListener('click',()=>{
    if(!game||cobyDialog.open)return;
    keys.clear();
    if(!cobyBuying)cobyFeedback(ONLINE_GAME?.pending?.action==='items.buy-coby'?'Aguardando a confirmação da compra…':'');
    if(!cobyArt.complete||!cobyArt.naturalWidth)cobyArt.src=cobyArt.dataset.src;
    cobyBuy.disabled=cobyBuying||!cobyArt.naturalWidth;
    cobyDialog.showModal();
  });
  $('cobyOfferClose').addEventListener('click',()=>cobyDialog.close());
  cobyDialog.addEventListener('keydown',event=>{
    if(event.repeat&&[' ','Enter'].includes(event.key))event.preventDefault();
    event.stopPropagation();
  });
  cobyBuy.addEventListener('click',async()=>{
    if(!game||!cobyDialog.open||cobyBuying||cobyBuy.disabled)return;
    if(ONLINE_GAME?.pending?.action==='items.buy-coby'){
      cobyFeedback('Aguardando a confirmação da compra.');return;
    }
    cobyBuying=true;cobyBuy.disabled=true;cobyFeedback('Processando a compra…');
    const price=cobyOffer.price;
    try{
      if(ONLINE_GAME){
        await ONLINE_GAME.command('items.buy-coby',{});
        syncOnlineGame();
      }else{
        const def=itemDefs.find(item=>item.id===cobyOffer.itemId);
        if(!def)throw {code:'loot_catalog_unavailable'};
        if(game.inventory.length>=BAG_CAPACITY)throw {code:'inventory_full'};
        if(game.gold<price)throw {code:'gold_insufficient'};
        if(suppressSave||!saveWriter.owner)throw {code:'control_required'};
        const next=observeAchievements({...game,gold:game.gold-price,inventory:[newItem(def),...game.inventory]});
        localStorage.setItem(STORAGE_KEY,JSON.stringify(next));
        game=next;
      }
      if(cobyDialog.open)cobyDialog.close();
      updateUI();
      toast('Coby — Visual Completo enviado à mochila.','good');
    }catch(error){
      const messages={
        gold_insufficient:'Você precisa de '+cobyPriceLabel+' para comprar este visual.',
        inventory_full:'Mochila cheia. Libere um espaço antes de comprar.',
        control_required:'Assuma o controle deste personagem para comprar.',
        state_version_conflict:'Seu saldo ou inventário foi atualizado. Confira e tente novamente.',
      };
      if(ONLINE_GAME?.pending?.action==='items.buy-coby')cobyFeedback('Aguardando a confirmação da compra.');
      else cobyFeedback(messages[error?.code]||'Não foi possível concluir a compra. Tente novamente.',true);
    }finally{
      cobyBuying=false;cobyBuy.disabled=!cobyArt.naturalWidth;
    }
  });

  $('btnHelp')?.addEventListener('click',()=>openPanel('help'));$('closePanel').addEventListener('click',closePanel);$('panelOverlay').addEventListener('click',e=>{if(e.target===$('panelOverlay')&&currentPanel!=='trade')closePanel();});
  window.addEventListener('online',()=>lobby96.retryWorldVisual());
  canvas.addEventListener('pointerdown',(event)=>{if(event.button!==0||!game||!session||mapArtState()!=='ready')return;let rect=canvas.getBoundingClientRect();
    const point=camera.screenToWorld((event.clientX-rect.left)*W/rect.width,(event.clientY-rect.top)*H/rect.height);
    const {x,y}=point;
    if(dungeonRun){const c=MareQuestDungeonWorld.chest,b=c.bounds;if(x>=b.x-12&&x<=b.x+b.w+12&&y>=b.y-12&&y<=b.y+b.h+12){if(MareBossDungeons.status(game,dungeonRun.id)!=='pending'){toast('Derrote o adversário desta masmorra primeiro.');return;}if(Math.hypot(world.hero.x-c.x,world.hero.y-c.y)<=c.radius)claimDungeonChest();else walkTo({x:c.x,y:c.y},{kind:'dungeon-chest',x:c.x,y:c.y});return;}}

    if(isDuelCombat()){const rival=livingMobs().find(m=>m.source==='duel'&&Math.abs(m.x-x)<32&&y>=m.y-110&&y<=m.y+10);if(rival){manualDuelAttack(rival);return;}}
    if(hoyaActive()){commandHoya(point);return;}
    if((scene==='hunt'||isOnlinePvpCombat())&&MareAkuma.itemData(game.equipment?.akuma_no_mi,itemDefs)?.id===MareRankCExpansion.rules.kobu.id)session.kobuGround={x,y};
    if(scene==='lobby'){
      const portal=globalThis.MareLobby?.portals.find(p=>Math.hypot(p.x-x,p.y-y)<p.radius);
      if(portal){walkTo(portal,portal);return;}
      const npc=npcs.find(n=>npcPointerHit(n,x,y,event.pointerType));
      if(!npc){walkTo(point);return;}
      const approach={x:npc.x-34,y:npc.y+13};
      const canInteract=!ONLINE_GAME?.data?.online.world||ONLINE_GAME.controlled&&!ONLINE_GAME.busy&&!ONLINE_GAME.pending;
      if(canInteract&&distance(world.hero,approach)<5)activateNPC(npc);
      else walkTo(approach,npc);
      return;
    }
    if(activeMap().id===MareChroniclesWorld.MAP_ID){const point=MareChroniclesWorld.exit;if(Math.hypot(x-point.x,y-point.y)<42){walkTo({...point},{...point,kind:'return'});return;}}
    if(activeMap().id==='good-valley'){const point=activeMap().returnPoint;if(point&&Math.hypot(x-point.x,y-point.y)<(point.radius||56)){walkTo({...point},{...point,kind:'return'});return;}}
    if(activeMap().id==='dawn'){const point=activeMap().returnPoint||MareDawn.returnPoint;if(Math.hypot(x-point.x,y-point.y)<(point.radius||42)){walkTo({...point},{...point,kind:'return'});return;}}
    if((MareMapExports.get(activeMap().id)||MareSkypiea.has(activeMap().id))&&activeMap().returnPoint&&Math.hypot(x-activeMap().returnPoint.x,y-activeMap().returnPoint.y)<(activeMap().returnPoint.radius||42)){walkTo({...activeMap().returnPoint},{...activeMap().returnPoint,kind:'return'});return;}
    if(['orange','loguetown','alabasta'].includes(activeMap().id)&&Math.hypot(x-activeMap().returnPoint.x,y-activeMap().returnPoint.y)<42){walkTo({...activeMap().returnPoint},{...activeMap().returnPoint,kind:'return'});return;}
    if(activeMap().id==='embers'&&Math.hypot(x-MareEmber.returnPoint.x,y-MareEmber.returnPoint.y)<42){walkTo({...MareEmber.returnPoint},{...MareEmber.returnPoint,kind:'return'});return;}
    const target=livingMobs().find(m=>['god-valley','duel'].includes(m.source)?Math.abs(m.x-x)<28&&y>=m.y-100&&y<=m.y+8:monsterPointerHit(m,x,y));
    if(target){if(ONLINE_GAME?.data?.online.battle){void onlineWorldCommand('battle.target',{targetId:target.id});return;}world.target=target;autoPlay=true;if(isArchipelagoHunt())archipelagoAutoPlay=true;travelPath=[];lobbyDestination=null;rejectedTargets.delete(target.id);updateUI();return;}
    walkTo(point);
  });

  window.addEventListener('keydown',(e)=>{
    if(document.querySelector('#duelDialog[open]')||e.target.closest('#duelNotices,#duelHud')||cobyDialog.open||e.target===cobyTrigger&&[' ','Enter'].includes(e.key)||e.target.closest('#kaizokuGuide')||([' ','Enter'].includes(e.key)&&e.target.closest('#hudSettingsShortcut,#hudLayoutDone,.hud-move-handle')))return;
    if(e.key==='F9'&&DEV_ACTIVE){e.preventDefault();paperDollDebug=!paperDollDebug;return;}
    if([' ','Enter'].includes(e.key)&&document.activeElement?.matches('[data-headgear-visibility],[data-forge-booster],.forge-booster-help > summary'))return;
    const isTyping=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||document.activeElement?.isContentEditable;
    if(e.key==='Escape'){
      if(guide.minimized()&&currentPanel!=='settings')return;
      if(hudApp.hasAttribute('data-hud-organizing')){finishHudOrganization();return;}
      if(!$('socialQuickMenu').classList.contains('hidden')){e.preventDefault();$('socialQuickMenu').classList.add('hidden');$('socialMenuTrigger').setAttribute('aria-expanded','false');$('socialMenuTrigger').focus();return;}
      if(!$('startOverlay').classList.contains('hidden'))return;
      if(!$('characterQuickMenu').classList.contains('hidden')){e.preventDefault();closeCharacterMenu(true);return;}
      if(!$('modesQuickMenu').classList.contains('hidden')){e.preventDefault();closeModesMenu(true);return;}
      if(!$('captainQuickMenu').classList.contains('hidden')){e.preventDefault();closeCaptainMenu(true);return;}
      if(currentPanel){closePanel();return;}
      ['status','expedition','chat'].forEach(k=>toggleFloating(k,false));return;
    }
    if(currentPanel==='map'&&document.activeElement?.matches('[data-voyage-region]')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
      e.preventDefault();const tabs=[...$('voyageRegionTabs').querySelectorAll('button:not(:disabled)')],index=tabs.indexOf(document.activeElement);
      const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
      selectVoyageRegion(tabs[next].dataset.voyageRegion);return;
    }
    const activeQuickMenu=!$('socialQuickMenu').classList.contains('hidden')?$('socialQuickMenu'):!$('captainQuickMenu').classList.contains('hidden')?$('captainQuickMenu'):(!$('characterQuickMenu').classList.contains('hidden')?$('characterQuickMenu'):(!$('modesQuickMenu').classList.contains('hidden')?$('modesQuickMenu'):null));
    if(activeQuickMenu){
      const menu=activeQuickMenu,items=[...menu.querySelectorAll('[role="menuitem"]:not([hidden]):not(:disabled)')];
      if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
        e.preventDefault();
        const index=items.indexOf(document.activeElement);
        const next=e.key==='Home'?0:e.key==='End'?items.length-1:
          (index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
        items[next]?.focus({preventScroll:true});return;
      }
      if(e.key==='Tab'){closeCharacterMenu();closeModesMenu();closeCaptainMenu();$('socialQuickMenu').classList.add('hidden');$('socialMenuTrigger').setAttribute('aria-expanded','false');return;}
      if(['Enter',' '].includes(e.key)&&menu.contains(document.activeElement))return;
    }
    if(['modes','map','prison','character','dev','hunt','crew','utilities','warehouse','shop','forge'].includes(currentPanel)&&e.key==='Tab'){const items=[...$('panelOverlay').querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')].filter(b=>b.getClientRects().length);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}return;}
    if(['modes','map','prison','character','dev','hunt','crew','utilities','warehouse','shop','forge'].includes(currentPanel)&&['Enter',' '].includes(e.key)&&document.activeElement?.tagName==='BUTTON')return;
    if(document.activeElement?.closest('#characterPoster')&&['Enter',' '].includes(e.key))return;
    if(isTyping||!game||!session||!$('startOverlay').classList.contains('hidden'))return;
    const k=e.key.toLowerCase();
    if(guide.minimized()&&['i','m','p','f','c','l','o'].includes(k))return;
    if(['i','m','f','c','p','l','o','f8'].includes(k)){
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented||e.isComposing||document.querySelector('.confirmation-overlay'))return;
      if(k==='f8'&&!MareDev.ENABLED)return;
      e.preventDefault();
      const panel={i:'inventory',m:'modes',f:'utilities',c:'contracts',f8:'dev'}[k];
      if(panel){if(currentPanel===panel)closePanel();else openPanel(panel);return;}
      if(k==='p'){const characterOpen=currentPanel==='character';if(currentPanel)closePanel();if(!characterOpen)toggleCharacterMenu();return;}
      if(k==='l'){toggleFloating('chat');saveChatState();return;}
      if(k==='o'){toggleFloating('expedition');return;}
    }
    if(['arrowup','arrowdown','arrowleft','arrowright'].includes(k)&&(!currentPanel||guide.minimized())&&(!activeQuickMenu||guide.minimized())){e.preventDefault();if(autoPlay&&isArchipelagoHunt())return;keys.add(k);if(scene==='hunt'&&autoPlay){autoPlay=false;updateUI();}return;}
    if(['i','m','p','o','f','c','1','2','3','t','q',' '].includes(k))e.preventDefault();
    if(['h','j','k'].includes(k)){if(e.ctrlKey||e.metaKey||e.altKey)return;e.preventDefault();if(e.repeat||currentPanel||document.querySelector('.confirmation-overlay'))return;if(k==='k')castHakiKing();else toggleHaki(k==='h'?'armament':'observation');return;}
    if(currentPanel&&!guide.minimized())return;
    if(k==='t'){void toggleZoanTransform();return;}
    if(['1','2','3'].includes(k)){if(!e.repeat)void useFruitSkill(true,k);return;}
    if(k==='4'||k==='5'){if(!e.repeat)useSkill(Number(k)-4,true);return;}

    if((k==='q'||k==='e')&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();usePotion(true,k==='e'?'mana':'health');}
    if(k===' '&&isDuelCombat()){if(!e.repeat)manualDuelAttack();return;}
    if(k===' '&&scene==='hunt')$('autoToggle').click();
  });
  globalThis.GameDuel?.configure({drawPortrait:drawContactPortrait,releaseKeys:()=>keys.clear(),attack:()=>manualDuelAttack()});
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>{keys.clear();onlinePvpMovement=null;});
  let hiddenAt=0;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){keys.clear();onlinePvpMovement=null;if(!ONLINE_GAME)hiddenAt=Date.now();saveGame();}
    else {if(hiddenAt&&game&&session){const seconds=Math.min(45,(Date.now()-hiddenAt)/1000);for(let left=seconds;left>0;left-=.06)tick(Math.min(.06,left));hiddenAt=0;}lastTime=performance.now();updateUI();}
  });
  window.addEventListener('beforeunload',()=>saveGame());
  $('devLauncher').hidden=!MareDev.ENABLED;$('devLauncher').textContent=DEV_ACTIVE?'DEV ATIVO':'DEV';document.body.classList.toggle('dev-sandbox',DEV_ACTIVE);if(DEV_ACTIVE){document.title='[DEV] '+document.title;const badge=document.createElement('div');badge.className='dev-badge';badge.textContent='LABORATÓRIO · SAVE DE TESTE';document.body.append(badge);}
  if(ONLINE_GAME&&ONLINE_GAME.data.character){
    const character=ONLINE_GAME.data.character;selectedFaction=character.factionId;selectedClass=character.classId;
    game=MareOnlineGameUI.project(createGame(character.name,character.classId),ONLINE_GAME.data);applyOnlineEquipment();
    startGame();autoPlay=false;autoSkills=false;
    onlineUI=MareOnlineGameUI.mount(ONLINE_GAME,{inLobby:()=>scene==='lobby',openLobbyChannels:openLobbyChannelPicker,sync:syncOnlineGame,combat:enterOnlineCombat,close:closePanel,releaseKeys:()=>keys.clear(),message:text=>toast(text,'danger')});
    try{await ONLINE_GAME.acquire();}catch(error){if(error.code==='control_conflict'){if(confirm('Este personagem está sob controle de outra aba ou dispositivo. Assumir o controle aqui?'))await ONLINE_GAME.acquire(true).catch(e=>onlineUI.error(e));}else onlineUI.error(error);}
    if(ONLINE_GAME.controlled&&!ONLINE_GAME.data.online.originalInventory&&!ONLINE_GAME.pending){try{await ONLINE_GAME.command('items.initialize',{});}catch(error){onlineUI.error(error);}}
    if(ONLINE_GAME.controlled&&Object.hasOwn(ONLINE_GAME.data.online,'world')&&!ONLINE_GAME.data.online.world&&!['active','won'].includes(ONLINE_GAME.data.online.combat.status)&&!ONLINE_GAME.pending){try{await ONLINE_GAME.command('world.initialize',{});}catch(error){onlineUI.error(error);}}
    if(ONLINE_GAME.controlled&&ONLINE_GAME.data.online.battle===null&&ONLINE_GAME.data.online.world&&!['active','won'].includes(ONLINE_GAME.data.online.combat.status)&&!ONLINE_GAME.pending){try{await ONLINE_GAME.command('battle.start',{});}catch(error){onlineUI.error(error);}}
    syncOnlineGame();if(ONLINE_GAME.data?.online.combat.status==='active')enterOnlineCombat();
    getProfessionPanel();observeCrewIdentity();setInterval(observeCrewIdentity,20000);socialUI.start();marketUI.start();
    document.title='Maré Partida — Online';
    for(const id of [...(ONLINE_GAME.data.online.battle?[]:['skill1','skill2']),...(ONLINE_GAME.data.online.fruits?[]:['skill3','zoanTransform']),...(ONLINE_GAME.data.online.haki?[]:['hakiKing'])]){const button=$(id);if(button){button.disabled=true;button.title='Disponível em uma próxima etapa do modo online';}}
    document.body.classList.remove('online-session-loading');
  }else if(ONLINE_GAME){openCreation();document.body.classList.remove('online-session-loading');
  }else{
  const previous=loadGame();if(previous){game=previous;clearExpansion();let d=getDerived();game.hp=clamp(Number(game.hp)||1,0,d.maxHP);game.energy=clamp(Number(game.energy)||0,0,d.maxEnergy);startGame();toast('Bem-vindo de volta, '+game.name+'!','good');}else{$('startOverlay').classList.remove('hidden');openCreation();$('characterName').focus();}
  }
  loading?.finish();
  function showGuideWhenReady(){
    if(!game)return false;
    MareUI.restoreWindows();
    return guide.offer();
  }
  guideReady=true;
  const guideOffered=showGuideWhenReady();
  const enteringCharacter=ONLINE_GAME?.data?.character;
  if(!guideOffered&&!guide.minimized()&&enteringCharacter&&/^\/game\/?$/.test(location.pathname)&&ONLINE_GAME.controlled&&
    scene==='lobby'&&ONLINE_GAME.data.online.world?.mapId==='lobby'&&!currentPanel&&
    !MarePlayerHub.welcomeHidden(enteringCharacter.id)){
    openMorganJournal('welcome');
  }
  // Diagnóstico somente leitura para testes de regressão da demo local.
  if(DEV_ACTIVE)window.__marePaperDollDebug=()=>lobby96.snapshot();
  window.__mareDiagnostics=()=>({visualCompleto:MareVisualCompletoRenderer.snapshot(),onlineSampledAt:world.hero.onlineSampledAt??null,sharedLobby:{players:sharedLobbyPlayers().map(p=>({name:p.name,x:p.x,y:p.y})),...lobby96.peerVisual()},dev:{active:DEV_ACTIVE,key:STORAGE_KEY,options:game?.devOptions},akuma:{rankA:{room:session?.rankA?.room,jobs:(session?.rankA?.jobs||[]).map(j=>({kind:j.kind,started:j.started,hit:j.hit})),active:MareRankA.roomActive(session?.rankA,world.time),dome:MareRankA.domeActive(session?.rankA,world.time),expansion:session?.rankA?.expansion?{jobs:session.rankA.expansion.jobs.length,fields:session.rankA.expansion.fields.length,dots:session.rankA.expansion.dots.length}:null},rankC:{horuActive:horuBuffActive(),horuUntil:session?.horuBuffUntil||0,speedUntil:world.hero.horuSpeedUntil||0,shots:(session?.rankCProjectiles||[]).map(p=>({...p})),marks:world.mobs.filter(m=>MareRankC.marked(m)).map(m=>({id:m.id,until:m.matoMarkUntil,charges:m.matoCharges}))},registered:MareAkuma.registered(game),equipped:game?.equipment?.akuma_no_mi?.id||null,current_fruit_vfx,cooldowns:{...game?.fruitCooldowns},combatVfx:{backend:combatVfxBackend,projectiles:(session?.combatProjectiles||[]).map(p=>({kind:p.kind,phase:p.phase,x:p.x,y:p.y,elapsed:p.elapsed})),hits:(session?.combatHits||[]).map(f=>({kind:f.kind,started:f.started})),heroStatus:session?combatStatus(world.hero):null},shieldActive:supaShieldActive(),shieldUntil:session?.supaShieldUntil||0,nekoAction:session?.nekoAction?{...session.nekoAction}:null,nekoTransformed:isNekoForm(),wolfTransformed:isWolfForm(),wolfAuraActive:wolfAuraActive(),wolfAction:session?.wolfAction?{...session.wolfAction}:null,ryuTransformed:isRyuForm(),ryuAction:session?.ryuAction?{...session.ryuAction}:null,ryuImpactPending:session?.ryuImpactPending||0,ryuSyncError:session?.ryuSyncError||null,doruProjectiles:(session?.doruProjectiles||[]).map(p=>({...p})),doruImpactPending:session?.doruImpactPending||0,doruSyncError:session?.doruSyncError||null,ushiTransformed:isUshiForm(),ushiBuffActive:ushiBuffActive(),ushiAction:session?.ushiAction?{...session.ushiAction}:null,fx:world.fx.filter(f=>f.supaVfx).map(f=>({...f}))},hakiBookDef:itemDefs.indexOf(MareHaki.book),haki:game?{...game.haki,...session?.haki,unlocked:game.has_haki_unlocked}:null,hunt:game?{progress:game.hunts,sector:MareHunt.sectorAt(game.area,world.hero,huntAnchors()),bossReady:MareHunt.bossReady(game,game.area,world.hero,Date.now(),huntAnchors())}:null,scene,autoPlay,hero:{...world.hero},camera:{x:camera.x,y:camera.y,width:W,height:H,zoom:worldZoom.value,masked:camera.masked,solves:camera.solves,coverage:MareWorld.coverageFor(activeMap()).snapshot()},telemetry:session?MareHudTelemetry.stats({scene,elapsed:session.elapsed,xp:session.xp,levelXP:game?.xp,neededXP:game?xpNeeded(game.level):1}):null,map:{id:activeMap().id,width:activeMap().width,height:activeMap().height,navigation:{cached:Object.keys(navigators).length,builtRows:navigator().builtRows,rows:navigator().rows,ready:navigator().ready}},colliders:activeMap().colliders.map(o=>({...o})),npcs:npcs.map(n=>({...n})),path:travelPath.map(p=>({...p})),destination:lobbyDestination?{...lobbyDestination}:null,walkable:navigator().walkable(world.hero.x,world.hero.y),landmarks:scene==='lobby'?MareIsland.paths.map(p=>({...p})):activeMap().id==='rare'?huntAnchors().map(p=>({...p})):activeMap().id==='dawn'?huntAnchors().map(p=>({...p})):activeMap().id==='conchas'?huntAnchors().map(p=>({...p})):['orange','loguetown'].includes(activeMap().id)?huntAnchors():activeMap().id==='embers'?MareEmber.paths.map(p=>({...p})):[],alive:livingMobs().length,attackClock:session?.attackClock??null,stats:game?getDerived():null,attributes:game?{...game.attributes}:null,attributePoints:game?.attributePoints??0,talents:session?.talents?MareTalentCombat.snapshot(session.talents):null,talentPoints:game?MareTalents.available(game):0,classId:game?.classId,combat:world.hero.combat?.snapshot()??basicAttackPose(),combatAssetId:world.hero.combatAssetId??null,paperDollReview:{enabled:false,state:'retired',draws:0,packId:null},lobby96:lobby96.snapshot(),paperDoll:{enabled:false,state:'retired',draws:0},energy:game?.energy,hp:game?.hp,skillUses:session?.skillUses,skillEnergySpent:session?.skillEnergySpent,healingDone:session?.healingDone,guard:session?.guard,cooldowns:session?.cooldowns?.slice(),mobs:livingMobs().map(m=>({id:m.id,type:m.type,name:monsterName(m),skin:m.skin,district:m.district,area:m.area,maxHP:m.maxHP,attack:m.attack,defense:m.defense,telegraph:m.telegraph?{...m.telegraph}:null,x:m.x,y:m.y,hp:m.hp,wolfBleed:m.wolfBleed?{...m.wolfBleed}:null,ryuStunUntil:m.ryuStunUntil||0,isStunned:MareRyu.stunned(m,world.time)||MareRankB.stunned(m,world.time)||m.talentControl?.remaining>0,isRooted:MareDoru.isRooted(m,world.time),doruRootUntil:m.doruRootUntil||0,poison:m.talentPoison?{...m.talentPoison}:null,level:m.level,hakiDebuff:m.hakiDebuff||0,control:m.talentControl?{...m.talentControl}:null,emp:m.empRemaining||0,marks:m.assassinMarks||0,burn:m.ultimateBurn?{...m.ultimateBurn}:null,clonePoison:m.clonePoison?{...m.clonePoison}:null,wear:m.talentWear?{...m.talentWear}:null,taunt:m.taunt?{...m.taunt}:null})),kills:game?.stats.kills??0,damage:game?.stats.damage??0,level:game?.level??0});
  requestAnimationFrame(frame);
})().catch(error=>{
  if (window.MareGameLoading) {
    window.MareGameLoading.fail('Não foi possível iniciar o jogo. Tente carregar novamente.');
    console.error('[game] bootstrap_failed',error);
    return;
  }
  if(!globalThis.MareGameSession?.enabled){setTimeout(()=>{throw error;});return;}
  document.body.classList.remove('online-session-loading');
  const box=document.createElement('section');box.className='online-boot-error';box.setAttribute('role','alert');box.textContent='Não foi possível iniciar o jogo online. Seu progresso continua no servidor. Atualize a página para tentar novamente.';document.body.append(box);
  console.error('[online-game] bootstrap_failed');
});



