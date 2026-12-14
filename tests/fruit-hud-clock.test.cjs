'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const acorn=require('acorn');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const ast=acorn.parse(source,{ecmaVersion:'latest'}),functions=new Map();
function visit(node){
  if(!node||typeof node!=='object')return;
  if(node.type==='FunctionDeclaration')functions.set(node.id.name,source.slice(node.start,node.end));
  for(const [key,value] of Object.entries(node))if(key!=='start'&&key!=='end')Array.isArray(value)?value.forEach(visit):visit(value);
}
visit(ast);
function element(){return {dataset:{},style:{values:{},setProperty(k,v){this.values[k]=v;}},classList:{toggle(){}},setAttribute(){},removeAttribute(){},textContent:''};}

test('fruit cooldown HUD uses elapsed server time even when the device clock is wrong or changes',()=>{
  const elements=new Map(),epoch=1800000000000;
  let monotonic=6000,wall=epoch+4*60*60*1000;
  const context={ONLINE_GAME:{},onlineWorldFrame:{snapshot:{serverNow:new Date(epoch).toISOString()},received:5000},
    performance:{now:()=>monotonic},Date:{now:()=>wall,parse:Date.parse},
    game:{equipment:{akuma_no_mi:{fruitId:'fruit'}},fruitCooldowns:{cast:epoch+5000}},itemDefs:[],session:{cooldowns:[]},world:{time:10},
    $:id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);},
    classSkillReason:()=>'',currentFruitSkill:key=>key==='1'?{name:'Poder',key,icon_path:'vfx.png'}:null,effectiveFruitCooldown:()=>5,
    MareAkuma:{itemData:()=>({id:'fruit'}),activeSkills:()=>[1],cooldownKey:()=> 'cast'},
    MareRankA:{has:()=>false},MareRankC:{rules:{mato:{id:'mato'}}},MareHoya:{rules:{id:'hoya'}},MareJiki:{rules:{id:'jiki'}},
    MareTooltips:{cooldownLabel:seconds=>Math.ceil(seconds)+'s'}};
  vm.createContext(context);
  const clock=functions.get('combatClockNow')||functions.get('potionClockNow');
  vm.runInContext(clock+'\n'+functions.get('setHudText')+'\n'+functions.get('updateSkillButtons'),context);
  context.updateSkillButtons({skills:[]});
  assert.equal(elements.get('cooldown1').textContent,'4s');
  assert.equal(elements.get('skill1').style.values['--cooldown-angle'],'288deg');
  wall-=12*60*60*1000;monotonic+=2000;context.updateSkillButtons({skills:[]});
  assert.equal(elements.get('cooldown1').textContent,'2s','changing the device clock cannot change the remaining recast');
  monotonic+=2000;context.updateSkillButtons({skills:[]});assert.equal(elements.get('cooldown1').textContent,'');
});

test('the standalone demonstration keeps its local cooldown clock',()=>{
  const context={ONLINE_GAME:null,onlineWorldFrame:null,Date:{now:()=>12345,parse:Date.parse}};vm.createContext(context);
  vm.runInContext(functions.get('combatClockNow')||functions.get('potionClockNow'),context);
  assert.equal((context.combatClockNow||context.potionClockNow)(),12345);
});
