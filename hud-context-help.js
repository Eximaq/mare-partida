/* Shared contextual explanations. Content stays in each HUD's own renderer. */
(function(root){
 'use strict';
 const doc=root.document;if(!doc||root.MareHudHelp)return;
 const selector='button[data-hud-help]';
 let popup=null,active=null,owner=null,pinned=false,timer=0,skipFocus=false,focusAt='other',contentKey='';
 const triggerFor=node=>node?.closest?.(selector);
 const templateFor=button=>{const node=doc.getElementById(button?.dataset.hudHelp||'');return node?.tagName==='TEMPLATE'?node:null;};
 const visible=button=>button?.isConnected&&button.getClientRects().length&&!button.closest('[hidden],.hidden,[inert],dialog:not([open])');
 function ensure(){
  if(popup)return;
  popup=doc.createElement('aside');popup.id='hudContextHelp';popup.className='game-tooltip hud-help-popover';
  popup.setAttribute('popover','manual');popup.setAttribute('role','dialog');popup.setAttribute('aria-modal','false');popup.setAttribute('aria-labelledby','hudContextHelpTitle');popup.tabIndex=-1;popup.hidden=true;
  popup.addEventListener('pointerenter',()=>clearTimeout(timer));popup.addEventListener('pointerleave',later);
  popup.addEventListener('click',event=>{if(event.target.closest('[data-hud-help-close]'))hide(true);});
 }
 function nativeOpen(){return typeof popup?.showPopover==='function'&&popup.matches(':popover-open');}
 function hide(restore=false){
  clearTimeout(timer);if(!active)return;
  const previous=active;previous.setAttribute('aria-expanded','false');active=null;pinned=false;focusAt='other';contentKey='';
  if(nativeOpen())popup.hidePopover();popup.hidden=true;
  if(restore&&visible(previous)){skipFocus=true;previous.focus({preventScroll:true});queueMicrotask(()=>{skipFocus=false;});}
 }
 function material(button){
  popup.removeAttribute('style');popup.dataset.skin=button.dataset.hudHelpSkin||'game';
  if(popup.dataset.skin==='crew'){
   const surface=button.closest('.crew-profession-collective')||button.parentElement,style=getComputedStyle(surface),heading=getComputedStyle(button.parentElement);
   popup.style.setProperty('--hud-help-ink',style.color);popup.style.setProperty('--hud-help-heading',heading.color);popup.style.setProperty('--hud-help-font',style.fontFamily);popup.style.setProperty('--hud-help-border',style.borderTopColor);
  }else{
   const source=doc.getElementById('gameTooltip');
   if(source){const style=getComputedStyle(source);for(const name of ['color','background','border','border-radius','box-shadow','text-shadow','font','letter-spacing','backdrop-filter'])popup.style.setProperty(name,style.getPropertyValue(name));}
  }
 }
 function place(){
  if(!active||popup.hidden)return;
  if(!visible(active)){hide();return;}
  const anchor=active.getBoundingClientRect();popup.style.left='0px';popup.style.top='0px';popup.style.maxHeight='none';
  const box=popup.getBoundingClientRect(),scale=box.width/popup.offsetWidth||1,below=innerHeight-anchor.bottom-20,above=anchor.top-20;
  const down=box.height<=below||(box.height>above&&below>=above),available=Math.max(60,down?below:above);
  popup.style.maxHeight=(Math.min(available,innerHeight-24)/scale)+'px';
  const actual=popup.getBoundingClientRect(),left=Math.max(12,Math.min(anchor.left,innerWidth-actual.width-12)),top=down?anchor.bottom+8:anchor.top-actual.height-8;
  popup.style.left=(left/scale)+'px';popup.style.top=(Math.max(12,top)/scale)+'px';
 }
 function open(button,pin=false,{keepFocus=false}={}){
  const template=templateFor(button);if(!template||!visible(button))return;
  clearTimeout(timer);ensure();
  const nextOwner=button.closest('dialog,[role="dialog"][aria-modal="true"]')||doc.body;
  const changed=active!==button,newContent=template.innerHTML+'\n'+template.dataset.hudHelpTitle;
  if(active&&changed)active.setAttribute('aria-expanded','false');
  if(popup.parentElement!==nextOwner){if(nativeOpen())popup.hidePopover();nextOwner.append(popup);}
  const wasPinned=pinned&&!!active;active=button;owner=nextOwner;pinned=pin||(!changed&&wasPinned);
  if(changed||contentKey!==newContent){
   const returnToClose=keepFocus&&focusAt==='popup',scroll=popup.scrollTop;
   material(button);popup.replaceChildren();
   const section=doc.createElement('section');section.className='game-tip-help';
   const heading=doc.createElement('header');heading.className='hud-help-heading';
   const title=doc.createElement('h3');title.id='hudContextHelpTitle';title.className='game-tip-name';title.textContent=template.dataset.hudHelpTitle||'Ajuda';
   const close=doc.createElement('button');close.type='button';close.dataset.hudHelpClose='';close.setAttribute('aria-label','Fechar ajuda');close.textContent='×';heading.append(title,close);section.append(heading);
   const content=doc.createElement('div');content.className='hud-help-copy';content.append(template.content.cloneNode(true));section.append(content);popup.append(section);contentKey=newContent;
   popup.hidden=false;if(typeof popup.showPopover==='function'&&!nativeOpen())popup.showPopover();place();popup.scrollTop=scroll;
   if(returnToClose)close.focus({preventScroll:true});
  }else{popup.hidden=false;if(typeof popup.showPopover==='function'&&!nativeOpen())popup.showPopover();place();}
  button.setAttribute('aria-expanded','true');
  if(!keepFocus)focusAt=doc.activeElement===button?'trigger':popup.contains(doc.activeElement)?'popup':'other';
 }
 function later(){clearTimeout(timer);timer=setTimeout(()=>{if(active&&!pinned&&doc.activeElement!==active&&!popup.contains(doc.activeElement)&&!popup.matches(':hover'))hide();},180);}
 function belongs(scope){return !scope||scope===owner||scope.contains(active)||scope.contains(popup)||owner?.contains(scope)||scope.contains(templateFor(active));}
 function close(scope){if(active&&belongs(scope))hide();}
 function refresh(scope){
  if(!active||!belongs(scope))return;
  const id=active.dataset.hudHelp,button=[...doc.querySelectorAll(selector)].find(node=>node.dataset.hudHelp===id&&visible(node));
  if(!button){hide();return;}
  const restoreTrigger=focusAt==='trigger',wasPinned=pinned;open(button,wasPinned,{keepFocus:true});
  if(restoreTrigger&&doc.activeElement!==button){skipFocus=true;button.focus({preventScroll:true});queueMicrotask(()=>{skipFocus=false;});}
 }
 doc.addEventListener('pointerover',event=>{const button=triggerFor(event.target);if(event.pointerType!=='touch'&&button&&!button.contains(event.relatedTarget))open(button);});
 doc.addEventListener('pointerout',event=>{const button=triggerFor(event.target);if(button&&button===active&&!button.contains(event.relatedTarget))later();});
 doc.addEventListener('focusin',event=>{
  const button=triggerFor(event.target);if(button){if(!skipFocus)open(button);if(active===button)focusAt='trigger';}
  else if(popup?.contains(event.target)){focusAt='popup';clearTimeout(timer);}
  else if(active)hide();
 });
 doc.addEventListener('focusout',event=>{if(active&&(triggerFor(event.target)===active||popup.contains(event.target)))later();});
 doc.addEventListener('click',event=>{
  const button=triggerFor(event.target);if(!button)return;
  if(active===button&&pinned){hide();return;}
  open(button,true);popup?.querySelector('[data-hud-help-close]')?.focus({preventScroll:true});
 });
 doc.addEventListener('pointerdown',event=>{if(active&&!active.contains(event.target)&&!popup.contains(event.target))hide();},true);
 root.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&active){event.preventDefault();event.stopImmediatePropagation();hide(true);}
  else if(active&&event.key==='ArrowDown'&&triggerFor(event.target)===active){event.preventDefault();pinned=true;popup.querySelector('[data-hud-help-close]').focus({preventScroll:true});}
 },true);
 root.addEventListener('resize',place);root.addEventListener('scroll',event=>{if(active&&!popup.contains(event.target))place();},true);
 doc.addEventListener('close',event=>close(event.target),true);
 root.MareHudHelp={close,refresh};
})(globalThis);
