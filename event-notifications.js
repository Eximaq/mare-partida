/* Public event availability and the short announcement window are authored by the server. */
(function(root){
 'use strict';
 const destinations=new Set(['weekly-boss','god-valley','sword-event','kingdom-war']);
 function model(payload,now=payload?.serverNow){
  if(!Number.isFinite(now)||!Array.isArray(payload?.items))return [];
  const unique=new Map();
  for(const item of payload.items){
   if(!item||typeof item.id!=='string'||!item.id||typeof item.title!=='string'||!item.title.trim()
    ||!destinations.has(item.destination)||!Number.isFinite(item.openedAt)||!Number.isFinite(item.expiresAt)
    ||item.openedAt>now||item.expiresAt<=now||item.expiresAt<=item.openedAt)continue;
   unique.set(item.id,{id:item.id,eventType:item.eventType,bossId:item.bossId,title:item.title,
    phase:item.phase,openedAt:item.openedAt,expiresAt:item.expiresAt,destination:item.destination,
    label:typeof item.label==='string'?item.label:'Consulte o evento',
    actionLabel:typeof item.actionLabel==='string'&&item.actionLabel.trim()?item.actionLabel:'Ver evento',available:item.available===true});
  }
  return [...unique.values()].sort((a,b)=>b.openedAt-a.openedAt||a.id.localeCompare(b.id));
 }
 const API={model};root.MareEventNotifications=API;
 if(typeof module==='object')module.exports=API;
 if(!root.document)return;
 const doc=root.document;
 const compact=root.matchMedia('(max-width: 760px), (max-width: 950px) and (max-height: 520px)');
 const rows=new Map(),announced=new Map();
 let payload=null,serverAt=null,receivedAt=0,timer=null,expanded=false,onNavigate=null;
 let app,region,main,more,overflow,live,layoutObserver;
 const observed=new Set(),combatHuds=['weeklyBossHUD','weeklyDamageHUD','godValleyWarHUD'];
 const now=()=>serverAt===null?NaN:serverAt+(root.performance.now()-receivedAt);
 const icon='<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 36c4-4 8-4 12-1h20c3 0 5-3 5-5 0-4-3-6-7-5M35 29V17m7 10V16M35 17l-3-5m10 4 2-6"/><circle cx="31" cy="10" r="3"/><circle cx="44" cy="8" r="3"/><path d="M18 35C4 33 5 10 20 10c15 0 18 22 4 24-11 2-15-14-5-17 8-2 12 9 5 11-4 1-6-3-3-5M12 39h28"/></svg>';
 function mount(){
  if(region?.isConnected)return true;
  app=doc.getElementById('app');
  if(!app)return false;
  region=doc.createElement('aside');region.id='eventAnnouncements';region.hidden=true;
  region.setAttribute('aria-label','Avisos globais de eventos');
  main=doc.createElement('div');main.className='event-announcements-main';
  more=doc.createElement('button');more.type='button';more.className='event-announcements-more';more.hidden=true;
  more.setAttribute('data-event-more','');more.setAttribute('aria-controls','eventAnnouncementsMore');more.setAttribute('aria-expanded','false');
  overflow=doc.createElement('div');overflow.id='eventAnnouncementsMore';overflow.className='event-announcements-overflow';overflow.hidden=true;
  live=doc.createElement('span');live.className='event-announcements-live';live.setAttribute('role','status');live.setAttribute('aria-live','polite');live.setAttribute('aria-atomic','true');
  more.addEventListener('click',()=>{expanded=!expanded;flush();});
  region.append(main,more,overflow,live);app.append(region);
  if(root.ResizeObserver){layoutObserver=new root.ResizeObserver(position);layoutObserver.observe(region);}
  return true;
 }
 function position(){
  if(!region||region.hidden){app?.style.removeProperty('--event-announcements-bottom');return;}
  const style=root.getComputedStyle(app),box=region.getBoundingClientRect();
  // The HUD rectangles are in viewport pixels; offsets are written in scaled CSS pixels.
  const scale=Number(root.getComputedStyle(region).zoom)||1;
  const menu=parseFloat(style.getPropertyValue('--menu-bottom'))||(compact.matches?208:88);
  const profile=parseFloat(style.getPropertyValue('--profile-bottom'))||150;
  let top=compact.matches?Math.max(profile,menu)+8:menu+10;
  for(const id of combatHuds){
   const hud=doc.getElementById(id);
   if(!hud)continue;
   if(layoutObserver&&!observed.has(hud)){layoutObserver.observe(hud);observed.add(hud);}
   const rect=hud.getBoundingClientRect();
   if(!hud.hidden&&rect.height>0&&rect.right>box.left&&rect.left<box.right)top=Math.max(top,rect.bottom/scale+8);
  }
  region.style.setProperty('--event-announcements-top',Math.ceil(top)+'px');
  // Only the passive rows reserve space; expanded notices are an intentional popover.
  const height=Math.max(main.getBoundingClientRect().height,more.hidden?0:more.getBoundingClientRect().height)/scale;
  app.style.setProperty('--event-announcements-bottom',Math.ceil(top+height)+'px');
 }
 function rowFor(item){
  let row=rows.get(item.id);
  if(!row){
   row=doc.createElement('article');row.className='event-announcement';row.dataset.eventAnnouncement=item.id;
   const emblem=doc.createElement('span');emblem.className='event-announcement-emblem';emblem.innerHTML=icon;
   const copy=doc.createElement('div');copy.className='event-announcement-copy';
   const title=doc.createElement('strong');title.className='event-announcement-title';
   const label=doc.createElement('span');label.className='event-announcement-label';copy.append(title,label);
   const action=doc.createElement('button');action.type='button';action.className='event-announcement-action';
   const caption=doc.createElement('span');caption.className='event-announcement-action-label';
   const arrow=doc.createElement('span');arrow.className='event-announcement-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='›';
   action.append(caption,arrow);
   action.addEventListener('click',()=>{
    const current=model(payload,now()).find(candidate=>candidate.id===item.id);
    if(!current){flush();return;}
    if(onNavigate)onNavigate(current.destination,current);
   });
   row.append(emblem,copy,action);rows.set(item.id,row);
  }
  row.dataset.available=String(item.available);row.dataset.phase=item.phase??'';
  row.querySelector('.event-announcement-title').textContent=item.title;
  row.querySelector('.event-announcement-label').textContent=item.label;
  const action=row.querySelector('button');
  action.querySelector('.event-announcement-action-label').textContent=item.actionLabel;
  action.setAttribute('aria-label',item.actionLabel+': '+item.title);
  action.title=item.actionLabel+': '+item.title;
  return row;
 }
 function reconcile(container,items){
  for(let i=0;i<items.length;i++){
   const row=rowFor(items[i]);
   if(container.children[i]!==row)container.insertBefore(row,container.children[i]??null);
  }
  while(container.children.length>items.length)container.lastElementChild.remove();
 }
 function flush(){
  if(timer!==null){root.clearTimeout(timer);timer=null;}
  if(!mount())return;
  const items=model(payload,now()),ids=new Set(items.map(item=>item.id));
  const limit=compact.matches?1:2,hiddenCount=Math.max(0,items.length-limit);
  if(!hiddenCount)expanded=false;
  const messages=[];
  for(const item of items){
   const state=item.phase+'\0'+item.label;
   if(announced.get(item.id)!==state){messages.push(item.title+': '+item.label);announced.set(item.id,state);}
  }
  for(const [id,row] of rows)if(!ids.has(id)){row.remove();rows.delete(id);announced.delete(id);}
  reconcile(main,items.slice(0,limit));reconcile(overflow,items.slice(limit));
  more.hidden=hiddenCount===0;more.textContent=expanded?'Recolher':'Mais '+hiddenCount;
  more.setAttribute('aria-label',expanded?'Recolher outros avisos de eventos':'Ver mais '+hiddenCount+' avisos de eventos');
  more.setAttribute('aria-expanded',String(expanded));overflow.hidden=!expanded;
  region.hidden=items.length===0;
  position();
  if(messages.length)live.textContent=messages.join('. ');
  if(items.length){
   const until=Math.min(...items.map(item=>item.expiresAt))-now();
   timer=root.setTimeout(flush,Math.max(1,Math.min(60000,until)));
  }
 }
 API.configure=options=>{onNavigate=typeof options?.onNavigate==='function'?options.onNavigate:null;};
 API.render=next=>{
  payload=next??null;
  // Re-rendering an unchanged snapshot must never restart a notice's clock.
  if(Number.isFinite(next?.serverNow)&&next.serverNow!==serverAt){serverAt=next.serverNow;receivedAt=root.performance.now();}
  flush();
 };
 compact.addEventListener('change',flush);
 doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)flush();});
 root.addEventListener('pagehide',()=>{if(timer!==null)root.clearTimeout(timer);timer=null;});
 root.addEventListener('pageshow',flush);
})(globalThis);
