'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('../forge-system.js'),UI=require('../forge-ui.js'),Summary=require('../operation-summary.js');
require('../game-tooltips.js');
const defs=[
 {name:'Sabre de origem',slot:'weapon',type:'sword',attack:10,defense:2,hp:20,rarity:'rare'},
 {name:'Katana de destino',slot:'weapon',type:'sword',attack:20,defense:2,hp:20,rarity:'epic'},
 {name:'Mosquete',slot:'weapon',type:'gunner',attack:20,rarity:'rare'},
 {id:'transfer-medal',name:'Medalha de Transferência',kind:'forge-transfer',slot:'consumable',rarity:'rare',stackLimit:99999}
];
const make=()=>F.migrate({characterId:'owner',level:20,classId:'sword',gold:1000000,materials:2000,forgeSeq:0,
 equipment:{weapon:{id:'source',def:0,level:20,plus:5,upgradeBerrySpent:999999}},
 inventory:[{id:'target',def:1,level:20,plus:1},{id:'gun',def:2,level:20,plus:0},{id:'medal',def:3,qty:2,level:1,plus:0}]
},defs);
const command={type:'transfer',itemId:'source',targetItemId:'target',medalItemId:'medal',expectedSeq:0};
const render=(g,ui)=>UI.render({game:g,defs,item:g.equipment.weapon,ui,result:null,derive:()=>({power:200,attributes:{}}),icon:()=>'',escapeHTML:String,fmt:String});

test('transfer confirmation names both equipment changes and the two exact costs without mutation',()=>{
 const g=make(),before=structuredClone(g),m=Summary.forge(g,command,defs);
 assert.equal(m.error,'');
 assert.deepEqual(m.changes.map(c=>[c.before,c.after]),[['+5','+0'],['+1','+5']]);
 assert.equal(m.costs.find(c=>c.name==='Berry').needed,47520);
 assert.equal(m.costs.find(c=>c.name==='Medalha de Transferência').needed,1);
 assert.equal(m.costs.find(c=>c.name==='Medalha de Transferência').remaining,1);
 assert.match(m.notice,/48\.400/);assert.match(m.notice,/880/);assert.match(m.notice,/47\.520/);
 assert.deepEqual(g,before);
});

test('confirmation fingerprint detects destination, medal and source cost changes before acceptance',()=>{
 const g=make(),first=Summary.forge(g,command,defs).fingerprint;
 g.inventory[0].plus=2;
 assert.notEqual(Summary.forge(g,command,defs).fingerprint,first);
 const second=Summary.forge(g,command,defs).fingerprint;
 g.inventory[2].qty=1;
 assert.notEqual(Summary.forge(g,command,defs).fingerprint,second);
 const third=Summary.forge(g,command,defs).fingerprint;
 g.equipment.weapon.level++;
 assert.notEqual(Summary.forge(g,command,defs).fingerprint,third);
});

test('material confirmation terms ignore balance updates but detect a different binding or strengthening',()=>{
 const g=make(),original=Summary.forge(g,command,defs).termsFingerprint;
 assert.equal(typeof original,'string');
 g.gold+=100;
 assert.equal(Summary.forge(g,command,defs).termsFingerprint,original);
 g.inventory[2].binding='character';g.inventory[2].boundToCharacter='owner';
 assert.notEqual(Summary.forge(g,command,defs).termsFingerprint,original);
 const bound=Summary.forge(g,command,defs).termsFingerprint;
 g.equipment.weapon.plus=6;
 assert.notEqual(Summary.forge(g,command,defs).termsFingerprint,bound);
});

test('transfer rendering keeps incompatible weapons out of destination selection and exposes the cost',()=>{
 const g=make(),view=render(g,{tab:'transfer',transferSlot:'target',transferSourceId:'source',transferTargetId:'target'});
 assert.match(view,/data-forge-transfer-slot="source"/);
 assert.match(view,/data-forge-transfer-slot="target"/);
 assert.match(view,/data-forge-item="target"/);
 assert.doesNotMatch(view,/data-forge-item="gun"/);
 assert.match(view,/Custo integral[^<]*<b[^>]*>48400/);
 assert.match(view,/Desconto[^<]*<b[^>]*>−880/);
 assert.match(view,/Total[^<]*<b[^>]*>47520/);
 assert.match(view,/data-forge-action="transfer"[^>]*>/);
});

test('expanded forge catalogue shows 32 items and ignores removed saved filters',()=>{
 const g=make();g.inventory=Array.from({length:40},(_,n)=>F.normalizeItem({id:'gear-'+n,def:1,level:1,plus:0},defs));
 const view=render(g,{tab:'reforge',filters:{where:'equipped',level:'9999'}});
 assert.equal([...view.matchAll(/data-forge-item="/g)].length,32);
 assert.doesNotMatch(view,/data-forge-filter="(?:where|level)"/);
});

test('choosing source then destination only updates selection and rejects an incompatible weapon',()=>{
 const g=make(),before=structuredClone(g),ui={tab:'transfer',transferSlot:'source'};
 assert.equal(typeof UI.selectTransferItem,'function');
 assert.equal(UI.selectTransferItem(g,defs,ui,'source'),true);
 assert.equal(ui.transferSlot,'target');
 assert.equal(UI.selectTransferItem(g,defs,ui,'gun'),false);
 assert.equal(UI.selectTransferItem(g,defs,ui,'target'),true);
 assert.equal(ui.transferSourceId,'source');assert.equal(ui.transferTargetId,'target');
 assert.deepEqual(g,before);
});
