'use strict';
/* One pet, one fixed passive. This module contains no grants or persistence. */
(function(root){
 const version=1,fragmentCount=20;
 const definitions=[
  ['den_den_mushi','Den Den Mushi','D','Um pequeno companheiro atento às riquezas da caçada.','berry','+5% de Berry de monstros na caçada.','objectives',{level:35,power:10000,attribute:150,bounty:900000,crewLevel:2}],
  ['chouchou','Chouchou','D','Um companheiro leal conquistado ao comprar VIP.','xp','+5% de experiência de monstros na caçada.','vip_purchase'],
  ['gonbe','Gonbe','C','Saltos ágeis para acompanhar cada jornada.','movement','+5% de velocidade de movimento.','fragments'],
  ['hattori','Hattori','C','Precisão e atenção em cada encontro.','critical','+3 pontos percentuais de chance de crítico.','objectives',{level:70,power:30000,attribute:275,bounty:1750000,crewLevel:4}],
  ['suu','Suu','B','A astúcia de uma raposa que fortalece seu companheiro.','attributes','+8% de Força e Inteligência.','objectives',{level:100,power:15000,attribute:400,bounty:3500000,crewLevel:6}],
  ['karoo','Karoo','B','Um corredor fiel, sempre pronto para desviar.','evasion','+3 pontos percentuais de esquiva.','fragments'],
  ['kung_fu_dugong','Dugongo Kung-Fu','A','Disciplina e firmeza na defesa.','defense','+10% de defesa.','fragments'],
  ['salome','Salome','A','Um olhar atento à oportunidade de um golpe decisivo.','critical_damage','+0,10 ao multiplicador de dano crítico.','fragments'],
  ['komachiyo','Komachiyo','S','A resistência de um companheiro protetor.','health','+16% de vida máxima.','fragments'],
  ['onimaru','Onimaru','S','Uma raposa guardiã que acompanha seu caminho.','reduction','Reduz o dano recebido em 15% no PvE e em 10% no PvP.','fragments'],
 ];
 const catalog=Object.freeze(definitions.map(([id,name,rank,description,kind,text,acquisition,requirements])=>{
  const fragmentId=acquisition==='fragments'?'pet_fragment_'+id:undefined;
  const artId=id==='den_den_mushi'?'den-den-mushi':id==='kung_fu_dugong'?'dugongo-kung-fu':id;
  return Object.freeze({id,name,rank,description,icon:'assets/pets/icons/'+id+'.png',
   sprite:Object.freeze({manifest:'prototypes/pets-hd/manifest.json',id:artId,animations:['idle','move','gesture']}),
   passive:Object.freeze({kind,description:text,condition:id==='onimaru'?'Ativa no PvE (15%) e no PvP (10%).':['berry','xp'].includes(kind)?'Somente monstros da caçada normal do Mapa do Arquipélago.':id==='gonbe'?'Exploração e PvE. Não altera ataques ou recargas. Desativada no PvP.':'Ativa no PvE; desativada no PvP.',...(id==='onimaru'?{pvpDescription:'Reduz em 10% o dano recebido no PvP.',exception:true}:{}),...(id==='salome'?{detail:'Exemplo: multiplicador 1,65 → 1,75. Não altera a chance crítica.'}:{})}),
   unlock:Object.freeze({kind:acquisition,availability:acquisition==='fragments'?'pending':'available',...(fragmentId?{fragmentId,requiredCount:fragmentCount}:{} )}),
   ...(requirements?{requirements:Object.freeze(requirements)}:{}),...(fragmentId?{fragmentId}:{}),...(id==='onimaru'?{form:'fox'}:{})});
 }));
 const indexed=new Map(catalog.map(p=>[p.id,p]));
 const byId=id=>indexed.get(id)||null;
 const nonnegative=n=>Number.isFinite(Number(n))?Math.max(0,Number(n)):0;
 function primaryAttribute(classId,attributes){
  const characters=root.MareCharacters||(typeof require==='function'?require('./character-system.js'):null);
  const role=characters?.roles?.[classId],keys=role?.progressionAttributes??[],mode=role?.progressionAttributeMode??'max';
  const values=keys.map(key=>nonnegative(attributes?.[key]));
  return {value:mode==='sum'?values.reduce((n,value)=>n+value,0):Math.max(0,...values),
   label:keys.map(key=>characters.attributes[key].name).join(mode==='sum'?' + ':' ou '),keys:[...keys],mode};
 }
 function evaluateObjectives(id,context={}){
  const config=byId(id)?.requirements;
  if(!config)return {eligible:false,requirements:null};
  const requirement=(current,required)=>({current:nonnegative(current),required,met:nonnegative(current)>=required});
  const level=requirement(context.level,config.level),power=requirement(context.power,config.power);
  const objectives=[{id:'attribute',label:context.attributeLabel||'Atributo principal',...requirement(context.attribute,config.attribute)},
   {id:'bounty',label:'Recompensa do cartaz',...requirement(context.bounty,config.bounty)},
   {id:'crew',label:'Nível da tripulação',...requirement(context.crewLevel,config.crewLevel)}];
  const metCount=objectives.filter(goal=>goal.met).length;
  return {eligible:level.met&&power.met&&metCount>=2,requirements:{level,power,complementary:{completed:Math.min(2,metCount),required:2,metCount,objectives}}};
 }
 const neutral=Object.freeze({berryPercent:0,xpPercent:0,moveSpeedPercent:0,critChance:0,strengthPercent:0,intelligencePercent:0,evasionChance:0,defensePercent:0,critDamage:0,maxHpPercent:0,incomingReduction:0});
 const effects=Object.freeze({den_den_mushi:{berryPercent:.05},chouchou:{xpPercent:.05},gonbe:{moveSpeedPercent:.05},hattori:{critChance:.03},suu:{strengthPercent:.08,intelligencePercent:.08},karoo:{evasionChance:.03},kung_fu_dugong:{defensePercent:.10},salome:{critDamage:.10},komachiyo:{maxHpPercent:.16},onimaru:{incomingReduction:.15}});
 function deriveEffects(id,{pvp=false}={}){return {...neutral,...(pvp?(id==='onimaru'?{incomingReduction:.10}:{}):byId(id)?effects[id]:{})};}
 // Call with freshly derived, unmodified stats, after other permanent modifiers.
 function applyStats(base,id,context={}){
  const e=deriveEffects(id,context),{equippedPetId:_id,petPassiveEnabled:_enabled,...clean}=base,next={...clean};
  if(e.moveSpeedPercent){next.moveSpeed=base.moveSpeed+base.moveSpeed*e.moveSpeedPercent;next.huntSpeed=base.huntSpeed+base.huntSpeed*e.moveSpeedPercent;}
  if(e.critChance)next.crit=Math.min(.65,base.crit+e.critChance);
  if(e.evasionChance)next.evasion=Math.min(.75,base.evasion+e.evasionChance);
  if(e.critDamage)next.critMultiplier=(base.critMultiplier??1.65)+e.critDamage;
  if(e.defensePercent)next.defense=base.defense+base.defense*e.defensePercent;
  if(e.maxHpPercent)next.maxHP=Math.min(2147483647,base.maxHP+base.maxHP*e.maxHpPercent);
  return next;
 }
 function clampResources(resources,stats){return {hp:Math.min(nonnegative(resources.hp),stats.maxHP),energy:Math.min(nonnegative(resources.energy),stats.maxEnergy)};}
 function incomingDamage(amount,id,{pvp=false,pve=false,voluntary=false}={}){
  if(!(amount>0)||!(pve||pvp)||voluntary)return amount;
  const reduction=deriveEffects(id,{pvp}).incomingReduction;
  return reduction?Math.max(1,Math.floor(amount*(1-reduction))):amount;
 }
 // The server owns the eligible base share, context and persisted fractional remainder.
 // All non-pet benefits have already been applied to amount; they are never multiplied here.
 function rewardBonus(id,kind,{base,amount,remainder=0,eligible=false}){
  const before=nonnegative(amount),cap=kind==='berry'?1000:Number.MAX_SAFE_INTEGER,e=deriveEffects(id);
  const rate=eligible?(kind==='xp'?e.xpPercent:kind==='berry'?e.berryPercent:0):0;
  if(!rate)return {amount:Math.min(cap,before),bonus:0,remainder:nonnegative(remainder)};
  const credit=Math.round((nonnegative(base)*rate+nonnegative(remainder))*1e9)/1e9;
  const whole=Math.floor(credit),total=Math.min(cap,before+whole),atCap=total>=cap;
  return {amount:total,bonus:Math.max(0,total-before),remainder:atCap?0:Math.max(0,Math.round((credit-whole)*1e9)/1e9)};
 }
 const api={version,fragmentCount,catalog,byId,primaryAttribute,evaluateObjectives,deriveEffects,applyStats,clampResources,incomingDamage,rewardBonus};
 root.MarePetRules=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
