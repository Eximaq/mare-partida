'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const ui=require('../crew-ui.js');

const gold={id:'ouro',name:'Ouro',points:4250,minPoints:3000,next:{id:'platina',name:'Platina',minPoints:6000},progress:41.6666666667,currentPoints:1250,pointsToNext:1750};
const legend={id:'lenda',name:'Lenda dos Mares',points:30125,minPoints:22000,next:null,progress:100,currentPoints:8125,pointsToNext:0};
const group={id:'crew-test',name:'Marés do Norte',tag:'MDN',flag:'0'.repeat(1024),role:'captain',captain:'Nami',level:3,xp:1800,levelStartXp:1500,nextLevelXp:3000,memberCount:1,capacity:12,shipStage:1,power:9500,minLevel:1,policy:'open',treasury:1200,facilities:{hull:1,infirmary:1,galley:1,command:1,workshop:1,navigation:1,warehouse:1},members:[],projects:[],missions:[],history:[],benefits:{}};

// Exercise the production controller; only its DOM container and transport are
// substituted. The complete online crew payload follows the existing contract.
async function renderCrew(crew,view='overview',missionFilter='active'){
  const previous=global.document;
  global.document={activeElement:null,visibilityState:'visible'};
  const frame={scrollTop:0,contains:()=>false,querySelector:()=>null,setAttribute(){}};
  const listeners={};
  const body={innerHTML:'',contains:()=>false,querySelector:selector=>selector==='.crew-window'?frame:null,querySelectorAll:()=>[],addEventListener(name,listener){listeners[name]=listener;}};
  const controller=ui.create({body,read:async()=>({crew:{serverNow:'2026-12-03T12:00:00Z',blockedUntil:null,listing:[],applications:[],invites:[],donation:{used:0,limit:1000,resetsAt:'2026-12-04T03:00:00Z'},contribution:0,coins:null,...crew},profession:null}),command:async()=>{},confirm(){},selfId:()=>null});
  try{
    controller.open();
    await controller.refresh();
    if(view!=='overview')listeners.click({target:{closest:()=>({dataset:{crewView:view},disabled:false,focus(){}})}});
    if(view==='directory'&&crew.group)await controller.refresh();
    if(view==='missions'&&missionFilter!=='active')listeners.click({target:{closest:()=>({dataset:{crewAction:'mission-filter',value:missionFilter},disabled:false})}});
    return body.innerHTML;
  }finally{
    controller.close();
    if(previous===undefined)delete global.document;else global.document=previous;
  }
}

test('the existing crew ranking shows the server elo beside each crew without reordering positions',()=>{
  const html=ui.ranking([{...group,rank:1,elo:gold},{...group,name:'Tripulação seguinte',rank:2,elo:legend}]);
  assert.match(html,/assets\/ui\/crew\/elos\/ouro\.webp/);
  assert.match(html,/Ouro/);
  assert.match(html,/4\.250 pontos/);
  assert.match(html,/30\.125 pontos/);
  assert.ok(html.indexOf('Marés do Norte')<html.indexOf('Tripulação seguinte'),'server ranking order must be retained');
  assert.match(html,/9\.500 poder/,'existing crew power remains secondary information');
});

test('crews without elo data start visually at Bronze zero, never at their combat power',()=>{
  const html=ui.ranking([{...group,rank:1,power:999999}]);
  assert.match(html,/assets\/ui\/crew\/elos\/bronze\.webp/);
  assert.match(html,/Bronze/);
  assert.match(html,/>0 pontos</);
  assert.doesNotMatch(html,/999\.999 pontos|undefined|NaN/);
});

test('unrecognized elo identifiers cannot become image URLs or injected markup',()=>{
  const html=ui.ranking([{...group,rank:1,name:'<img src=x onerror=alert(1)>',elo:{...gold,id:'../../other" onerror="alert(1)',name:'<script>bad</script>'}}]);
  assert.match(html,/assets\/ui\/crew\/elos\/bronze\.webp/);
  assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html,/<script>|src="\.\.\//);
});

test('the crew HUD presents collective elo and an accessible progress detail for the next tier',async()=>{
  const html=await renderCrew({group:{...group,elo:gold}});
  const header=html.match(/<header class="crew-banner">([\s\S]*?)<\/header>/)?.[1]||'';
  assert.match(header,/Marés do Norte/);
  assert.match(header,/assets\/ui\/crew\/elos\/ouro\.webp/);
  assert.match(header,/4\.250 pontos/);
  assert.match(header,/<details[^>]*data-crew-elo-details/);
  assert.match(header,/<summary[^>]*>Progresso do elo<\/summary>/);
  assert.match(header,/<progress[^>]*aria-label="Progresso para Platina[^>]*value="1250" max="3000"/);
  assert.match(header,/Faltam 1\.750 pontos para Platina/);
});

test('the maximum crew elo continues to show accumulated points without a fictitious next tier',async()=>{
  const html=await renderCrew({group:{...group,elo:legend}});
  const header=html.match(/<header class="crew-banner">([\s\S]*?)<\/header>/)?.[1]||'';
  assert.match(header,/Lenda dos Mares/);
  assert.match(header,/30\.125 pontos/);
  assert.match(header,/Elo máximo/);
  assert.doesNotMatch(header,/Faltam|Progresso para|NaN|Infinity/);
});

test('the recruitment listing shows the crew elo while retaining the existing join action',async()=>{
  const html=await renderCrew({group:null,listing:[{...group,elo:gold}]});
  const card=html.match(/<article class="crew-directory-card">([\s\S]*?)<\/article>/)?.[1]||'';
  assert.match(card,/assets\/ui\/crew\/elos\/ouro\.webp/);
  assert.match(card,/4\.250 pontos/);
  assert.match(card,/data-crew-action="join" data-value="crew-test"/);
  assert.doesNotMatch(card,/Progresso do elo/,'compact listings do not repeat the full progress detail');
});

test('the directory keeps elo visible for crew members without offering a second membership',async()=>{
  const html=await renderCrew({group,listing:[{...group,id:'other-crew',elo:gold}]},'directory');
  const card=html.match(/<article class="crew-directory-card">([\s\S]*?)<\/article>/)?.[1]||'';
  assert.match(card,/4\.250 pontos/);
  assert.doesNotMatch(card,/data-crew-action="(?:join|apply)"/);
});

test('player identities keep their crew tag without repeating the collective elo on every player name',()=>{
  const html=ui.identity({...group,elo:gold},'Jogador do Norte');
  assert.match(html,/MDN/);
  assert.match(html,/Jogador do Norte/);
  assert.doesNotMatch(html,/elos\/|pontos/);
});

test('active collective missions disclose their server configured elo reward',async()=>{
  const mission={type:'kills',title:'Caçada dos Mares',target:120000,progress:27000,xp:800,coins:25,capacity:12,completedAt:null,endsAt:'2026-12-05T17:00:00Z',eloPoints:150,eloAwarded:null};
  const html=await renderCrew({group:{...group,elo:gold,missions:[mission]}},'missions');
  assert.match(html,/até 150 pontos de elo ao concluir/i,'the pending reward is a ceiling, not a guaranteed credit');
  assert.match(html,/800 XP da tripulação/,'crew level XP remains a separate reward');
});

test('completed missions show actual credited elo even when the weekly limit awarded zero',async()=>{
  const mission={type:'kills',title:'Caçada dos Mares',target:120000,progress:120000,xp:800,coins:25,capacity:12,completedAt:'2026-12-03T11:00:00Z',endsAt:'2026-12-05T17:00:00Z',eloPoints:150,eloAwarded:0};
  const html=await renderCrew({group:{...group,elo:gold,missions:[mission]}},'missions','completed');
  assert.match(html,/0 pontos de elo creditados/);
  assert.doesNotMatch(html,/150 pontos de elo/,'the preview value must not be presented as an awarded reward');
});
