'use strict';
((root)=>{
  const clamp=(n,min,max)=>Math.min(Math.max(min,max),Math.max(min,n));
  const scrollRegions='.op-body-grid,.op-grid-wrap,.op-detail-content,.op-character-panel,.op-bag-panel,.op-detail-actions';
  const inventoryScroll=body=>[body.scrollTop,...Array.from(body.querySelectorAll(scrollRegions),node=>node.scrollTop)];
  function restoreInventoryScroll(body,values){
    if(!values)return;
    [body,...body.querySelectorAll(scrollRegions)].forEach((node,index)=>{if(values[index])node.scrollTop=values[index];});
  }
  function recommend(archipelago,level){
    const choices=archipelago.regions.filter(region=>!region.locked).flatMap(region=>archipelago.list(region.id))
      .filter(island=>archipelago.canTravel(island.id,level));
    return choices.find(island=>island.recommended[0]<=level&&level<=island.recommended[1])??choices.at(-1);
  }
  function cardPosition(view,target,width,height){
    const left=view.left+8,top=view.top+8,right=view.right-8,bottom=view.bottom-8;
    const x=clamp(target?.left??(left+right-width)/2,left,right-width);
    const y=clamp(target?.top??(top+bottom-height)/2,top,bottom-height);
    if(!target)return {x,y,maxHeight:bottom-top};
    if(bottom-target.bottom>=height+8)return {x,y:target.bottom+8,maxHeight:bottom-target.bottom-8};
    if(target.top-top>=height+8)return {x,y:target.top-height-8,maxHeight:target.top-top-8};
    if(right-target.right>=width+8)return {x:target.right+8,y,maxHeight:bottom-top};
    if(target.left-left>=width+8)return {x:target.left-width-8,y,maxHeight:bottom-top};
    const below=bottom-target.bottom-8,above=target.top-top-8;
    if(Math.max(above,below)>=84)return below>=above?{x,y:target.bottom+8,maxHeight:below}:{x,y:top,maxHeight:above};
    return {x,y:bottom-height,maxHeight:bottom-top,covered:true};
  }
  const help=[
    ['map','Mapa do Arquipélago','Escolha uma região e uma ilha. Compare o nível de entrada, os inimigos e os drops antes de viajar.'],
    ['hunt','Rota da caçada','Confira os setores e recompensas da região. AUTO-CAÇADA controla a busca automática por inimigos.'],
    ['inventory','Inventário','Use Mochila para buscar e filtrar itens, Equipamento para consultar seus slots e Detalhes para comparar, equipar, retirar, bloquear ou vender. A aba Visual concentra as aparências.'],
    ['character','Personagem','Consulte seus atributos e confira a prévia antes de aplicar os pontos disponíveis.'],
    ['talents','Talentos','Selecione um talento para ver seus efeitos. Selecione o mesmo talento novamente para confirmar o ponto quando os requisitos forem atendidos.'],
    ['achievements','Conquistas','Acompanhe as metas por categoria e resgate as conquistas concluídas para obter pontos de talento.'],
    ['akuma','Akuma no Mi','Escolha um rank para consultar frutas, poderes, passivas e disponibilidade. Equipe uma fruta que você possui pelo Inventário.'],
    ['haki','Haki','Consulte Armamento, Observação e Haki do Rei. Para abrir o painel, alcance o nível exigido e consuma um Livro da Vontade.'],
    ['swords','Compêndio de Espadas','Consulte a coleção e confira os fragmentos necessários para formar cada espada.'],
    ['hierarchy','Hierarquia dos Mares','Veja os patamares e seus requisitos. Consulte o ranking da sua facção e, quando disponível, o de tripulações.'],
    ['myprofile','Meu Perfil','Use Visão geral, Equipamentos e Mural para consultar seu personagem. Em Personalizar, confira as opções de exibição.'],
    ['utilities','Utilidades','Abra a Forja das Correntes, a Loja de Poções do Donquixote ou o Armazém. O atalho F abre este menu.'],
    ['warehouse','Armazém','Guarde até 300 itens. Selecione um item no inventário e use Guardar; no armazém, selecione e use Retirar. Pilhas são movidas juntas e preservam seus atributos.'],
    ['forge','Forja das Correntes','Em Utilidades, use Aprimorar para subir o refino, Imbuir para aplicar pérolas, Fusão para combinar recursos, Reforja para alterar o equipamento, Desmontar para recuperar materiais e Reparar para restaurar a durabilidade. Confira a prévia de cada operação.'],
    ['contracts','Quadro de Contratos','Consulte as metas por período, acompanhe o progresso e resgate o que concluiu.'],
    ['professional','Missões Profissionais','Consulte os objetivos e as recompensas de cada profissão no Quadro de Contratos.'],
    ['prison','Impel Down','Consulte os andares, o inimigo e as recompensas. Complete a sequência para abrir o próximo andar.'],
    ['dungeons','Masmorra de Chefes','Selecione um chefe para conferir nível, requisitos e loot. Entre quando os requisitos estiverem atendidos.'],
    ['weekly','Boss Semanal','Confira o chefe, a janela do evento e a opção de participação quando disponível.'],
    ['blades','Desafio das Sete Lâminas','Consulte o desafio e seus requisitos. Use Entrar quando a participação estiver disponível.'],
    ['valley','God Valley','Em Guerra de facções, consulte os horários, sua inscrição e a pontuação. Na Loja da facção, troque suas moedas pelos itens disponíveis.'],
    ['kingdom','Guerra dos Reinos','Consulte o mapa, a classificação e as recompensas. Sua tripulação disputa o controle das ilhas.'],
    ['coliseu','Liga do Coliseu','Inicie desafios na Arena e acompanhe Ranking, Recompensas e Histórico nas abas correspondentes.'],
    ['shop','Loja de Poções','Em Utilidades, abra a loja do Donquixote, escolha a quantidade de poções de vida ou energia e confira o total em Berry antes de comprar.'],
    ['premium','Loja de Kairoseki','Confira o saldo, os produtos e os respectivos preços em Kairoseki antes de comprar.'],
    ['market','Mercado dos Mares','Em Mercado, filtre os anúncios e confira o preço em Berry ou Kairoseki. Use Anunciar para listar itens, Minha Proposta para acompanhar ofertas e Minhas Vendas ou Minhas Compras para conferir operações.'],
    ['market','Câmbio e Poupança','Abra Câmbio para consultar propostas entre Berry e Kairoseki. Em Poupança, consulte o saldo, o rendimento e as condições antes de depositar ou retirar.'],
    ['friends','Amigos','Busque o nome público do personagem e gerencie seus contatos e solicitações.'],
    ['messages','Mensagens','Abra uma conversa privada e use o histórico para localizar mensagens anteriores.'],
    ['mail','Correio','Abra as entregas recebidas e retire os itens disponíveis.'],
    ['trade','Trocas','Abra uma negociação, revise a oferta de ambos os jogadores e confirme quando estiver de acordo.'],
    ['party','Grupo / Party','Em Equipe, gerencie o grupo. Em Convites, reveja os convites enviados e recebidos. Em Aventura, selecione um destino com o grupo.'],
    ['crew','Tripulação','Em Visão geral, confira nível e elo. Use Membros e Recrutamento para consultar integrantes e candidaturas. Profissão e Missões coletivas mostram as atividades. Navio e instalações reúne as melhorias, Tesouraria mostra os recursos e Loja exibe os itens disponíveis.'],
    ['referral','Indicar','Acompanhe suas metas de indicação. Em Indicações e Compras, confira sua comissão, o saldo a resgatar e as primeiras compras confirmadas.'],
    ['journal','Jornal do Morgan','Leia as notícias e filtre por Eventos, Atualizações ou Avisos.'],
    ['settings','Configurações','Em Geral, consulte idioma e sessão. Separe Música e Efeitos em Áudio, ajuste os efeitos em Gráficos, organize a HUD em Interface e controles e ajuste texto e movimento em Acessibilidade. Discord leva à comunidade.'],
    ['chat','Canal','Abra ou recolha o canal pelo botão Canal. Use a lista para ler mensagens anteriores e o campo inferior para enviar.'],
  ];
  function mount(actions){
    const app=document.getElementById('app'),settingsShortcut=document.getElementById('hudSettingsShortcut');
    const ui=document.getElementById('kaizokuGuide'),card=ui.querySelector('.kaizoku-guide-card');
    const ring=ui.querySelector('.kaizoku-guide-ring'),title=ui.querySelector('h2');
    const copy=ui.querySelector('.kaizoku-guide-copy'),count=ui.querySelector('output');
    const previous=ui.querySelector('[data-kaizoku-guide=back]'),next=ui.querySelector('[data-kaizoku-guide=next]');
    const begin=ui.querySelector('[data-kaizoku-guide=start]'),skip=ui.querySelector('[data-kaizoku-guide=skip]');
    const directory=ui.querySelector('[data-kaizoku-guide=directory]');
    const options=ui.querySelector('.kaizoku-guide-options');
    const panel=document.getElementById('panelOverlay');
    let mode='',step=0,entries=[],frame=0,targetSelector='',origin=null,observedTarget=null;
    let minimized=actions.preferences().hudMinimized;
    const visualViewport=root.visualViewport;
    const resize=new ResizeObserver(schedule);
    resize.observe(card);
    function schedule(){
      if(!mode||frame)return;
      frame=requestAnimationFrame(()=>{frame=0;position();});
    }
    function findTarget(){
      return targetSelector.split('|').filter(Boolean).map(selector=>document.querySelector(selector))
        .find(node=>node?.getClientRects().length&&getComputedStyle(node).visibility==='visible');
    }
    function position(){
      if(ui.hidden)return;
      const viewport=visualViewport;
      const left=viewport?.offsetLeft??0,top=viewport?.offsetTop??0;
      const style=getComputedStyle(ui);
      const view={left:left+parseFloat(style.paddingLeft),top:top+parseFloat(style.paddingTop),
        right:left+(viewport?.width??innerWidth)-parseFloat(style.paddingRight),bottom:top+(viewport?.height??innerHeight)-parseFloat(style.paddingBottom)};
      const target=findTarget();
      if(target!==observedTarget){
        if(observedTarget)resize.unobserve(observedTarget);
        if(target)resize.observe(target);
        observedTarget=target??null;
      }
      const box=target?.getBoundingClientRect();
      const clipped=box&&{left:Math.max(view.left,box.left)-4,top:Math.max(view.top,box.top)-4,
        right:Math.min(view.right,box.right)+4,bottom:Math.min(view.bottom,box.bottom)+4};
      const area=clipped&&clipped.right>clipped.left&&clipped.bottom>clipped.top?clipped:null;
      const scale=root.MareUI?.hudScaleFor?.(card)||1;
      const geometry=cardPosition(view,area,card.getBoundingClientRect().width,Math.min(card.scrollHeight*scale,view.bottom-view.top-16));
      card.style.left=geometry.x/scale+'px';
      card.style.top=geometry.y/scale+'px';
      card.style.maxHeight=geometry.maxHeight/scale+'px';
      ring.hidden=!area||geometry.covered===true;
      if(area&&!ring.hidden)Object.assign(ring.style,{left:area.left+'px',top:area.top+'px',width:area.right-area.left+'px',height:area.bottom-area.top+'px'});
      ui.classList.toggle('has-highlight',!ring.hidden);
    }
    function updateVisibility(){
      app.dataset.hudState=minimized?'minimized':'visible';
      settingsShortcut.hidden=!minimized;
      ui.hidden=!mode||minimized&&mode!=='directory';
      actions.syncModals();
      schedule();
    }
    function offer(){
      if(mode||minimized||!actions.autoOffer()||actions.preferences().tutorialStatus)return false;
      origin=document.activeElement;
      mode='offer';
      render();
      return true;
    }
    function show(index){
      step=index;
      const entry=entries[step];
      targetSelector=entry.target;
      actions.navigate(entry);
      findTarget()?.scrollIntoView({block:'nearest',inline:'nearest'});
      render();
      (next.hidden?title:next).focus({preventScroll:true});
    }
    function start(){
      if(!mode)origin=document.activeElement;
      mode='steps';
      entries=actions.steps();
      if(minimized)setMinimized(false);
      show(0);
    }
    function showDirectory(context){
      if(!mode)origin=document.activeElement;
      mode='directory';
      targetSelector='';
      render(context);
      title.focus({preventScroll:true});
    }
    function finish(status){
      const activeEntry=mode==='steps'?entries[step]:null;
      mode='';
      targetSelector='';
      if(status)actions.save({tutorialStatus:status});
      if(activeEntry)actions.close(activeEntry);
      updateVisibility();
      if(origin?.isConnected&&!origin.closest('[inert]'))origin.focus({preventScroll:true});
      else (minimized?settingsShortcut:document.getElementById('captainMenuTrigger'))?.focus({preventScroll:true});
      origin=null;
    }
    function render(context){
      const active=mode==='steps',entry=active?entries[step]:null;
      const intro=mode==='offer';
      count.hidden=!active;
      count.textContent=active?(step+1)+' de '+entries.length:'';
      title.textContent=entry?.title??(intro?'Primeiros passos':'Guia do Navegante');
      copy.replaceChildren();
      if(mode==='directory'){
        const sections=help.filter(row=>actions.helpVisible(row[0]));
        for(const [id,name,description] of sections){
          const item=document.createElement('details');
          const label=document.createElement('summary'),text=document.createElement('p');
          label.textContent=name;text.textContent=actions.helpDescription(id,description);
          item.open=id===context;
          item.append(label,text);copy.append(item);
        }
      }else{
        const paragraph=document.createElement('p');
        for(const [index,part] of (entry?.copy??'Veja onde caçar, equipar e evoluir em poucos passos.').split('**').entries()){
          if(index%2){const strong=document.createElement('strong');strong.textContent=part;paragraph.append(strong);}
          else paragraph.append(part);
        }
        copy.append(paragraph);
      }
      begin.hidden=active;
      begin.textContent=intro?'Começar':'Rever tutorial';
      skip.hidden=!intro;
      previous.hidden=!active;previous.disabled=step===0;
      next.hidden=!active;
      next.textContent=step===entries.length-1?'Concluir':'Próximo';
      directory.hidden=mode==='directory';
      options.hidden=false;
      card.scrollTop=0;
      updateVisibility();
    }
    function setMinimized(value){
      if(minimized===value)return;
      minimized=value;
      actions.save({hudMinimized:value});
      actions.clearKeys();
      updateVisibility();
    }
    ui.addEventListener('click',event=>{
      const action=event.target.closest('[data-kaizoku-guide]')?.dataset.kaizokuGuide;
      if(action==='start')start();
      if(action==='skip')finish('dismissed');
      if(action==='close')finish(mode==='directory'?null:'dismissed');
      if(action==='back')show(step-1);
      if(action==='next'){if(step+1<entries.length)show(step+1);else finish('complete');}
      if(action==='directory')showDirectory();
    });
    document.addEventListener('keydown',event=>{
      if(event.key!=='Escape'||ui.hidden||!ui.contains(document.activeElement))return;
      event.preventDefault();event.stopImmediatePropagation();finish(mode==='directory'?null:'dismissed');
    },true);
    document.addEventListener('scroll',schedule,{capture:true,passive:true});
    root.addEventListener('resize',schedule,{passive:true});
    function updateViewport(){
      const height=visualViewport?.height??innerHeight;
      app.style.setProperty('--hud-viewport-height',height+'px');
      app.style.setProperty('--hud-keyboard',Math.max(0,innerHeight-height-(visualViewport?.offsetTop??0))+'px');
      schedule();
    }
    visualViewport?.addEventListener('scroll',updateViewport,{passive:true});
    visualViewport?.addEventListener('resize',updateViewport,{passive:true});
    root.addEventListener('resize',updateViewport,{passive:true});
    new MutationObserver(schedule).observe(panel,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-ui-panel']});
    updateViewport();
    updateVisibility();
    return {offer,start,directory:showDirectory,active:()=>mode==='steps',minimized:()=>minimized,setMinimized};
  }
  const api={mount,recommend,cardPosition,inventoryScroll,restoreInventoryScroll};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.MareKaizokuGuide=api;
})(globalThis);
