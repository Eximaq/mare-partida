(function(root){
 'use strict';
 const R=root.MareProfessionServices,I=root.MareItemCatalog;
 const attrs={strength:'Força',dexterity:'Destreza',vitality:'Vitalidade',intelligence:'Inteligência',spirit:'Espírito'};
 const dishes={strength:'Pernil assado',dexterity:'Peixe grelhado',vitality:'Caldeirada',intelligence:'Sushi do porto',spirit:'Taça de amoras'};
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=n=>Number(n).toLocaleString('pt-BR'),roman=['','I','II','III'];
 const btn=(title,p,disabled=false)=>'<button type="button" class="crew-button" data-service="'+esc(JSON.stringify(p))+'" '+(disabled?'disabled':'')+'>'+title+'</button>';
 const img=(file,cls='')=>'<img class="'+cls+'" alt="" src="assets/ui/'+file+'">';
 const dish=attr=>'<span aria-hidden="true" class="ps-dish '+attr+'">'+img('character-studio/attributes/'+attr+'.png')+'</span>';
 const row=(title,controls,cls='')=>'<div class="ps-row '+cls+'"><div>'+title+'</div>'+controls+'</div>';
 const timer=end=>'<time data-service-time="'+end+'">'+esc(new Date(end).toLocaleTimeString('pt-BR'))+'</time>';
 const amount=()=>'<div class="ps-step"><button type="button" data-step="-1" aria-label="Diminuir quantidade">−</button><input aria-label="Quantidade" type="number" min="1" max="'+I.potionRules.maxPurchase+'" value="1" required><button type="button" data-step="1" aria-label="Aumentar quantidade">+</button></div>';
 const meal=m=>attrs[m.attribute]+' +'+m.power+'%';
 const dishLabel=m=>dish(m.attribute)+'<b>'+dishes[m.attribute]+'</b><small>'+meal(m)+' · '+num(m.quantity)+' un.</small>';
 const adjust=a=>a.kind==='slot'?'Encaixe extra'+(a.pearl?' · '+esc(a.pearl):''):'+'+a.power+'% de ataque da arma';
 const bottle=(kind,t)=>'<span class="ps-bottle">'+img('items-approved/virtual-'+I.potions[kind].id+'.png')+'<b>'+roman[t]+'</b></span>';
 function help(id,title,body){
  const key='service-'+id;
  return '<button type="button" class="hud-help-trigger profession-help" data-hud-help="'+key+'" data-hud-help-skin="crew" aria-label="Ajuda · '+esc(title)+'" aria-controls="hudContextHelp" aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="'+key+'" data-hud-help-title="'+esc(title)+'"><p>'+esc(body)+'</p></template>';
 }
 const split=' O produtor recebe '+R.config.commission+'% do valor pago pelas suas unidades, mesmo offline ou após sair da tripulação. Os lotes mais antigos saem primeiro. Compras do próprio lote não geram comissão.';
 function payouts(list){
  if(!list?.length)return '';
  const entries=list.map(p=>{
   const [type,key,tier]=p.product.split(':');
   const label=type==='meal'?dishes[key]+' +'+tier+'%':resource(key)+' '+roman[tier];
   const when=new Date(p.paid_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
   return row('<b>'+esc(label)+'</b><small>'+esc(when)+'</small>','<strong>+'+num(p.amount)+' Berry</strong>');
  });
  return '<details class="ps-priority ps-payouts"><summary>Últimas comissões</summary>'+entries.join('')+'</details>';
 }
 function stage(job,title,subtitle,inside=''){
  const rate=R.config.dropPercent[job];
  const party='Vale o maior especialista vivo, conectado e próximo do abate, inclusive de outra tripulação. O bônus entra depois da divisão e se soma ao benefício da tripulação.';
  const detail={
   cook:'Tempero dos Mares · '+rate+'% de chance por monstro. A caçada automática também conta. A potência fica definida no preparo. Cada personagem pode ter uma refeição ativa.'+split,
   doctor:'Erva Marinha · '+rate+'% de chance por monstro. Poções I dispensam preparo. A loja aplica o maior desconto da tripulação, mesmo com o Médico offline. Vida e Energia têm recargas próprias, compartilhadas entre os níveis de cada recurso.'+split,
   carpenter:'Madeira Naval · '+rate+'% de chance por monstro. O dono autoriza a arma e aceita o ajuste. O ataque extra incide só sobre a arma. A pérola temporária volta à mochila ou ao Correio quando o prazo termina.',
   navigator:party+' Apenas o adicional de nível 10 pode ultrapassar um teto ordinário de Berry.',
   command:party+' Vale para XP de combate em caçadas. Contratos e XP profissional ficam de fora.'
  }[job];
  return '<div class="ps-scene" data-job="'+job+'">'+img('profession-daily/scenes/'+job+'.webp','ps-art')+'<div class="ps-title"><strong>'+title+'</strong><span>'+subtitle+'</span></div>'+help(job,title,detail)+inside+'</div>';
 }
 function total(p,n,s){
  return p.op==='buyPotion'?R.quote(I.potions[p.kind].price,n,p.tier,s.doctor)?.total:R.mealPrice(I.potions.health.price,p.power,n);
 }
 function shop(s){
  if(!s)return '';
  let html='<h3>Poções por Berry '+help('shop','Potência das poções','Recuperação sobre a poção comum. II e III no mundo · '+R.config.world.slice(1).join('% e ')+'%. Em instâncias e PvP permitido · '+R.config.instance.slice(1).join('% e ')+'%. Não há compra automática. Apenas II e III pagam comissão.'+split)+'</h3>';
  const buy=(p,available)=>amount()+'<output>'+num(total(p,1,s))+' Berry</output>'+btn('Comprar',p,available===0);
  if(!s.doctor)html+='<p>É preciso um Médico na tripulação.</p>';
  for(const tier of [1,2,3])for(const [kind,item] of Object.entries(I.potions)){
   const q=R.quote(item.price,1,tier,s.doctor);if(!q)continue;
   const available=tier>1?(s.pharmacy?.find(row=>row.kind===kind&&row.tier===tier)?.quantity??0):undefined;
   html+=row(bottle(kind,tier)+'<b>'+esc(item.name)+' '+roman[tier]+'</b><small>Normal '+num(q.normal)+' Berry · −'+q.discount+'%</small>'+(tier>1?'<small>Estoque '+num(available)+'</small>':''),buy({op:'buyPotion',kind,tier},available));
  }
  html+='<h3>Refeições da tripulação '+help('meals','Venda de refeições','A tesouraria recebe o saldo após a comissão.'+split)+'</h3><p>Uma por vez · 1 h de PvE.</p>';
  for(const m of s.pantry)html+=row(dishLabel(m),buy({op:'buyMeal',attribute:m.attribute,power:m.power}));
  return '<section class="ps-book">'+html+(!s.pantry.length?'<p>A cozinha ainda não abasteceu a loja.</p>':'')+'</section>';
 }
 const resource=kind=>kind==='health'?'Vida':'Energia';
 function ingredient(required,stock,key='seasoning'){
  return img('profession-daily/'+key+'.webp')+'<span>'+I.professionMaterials[key].name+' · usar '+num(required)+' de '+num(stock)+(required>stock?'<small>Faltam '+num(required-stock)+' · '+R.config.dropPercent[key==='herb'?'doctor':'cook']+'% por monstro em qualquer mapa</small>':'')+'</span>';
 }
 function specialty(job,level,s,group){
  const power=R.percent(job,level);
  if(job==='cook'){
   if(!group||!power)return stage(job,'Cozinha de bordo','Requer nível 5 e uma tripulação');
   const stock=s.stock.seasoning??0,needed=R.cost(power,1);
   const plates=Object.keys(dishes).map(attr=>'<button type="button" aria-pressed="'+(attr==='strength')+'" data-recipe="'+attr+'" title="'+dishes[attr]+'">'+dish(attr)+'<span>'+attrs[attr]+'</span></button>').join('');
   return stage(job,'Cozinha de bordo','Escolha o prato para a loja','<div class="ps-plates" data-power="'+power+'">'+plates+'</div>')+
    row('<b data-dish-name>'+dishes.strength+'</b><span data-dish-power>Força +'+power+'% · 1 h no PvE</span><small>'+num(R.mealPrice(I.potions.health.price,power,1))+' Berry por prato · comissão de '+R.config.commission+'%</small><div class="ps-cost" aria-live="polite" data-cost="'+needed+'">'+ingredient(needed,stock)+'</div>',amount()+btn('Abastecer loja',{op:'prepare',attribute:'strength'},stock<needed),'ps-batch');
  }
  if(job==='doctor'){
   const subtitle='Seu desconto · '+power+'%'+(s.doctor>level?' · Loja '+R.percent('doctor',s.doctor)+'%':'');
   const choices=[2,3].flatMap(t=>['health','mana'].map(kind=>{
    const locked=!group||!R.quote(I.potions[kind].price,1,t,level);
    return '<button type="button" data-brew="'+kind+':'+t+'" aria-pressed="'+(t===2&&kind==='health')+'" '+(locked?'disabled':'')+'>'+bottle(kind,t)+'<span>'+resource(kind)+' '+roman[t]+(locked?' · Nv. '+(t===2?5:7):'')+'</span></button>';
   })).join('');
   const stageHTML=stage(job,'Farmácia de bordo',subtitle,'<div class="ps-brews">'+choices+'</div>');
   if(!group||level<5)return stageHTML+'<p>O preparo exige uma tripulação e nível 5. A loja oferece poções I com desconto sem gastar ervas.</p>';
   const cost=R.brewCost(2,1),stock=s.stock.herb??0;
   return stageHTML+row('<b data-brew-name>Vida II</b><span data-yield>'+R.config.lotSize+' poções para a loja</span><small>Comissão de '+R.config.commission+'% na venda</small><div class="ps-cost" aria-live="polite" data-material="herb" data-cost="'+cost+'">'+ingredient(cost,stock,'herb')+'</div>',amount()+btn('Preparar lote',{op:'brew',kind:'health',tier:2},cost>stock),'ps-batch');
  }
  if(job==='carpenter'){
   const tools='<div class="ps-shelf"><span>'+img('boss-dungeons/crossed-swords.png')+'<b>Ataque '+(power?'+'+power+'%':'Nv. 5')+'</b></span><span>'+img('items-hd/pearl_for_5.png')+'<b>'+(level===10?'Encaixe extra':'Encaixe · Nv. 10')+'</b></span></div>';
   const candidates=(group?.members||[]).filter(m=>!s.orders.some(o=>o.owner_id===m.id&&o.carpenter_id===s.id));
   const wood='<div class="ps-cost">'+img('profession-daily/timber.webp')+'<span>Madeira Naval · '+num(s.stock.timber??0)+' na mochila'+(power?'<small>'+R.woodCost('attack',power)+' por ajuste · gasto no aceite do dono</small>':'')+'</span></div>';
   return stage(job,'Oficina de bordo','Ajustes gratuitos · 1 h no PvE',tools)+wood+(group&&power?'<details class="ps-priority"><summary>Atender tripulante</summary><input type="search" aria-label="Buscar jogador" placeholder="Buscar por nome" data-ps-search>'+candidates.map(m=>row(esc(m.name)+(m.id===s.id?' · você':''),btn('Solicitar autorização',{op:'request',owner:m.id}),'ps-member')).join('')+'</details>':'<p>Requer nível 5 e uma tripulação.</p>');
  }
  if(job==='navigator'||job==='command'){
   const berry=job==='navigator';
   return stage(job,berry?'Rota do tesouro':'Liderança de combate','Caçada em PT · perto do abate','<div class="ps-medal">'+img('boss-dungeons/'+(berry?'berry':'xp')+'-reward.png')+'<strong>'+(power?'+'+power+'% '+(berry?'Berry':'XP'):'Nv. 5')+'</strong></div>');
  }
  return '';
 }
 function changeCard(data){
  const s=data.services;
  if(!data.profession||(!s.change&&!s.scroll))return '';
  const next=s.change?.end||s.rollover;
  const date=new Date(next).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})+' (Brasília)';
  const scroll=img('profession-daily/change-profession.webp');
  if(s.change){
   const job=data.choices.find(c=>c.id===s.change.profession);
   return '<div class="ps-change">'+scroll+' Mudança para <b>'+esc(job?.name)+'</b> em '+date+'.</div>';
  }
  const info='Mudança em '+date+'. Você mantém 75% da XP profissional da virada. Hoje seriam '+num(R.retained(data.experience))+' XP.';
  const jobs=data.choices.filter(c=>c.id!==data.profession).map(c=>btn(img('icon-refresh-20261205/profession-'+c.id+'.png')+esc(c.name),{op:'change',profession:c.id,itemId:s.scroll})).join('');
  return '<details class="ps-change"><summary>'+scroll+' Mudança de Profissão</summary>'+row(esc(info)+'<small>Escolha o destino para conferir os materiais. A troca consome um pergaminho no Porto.</small>','<div class="ps-choices">'+jobs+'</div>')+'</details>';
 }
 function render(data,group){
  const s=data.services;if(!s)return '';
  const names=new Map((group?.members||[]).map(m=>[m.id,m.name]));
  let html=changeCard(data)+specialty(data.profession,data.level,s,group)+payouts(s.payouts);
  html+='<div class="ps-live"><span data-pt-bonus hidden></span>'+(group?'<button class="crew-button" type="button" data-open-store>Loja da Tripulação →</button>':'')+'</div>';
  if(s.orders.length)html+='<h3>Pedidos da oficina</h3>';
  for(const o of s.orders){
   const owner=o.owner_id===s.id,provider=o.carpenter_id===s.id,order=o.id;
   let text=esc(names.get(owner?o.carpenter_id:o.owner_id))+' · '+esc(o.label||'Aguardando autorização'),actions='';
   if(!o.weapon&&owner)actions=s.weapons.length?s.weapons.map(w=>btn(img('boss-dungeons/crossed-swords.png')+'Autorizar '+esc(w.label),{op:'authorize',order,weapon:w.id})).join(''):'Sem arma disponível';
   if(o.weapon&&!o.kind&&provider)actions=btn(img('boss-dungeons/crossed-swords.png')+'Ataque +'+R.percent('carpenter',data.level)+'%',{op:'offer',kind:'attack',order})+(data.level>=10?btn(img('items-hd/pearl_for_5.png')+'Encaixe extra',{op:'offer',kind:'slot',order}):'');
   if(o.kind){
    text+='<br>'+adjust(o)+' · 1 h PvE · '+R.woodCost(o.kind,o.power)+' madeiras do Carpinteiro';
    if(owner)actions=btn('Aceitar',{op:'accept',order});
   }
   html+=row(text,actions+btn('Cancelar',{op:'cancel',order}));
  }
  html+='<h3>Efeitos recebidos · PvE</h3>';
  html+=s.food?row(dish(s.food.attribute)+'<b>'+dishes[s.food.attribute]+'</b><small>'+meal(s.food)+'</small>',timer(s.food.end)):'<p>Sem refeição ativa.</p>';
  for(const a of s.adjustments){
   let controls=timer(a.end);
   if(a.kind==='slot'&&!a.pearl&&s.pearls.length)controls+='<details><summary>Encaixar pérola</summary>'+s.pearls.map(p=>btn(esc(p.name),{op:'insert',weapon:a.weapon,pearl:p.id})).join('')+'</details>';
   html+=row(esc(s.weapons.find(w=>w.id===a.weapon)?.label||'Arma guardada')+' · '+adjust(a),controls+btn('Encerrar',{op:'close',weapon:a.weapon,adjustment:a.id}));
  }
  for(const m of s.meals)html+=row(dishLabel(m),btn('Consumir',{op:'eat',attribute:m.attribute,power:m.power,replace:s.food?.id??null}));
  html+='<details class="ps-priority"><summary>'+img('items-approved/virtual-potion.png')+img('items-approved/virtual-mana-potion.png')+'Ordem das poções</summary><p>Toque nos níveis na ordem de uso. Toque de novo para remover. A seleção vale para Q, E e uso automático.</p>';
  for(const [kind,item] of Object.entries(I.potions)){
   const current=s[kind+'Tiers'].join('');
   html+=row('<b>'+item.key+' · '+esc(item.resource)+'</b> <span data-order="'+current+'">'+[...current].map(n=>roman[n]).join(' → ')+'</span>',[1,2,3].map(t=>'<button type="button" data-tier="'+t+'" aria-pressed="'+current.includes(t)+'">'+roman[t]+' × '+num(s.stock[R.stock(kind,t)]||0)+'</button>').join('')+btn('Salvar',{op:'priority',kind}));
  }
  return '<section class="ps-book">'+html+'</details>'+(data.profession==='carpenter'||s.orders.length?btn('Atualizar pedidos',{op:'refresh'}):'')+'</section>';
 }
 function input(event,s){
  const el=event.target;
  if(el.hasAttribute('data-ps-search')){
   for(const entry of el.parentElement.querySelectorAll('.ps-member'))entry.hidden=!entry.firstElementChild.textContent.toLowerCase().includes(el.value.toLowerCase());
  }
  const box=el.closest('.ps-row'),out=box?.querySelector('output');
  const cost=box?.querySelector('[data-cost]');
  if(cost){
   const key=cost.dataset.material||'seasoning',needed=Number(cost.dataset.cost)*el.valueAsNumber,stock=s.stock[key]??0;
   if(key==='herb')box.querySelector('[data-yield]').textContent=num(R.config.lotSize*(el.valueAsNumber||0))+' poções para a loja';
   cost.innerHTML=el.checkValidity()?ingredient(needed,stock,key):'Quantidade inválida';
   box.querySelector('[data-service]').disabled=!el.checkValidity()||needed>stock;
  }
  if(out)out.textContent=el.checkValidity()?num(total(JSON.parse(box.querySelector('[data-service]').dataset.service),el.valueAsNumber,s))+' Berry':'—';
 }
 function controls(event){
  const b=event.target.closest('button'),box=b?.closest('.ps-book');if(!box)return;
  const {recipe,step,tier}=b.dataset;
  if(b.dataset.brew){
   const [kind,n]=b.dataset.brew.split(':'),tier=Number(n);
   for(const other of box.querySelectorAll('[data-brew]'))other.setAttribute('aria-pressed',String(other===b));
   box.querySelector('[data-brew-name]').textContent=resource(kind)+' '+roman[tier];
   box.querySelector('[data-cost]').dataset.cost=R.brewCost(tier,1);
   box.querySelector('.ps-batch [data-service]').dataset.service=JSON.stringify({op:'brew',kind,tier});
   box.querySelector('.ps-step input').dispatchEvent(new Event('input',{bubbles:true}));
  }
  if(recipe){
   for(const other of box.querySelectorAll('[data-recipe]'))other.setAttribute('aria-pressed',String(other===b));
   box.querySelector('[data-dish-name]').textContent=dishes[recipe];
   box.querySelector('[data-dish-power]').textContent=attrs[recipe]+' +'+b.parentElement.dataset.power+'% · 1 h no PvE';
   box.querySelector('.ps-batch [data-service]').dataset.service=JSON.stringify({op:'prepare',attribute:recipe});
  }
  if(step){
   const n=b.parentElement.querySelector('input');
   n.stepUp(Number(step));n.dispatchEvent(new Event('input',{bubbles:true}));
  }
  if(tier){
   const row=b.closest('.ps-row'),label=row.querySelector('[data-order]'),current=label.dataset.order;
   const next=current.includes(tier)?current.replace(tier,''):current+tier;
   label.dataset.order=next;label.textContent=[...next].map(n=>roman[n]).join(' → ')||'Escolha um nível';
   b.setAttribute('aria-pressed',String(next.includes(tier)));
   row.querySelector('[data-service]').disabled=!next;
  }
 }
 function click(event,s,confirm,send){
  const button=event.target.closest('[data-service]');if(!button)return;
  const p=JSON.parse(button.dataset.service),box=button.closest('.ps-row'),n=box?.querySelector('input[type=number]');
  if(p.op==='refresh'){send(null);return;}
  if(n){if(!n.reportValidity())return;p.quantity=n.valueAsNumber;}
  if(p.op==='priority')p.order=[...box.querySelector('[data-order]').dataset.order].map(Number);
  let msg=box.firstElementChild.innerText;
  if(p.op==='buyPotion'||p.op==='buyMeal'){
   p.total=total(p,p.quantity,s);msg+=' · '+num(p.quantity)+' un. por '+num(p.total)+' Berry no total.';
  }
  if(p.op==='change'){
   const target=R.materialKey(p.profession);
   const gains=Object.keys(I.professionMaterials).filter(k=>k!==target).reduce((sum,key)=>sum+R.retained(s.stock[key]||0),0);
   msg+=' Os contratos atuais continuam até a virada. ';
   msg+=target?'75% dos outros materiais serão convertidos. Com o estoque de hoje você receberia '+num(gains)+' de '+I.professionMaterials[target].name+'.':'Seus materiais ficarão guardados.';
   confirm('Agendar mudança para '+button.innerText.trim()+'?',msg,()=>send(p));return;
  }
  if(p.op==='brew')msg+=' · '+num(p.quantity)+' lote(s) de '+R.config.lotSize+'.';
  if(p.op==='prepare')msg+=' · '+num(p.quantity)+' un. para a loja.';
  if(p.op==='eat')msg+=' · 1 h de PvE.'+(s.food?' Substitui '+meal(s.food)+' e perde o tempo restante.':'');
  if(p.op==='close')msg+=' O efeito termina agora. A pérola temporária volta à mochila ou ao Correio. Encerre antes de vender, trocar, destruir ou transferir aprimoramento.';
  if(p.op==='insert')msg+=' Uma unidade ficará reservada até o fim do ajuste.';
  if(p.op==='offer')msg+=' · '+button.innerText+' · 1 h de PvE. A Madeira Naval sai da sua mochila quando o dono aceitar.';
  confirm(button.innerText+'?',msg,()=>send(p));
 }
 function tick(host,now,battle){
  const live=host.querySelector('[data-pt-bonus]');
  if(live){
   const bonus=battle?.partyInstanceId&&battle.professionPlus;
   live.hidden=!bonus;
   live.textContent=bonus?'PT · '+[bonus.navigator&&'Berry +'+R.percent('navigator',bonus.navigator)+'%',bonus.command&&'XP +'+R.percent('command',bonus.command)+'%'].filter(Boolean).join(' · '):'';
  }
  for(const el of host.querySelectorAll('[data-service-time]')){
   const n=Math.ceil((Number(el.dataset.serviceTime)-now)/1000);
   el.textContent=n<=0?'Expirado':Math.floor(n/60)+'m '+String(n%60).padStart(2,'0')+'s';
  }
 }
 root.MareServiceUI={render,shop,controls,click,input,tick};
})(globalThis);
