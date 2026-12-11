'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../akuma-system.js'),Awakening=require('../awakening-system.js');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
function execute(name,next,context,argument=''){
 const start=source.indexOf('  function '+name+'('),end=source.indexOf('  function '+next+'(',start);
 assert.ok(start>=0&&end>start);
 return vm.runInNewContext(source.slice(start,end)+'\n'+name+'('+argument+');',context);
}
function fixture(kind){
 const target={id:'target',alive:true,hp:10000,x:50,y:0},wear={token:'authored-action'},hits=[];
 const context={game:{hp:100},session:{respawn:0,[kind+'Action']:{kind:'combo',targetId:'target',started:0,nextHit:0,direction:[1,0],wear}},scene:'hunt',world:{time:1,hero:{x:0,y:0},mobs:[target]},
  isUshiForm:()=>true,isNekoForm:()=>true,combatLine:()=>true,distance:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),enemyArmor:()=>100,
  fruitUtilityMultiplier:()=>1.2,getFruitDerived:()=>({physical:154,elemental:0,penetration:0}),
  MareUshi:require('../ushi-system.js'),MareNeko:require('../neko-system.js'),MareCharacters:require('../character-system.js'),MareDoru:{isRooted:()=>true},
  cancelNekoAction(){context.session.nekoAction=null;},outputDamage(m,n,critical,flags,actionWear){m.hp-=n;hits.push({amount:n,wear:actionWear});}};
 return {context,target,wear,hits};
}
test('offline Girafa resolves its awakened impact with the accepted action wear token',()=>{
 const f=fixture('ushi');execute('stepUshiAction','nekoSkillActive',f.context);
 assert.equal(f.target.hp,9742);assert.equal(f.hits[0].wear,f.wear);
});
test('offline Leopardo combo resolves the accepted action instead of an undefined wear variable',()=>{
 const f=fixture('neko');execute('stepNekoAction','zoanDirection',f.context,'.05');
 assert.ok(f.hits.length>0);assert.ok(f.hits.every(hit=>hit.amount===93&&hit.wear===f.wear));
});
test('offline cast budget reads the equipped fruit Tier and does not amplify basic stats',()=>{
 const basic={physical:100,elemental:0,attack:100},context={game:{equipment:{akuma_no_mi:{type:'akuma_no_mi',fruitId:'akuma_supa_supa'}},fruitAwakening:{version:1,tiers:{akuma_supa_supa:5,akuma_jiki_jiki:5}}},itemDefs:[],MareAkuma:A,MareAwakening:Awakening,getDerived:()=>basic};
 const start=source.indexOf('  function getFruitDerived('),end=source.indexOf('  function isNekoForm(',start);
 const derived=vm.runInNewContext(source.slice(start,end)+'\ngetFruitDerived();',context);
 assert.equal(derived.physical,154);assert.equal(basic.physical,100);
 assert.equal(A.castStats(derived,'akuma_supa_supa',5).physical,154,'reusing an already prepared skill budget must not multiply twice');
});

test('offline character derivation applies passive Tier and the captured Bison HP ratio',()=>{
 const C=require('../character-system.js'),catalog=require('../character-catalog.js').create({characters:C});
 const g={classId:'sword',factionId:'pirate',level:30,attributes:C.empty(),equipment:{akuma_no_mi:{type:'akuma_no_mi',fruitId:'akuma_doru_doru'}},fruitAwakening:{version:1,tiers:{akuma_doru_doru:5,akuma_beri_beri:5,akuma_ushi_bison:5}},hp:100};
 const context={game:g,session:{talents:{}},world:{hero:{}},itemDefs:[],classes:catalog.classes,factions:catalog.factions,ONLINE_GAME:null,
  MareAkuma:A,MareAwakening:Awakening,MareCharacters:C,MareAkumaPassives:require('../akuma-passives.js'),MareForge:require('../forge-system.js'),MareTalents:require('../talent-system.js'),MareHaki:require('../haki-system.js'),MareAttributeRules:require('../attribute-rules.js'),MareCombatBalance:require('../combat-balance.js'),
  MareUshi:require('../ushi-system.js'),MareWolf:require('../wolf-system.js'),MareRyu:require('../ryu-system.js'),MareRankB:require('../rank-b-system.js'),MareRankCExpansion:require('../rank-c-expansion.js'),MareRankA:require('../rank-a-system.js'),bisonShellActive:()=>false,horuBuffActive:()=>false,wolfAuraActive:()=>false};
 const start=source.indexOf('  function getDerived('),end=source.indexOf('  function xpNeeded(',start);
 const derive=()=>vm.runInNewContext(source.slice(start,end)+'\ngetDerived();',context);
 assert.equal(derive().fruitSpecialAttack,16.8);
 g.equipment.akuma_no_mi.fruitId='akuma_beri_beri';assert.equal(derive().impactResistancePercent,.18);
 g.equipment.akuma_no_mi.fruitId='akuma_ushi_bison';const plain=derive();g.bisonHPScale=1.24;context.session.bisonUtility=1.2;context.bisonShellActive=()=>true;
 const active=derive();assert.ok(Math.abs(active.maxHP/plain.maxHP-1.24)<1e-8);assert.ok(Math.abs(active.defense/plain.defense-1.42)<1e-8);
 // Permanent collection health also applies after the awakened fruit is unequipped.
 context.bisonShellActive=()=>false;g.equipment.akuma_no_mi=null;
 g.akumaCompendium=['akuma_supa_supa'];const registered=derive();
 let captured;context.MareCharacters={...C,derive(...args){captured=args[3];return C.derive(...args);}};
 g.akumaCompendiumTiers={akuma_supa_supa:5};const mastered=derive();
 assert.equal(captured.akumaAwakeningHp,.01);assert.ok(mastered.maxHP>registered.maxHP);
 assert.equal(mastered.attributes.strength,registered.attributes.strength,'Awakened collection records add health only');
});

test('offline Kobu stores the caster strength on enemies and armor reads it',()=>{
 const target={id:'target',alive:true,hp:100,defense:100,x:50,y:50},view={x:0,y:0,width:500,height:500};
 const context={session:{kobuFlags:[{kind:'deposition',view,until:Date.now()+15000,utilityMultiplier:1.2}]},world:{mobs:[target],hero:{x:100,y:100},time:1},game:{area:'beach'},akumaBackend:false,
  MareRankC:require('../rank-c-system.js'),MareRankCExpansion:require('../rank-c-expansion.js'),MareRankA:require('../rank-a-system.js'),expansionView:()=>view,livingMobs:()=>[target]};
 execute('refreshKobu','stepExpansion',context,'Date.now()');
 assert.equal(target.kobuDebuffStrength,.24);
 const start=source.indexOf('  function enemyArmor('),end=source.indexOf('  function onScreenMobs(',start);
 context.target=target;const armor=()=>vm.runInNewContext(source.slice(start,end)+'\nenemyArmor(target);',context);
 assert.equal(armor(),76);target.zoanDefense={remaining:3,percent:.06};assert.ok(Math.abs(armor()-71.44)<1e-8);
});

test('offline Hoya adds one Tier factor to emitted damage including the 2x buff',async()=>{
 const hits=[],target={id:'target',alive:true,hp:10000,x:50,y:0},g={x:0,y:0,commandSeq:0,targetId:'target',baseStats:{attack:165,penetration:0,maxHP:1500,speed:1.5},hp:1500,until:100,buffUntil:0,clock:{play(_,event){event.onImpact();}}};
 const context={g,target,game:{area:'beach',fruitAwakening:{version:1,tiers:{akuma_hoya_hoya:5}}},session:{genie:g},world:{time:1},akumaBackend:false,hoyaActive:()=>true,enemyArmor:()=>100,
  MareHoya:require('../hoya-system.js'),MareAwakening:Awakening,MareCharacters:require('../character-system.js'),distance:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),combatLine:()=>true,outputDamage(m,n){hits.push(n);m.hp-=n;return n;}};
 const start=source.indexOf('  async function startHoyaAttack('),end=source.indexOf('  function stepHoya(',start);
 const attack=()=>vm.runInNewContext(source.slice(start,end)+'\nstartHoyaAttack(g,target);',context);
 await attack();g.buffUntil=10;await attack();assert.deepEqual(hits,[189,420]);
});
