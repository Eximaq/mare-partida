'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const source=fs.readFileSync(require.resolve('../god-valley-war-ui.js'),'utf8');
const helpSource=fs.readFileSync(require.resolve('../hud-context-help.js'),'utf8');
async function fixture(){
 const dom=new JSDOM('<button id="modesMenuTrigger">Modos</button><div id="modesQuickMenu"><button id="goodValleyMenu">God Valley</button></div>',{runScripts:'outside-only',url:'http://localhost/'});
 const w=dom.window,subs=new Set(),commands=[];
 w.HTMLElement.prototype.getClientRects=function(){return [this.getBoundingClientRect()];};
 w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
 const war={available:true,serverNow:'2026-12-09T20:40:00Z',coins:45,registered:true,registration:{status:'registered'},canRegister:false,
  policy:{maxPerFaction:5,maxParticipants:20},event:{id:'room-1',editionId:'extra-1',roomIndex:1,status:'registration',counts:{pirate:5,marine:5,revolutionary:5,government:5},
   registrationOpensAt:'2026-12-09T20:30:00Z',startsAt:'2026-12-09T21:00:00Z',endsAt:'2026-12-09T21:20:00Z'},arena:null,shop:[]};
 const session=w.MareGameSession={available:true,controlled:true,busy:false,pending:null,
  data:{character:{id:'self',factionId:'pirate'},online:{godValley:war,world:{mapId:'lobby'},battle:{hp:1000}}},
  subscribe(fn){subs.add(fn);return ()=>subs.delete(fn);},async read(){},
  async command(action,payload){commands.push({action,payload});}};
 w.eval(helpSource);w.eval(source);
 w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
 await Promise.resolve();
 const refresh=()=>{for(const fn of subs)fn();};
 return {dom,w,session,war,commands,refresh,dialog:w.document.getElementById('godValleyDialog'),
  enter(){war.event.status='active';war.registration.status='active';war.arena={id:'room-1',mapId:'good-valley',endsAt:war.event.endsAt};session.data.online.world.mapId='good-valley';refresh();}};
}
test('the registration panel closes once on arena entry and may be reopened during combat',async()=>{
 const f=await fixture();
 try{
  f.w.MareGodValleyWarUI.open();assert.equal(f.dialog.open,true);
  f.enter();assert.equal(f.dialog.open,false,'an old registration modal must not obstruct arena controls');
  assert.equal(f.w.document.getElementById('godValleyWarHUD').hidden,false);
  f.w.MareGodValleyWarUI.open();assert.equal(f.dialog.open,true);
  f.refresh();assert.equal(f.dialog.open,true,'polling must not close a panel deliberately reopened during this arena');
  assert.deepEqual(f.commands,[],'entering presentation must not send combat or leave commands');
 }finally{f.dom.window.close();}
});
test('rules stay available behind contextual help and closing it keeps the selected action usable',async()=>{
 const f=await fixture();
 try{
  f.w.MareGodValleyWarUI.open();
  const help=f.dialog.querySelector('[data-hud-help="god-valley-help"]');
  assert.equal(help?.getAttribute('aria-label'),'Regras e recompensas de God Valley');
  help.click();const popup=f.w.document.getElementById('hudContextHelp');assert.equal(popup.hidden,false);
  assert.match(popup.textContent,/10 moedas/);assert.equal(popup.querySelectorAll('dl>div').length,7);
  f.refresh();assert.equal(popup.hidden,false,'polling preserves contextual help');
  popup.querySelector('[data-hud-help-close]').click();assert.equal(popup.hidden,true);
  assert.equal(f.dialog.querySelector('[data-god-valley-op="unregister"]').disabled,false);
 }finally{f.dom.window.close();}
});
