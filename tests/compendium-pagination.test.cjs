'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const UI=require('../compendium-ui.js');
const game=()=>({onlineFruits:true,inventory:[],equipment:{},gold:0,akumaCompendium:['akuma_supa_supa'],akumaCompendiumTiers:{akuma_supa_supa:2},fruitAwakening:{version:1,tiers:{akuma_supa_supa:5},available:true}});

test('collection pages expose all thirty fruits once without changing global totals or the remembered selection',()=>{
 const source=game(),before=structuredClone(source),state={...UI.createState(),selected:'akuma_supa_supa',pageSize:8};
 const pages=Array.from({length:4},(_,page)=>UI.model(source,{...state,page}));
 assert.deepEqual(pages.map(m=>m.pageRows?.length),[8,8,8,6]);
 assert.equal(new Set(pages.flatMap(m=>m.pageRows.map(f=>f.id))).size,30);
 for(const m of pages){assert.equal(m.rows.length,30);assert.equal(m.pageCount,4);assert.equal(m.selected.id,'akuma_supa_supa');assert.equal(m.milestoneCount,2);assert.equal(m.milestoneTotal,110);}
 assert.deepEqual(source,before);
});

test('narrowed and empty filters clamp stale page numbers instead of hiding matching fruits',()=>{
 const state={...UI.createState(),page:999,pageSize:4,rank:'E'},m=UI.model(game(),state);
 assert.equal(m.page,1);assert.equal(m.pageCount,2);assert.equal(m.pageRows?.length,1);
 const one=UI.model(game(),{...state,query:'kuku'});assert.equal(one.page,0);assert.equal(one.pageCount,1);assert.equal(one.pageRows[0].id,'akuma_kuku_kuku');
 const none=UI.model(game(),{...state,query:'inexistente'});assert.equal(none.page,0);assert.equal(none.pageCount,1);assert.deepEqual(none.pageRows,[]);assert.equal(none.selected,null);
});
