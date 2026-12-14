'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'game.js'),'utf8');
const tree=require('acorn').parse(source,{ecmaVersion:'latest',sourceType:'script'});
function gameFunction(name){
 let found;
 function visit(node){if(!node||typeof node!=='object'||found)return;if(node.type==='FunctionDeclaration'&&node.id.name===name){found=node;return;}for(const child of Object.values(node)){if(Array.isArray(child))child.forEach(visit);else if(child&&typeof child==='object')visit(child);}}
 visit(tree);assert(found,'game exposes '+name);return source.slice(found.start,found.end);
}
test('published script order provides Berry rules before the actual forge consumer',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),context=vm.createContext({});
 const relevant=new Set(['berry-costs.js','berry-economy.js','forge-system.js']);
 for(const match of html.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*>/g)){
  const file=match[1].split('?')[0];if(relevant.has(file))vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 }
 assert.equal(context.MareBerryCosts.talentRank(1,1),500);
 assert.equal(context.MareBerryEconomy.factor(500000000),.5);
 assert.equal(context.MareForge.transferMedal.price,150000);
});
test('local hierarchy promotion charges both resources without mutating the preview',()=>{
 const H=require('../hierarchy-system.js'),defs=[H.coin],game={level:135,hierarchyTier:5,gold:400000,inventory:[{id:'coin',def:0,qty:17}],equipment:{}};
 assert.equal(typeof H.promotionPlan,'function');
 const before=JSON.stringify(game),plan=H.promotionPlan(game,defs);
 assert.equal(plan.state,'ready');assert.equal(plan.goldCost,400000);assert.equal(plan.next.gold,0);assert.equal(plan.next.hierarchyTier,6);assert.equal(plan.next.inventory[0].qty,2);assert.equal(JSON.stringify(game),before);
 assert.equal(H.promotionPlan({...game,gold:399999},defs).state,'gold');
 assert.equal(H.promotionPlan({...game,inventory:[{id:'locked',def:0,qty:17,locked:true}]},defs).state,'items');
});
test('local hunt credits are capped after bonuses and retain actual credited statistics',()=>{
 const box={MareBerryEconomy:require('../berry-economy.js'),game:{gold:0,stats:{goldEarned:0}},session:{gold:0}};
 vm.runInNewContext(gameFunction('awardLocalHuntBerry')+';globalThis.credited=awardLocalHuntBerry(1080000);',box);
 assert.equal(box.credited,300);assert.equal(box.game.gold,300);assert.equal(box.game.stats.goldEarned,300);assert.equal(box.session.gold,300);
});
test('fruit confirmation quotes Berry and disables a stale or unaffordable selection',()=>{
 const D=require('../boss-dungeon-system.js'),Costs=require('../berry-costs.js');
 const game=D.migrate({characterId:'quote-owner',gold:499,inventory:[{id:'frags',materialId:'akuma_fragment_e',rank:'E',quantity:50}],equipment:{}});
 const box={game,MareBossDungeons:D,MareBerryCosts:Costs,fmt:n=>Number(n).toLocaleString('pt-BR')};
 vm.runInNewContext(gameFunction('akumaFormationSummary')+';globalThis.quote=akumaFormationSummary("E",game.bossDungeons.seq);',box);
 const cost=box.quote.costs.find(row=>row.name==='Berry');assert.equal(cost.needed,500);assert.equal(cost.available,499);assert.match(box.quote.error,/Berry/);
 box.game.gold=500;vm.runInNewContext('globalThis.quote=akumaFormationSummary("E",game.bossDungeons.seq);',box);assert.equal(box.quote.error,'');
 vm.runInNewContext('globalThis.quote=akumaFormationSummary("E",game.bossDungeons.seq+1);',box);assert.match(box.quote.error,/seleção/);
});
test('the live Berry indicator uses the authoritative factor and hides when unavailable',()=>{
 const elements=Object.fromEntries(['berryEmission','miniGold','goldAmount'].map(id=>[id,{hidden:false,textContent:'',title:''}]));
 const box={$:id=>elements[id],ONLINE_GAME:{data:{online:{berryEconomy:{killCap:300,factor:.5,stock:'500000000',smoothedStock:'500000000'}}}},fmt:n=>Number(n).toLocaleString('pt-BR')};
 vm.runInNewContext(gameFunction('updateBerryPolicyHUD')+';updateBerryPolicyHUD();',box);
 assert.equal(elements.berryEmission.hidden,false);assert.match(elements.berryEmission.textContent,/50/);assert.match(elements.goldAmount.title,/150/);
 box.ONLINE_GAME=null;vm.runInNewContext('updateBerryPolicyHUD();',box);assert.equal(elements.berryEmission.hidden,true);
});
