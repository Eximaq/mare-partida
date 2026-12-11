'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../akuma-system.js'),UI=require('../awakening-ui.js');
const defs=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:A,hakiProgression:require('../haki-progression.js')}).items;
const fixture=()=>({gold:0,onlineFruits:true,fruitAwakening:{version:1,tiers:{},available:true},equipment:{},inventory:A.catalog.map(f=>({id:f.id,fruitId:f.id,def:defs.findIndex(d=>d.fruitId===f.id),type:'akuma_no_mi'}))});

test('the owned fruit list is paginated without losing the selected fruit or catalog entries',()=>{
 const game=fixture(),state={...UI.createState(),selected:'akuma_supa_supa'},before=structuredClone(game),seen=[];
 for(let page=0;page<6;page++){state.fruitPage=page;const m=UI.model(game,state,defs);assert.equal(m.fruitPages,6);assert.equal(m.pageRows.length,5);assert.equal(m.selected.id,'akuma_supa_supa');seen.push(...m.pageRows.map(f=>f.id));}
 assert.equal(new Set(seen).size,30);assert.deepEqual(game,before);
 state.fruitPage=99;assert.equal(UI.model(game,state,defs).fruitPage,5);
 state.rank='E';assert.equal(UI.model(game,state,defs).fruitPage,0);
});

test('multiple effects of a skill stay together and every mobile gain page remains reachable',()=>{
 const game=fixture(),state={...UI.createState(),selected:'akuma_supa_supa',gainTab:'skills'},first=UI.model(game,state,defs,{compact:true});
 assert.equal(first.gainPages,2);assert.equal(first.gainGroups.length,1);assert.equal(first.gainGroups[0].label,'Espiral Cortante');
 state.gainPage=1;const second=UI.model(game,state,defs,{compact:true});
 assert.equal(second.gainGroups[0].label,'Retaliação Metálica');assert.equal(second.gainGroups[0].rows.length,2);
 assert.deepEqual(second.gainGroups[0].rows.map(r=>[r.from,r.to]),[[40,42],[30,31.5]]);
 state.gainTab='passives';const seen=[];
 for(let page=0;page<4;page++){state.gainPage=page;const m=UI.model(game,state,defs,{compact:true});assert.equal(m.gainPages,4);seen.push(...m.gainGroups.map(g=>g.label));}
 assert.deepEqual(seen,['Defesa física','Ataque físico','Reflexão de dano','Vida máxima']);
});

test('a fruit without scaling skills opens its passive gains and standby fruits have no invented gains',()=>{
 const game=fixture(),state={...UI.createState(),selected:'akuma_beri_beri',gainTab:'skills'};
 const m=UI.model(game,state,defs,{compact:true});assert.equal(m.gainTab,'passives');assert.equal(m.gainGroups.length,1);assert.equal(m.gainGroups[0].label,'Resistência a impacto');
 state.selected='akuma_ope_ope';assert.equal(UI.model(game,state,defs,{compact:true}).gainGroups.length,0);
});

test('mobile fruit pagination never changes global readiness or discards filtered rows',()=>{
 const game=fixture(),state={...UI.createState(),rank:'D'},m=UI.model(game,state,defs,{compact:true});
 assert.equal(m.rows.length,5);assert.equal(m.pageRows.length,4);assert.equal(m.fruitPages,2);
 state.fruitPage=1;assert.equal(UI.model(game,state,defs,{compact:true}).pageRows.length,1);
 assert.equal(UI.model(game,state,defs,{compact:true}).readyCount,m.readyCount);
});
