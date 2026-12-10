'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('../boss-dungeon-system.js');
require('../forge-system.js');
require('../boss-dungeon-ui.js');
const ui=globalThis.MareBossDungeonUI;
const fixture=()=>({level:75,characterId:'captain',inventory:[],stats:{goldEarned:100000},bossDungeons:{records:{alvida:{phase:'claimed'},morgan:{phase:'pending',reward:{xp:10,berry:100}},buggy:{phase:'claimed'}}}});
const render=(selected,game=fixture(),active)=>ui.render(game,selected,()=>100,s=>s,active);
const expectedIds=['alvida','morgan','buggy','kuro','krieg','arlong','smoker','wapol','crocodile','rob-lucci','gecko-moria','kuma','kizaru','hancock','magellan','ace','aokiji','akainu'];
function picker(html){const found=html.match(/<select\b[^>]*data-dungeon-picker[^>]*>([\s\S]*?)<\/select>/);assert(found,'Mobile boss picker must be rendered');return [...found[1].matchAll(/<option\b([^>]*)>([^<]*)<\/option>/g)].map(([,attrs,label])=>({id:attrs.match(/value="([^"]*)"/)[1],selected:/\bselected\b/.test(attrs),disabled:/\bdisabled\b/.test(attrs),label}));}
test('mobile selection follows the current boss and allows previewing every locked destination',()=>{
 const rows=picker(render('crocodile'));
 assert.deepEqual(rows.map(row=>row.id),expectedIds);
 assert.deepEqual(rows.filter(row=>row.selected).map(row=>row.id),['crocodile']);
 assert(rows.every(row=>!row.disabled),'Insufficient level blocks entry, not preview selection');
 assert.match(rows.find(row=>row.id==='crocodile').label,/90/);
 assert.match(rows.find(row=>row.id==='alvida').label,/Concluída/);
 assert.match(rows.find(row=>row.id==='morgan').label,/Baú pendente/);
 assert.deepEqual(picker(render('missing')).filter(row=>row.selected).map(row=>row.id),['alvida']);
});
test('compact entry keeps unavailable destinations gated and pending/active recovery available',()=>{
 for(const [id,active,disabled,label] of [['crocodile',null,true,'ENTRAR NA MASMORRA'],['alvida',null,true,'CONCLUÍDA'],['arlong',null,false,'ENTRAR NA MASMORRA'],['morgan',null,false,'RECUPERAR RECOMPENSA NO MAPA'],['arlong','arlong',false,'VOLTAR À ARENA']]){
  const button=render(id,fixture(),active).match(new RegExp('<button\\b([^>]*data-dungeon-enter="'+id+'"[^>]*)>([^<]*)<\\/button>'));
  assert(button,'Entry action retains its delegated handler target for '+id);
  assert.equal(/\bdisabled\b/.test(button[1]),disabled,id);assert.equal(button[2],label,id);
 }
});
test('collapsing explanatory rules preserves the retry and one-time completion information',()=>{
 const html=render('arlong'),rules=html.match(/<details\b[^>]*class="[^"]*dungeon-rules[^"]*"[^>]*>([\s\S]*?)<\/details>/);
 assert(rules,'The explanatory rules need an accessible disclosure');
 assert.match(rules[1],/<summary\b[^>]*>[^<]+<\/summary>/);
 assert.match(rules[1],/vitória fica registrada para este personagem/);
 assert.match(rules[1],/Se cair ou sair antes da vitória, você poderá tentar novamente/);
 assert.match(html,/Caixa de Equipamento Épico Aleatório/);
 assert.match(html,/Potencial 70% · Vinculada ao personagem/);
 assert.match(html,/Recolha a recompensa no baú da arena após vencer/);
});
