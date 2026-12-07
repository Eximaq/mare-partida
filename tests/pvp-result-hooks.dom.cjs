'use strict';
// UI integration: transports and the shared overlay are the external boundaries.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const W=require('../kingdom-war.js');
const ROOT=path.join(__dirname,'..');
const SELF='11111111-1111-4111-8111-111111111111';
const room='god-valley:2026-12-07:2';
function setup(){
 const dom=new JSDOM('<button id="modesMenuTrigger">Modos</button><nav id="modesQuickMenu"><button id="goodValleyMenu">God Valley</button></nav>',{url:'https://pvp-results.invalid/',runScripts:'outside-only'});
 const w=dom.window,presented=[],dismissed=[],intervals=[];let clock=0;
 Object.defineProperty(w.document,'readyState',{value:'complete'});
 Object.defineProperty(w.performance,'now',{value:()=>clock});
 w.setInterval=cb=>{intervals.push(cb);return intervals.length;};w.clearInterval=()=>{};
 w.matchMedia=()=>({matches:false});w.requestAnimationFrame=()=>1;w.cancelAnimationFrame=()=>{};
 w.HTMLCanvasElement.prototype.getContext=()=>({});
 w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
 w.MarePvpResult={show(value){presented.push(value);return true;},dismiss(value){dismissed.push(value);}};
 const load=name=>w.eval(fs.readFileSync(path.join(ROOT,name),'utf8'));
 load('pvp-result-events.js');
 return {w,presented,dismissed,load,async poll(){clock+=2000;for(const cb of [...intervals])cb();await new Promise(r=>setImmediate(r));},close:()=>dom.window.close()};
}
const god=status=>({available:true,serverNow:'2026-12-07T21:20:00Z',factionId:'pirate',coins:0,
 event:{id:room,status,roomIndex:2,startsAt:'2026-12-07T21:00:00Z',endsAt:'2026-12-07T21:20:00Z',scores:{pirate:10,marine:5,revolutionary:1,government:2}},
 registration:{factionId:'pirate',status:status==='active'?'active':'registered'},arena:status==='active'?{id:room,mapId:'good-valley',endsAt:'2026-12-07T21:20:00Z'}:null});
function godSession(h,value){
 let refresh=()=>{};const s={available:true,controlled:true,data:{character:{id:SELF,factionId:'pirate'},online:{godValley:value,world:{mapId:'good-valley'},battle:{hp:100}}},subscribe(cb){refresh=cb;return()=>{};},async read(){refresh();}};
 h.w.MareGameSession=s;h.load('god-valley-war-ui.js');
 return {s,set(value){s.data.online.godValley=value;refresh();}};
}
test('God Valley UI presents its confirmed result once and keeps the overlay owned by its panel',async t=>{
 const h=setup();t.after(h.close);const s=godSession(h,god('active'));
 assert.equal(h.presented.length,0);s.set(god('finished'));
 assert.equal(h.presented.length,1);assert.equal(h.presented[0].outcome,'win');
 assert.equal(h.presented[0].host,h.w.document.querySelector('#godValleyDialog'));
 s.set(god('finished'));assert.equal(h.presented.length,1);
});
test('God Valley UI ignores a historical result and dismisses its visible result on identity change',t=>{
 const h=setup();t.after(h.close);const s=godSession(h,god('finished'));
 assert.equal(h.presented.length,0);
 s.s.data.character.id='other-character';s.set(god('finished'));
 assert.ok(h.dismissed.some(x=>x.host===h.w.document.querySelector('#godValleyDialog')));
});
function kingdom(){
 const now=Date.parse('2026-12-05T17:10:00Z'),d=W.project(W.create(W.calendar(now)),now,{id:SELF,crew:'own'},{},null);
 Object.assign(d,{phase:'open',notes:[],arena:{id:'match-1',mapId:'kingdom-war-bastion',phase:'fighting',until:now+1000,actors:[{id:SELF,name:'Pirata',side:'defend',hp:100,maxHP:100}]}});
 Object.assign(d.me,{id:SELF,crew:'own',registered:true,player:{id:SELF,present:true,state:'fighting'}});return d;
}
function kingdomSession(h,value){let current=value;h.w.MareKingdomWar=W;h.w.MareGameSession={controlled:true,data:{character:{id:SELF}},async api(){return structuredClone(current);}};h.load('kingdom-war-ui.js');return {set(value){current=value;}};}
test('Kingdom War UI forwards only its observed authoritative battle outcome',async t=>{
 const h=setup();t.after(h.close);const d=kingdom(),s=kingdomSession(h,d);await h.poll();
 assert.equal(h.presented.length,0);s.set({...d,arena:null,notes:[{battle:'match-1',reason:'defend',island:'dawn',now:d.now+1000}]});await h.poll();
 assert.equal(h.presented.length,1);assert.equal(h.presented[0].outcome,'win');
 assert.equal(h.presented[0].host,h.w.document.querySelector('.kingdom-war'));
 await h.poll();assert.equal(h.presented.length,1);
});
test('closing the Kingdom War panel dismisses only its own result overlay',async t=>{
 const h=setup();t.after(h.close);kingdomSession(h,kingdom());await h.poll();
 h.w.document.querySelector('.kingdom-war').close();
 assert.ok(h.dismissed.some(x=>x.host===h.w.document.querySelector('.kingdom-war')));
});
