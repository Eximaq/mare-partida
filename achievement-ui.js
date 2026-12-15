'use strict';
/* Presentation for the permanent achievement ledger; no balances are stored here. */
((root)=>{
 const A=()=>root.MareAchievements,esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const n=v=>Number(v).toLocaleString('pt-BR');
 const readyText=count=>n(count)+(count===1?' resgate disponível':' resgates disponíveis');
 const pendingDot='<span class="reward-pending-dot" role="img" aria-label="Recompensa disponível" title="Recompensa disponível"></span>';
 const iconIds=['kills','prison','wealth','level','power','fruit','haki','exploration'];
 function icon(id,extra=''){const i=Math.max(0,iconIds.indexOf(id));return `<span class="honors-icon ${extra}" style="--icon-x:${i%4*100/3}%;--icon-y:${i<4?0:100}%" aria-hidden="true"></span>`;}
 function goal(a){return {kills:'Derrote '+n(a.target)+' monstros.',floors:'Conclua o Andar '+a.target+' de Impel Down.',coins:'Acumule '+n(a.target)+' Berry ao longo da jornada.',level:'Alcance o nível '+a.target+'.',power:'Registre '+n(a.target)+' de Poder de Combate permanente.',fruits:'Registre '+a.target+' Akuma no Mi diferente(s).',awakenings:'Desperte uma Akuma no Mi.',observation:'Desbloqueie Haki da Observação.',armament:'Desbloqueie Haki do Armamento.',conqueror:'Desbloqueie Haki do Rei.',hakiMastery:'Maximize os três tipos de Haki.',islands:'Visite cinco ilhas diferentes.',fastTravel:'Desbloqueie os oito pontos do Arquipélago.',bounties:'Colete recompensas de dez chefes diferentes.'}[a.metric]||'';}
 function summary(game){const all=(game.onlineAchievements?.entries??A().list(game)).map(a=>({...a,progress:a.claimed?a.target:a.progress,ready:!!(a.enabled&&!a.claimed&&a.ready)})).sort((a,b)=>Number(b.ready)-Number(a.ready)),eligible=all.filter(a=>a.enabled),done=eligible.filter(a=>a.progress>=a.target).length,ready=eligible.filter(a=>a.ready).length;
 const categories=Object.fromEntries(A().categories.map(([id])=>[id,{done:0,total:0,ready:0}]));
 for(const a of eligible){
  const group=categories[a.category];if(!group)continue;
  group.total++;
  if(a.progress>=a.target)group.done++;
  if(a.ready)group.ready++;
 }
 categories.all={done,total:eligible.length,ready};
 const readyByCategory=Object.fromEntries(Object.entries(categories).map(([id,group])=>[id,group.ready]));
 const pending=eligible.filter(a=>!a.claimed);const featured=pending.find(a=>a.ready)||pending.filter(a=>a.progress<a.target).sort((a,b)=>b.progress/b.target-a.progress/a.target)[0]||null;
 return {all,done,total:eligible.length,ready,readyByCategory,categories,points:A().bonus(game),featured,percent:eligible.length?Math.round(done/eligible.length*100):0};}
 function categoryProgress({done,total}){return total?done+' / '+total:'Indisponível';}
 function progress(a){return `<div class="achievement-progress" role="progressbar" aria-label="${esc(a.name)}" aria-valuemin="0" aria-valuemax="${a.target}" aria-valuenow="${a.progress}"><i style="width:${a.progress/a.target*100}%"></i></div>`;}
 function status(a){return a.claimed?'claimed':!a.enabled?'unavailable':a.ready?'ready':'progress';}
 function action(a,busy=false){return a.ready?`<button type="button" data-achievement-claim="${a.id}" class="honors-action claim" ${busy?'disabled':''}>Resgatar</button>`:`<span class="achievement-state" data-state="${status(a)}">${a.claimed?'Resgatado':!a.enabled?'Indisponível':'Em progresso'}</span>`;}
 function card(a,busy=false){return `<article data-achievement-id="${a.id}" data-state="${status(a)}" class="achievement-entry ${a.claimed?'is-claimed':''}"><div class="achievement-emblem">${icon(a.category)}</div><div class="achievement-copy"><h3>${a.ready?pendingDot:''}${esc(a.name)}</h3><p>${esc(goal(a))}</p>${progress(a)}<strong class="achievement-count">${n(a.progress)} / ${n(a.target)}</strong></div><div class="achievement-reward"><strong class="achievement-pt">+${a.points} PT</strong><div class="achievement-action">${action(a,busy)}</div></div></article>`;}
 function render({game,message='',category='all',busy=false,claimingAll=false}){
 const s=summary(game),shown=s.all.filter(a=>category==='all'||a.category===category);
 const collection=`<div class="achievement-claim-toolbar"><button type="button" class="honors-action claim" data-achievement-claim-all ${!s.ready||busy?'disabled':''} aria-busy="${claimingAll}" aria-label="Resgatar todas as conquistas disponíveis em todas as categorias">${claimingAll?'Resgatando…':'Resgatar tudo'+(s.ready?' ('+n(s.ready)+')':'')}</button></div>`;
 return `<section class="achievement-journal"><div class="achievement-summary"><section class="achievement-general honors-frame">${icon('exploration','summary-icon')}<div><div class="achievement-general-heading"><h2>Progresso geral</h2><strong data-achievement-percent>${s.percent}%</strong></div><div class="achievement-progress summary-bar" role="progressbar" aria-label="Progresso das conquistas disponíveis" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.percent}"><i style="width:${s.percent}%"></i></div><p><strong data-achievement-total>${s.done} / ${s.total}</strong> concluídas</p></div></section><section class="achievement-budget" aria-label="Pontos e resgates de conquistas"><strong data-achievement-points>${s.points} PT</strong><span>Pontos resgatados</span><b data-achievement-ready>${readyText(s.ready)}</b>${collection}<p class="honors-message" role="status">${esc(message)}</p></section></div>
 <nav class="achievement-categories" aria-label="Categorias de conquistas">${[['all','Todas'],...A().categories].map(([id,name])=>`<button type="button" data-achievement-category="${id}" aria-pressed="${id===category}" aria-label="${esc(name)}${s.readyByCategory[id]?': '+readyText(s.readyByCategory[id]):''}" aria-describedby="achievementCount-${id}">${id==='all'?'':icon(id)}<span>${esc(name)}</span><small id="achievementCount-${id}" data-category-count>${categoryProgress(s.categories[id])}</small>${s.readyByCategory[id]?pendingDot:''}</button>`).join('')}</nav>
 <div class="achievement-list" role="region" aria-label="Lista de conquistas" tabindex="0">${shown.map(a=>card(a,busy)).join('')}</div></section>`;
 }
 function refresh(body,game,message){if(!body.querySelector('.achievement-journal'))return;const s=summary(game);
 const set=(q,v)=>{const e=body.querySelector(q);if(e&&e.textContent!==v)e.textContent=v;};
 set('[data-achievement-points]',s.points+' PT');set('[data-achievement-ready]',readyText(s.ready));set('[data-achievement-total]',s.done+' / '+s.total);set('[data-achievement-percent]',s.percent+'%');
 for(const [id,group] of Object.entries(s.categories))set('#achievementCount-'+id,categoryProgress(group));
 const claimAll=body.querySelector('[data-achievement-claim-all]');if(claimAll&&claimAll.getAttribute('aria-busy')!=='true'){if(claimAll.disabled!==!s.ready)claimAll.disabled=!s.ready;set('[data-achievement-claim-all]','Resgatar tudo'+(s.ready?' ('+n(s.ready)+')':''));}
 for(const [id,name]of [['all','Todas'],...A().categories]){const button=body.querySelector('[data-achievement-category="'+id+'"]');if(!button)continue;const count=s.readyByCategory[id],dot=button.querySelector('.reward-pending-dot'),label=name+(count?': '+readyText(count):'');if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);if(count&&!dot)button.insertAdjacentHTML('beforeend',pendingDot);else if(!count)dot?.remove();}
 const bar=body.querySelector('.summary-bar');if(bar.getAttribute('aria-valuenow')!==String(s.percent)){bar.setAttribute('aria-valuenow',s.percent);bar.firstElementChild.style.width=s.percent+'%';}
 if(message!==undefined)set('.honors-message',message);
 for(const a of s.all){const el=body.querySelector('[data-achievement-id="'+a.id+'"]');if(!el)continue;const st=status(a);
 if(el.dataset.state!==st){el.dataset.state=st;el.classList.toggle('is-claimed',a.claimed);el.querySelector('.achievement-action').innerHTML=action(a);el.querySelector('h3').innerHTML=(a.ready?pendingDot:'')+esc(a.name);}
 const count=n(a.progress)+' / '+n(a.target);if(el.querySelector('.achievement-count').textContent!==count){el.querySelector('.achievement-count').textContent=count;const meter=el.querySelector('[role=progressbar]');meter.setAttribute('aria-valuenow',a.progress);meter.firstElementChild.style.width=a.progress/a.target*100+'%';}}
 const list=body.querySelector('.achievement-list'),focused=body.ownerDocument.activeElement;let index=0,moved=false;
 for(const a of s.all){const el=list.querySelector('[data-achievement-id="'+a.id+'"]');if(!el)continue;if(list.children[index]!==el){list.insertBefore(el,list.children[index]||null);moved=true;}index++;}
 if(moved&&focused?.isConnected&&list.contains(focused))focused.focus({preventScroll:true});
 }
 const api={render,refresh,summary,goal,icon};root.MareAchievementUI=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
