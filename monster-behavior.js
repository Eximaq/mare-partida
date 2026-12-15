'use strict';
/* Authored fixed world spawn slots; shared neutral/pursuit behavior. */
((root)=>{
 const plans={"alabasta":[{"id":"alabasta-entrada-0","sector":"entrada","type":"bananawani","x":2288,"y":3568},{"id":"alabasta-entrada-1","sector":"entrada","type":"bananawani","x":2640,"y":3824},{"id":"alabasta-oeste-0","sector":"oeste","type":"bananawani","x":1136,"y":2096},{"id":"alabasta-oeste-1","sector":"oeste","type":"bananawani","x":1520,"y":2288},{"id":"alabasta-norte-0","sector":"norte","type":"bananawani","x":2352,"y":1008},{"id":"alabasta-norte-1","sector":"norte","type":"bananawani","x":2672,"y":1168},{"id":"alabasta-leste-0","sector":"leste","type":"bananawani","x":3632,"y":2096},{"id":"alabasta-leste-1","sector":"leste","type":"bananawani","x":3952,"y":2288},{"id":"alabasta-sul-0","sector":"sul","type":"bananawani","x":2544,"y":2992},{"id":"alabasta-sul-1","sector":"sul","type":"bananawani","x":2864,"y":3184}],"rare":[{"id":"rare-entrada-0","sector":"entrada","type":"cocox","x":1168,"y":528},{"id":"rare-entrada-1","sector":"entrada","type":"cocox","x":1328,"y":752},{"id":"rare-subbosque-0","sector":"subbosque","type":"cocox","x":1552,"y":848},{"id":"rare-subbosque-1","sector":"subbosque","type":"cocox","x":1840,"y":1008},{"id":"rare-mata-fechada-0","sector":"mata-fechada","type":"cocox","x":2128,"y":1360},{"id":"rare-mata-fechada-1","sector":"mata-fechada","type":"cocox","x":2416,"y":1520},{"id":"rare-copa-antiga-0","sector":"copa-antiga","type":"cocox","x":2896,"y":784},{"id":"rare-copa-antiga-1","sector":"copa-antiga","type":"cocox","x":3120,"y":912}],"syrup":[{"id":"syrup-entrada-0","sector":"entrada","type":"sham","x":1936,"y":2704},{"id":"syrup-entrada-1","sector":"entrada","type":"buchi","x":2256,"y":2864},{"id":"syrup-vila-baixa-0","sector":"vila-baixa","type":"buchi","x":1808,"y":1872},{"id":"syrup-vila-baixa-1","sector":"vila-baixa","type":"sham","x":2096,"y":2032},{"id":"syrup-praça-0","sector":"praça","type":"sham","x":1360,"y":1360},{"id":"syrup-praça-1","sector":"praça","type":"buchi","x":1648,"y":1552},{"id":"syrup-bosque-0","sector":"bosque","type":"buchi","x":2320,"y":1168},{"id":"syrup-bosque-1","sector":"bosque","type":"sham","x":2640,"y":1360}],"baratie":[{"id":"baratie-entrada-0","sector":"entrada","type":"pearl","x":1104,"y":1744},{"id":"baratie-entrada-1","sector":"entrada","type":"gin","x":1328,"y":1968},{"id":"baratie-salão-0","sector":"salão","type":"gin","x":1104,"y":1360},{"id":"baratie-salão-1","sector":"salão","type":"pearl","x":1392,"y":1552},{"id":"baratie-convés-0","sector":"convés","type":"pearl","x":1360,"y":1104},{"id":"baratie-convés-1","sector":"convés","type":"gin","x":1648,"y":1264},{"id":"baratie-cozinha-0","sector":"cozinha","type":"gin","x":1168,"y":720},{"id":"baratie-cozinha-1","sector":"cozinha","type":"pearl","x":1392,"y":880}],"arlong":[{"id":"arlong-entrada-0","sector":"entrada","type":"kuroobi","x":1200,"y":1488},{"id":"arlong-entrada-1","sector":"entrada","type":"chew","x":1520,"y":1584},{"id":"arlong-ala-oeste-0","sector":"ala-oeste","type":"chew","x":752,"y":1264},{"id":"arlong-ala-oeste-1","sector":"ala-oeste","type":"kuroobi","x":976,"y":1552},{"id":"arlong-ala-leste-0","sector":"ala-leste","type":"kuroobi","x":1616,"y":1040},{"id":"arlong-ala-leste-1","sector":"ala-leste","type":"chew","x":1936,"y":1200},{"id":"arlong-palacio-0","sector":"palacio","type":"chew","x":1168,"y":1040},{"id":"arlong-palacio-1","sector":"palacio","type":"kuroobi","x":1456,"y":1232}],"beach":[{"id":"beach-cais-0","sector":"cais","type":"cesar","x":1040,"y":1488},{"id":"beach-cais-1","sector":"cais","type":"cesar","x":1264,"y":1744},{"id":"beach-corsarios-0","sector":"corsarios","type":"cesar","x":1264,"y":1456},{"id":"beach-corsarios-1","sector":"corsarios","type":"cesar","x":1488,"y":1648},{"id":"beach-estaleiro-0","sector":"estaleiro","type":"cesar","x":1648,"y":1808},{"id":"beach-estaleiro-1","sector":"estaleiro","type":"cesar","x":1872,"y":1840},{"id":"beach-mercado-0","sector":"mercado","type":"cesar","x":1936,"y":1616},{"id":"beach-mercado-1","sector":"mercado","type":"cesar","x":2288,"y":1840},{"id":"beach-ancoras-0","sector":"ancoras","type":"cesar","x":1520,"y":1264},{"id":"beach-ancoras-1","sector":"ancoras","type":"cesar","x":1808,"y":1424},{"id":"beach-farol-0","sector":"farol","type":"cesar","x":1680,"y":1072},{"id":"beach-farol-1","sector":"farol","type":"cesar","x":1968,"y":1264},{"id":"beach-caldeira-0","sector":"caldeira","type":"cesar","x":2000,"y":976},{"id":"beach-caldeira-1","sector":"caldeira","type":"cesar","x":2288,"y":1168},{"id":"beach-boss","sector":"caldeira","type":"boss","boss":true,"x":2152,"y":1064}],"orange":[{"id":"orange-cais-0","sector":"cais","type":"mr3","x":976,"y":1904},{"id":"orange-cais-1","sector":"cais","type":"cabaji","x":1360,"y":2032},{"id":"orange-rua-0","sector":"rua","type":"mr3","x":1232,"y":1296},{"id":"orange-rua-1","sector":"rua","type":"cabaji","x":1488,"y":1456},{"id":"orange-praca-0","sector":"praca","type":"mr3","x":1616,"y":1104},{"id":"orange-praca-1","sector":"praca","type":"cabaji","x":1904,"y":1264},{"id":"orange-armazens-0","sector":"armazens","type":"mr3","x":2000,"y":1616},{"id":"orange-armazens-1","sector":"armazens","type":"cabaji","x":2288,"y":1808},{"id":"orange-jardins-0","sector":"jardins","type":"mr3","x":2096,"y":688},{"id":"orange-jardins-1","sector":"jardins","type":"cabaji","x":2480,"y":880}],"loguetown":[{"id":"loguetown-cais-0","sector":"cais","type":"marinheiro","x":1296,"y":2256},{"id":"loguetown-cais-1","sector":"cais","type":"marinheiro","x":1520,"y":2416},{"id":"loguetown-avenida-0","sector":"avenida","type":"marinheiro","x":656,"y":1872},{"id":"loguetown-avenida-1","sector":"avenida","type":"marinheiro","x":816,"y":2032},{"id":"loguetown-praca-0","sector":"praca","type":"marinheiro","x":656,"y":1424},{"id":"loguetown-praca-1","sector":"praca","type":"marinheiro","x":944,"y":1584},{"id":"loguetown-jardins-0","sector":"jardins","type":"marinheiro","x":528,"y":592},{"id":"loguetown-jardins-1","sector":"jardins","type":"marinheiro","x":816,"y":752}],"swamp":[{"id":"swamp-areia-sul-0","sector":"areia-sul","type":"helmeppo","x":1968,"y":2640},{"id":"swamp-areia-sul-1","sector":"areia-sul","type":"helmeppo","x":2352,"y":2736},{"id":"swamp-caminho-central-0","sector":"caminho-central","type":"helmeppo","x":2064,"y":2384},{"id":"swamp-caminho-central-1","sector":"caminho-central","type":"helmeppo","x":2352,"y":2512},{"id":"swamp-ruas-do-porto-0","sector":"ruas-do-porto","type":"helmeppo","x":2000,"y":2064},{"id":"swamp-ruas-do-porto-1","sector":"ruas-do-porto","type":"helmeppo","x":2288,"y":2128},{"id":"swamp-praca-das-conchas-0","sector":"praca-das-conchas","type":"helmeppo","x":2064,"y":1744},{"id":"swamp-praca-das-conchas-1","sector":"praca-das-conchas","type":"helmeppo","x":2352,"y":1904}]};
 const city=root.MareAlubarna||(typeof module!=='undefined'?require('./alubarna-world.js'):null);
 if(city)for(const [id,w]of Object.entries(city.worlds))plans[id]=w.slots;
 const sky=root.MareSkypiea||(typeof module!=='undefined'?require('./skypiea-world.js'):null);if(sky)for(const [id,w] of Object.entries(sky.worlds))plans[id]=w.slots;
 const enies=root.MareEniesLobby||(typeof module!=='undefined'?require('./enies-lobby-world.js'):null);if(enies)for(const [id,w] of Object.entries(enies.worlds))plans[id]=w.slots;
 const late=root.MareLateArchipelago||(typeof module!=='undefined'?require('./late-archipelago-world.js'):null);if(late)for(const [id,w] of Object.entries(late.worlds))plans[id]=w.slots;
 const characters=root.MareCharacters||(typeof module!=='undefined'?require('./character-system.js'):null);
 const RESPAWN_MS=30000/characters.monsterBalance.respawnSpeed;
 const mapExports=root.MareMapExports||(typeof module!=='undefined'?require('./world-map-exports.js'):null);
 for(const [area,slots] of Object.entries(plans)){
  const moved=mapExports?.get(area)?.slots;
  if(!moved)continue;
  plans[area]=slots.map(slot=>{
   const sharedId=area.startsWith('alubarna-')?slot.id.replace(area,'alubarna-01'):slot.id;
   return moved[sharedId]?{...slot,...moved[sharedId]}:slot;
  });
 }
 for(const list of Object.values(plans)){list.forEach(Object.freeze);Object.freeze(list);}Object.freeze(plans);
 const slots=area=>plans[area]||[];
 // Extra patrols share the parent sector and type. Positions were checked
 // against the navigation mesh, spawn route and sector on each map.
 const patrols={
  "alabasta":[["alabasta-entrada-0",2128.44,1629.35],["alabasta-oeste-1",1218.3,1147.76],["alabasta-leste-0",2317.26,1052.29]],
  "rare":[["rare-entrada-0",1512,1768],["rare-subbosque-0",690.13,1102.77],["rare-mata-fechada-1",1289.2328773495335,1763.0412114546968]],
  "syrup":[["syrup-entrada-0",1593.81,1576.31],["syrup-vila-baixa-0",743.07,1039.56],["syrup-pra\u00e7a-1",1759.29,1124.42]],
  "baratie":[["baratie-entrada-0",1337.1,1268.69],["baratie-sal\u00e3o-0",1086.76,831.65],["baratie-conv\u00e9s-1",2786.12,1398.1]],
  "arlong":[["arlong-entrada-0",1536.53,1720.57],["arlong-ala-oeste-0",645.48,1222.01],["arlong-ala-leste-1",2713.99,1576.31]],
  "beach":[["beach-cais-0",1432,1768],["beach-corsarios-0",872,1128],["beach-estaleiro-1",2180.27,1124.25],["beach-ancoras-0",1251.49,699.27],["beach-farol-1",2010.8400000000001,670.01]],
  "orange":[["orange-cais-0",1432,1752],["orange-rua-1",1519,1501],["orange-armazens-0",2408,1224]],
  "loguetown":[["loguetown-cais-0",1923.36,2373.3],["loguetown-avenida-0",2118.54,1980.11],["loguetown-praca-1",2330.7,933.48]],
  "swamp":[["swamp-areia-sul-0",1464,1848],["swamp-caminho-central-0",1487.3939182790205,1328.9260625150878],["swamp-ruas-do-porto-1",1033.3818704163295,1562.0135457160022]],
  "alubarna-01":[["alubarna-01-entrada-0",1479.25,1385.37],["alubarna-01-mercado-3",923.4,1245.35],["alubarna-01-bairro-6",2359.69,1111.69]],
  "alubarna-02":[["alubarna-02-entrada-0",1479.25,1385.37],["alubarna-02-mercado-3",923.4,1245.35],["alubarna-02-bairro-6",2359.69,1111.69]],
  "alubarna-03":[["alubarna-03-entrada-0",1479.25,1385.37],["alubarna-03-mercado-3",923.4,1245.35],["alubarna-03-bairro-6",2359.69,1111.69]],
  "alubarna-04":[["alubarna-04-entrada-0",1479.25,1385.37],["alubarna-04-mercado-3",923.4,1245.35],["alubarna-04-bairro-6",2359.69,1111.69]],
  "alubarna-05":[["alubarna-05-entrada-0",1479.25,1385.37],["alubarna-05-mercado-3",923.4,1245.35],["alubarna-05-bairro-6",2359.69,1111.69]],
  "skypiea-01":[["skypiea-01-0",1422,1890],["skypiea-01-3",1530,1245]],
  "skypiea-02":[["skypiea-02-0",1422,1890],["skypiea-02-3",2514,2490]],
  "skypiea-03":[["skypiea-03-0",3312,1410],["skypiea-03-3",3510,1950]],
  "skypiea-04":[["skypiea-04-0",2286,690],["skypiea-04-3",1860,840]],
  "enies-lobby-01":[["enies-lobby-01-0",1601,3837],["enies-lobby-01-3",2271,3131]],
  "enies-lobby-02":[["enies-lobby-02-0",1601,3837],["enies-lobby-02-3",2271,3131]],
  "enies-lobby-03":[["enies-lobby-03-0",1601,3837],["enies-lobby-03-3",2271,3131]],
  "enies-lobby-04":[["enies-lobby-04-0",1601,3837],["enies-lobby-04-3",2271,3131]],
  "enies-lobby-05":[["enies-lobby-05-0",1601,3837],["enies-lobby-05-3",2271,3131]],
  "thriller-bark-01":[["thriller-bark-01-0",1985,3198],["thriller-bark-01-3",3047,2281]],
  "thriller-bark-02":[["thriller-bark-02-0",1985,3198],["thriller-bark-02-3",3047,2281]],
  "thriller-bark-03":[["thriller-bark-03-0",1985,3198],["thriller-bark-03-3",3047,2281]],
  "thriller-bark-04":[["thriller-bark-04-0",1985,3198],["thriller-bark-04-3",3047,2281]],
  "sabaody-01":[["sabaody-01-0",831,936],["sabaody-01-3",2619,2085]],
  "sabaody-02":[["sabaody-02-0",831,936],["sabaody-02-3",2619,2085]],
  "sabaody-03":[["sabaody-03-0",831,936],["sabaody-03-3",2619,2085]],
  "sabaody-04":[["sabaody-04-0",831,936],["sabaody-04-3",2619,2085]],
  "marineford-01":[["marineford-01-0",1156.77,1103.2],["marineford-01-3",987.05,1569.94]],
  "marineford-02":[["marineford-02-0",1156.77,1103.2],["marineford-02-3",987.05,1569.94]],
  "marineford-03":[["marineford-03-0",1156.77,1103.2],["marineford-03-3",987.05,1569.94]],
  "marineford-04":[["marineford-04-0",1156.77,1103.2],["marineford-04-3",987.05,1569.94]],
  "marineford-05":[["marineford-05-0",1156.77,1103.2],["marineford-05-3",987.05,1569.94]],
  "marineford-06":[["marineford-06-0",1156.77,1103.2],["marineford-06-3",987.05,1569.94]]
 };
 const population=Object.fromEntries(Object.entries(plans).map(([area,list])=>[area,
  [...list,...(patrols[area]||[]).map(([src,x,y])=>({...list.find(s=>s.id===src),id:src+'-patrol',x,y}))]
 ]));
 const ready=(area,mobs,deadlines,now,boss=false)=>(population[area]||[]).filter(s=>!!s.boss===boss&&!mobs.some(m=>m.alive&&m.spawnId===s.id)&&now>=(deadlines?.[s.id]||0));
 function hurt(m){
  m.engaged=true;m.returning=false;m.patrolTarget=null;m.patrolClock=null;
  return true;
 }
 // Short, collision-checked legs keep turns local, with no radius around the spawn.
 function patrolTarget(m,nav,random){
  const heading=random()*Math.PI*2,length=70+random()*105;
  for(const distance of [length,26])for(let i=0;i<8;i++){
   const angle=heading+i*Math.PI*.75;
   const point={x:m.x+Math.cos(angle)*distance,y:m.y+Math.sin(angle)*distance};
   if(nav.clear(m,point))return point;
  }
  return null;
 }
 function stepPatrol(m,nav,speed,dt,random=Math.random){
  m.moving=0;
  if(m.source!=='world'||!m.alive||m.engaged||!(speed>0))return;
  if(!m.patrolTarget){
   m.patrolClock=(m.patrolClock??(.25+random()*1.5))-dt;
   if(m.patrolClock>0)return;
   m.patrolTarget=patrolTarget(m,nav,random);
   m.patrolClock=.65+random()*1.85;
   if(!m.patrolTarget)return;
  }
  const {x,y}=m,goal=m.patrolTarget;
  const dx=goal.x-x,dy=goal.y-y,d=Math.hypot(dx,dy),step=Math.min(d,speed*.42*dt);
  if(d<.1){m.patrolTarget=null;return;}
  nav.move(m,dx/d*step,dy/d*step);
  const movedX=m.x-x,movedY=m.y-y,moved=Math.hypot(movedX,movedY);
  if(moved<step*.8||Math.hypot(goal.x-m.x,goal.y-m.y)<.1)m.patrolTarget=null;
  if(moved<=.01)return;
  m.moving=1;
  m.emberFacing=Math.abs(movedX)>Math.abs(movedY)?(movedX<0?'west':'east'):(movedY<0?'north':'south');
 }
 function disengage(m){m.engaged=false;m.returning=false;m.telegraph=null;m.attackAnim=0;m.taunt=null;m.moving=0;m.partyTargetId=null;delete m.partyTaunt;delete m.cp9Transformed;delete m.sabaodyTransformed;}
 function intent(m,target,alive=true,aggressive=false){
  m.returning=false;
  if(!alive||!target){disengage(m);return 'idle';}
  if(aggressive)m.engaged=true;
  return m.engaged?'fight':'idle';
 }
 root.MareMonsterBehavior={plans,RESPAWN_MS,slots,ready,hurt,intent,disengage,stepPatrol};if(typeof module!=='undefined')module.exports=root.MareMonsterBehavior;
})(globalThis);
