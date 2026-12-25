(()=>{
 const frames={default:'Padrão',bronze:'Bronze',prata:'Prata',ouro:'Ouro',platina:'Platina',diamante:'Diamante',mestre:'Mestre dos Mares',lenda:'Lenda dos Mares','winter-0':'Ramos de pinho','winter-1':'Sakura','winter-2':'Gelo azul','winter-3':'Inverno'};
 const banners={ocean:'Azul',ember:'Vermelho',forest:'Verde','snow-0':'Enfermaria do cais','snow-1':'Porto da Neve Rosa','snow-2':'Fortaleza Boreal'};
 const requirements=['1.400 pétalas no Natal de Drum','Conjunto Neve Rosa','Conjunto Geada','Loja de Drum'];
 const frame=(el,k)=>{
   if(!el)return;
   el.querySelector(':scope > .regalia')?.remove();
   if(k==='default'||!Object.hasOwn(frames,k))return;
   const a=document.createElement('i');a.className='regalia';a.setAttribute('aria-hidden','true');
   a.style.borderImageSource='url("/kz25-'+k+'.webp")';el.append(a);
 };
 const banner=(el,k)=>el.dataset.mural=Object.hasOwn(banners,k)?k:'ocean';
 function dress(sheet,data={}){
  const info=sheet.querySelector('.kp-info'),stage=sheet.querySelector('.kp-stage'),host=sheet.querySelector('.regalia-menu');
  const paint=k=>{frame(stage,k);frame(info,k)};
  paint(data.selected);if(data.banner)banner(info,data.banner);
  if(!host||!data.frames)return;
  let pending=false,preview=data.selected;
  const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e};
  host.replaceChildren();
  const note=el('div','','reg-note');note.role='status';
  function section(map,key,owned,current){
   const isFrame=key==='profileFrame',title=el('h4',isFrame?'Molduras':'Banners'),grid=el('div','',isFrame?'reg-grid':'reg-banners');
   host.append(title,grid);
   let chosen=current;
   const hint=el('div','','reg-detail'),msg=el('span'),act=el('button');act.type='button';hint.append(msg,act);host.append(hint);
   const choices=[];
   function select(k){
     chosen=k;const have=owned.includes(k);
     if(isFrame){preview=k;paint(k)}else banner(info,k);
     const i=Number(k.split('-')[1]);
     const rule=Number.isInteger(i)?requirements[i]:isFrame&&k!=='default'?'Alcance '+map[k]+' nesta temporada':'Livre';
     msg.textContent=map[k]+' · '+(k===current?'Em uso':have?'Disponível':rule);
     act.disabled=!have||k===current;
     act.textContent=!have?'Bloqueada':k===current?'Equipada':k==='default'?'Remover':'Equipar';
     for(const [id,e] of choices)e.setAttribute('aria-pressed',String(id===k));
   }
   for(const [id,name] of Object.entries(map)){
     const b=el('button','','reg-option');b.type='button';b.title=name;b.setAttribute('aria-label',name);
     const pic=el('span','','reg-pic');b.append(pic);
     if(isFrame){frame(pic,id);pic.append(el('span',id==='default'?'—':'⚓'))}else banner(pic,id);
     const lock=owned.includes(id)?(id===current?'✓':''):'';
     if(lock)b.append(el('b',lock));
     if(!owned.includes(id)){b.classList.add('reg-locked');b.insertAdjacentHTML('beforeend','<b><svg viewBox="0 0 16 18" width="10" height="12"><path fill="none" stroke="currentColor" stroke-width="2" d="M4 8V6a4 4 0 0 1 8 0v2"/><rect x="1" y="7" width="14" height="10" rx="2" fill="currentColor"/></svg></b>')}
     b.onclick=()=>{if(!pending)select(id)};grid.append(b);choices.push([id,b]);
   }
   select(current);
   act.onclick=async()=>{
     if(pending||!owned.includes(chosen)||chosen===current)return;
     pending=act.disabled=true;note.textContent='Salvando…';
     try{
       if(!await window.kzSaveLook?.(key,chosen))throw Error();
       data[isFrame?'selected':'banner']=chosen;
       if(sheet.isConnected)dress(sheet,data);
     }catch{select(current);note.textContent='Não foi possível salvar. Tente novamente.'}
     finally{pending=false}
   };
  }
  section(banners,'profileBanner',data.banners,data.banner);
  section(frames,'profileFrame',data.frames,data.selected);
  if(data.flakes){
   const b=el('button','❄  Flocos de neve','reg-flakes');b.type='button';host.append(b);
   b.onclick=async()=>{
    if(b.disabled)return;
    b.disabled=true;
    try{
     await window.MareGameSession.drum({op:'emote',requestId:crypto.randomUUID()});
     selfAt=Date.now();note.textContent='Flocos ativados';
    }catch{note.textContent='Aguarde 12 segundos entre usos.'}
    finally{b.disabled=false}
   }
  }
  host.append(el('small','Os elos conquistados valem até o fim da temporada. As molduras de Drum são permanentes.'),note);
 }
 const badges={
   beta:['Beta Player','Jogador do BETA','Participação registrada no Beta','kz-profile-Beta-Player-e8ef2262c3d8f9a9.svg'],
   drum:['Natal de Drum','Participação no Evento de Natal','1.400 pétalas em Drum','kz25-drum.webp']
 };
 function awards(data){
  return Object.entries(badges).filter(([k])=>data?.[k]).map(([k,[name,,,src]])=>'<span tabindex="0" role="img" aria-label="'+name+'" data-badge25="'+k+'"><img src="/'+src+'" alt=""></span>').join('')||'<span>Nenhuma badge conquistada.</span>';
 }
 let tip,hold,active;
 function close(){
   clearTimeout(hold);tip?.remove();tip=active=null;
 }
 function open(el){
   close();if(!el.isConnected)return;
   const [name,desc,how,src]=badges[el.dataset.badge25];
   active=el;tip=document.createElement('div');tip.className='reg-tooltip';tip.role='tooltip';
   tip.innerHTML='<img alt="" src="/'+src+'"><b>'+name+'</b><span>'+desc+'</span><small>'+how+'</small>';
   document.body.append(tip);const r=el.getBoundingClientRect();
   tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-6,r.left))+'px';
   tip.style.top=Math.max(4,r.top-tip.offsetHeight-6)+'px';
 }
 for(const name of ['pointerover','pointerdown','focusin'])document.addEventListener(name,e=>{
   const el=e.target.closest?.('[data-badge25]');if(!el)return;
   if(name==='pointerdown'&&e.pointerType!=='mouse'){close();hold=setTimeout(()=>open(el),400)}
   else if((name==='pointerover'&&e.pointerType==='mouse')||(name==='focusin'&&el.matches(':focus-visible')))open(el);
 },true);
 for(const name of ['pointerout','pointerup','pointercancel','focusout','scroll','blur'])window.addEventListener(name,e=>{
   if(name==='pointerup'&&e.pointerType==='mouse')return;
   if(name==='pointerout'&&active&&active.contains(e.relatedTarget))return;
   if(hold||tip)close();
 },true);
 function mark(p){
   const id=p?.profileFrame;
   if(!Object.hasOwn(frames,id)||id==='default'||(!id.startsWith('winter-')&&!(p.frameUntil>Date.now())))return '';
   return ' data-moldura="'+id+'" style="--kzframe:url(/kz25-'+id+'.webp)"';
 }
 function mail(l){
   const id=l.sourceId.replace('oficial-25-','');
   const icons={paid:'/assets/ui/character-hud/hd/kairoseki.webp',luffy:'/assets/skins/visual-completo/luffy/icon.webp',coby:'/assets/skins/visual-completo/coby/icon.webp','straw-hat-v3':'/assets/player-cosmetics/straw-hat-v3/icon.png','beta-golden-age':'/kz25-gold.webp',flakes:'/kz25-drum.webp'};
   const icon=Object.hasOwn(icons,id)?icons[id]:id==='beta'?'/kz-profile-Beta-Player-e8ef2262c3d8f9a9.svg':id==='drum'||/^drum-[0-2]-(head|coat|boots|legs|gloves)$/.test(id)||/^winter-[0-3]$/.test(id)||/^snow-[0-2]$/.test(id)?'/kz25-'+id+'.webp':null;
   return {name:l.message.split(' · Recompensa da sua conta')[0].split('. O período')[0],icon};
 }
 let selfAt=0;
 function flakes(ctx,peer,x,y,low,self=false){
   const age=Date.now()-(self?selfAt:peer.flakesMs);
   if(!(age>=0&&age<2400))return;
   const t=age/2400;ctx.save();
   ctx.globalAlpha*=Math.min(1,(1-t)*4);
   ctx.fillStyle='#e4faff';ctx.strokeStyle='#295b82';ctx.lineWidth=2;ctx.textAlign='center';ctx.font='bold 15px sans-serif';
   for(let i=0;i<(low?1:7);i++){
    const dx=x+(low?0:Math.sin(i*5.7+t*2)*26),dy=y-102+(low?0:t*36-(i*7)%23);
    ctx.strokeText('❄',dx,dy);ctx.fillText('❄',dx,dy);
   }
   ctx.restore();
 }
 window.KzHall={flakes,mark,mail,frame,dress,awards,frames,banners};
})()
