'use strict';
/* World encounter/economy data. Enemy strength never reads the character level. */
((root)=>{
  const VERSION=1,profileVersion=5,clone=x=>JSON.parse(JSON.stringify(x)),int=n=>Number.isSafeInteger(n)&&n>=0?n:0;
  const newIslands=root.MareNewIslands||(typeof module!=='undefined'?(require('./new-islands-data.js'),require('./new-islands.js')):null);
  const monsterCatalog=root.MareMonsterCatalog||(typeof module!=='undefined'?require('./monster-catalog.js'):null);
  const pixelMaps=root.MarePixelWorldMaps||(typeof module!=='undefined'?(require('./pixellab-world-maps-data.js'),require('./pixellab-world-maps.js')):null);
  const alabasta=root.MareAlabasta||(typeof module!=='undefined'?require('./alabasta-world.js'):null);
  const alubarna=root.MareAlubarna||(typeof module!=='undefined'?require('./alubarna-world.js'):null);
  const sky=root.MareSkypiea||(typeof module!=='undefined'?require('./skypiea-world.js'):null);
  const enies=root.MareEniesLobby||(typeof module!=='undefined'?require('./enies-lobby-world.js'):null);
  const late=root.MareLateArchipelago||(typeof module!=='undefined'?require('./late-archipelago-world.js'):null);
  const archipelago=root.MareArchipelago||(typeof module!=='undefined'?require('./archipelago.js'):null);
  const regions={
    ...Object.fromEntries((late?.specs??[]).map(s=>[s.id,{name:s.name,min:s.min,max:s.max,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:s.districts.map(d=>({...d,min:s.level,max:s.level,roles:[s.type]}))}])),
    ...Object.fromEntries((enies?.specs??[]).map(s=>[s.id,{name:s.name,min:s.min,max:s.max,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:s.districts.map(d=>({...d,min:s.level,max:s.level,roles:[s.type]}))}])),
    ...Object.fromEntries((sky?.specs??[]).map(s=>[s.id,{name:s.name,min:s.min,max:s.max,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:s.districts.map(d=>({...d,min:s.level,max:s.level,roles:[s.type]}))}])),
    alabasta:{name:'Deserto de Alabasta',min:40,max:50,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:alabasta.districts.map(d=>({...d,min:45,max:45,roles:['bananawani']}))},
    rare:{name:'Ilha dos Animais Raros',min:16,max:20,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:newIslands.rare.districts.map(d=>({...d,min:18,max:18,roles:['cocox']}))},
    syrup:{name:'Vila Syrup',min:21,max:25,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:newIslands.syrup.districts.map((d,i)=>({...d,min:23,max:23,roles:i%2?['buchi','sham']:['sham','buchi']}))},
    baratie:{name:'Baratie',min:26,max:30,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:newIslands.baratie.districts.map((d,i)=>({...d,min:28,max:28,roles:i%2?['gin','pearl']:['pearl','gin']}))},
    arlong:{name:'Parque Arlong',min:31,max:35,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:60,sectors:newIslands.arlong.districts.map((d,i)=>({...d,min:33,max:33,roles:i%2?['chew','kuroobi']:['kuroobi','chew']}))},
    beach:{name:'Ilha Dawn',min:1,max:5,boss:'César',bossLevel:5,firstGold:300,firstRarity:'rare',respawn:90,sectors:[
      {id:'cais',name:'Cais de Dawn',min:5,max:5,x:1128,y:1640,roles:['cesar']},
      {id:'corsarios',name:'Bosque dos Corsários',min:5,max:5,x:1352,y:1544,roles:['cesar']},
      {id:'estaleiro',name:'Praia dos Barqueiros',min:5,max:5,x:1656,y:1752,roles:['cesar']},
      {id:'mercado',name:'Enseada das Conchas',min:5,max:5,x:2152,y:1736,roles:['cesar']},
      {id:'ancoras',name:'Passarela das Âncoras',min:5,max:5,x:1672,y:1352,roles:['cesar']},
      {id:'farol',name:'Clareira dos Vigias',min:5,max:5,x:1832,y:1160,roles:['cesar']},
      {id:'caldeira',name:'Vila do Capitão',min:5,max:5,x:2152,y:1064,roles:['cesar']}
    ]},
    orange:{name:'Orange Town',min:11,max:15,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:pixelMaps.orange.districts.map(d=>({...d}))},
    loguetown:{name:'Loguetown',min:36,max:40,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:pixelMaps.loguetown.districts.map(d=>({...d}))},
    swamp:{name:'Cidade das Conchas',min:archipelago.byArea('swamp').recommended[0],max:archipelago.byArea('swamp').recommended[1],boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:pixelMaps.conchas.districts.map(d=>({...d}))}
  };
  Object.assign(regions,Object.fromEntries(alubarna.specs.map(s=>[s.id,{name:s.name,min:s.min,max:s.max,boss:null,bossLevel:null,firstGold:0,firstRarity:null,respawn:0,sectors:alubarna.worlds[s.id].districts.map(d=>({...d,min:s.level,max:s.level,roles:[s.type]}))}])));
  const archetypes={crab:{hp:1.25,attack:.8,defense:1.3,speed:36,reach:43,attackSec:2.8,aggro:220},bandit:{hp:1,attack:1,defense:1,speed:50,reach:51,attackSec:2.1,aggro:300},spirit:{hp:.82,attack:1.1,defense:.7,speed:30,reach:165,attackSec:3.1,aggro:330},boss:{hp:4.2,attack:1.5,defense:1.45,speed:30,reach:70,attackSec:2.7,aggro:390},...Object.fromEntries(Object.keys(monsterCatalog).map(id=>[id,{hp:1,attack:1,defense:1,speed:monsterCatalog[id].move_speed,reach:monsterCatalog[id].reach,attackSec:monsterCatalog[id].attack_seconds,aggro:monsterCatalog[id].aggro_radius}]))};
  const balance=root.MareCharacters||(typeof module!=='undefined'?require('./character-system.js'):null);
  const progression=root.MareCharacterCatalog||(typeof module!=='undefined'?require('./character-catalog.js'):null);
  const mapExports=root.MareMapExports||(typeof module!=='undefined'?require('./world-map-exports.js'):null);
  for(const [area,region] of Object.entries(regions)){
    const moved=mapExports?.get(area)?.districts;
    if(!moved)continue;
    const first=area.startsWith('alubarna-')?'alubarna-01':area;
    region.sectors=region.sectors.map(sector=>{
      const point=moved.find(p=>p.id===sector.id.replace(area,first));
      return point?{...sector,x:point.x,y:point.y}:sector;
    });
  }
  const get=area=>regions[area]||null;
  function sectors(area,anchors=[]){return get(area)?.sectors.map(s=>({...s,...(anchors.find(a=>a.id===s.id)?{x:anchors.find(a=>a.id===s.id).x,y:anchors.find(a=>a.id===s.id).y}:{})}))||[];}
  function sectorAt(area,point,anchors=[]){return sectors(area,anchors).reduce((best,s)=>!best||Math.hypot(s.x-point.x,s.y-point.y)<Math.hypot(best.x-point.x,best.y-point.y)?s:best,null);}
  // Additional attack budget is interpolated by the enemy's authored level.
  // Defense and the usual rolls determine the actual damage received.
  const threatByLevel=[[1,0],[5,6],[8,18],[13,110],[18,420],
    [21,2300],[30,3300],[45,4800],[75,20000],[100,40000],
    [145,78000],[185,134000]];
  function worldThreat(level){
    const index=threatByLevel.findIndex(([at])=>at>=level);
    const [a,b]=index>0?[threatByLevel[index-1],threatByLevel[index]]:
      index===0?[threatByLevel[0],threatByLevel[1]]:threatByLevel.slice(-2);
    const t=Math.max(0,(level-a[0])/(b[0]-a[0]));
    return Math.round(a[1]+(b[1]-a[1])*t);
  }
  function profile(area,sectorId,type,roll=.5,options={}){
    const stats=unadjustedProfile(area,sectorId,type,roll,options);
    if(options.legacy)return stats;
    const boss=type==='boss'||monsterCatalog[type]?.boss;
    const attack=stats.attack+(boss?0:worldThreat(stats.level));
    // Dawn has one ordinary César and a regional boss with the same name.
    if(area==='beach'&&(type==='cesar'||type==='boss'))return {...stats,maxHP:100,attack:attack*.5};
    return {...stats,attack};
  }
  function unadjustedProfile(area,sectorId,type,roll,{legacy=false}={}){
    const role=['pearl','bananawani','buchi','kuroobi'].includes(type)?'tank':['gin','chew','cabaji','mr1'].includes(type)?'offense':'balanced';
    const current=balance.monsterProfile(rawProfile(area,sectorId,type,roll),{role,legacy,bossStats:type==='boss'?archetypes.boss:undefined});
    if(legacy||!monsterCatalog[type]||monsterCatalog[type].boss)return current;
    // These modifiers apply to the final hunt profile. The original
    // mitigation of César's hits stays in the incoming damage pipeline.
    if(type==='cesar')return {...current,maxHP:Math.round(current.maxHP/2),attack:Math.round(current.attack/2)};
    if(type==='helmeppo')return {...current,maxHP:Math.round(current.maxHP*1.125),attack:Math.round(current.attack*1.075)};
    if(current.level<45)return current;
    // A continuous curve replaces the regional compounding of effective
    // stats. Cadence, movement, range and enemy-specific behavior remain.
    const scale=current.level/45;
    return {...current,maxHP:Math.round(6200*scale**2.43),attack:Math.round(310*scale**2.66),
      defense:Math.round(192*scale**2.15),magicDefense:Math.round(30*scale**2.15)};
  }
  function rawProfile(area,sectorId,type,roll=.5){
    const region=get(area),a=archetypes[type],s=region?.sectors.find(s=>s.id===sectorId);if(!s||!a)throw Error('Encontro desconhecido');
    const level=type==='boss'?region.bossLevel:s.min+Math.min(s.max-s.min,Math.floor(Math.max(0,Math.min(.999999,roll))*(s.max-s.min+1)));
    if(monsterCatalog[type]){const m=monsterCatalog[type];if(m.area!==area)throw Error('Monstro fora da ilha');return {level:m.level,maxHP:m.max_hp,attack:m.physical_attack,defense:m.physical_defense,magicDefense:m.magic_defense,speed:m.move_speed,reach:m.reach,attackSec:m.attack_seconds,aggro:m.aggro_radius,xp:m.nominalXP??Math.round(140*1.055**(m.level-18)),gold:[Math.round(45*1.055**(m.level-18)),Math.round(70*1.055**(m.level-18))]};}
    return {level,maxHP:Math.round((70+level*22)*(1+level*.035)*(type==='boss'?1:a.hp)),attack:Math.round((6+level*2.2)*(type==='boss'?1:a.attack)),defense:Math.round((2+level*1.15)*(type==='boss'?1:a.defense)),speed:a.speed,reach:a.reach,attackSec:a.attackSec,aggro:a.aggro,xp:type==='boss'?level*35:Math.round((14+level*6)*(type==='crab'?1.1:type==='spirit'?1.12:1)),gold:type==='boss'?[level*12,level*17]:[4+level*2,8+level*3]};
  }
  function migrate(g){const old=g.hunts?.areas||{};return {...g,hunts:{version:VERSION,areas:Object.fromEntries(Object.keys(regions).map(id=>{const a=old[id]||{};return [id,{kills:int(a.kills),bosses:int(a.bosses),firstRewardClaimed:a.firstRewardClaimed===true,bossReadyAt:int(a.bossReadyAt),respawns:Object.fromEntries(Object.entries(a.respawns&&typeof a.respawns==='object'&&!Array.isArray(a.respawns)?a.respawns:{}).filter(([key,value])=>key.startsWith(id+'-')&&Number.isSafeInteger(value)&&value>=0))}];}))}};}
  function recordKill(g,area,type,now=Date.now()){const state=migrate(g),a=state.hunts.areas[area];if(!a)return {state,first:false};a.kills++;const first=type==='boss'&&a.bosses===0;if(type==='boss'){a.bosses++;a.bossReadyAt=now+get(area).respawn*1000/balance.monsterBalance.respawnSpeed;}return {state,first};}
  function bossReady(g,area,point,now=Date.now(),anchors=[]){const a=g.hunts?.areas?.[area],s=sectors(area,anchors).at(-1);return !!(get(area)?.boss&&a&&s&&a.kills>=12&&now>=a.bossReadyAt&&Math.hypot(point.x-s.x,point.y-s.y)<=340);}
  const xpByMap=area=>balance.monsterBalance.worldXpGrowth**Math.max(0,(archipelago?.byArea(area)?.order??1)-1);
  function mapXpMultiplier(area,playerLevel){
    const map=archipelago?.byArea(area),latest=progression?.latestHuntMap(playerLevel);
    return map&&latest&&map.order<latest.order?0.5:1;
  }
  function referenceXp(area,m,p=profile(area,m.district,m.type,0)){
    if(monsterCatalog[m.type]&&!monsterCatalog[m.type].boss&&progression?.huntExperience[area])return progression.huntExperience[area];
    return 2*Math.round(balance.monsterXP(m.xp??p.xp)*xpByMap(area));
  }
  const materialDropChance=(reward,bonus=1)=>Math.min(1,reward.materialChance*bonus)*(reward.guaranteedMaterial?1:balance.monsterBalance.saltedIronChance);
  function rewards(area,m,playerLevel,roll=.5){
    const p=profile(area,m.district,m.type,0),level=m.level||p.level,boss=m.type==='boss'||monsterCatalog[m.type]?.boss===true;
    return {xp:referenceXp(area,m,p)*mapXpMultiplier(area,playerLevel),gold:Math.round((m.gold||p.gold)[0]+Math.max(0,Math.min(1,roll))*((m.gold||p.gold)[1]-(m.gold||p.gold)[0])),gearLevel:Math.max(1,Math.ceil(level/5)),gearChance:balance.monsterBalance.gearChance,guaranteedMaterial:boss,materialChance:boss?1:area==='rare'?.60:area==='orange'?.55:area==='swamp'?.45:.35,materials:boss?(area==='orange'?14:area==='swamp'?10:6):1,potionChance:(boss?1:area==='rare'?.16:area==='orange'?.14:area==='swamp'?.12:.08)*.5,potions:boss?2:1};
  }
  function rarity(area,boss,roll,bonus=0){if(!Number.isFinite(roll)||roll<0||roll>=1)throw Error('RNG inválido');return roll<.60?'common':roll<.85?'uncommon':roll<.95?'rare':'epic';}
  function claimFirst(g,area,item,capacity=120){const state=migrate(g),r=get(area),a=state.hunts.areas[area];if(!r||!a?.bosses||a.firstRewardClaimed)return {ok:false,message:'Recompensa ainda não disponível ou já recebida.'};if(!item||state.inventory.length>=capacity)return {ok:false,message:'Libere um espaço na mochila para receber a arma.'};state.inventory=[...state.inventory,item];state.gold+=r.firstGold;state.stats={...state.stats,goldEarned:(state.stats.goldEarned||0)+r.firstGold};a.firstRewardClaimed=true;return {ok:true,state};}
  function beginWarning(m,hero){
    if(m.type!=='boss'&&m.type!=='spirit')return null;
    if(m.type==='boss'&&(m.attackCount||0)%3!==2)return null;
    const line=m.type==='boss'&&(m.attackCount||0)%6===5,total=m.type==='spirit'?.85:line?1.45:1.3,dx=hero.x-m.x,dy=hero.y-m.y,d=Math.hypot(dx,dy)||1;
    return {shape:line?'line':'circle',name:m.area==='orange'?(m.type==='spirit'?'Disparo de Pólvora':line?'Investida do Malho':'Impacto do Picadeiro'):m.type==='spirit'?'Selo da Névoa':line?'Ruptura da Âncora':'Impacto da Caldeira',x:m.type==='spirit'?hero.x:m.x,y:m.type==='spirit'?hero.y:m.y,to:line?{x:m.x+dx/d*280,y:m.y+dy/d*280}:null,radius:m.type==='spirit'?48:140,width:64,total,remaining:total,multiplier:m.type==='spirit'?1.15:line?2.1:1.8};
  }
  function danger(w,p,padding=10){if(!w)return false;if(w.shape==='circle')return Math.hypot(p.x-w.x,p.y-w.y)<=w.radius+padding;const dx=w.to.x-w.x,dy=w.to.y-w.y,t=Math.max(0,Math.min(1,((p.x-w.x)*dx+(p.y-w.y)*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-w.x-t*dx,p.y-w.y-t*dy)<=w.width/2+padding;}
  function stepWarning(m,dt,hero,{blocked=false,clear=true}={}){const w=m.telegraph;if(!w)return null;if(blocked){m.telegraph=null;return null;}w.remaining=Math.max(0,w.remaining-dt);if(w.remaining>0)return null;m.telegraph=null;return {hit:clear&&danger(w,hero),multiplier:w.multiplier,warning:w};}
  const api={VERSION,profileVersion,regions,archetypes,get,sectors,sectorAt,profile,worldThreat,migrate,recordKill,bossReady,rewards,referenceXp,mapXpMultiplier,xpByMap,materialDropChance,rarity,claimFirst,beginWarning,danger,stepWarning};root.MareHunt=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
