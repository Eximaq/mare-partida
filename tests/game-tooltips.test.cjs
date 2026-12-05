'use strict';
const assert=require('node:assert/strict');
const Tooltip=require('../game-tooltips.js');

assert.deepEqual(Tooltip.filterCleanStats({attack:0,defense:36,hp:254,crit:0,attributes:{strength:2,dexterity:0}}),{defense:36,hp:254,strength:2});
assert.deepEqual(Tooltip.filterCleanStats({healing_received_percent:.05,max_hp_percent:.03}),{healing_received_percent:5,max_hp_percent:3});
const hovered={name:'Cinto do Assassino',typeName:'cinto',rarity:'uncommon',rarityName:'Incomum',level:55,className:'Gatunos',allowed:false,stats:{defense:36,hp:254,attack:0},power:102};
const equipped={...hovered,name:'Cinto do Guerreiro',rarity:'rare',rarityName:'Raro',allowed:true,stats:{defense:57,hp:275},power:132};
const html=Tooltip.itemHTML(hovered,equipped);
assert.match(html,/with-comparison/);
assert.match(html,/EQUIPADO AGORA/);
assert.match(html,/−21/);
assert.match(html,/−30/);
assert.doesNotMatch(html,/Ataque/);
assert.match(html,/blocked/);
assert.match(html,/rarity-rare/);
const skill=Tooltip.skillHTML({name:'Impacto',key:'1',cooldown:8,cost:17,description:'Causa 250% de dano físico.',damageType:'physical'});
assert.match(skill,/Recarga/);
assert.match(skill,/17 Energia/);
assert.match(skill,/game-tip-number/);
assert.equal(Tooltip.skillHTML({name:'<img>',description:'<script>'}).includes('<script>'),false);
console.log('Game tooltips OK');

const help=Tooltip.helpHTML({title:'<img>',description:'Força <script> +25%'});
assert(help.includes('&lt;script&gt;'));assert(!help.includes('<script>'));assert(help.includes('Força'));

const roundedQuality=Tooltip.itemHTML({...hovered,stats:{strength:23.44,crit:.041}});assert(roundedQuality.includes('+24'));assert(roundedQuality.includes('+5%'));assert(!roundedQuality.includes('23.44'));

const skull=Tooltip.skillHTML({name:'Quebra-Crânio',key:'2',cooldown:23.217072558373086,cost:55,description:'Golpe em um raio de 2 tiles (128 px). Aplica stun.'});
assert.match(skull,/<b>24 s<\/b>/);
assert.match(skull,/2 passos/);
assert.match(skull,/atordoamento/);
assert.doesNotMatch(skull,/23[.,]|tiles|128 px|stun/i);
assert.equal(Tooltip.cooldownLabel(.001),'1 s');
assert.equal(Tooltip.cooldownLabel(8),'8 s');
assert.equal(Tooltip.cooldownLabel(0),'Sem recarga');
assert.equal(Tooltip.describe('Alcance de 1 tile; área de 3×3 tiles; raio de 2.4 tiles.'),'Alcance de 1 passo; área de 3×3 passos; raio de 2,4 passos.');
assert.equal(Tooltip.describe('Alvo selecionado — alcance de 4 tiles.'),'Alvo selecionado — alcance de 4 tiles.');
assert.match(Tooltip.itemHTML({name:'Fruta',description:'Avança 4 tiles em linha reta.'}),/Avança 4 passos em linha reta/);
