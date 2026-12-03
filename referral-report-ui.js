(function(root){
 'use strict';
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const counts=new Intl.NumberFormat('pt-BR');
 const dates=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
 const time=value=>Number.isFinite(Date.parse(value))?dates.format(new Date(value)):'Data indisponível';
 const count=value=>value==null?'—':counts.format(value);
 const quantity=(value,single,plural)=>count(value)+' '+(value===1?single:plural);
 function money(value,currency){
  if(!/^\d+$/.test(String(value))||!(/^[A-Z]{3}$/).test(currency))return 'Valor indisponível';
  const format=new Intl.NumberFormat('pt-BR',{style:'currency',currency});
  const digits=format.resolvedOptions().maximumFractionDigits,minor=BigInt(value),unit=10n**BigInt(digits);
  return format.formatToParts(minor/unit).map(part=>part.type==='fraction'?(minor%unit).toString().padStart(digits,'0'):part.value).join('');
 }
 function amounts(summary){
  if(!summary.money)return '—';
  if(!summary.money.length)return summary.incomplete?'Valor indisponível':'Sem valor pago';
  return summary.money.map(entry=>'<span>'+escape(money(entry.gross,entry.currency))+'</span>').join('');
 }
 function refunds(summary){
  if(!summary.money?.length)return '';
  return summary.money.map(entry=>entry.refunded==null?'Estornos em '+escape(entry.currency)+': dados incompletos':BigInt(entry.refunded)>0n?'Estornos: '+escape(money(entry.refunded,entry.currency)):'').filter(Boolean).join(' · ');
 }
 const paymentLabels={pending:'Pendente',confirmed:'Confirmado',paid:'Confirmado',approved:'Confirmado',refunded:'Estornado',partially_refunded:'Estorno parcial',rejected:'Recusado',cancelled:'Cancelado',expired:'Expirado',review:'Em análise'};
 const deliveryLabels={pending:'Pendente',delivered:'Entregue',failed:'Falhou',cancelled:'Cancelada'};
 const label=(value,labels)=>escape(Object.hasOwn(labels,value)?labels[value]:value||'Sem registro');
 const card=(title,value,sub='')=>'<div><span>'+title+'</span><strong>'+value+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</div>';
 function render(data,scope={}){
  const {summary,rows}=data;
  const selected=scope.invitee?data.inviteeName||'Conta indicada':scope.inviter?data.inviterName||'Conta indicadora':'Todos os indicadores';
  let content='<h3>'+escape(selected)+'</h3><div class="referral-report-metrics">'+
   card('Compradores indicados',count(summary.buyers))+
   card('Compras confirmadas',count(summary.orders))+
   card('Compras — bruto',amounts(summary),refunds(summary))+'</div>';
  if(data.payments==='unavailable')content+='<p class="referral-report-note">Histórico financeiro indisponível neste servidor.</p>';
  else if(summary.incomplete||data.attributionIncomplete)content+='<p class="referral-report-note">Alguns pagamentos não têm valor ou conta vinculada. Os totais refletem os registros disponíveis.</p>';
  if(!rows.length)return content+'<p>'+((data.payments==='unavailable'&&scope.invitee)?'Os pedidos desta conta não estão disponíveis.':'Nenhum registro para estes filtros.')+'</p>';
  return content+'<ul class="referral-report-rows">'+rows.map(row=>{
   if(scope.invitee)return '<li class="referral-report-order"><div><strong>'+escape(row.product||'Produto sem identificação')+'</strong><small>Pedido '+escape(row.id)+'</small></div><div><strong>'+escape(money(row.paidMinor,row.currency))+'</strong><small>'+escape(row.currency||'Moeda não informada')+'</small></div><div><span>Pagamento '+label(row.paymentStatus,paymentLabels)+'</span><small>'+(row.paidAt?'Confirmado em '+escape(time(row.paidAt)):'Pedido em '+escape(time(row.orderedAt)))+'</small></div><div><span>Entrega '+label(row.deliveryStatus,deliveryLabels)+'</span>'+(row.refundedMinor&&BigInt(row.refundedMinor)>0n?'<small>Estorno '+escape(money(row.refundedMinor,row.currency))+'</small>':'')+'</div></li>';
   const info=scope.inviter?'<small>'+(row.level==null?'Sem personagem':'Nível '+count(row.level))+' · '+escape(time(row.registeredAt))+(row.qualified?' · Qualificado':'')+'</small>':'<small>'+quantity(row.registered,'cadastro','cadastros')+' · '+quantity(row.qualified,'qualificado','qualificados')+'</small>';
   const stats=scope.inviter?(row.orders===0?'Nenhuma compra confirmada':quantity(row.orders,'compra confirmada','compras confirmadas')):quantity(row.buyers,'comprador','compradores')+' · '+quantity(row.orders,'compra','compras');
   return '<li><div><strong>'+escape(row.name||'Conta sem personagem')+'</strong><small class="referral-report-id">'+escape(row.id)+'</small>'+info+'</div><div><span>'+stats+'</span><strong>'+amounts(row)+'</strong>'+(refunds(row)?'<small>'+refunds(row)+'</small>':'')+'</div><button type="button" class="weekly-button" data-referral-account="'+escape(row.id)+'">'+(scope.inviter?'Ver compras':'Ver indicados')+'</button></li>';
  }).join('')+'</ul><div class="referral-report-pages"><button type="button" class="weekly-button" data-referral-page="-1" '+(data.page>0?'':'disabled')+'>Anterior</button><span>Página '+(data.page+1)+'</span><button type="button" class="weekly-button" data-referral-page="1" '+(data.hasNext?'':'disabled')+'>Próxima</button></div>';
 }
 function open(dialog,session,back){
  dialog.innerHTML='<header class="event-header"><h2 id="weeklyBossAdminTitle" tabindex="-1">Indicações e compras</h2><button type="button" class="event-close" data-weekly-admin-close aria-label="Fechar">×</button></header><section class="event-admin-content referral-report"><button type="button" class="weekly-button" data-referral-back>Voltar aos eventos</button><form class="referral-report-filters"><label>Indicador<input name="q" type="search" maxlength="60" placeholder="Nome ou ID"></label><fieldset><legend>Período das compras</legend><label>De<input type="date" name="from"></label><label>Até<input type="date" name="to"></label></fieldset><button type="submit" class="weekly-button">Consultar</button></form><p role="status" data-referral-status></p><div data-referral-content></div></section>';
  const surface=dialog.querySelector('.referral-report'),form=surface.querySelector('form'),status=surface.querySelector('[data-referral-status]'),content=surface.querySelector('[data-referral-content]'),backButton=surface.querySelector('[data-referral-back]');
  let generation=0,params=new URLSearchParams(),scope={},parents=[];
  function load(focus=false){
   const token=++generation,query=new URLSearchParams(params);
   for(const [key,value]of Object.entries(scope))query.set(key,value);
   status.textContent='Carregando…';content.replaceChildren();
   backButton.textContent=scope.invitee?'Voltar aos indicados':scope.inviter?'Voltar aos indicadores':'Voltar aos eventos';
   const current=()=>generation===token&&surface.isConnected&&dialog.open;
   return session.api('/v1/events/referral-report?'+query).then(result=>{
    if(!current())return;
    status.textContent='';content.innerHTML=render(result,scope);
    if(focus){const heading=content.querySelector('h3');heading.tabIndex=-1;heading.focus();}
   }).catch(error=>{
    if(!current())return;
    status.textContent=error.code==='weekly_boss_operator_required'?'A conta perdeu acesso ao relatório.':'Consulta indisponível. Tente novamente.';
    if(error.code!=='weekly_boss_operator_required')content.innerHTML='<button type="button" class="weekly-button" data-referral-retry>Tentar novamente</button>';
   });
  }
  form.addEventListener('submit',event=>{
   event.preventDefault();
   const next=new URLSearchParams([...new FormData(form)].filter(([,value])=>value));
   if(next.get('q')!==params.get('q')){scope={};parents=[];}
   else{scope={...scope,page:0};parents=parents.map(parent=>({...parent,page:0}));}
   params=next;void load();
  });
  surface.addEventListener('click',event=>{
   const button=event.target.closest('button');
   if(!button||button.disabled)return;
   if(button===backButton){
    if(!parents.length){generation++;back();return;}
    scope=parents.pop();void load(true);return;
   }
   if(button.dataset.referralAccount){
    parents.push(scope);scope={...scope,[scope.inviter?'invitee':'inviter']:button.dataset.referralAccount,page:0};void load(true);return;
   }
   if(button.dataset.referralPage){scope={...scope,page:Math.max(0,(scope.page||0)+Number(button.dataset.referralPage))};void load(true);}
   if(button.hasAttribute('data-referral-retry'))void load();
  });
  dialog.querySelector('h2').focus();
  void load();
 }
 root.MareReferralReport={open,render};
 if(typeof module!=='undefined')module.exports={render,money};
})(globalThis);
