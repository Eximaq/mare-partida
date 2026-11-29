/* Shared cosmetic policy. Never owns equipment, combat stats or storage. */
(function(root){
  'use strict';
  const modes={18:'partial',19:'full',129:'partial',136:'full',143:'partial',150:'partial',157:'none',164:'none',171:'partial',178:'none'};
  const policies=Object.freeze(Object.fromEntries(Object.entries(modes).map(([id,hairHideMode])=>[id,Object.freeze({hairHideMode,hairOcclusion:hairHideMode==='full'?'all':hairHideMode==='partial'?'crown':'none'})])));
  const equippedHead=player=>root.MareCosmeticArt?.selection(player)?.head??player?.equipment?.head;
  function alwaysHidden(player){
    const head=equippedHead(player),id=head?.def??head,look=player?.appearance96;
    return player?.__femaleSharedReceiver!==true&&!['female','feminino'].includes(look?.gender??look?.body)&&(id===18||id===19);
  }
  const hidden=player=>alwaysHidden(player)||(player?.preferences?.hideHeadgear??player?.hideHeadgear)===true;
  function resolve(item,{hidden=false,model=null}={}){
    const id=typeof item==='object'?item?.def:item,equipped=id!==null&&id!==undefined&&id!=='original'&&id!=='none';
    const visible=equipped&&!hidden;
    const legacy={all:'full',crown:'partial',none:'none'},requested=model?.hairHideMode||legacy[model?.hairOcclusion]||(model?.hideHair===true?'full':null)||policies[id]?.hairHideMode||'full';
    const hairHideMode=visible?(['none','partial','full'].includes(requested)?requested:'full'):'none',hairOcclusion=hairHideMode==='full'?'all':hairHideMode==='partial'?'crown':'none';
    return {equipped,visible,hidden:hidden===true,hairHideMode,hairOcclusion,hideHair:hairHideMode==='full'};
  }
  function withPreference(player,value){
    if(!player||typeof value!=='boolean')return null;
    return {...player,preferences:{...player.preferences,hideHeadgear:value}};
  }
  function button(player){
    const fixed=alwaysHidden(player),state=resolve(equippedHead(player),{hidden:hidden(player)}),label=fixed?'Capacete oculto automaticamente':state.hidden?'Mostrar capacete':'Ocultar capacete';
    const eye=state.hidden?'<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.5 5.3A12 12 0 0 1 12 5c5 0 9 7 9 7a18 18 0 0 1-3.1 3.8M6.2 6.2A22 22 0 0 0 3 12s4 7 9 7a11 11 0 0 0 5-1.3"/>':'<path d="M3 12s4-7 9-7 9 7 9 7-4 7-9 7-9-7-9-7Z"/><circle cx="12" cy="12" r="3"/>';
    return `<button type="button" class="op-headgear-toggle${state.hidden?' is-hidden':''}" data-headgear-visibility aria-label="${label}" title="${state.equipped?label:'Equipe um item de cabeça'}" aria-pressed="${state.visible}" ${state.equipped&&!fixed?'':'disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${eye}</svg></button>`;
  }
  const api={policies,equippedHead,alwaysHidden,hidden,resolve,withPreference,button};root.MareHeadgear=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);
