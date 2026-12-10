'use strict';
const installGamePvp=require('./helpers/game-pvp-context.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const UI=require('../coliseu-ui.js');
const R=require('../coliseu-rules.js');
const {validIntent}=require('../apps/account-client/game-session.js');
const ID='11111111-1111-4111-8111-111111111111';
const MATCH='22222222-2222-4222-8222-222222222222';
const HALL='44444444-4444-4444-8444-444444444444',RIVAL='33333333-3333-4333-8333-333333333333';
const elo={id:'ouro',name:'Ouro',label:'Ouro II',division:'II',points:1160,pointsWithinDivision:60,pointsToNext:40,progress:.6,nextLabel:'Ouro I',max:false};
const player={id:ID,name:'Coruja',factionId:'pirate',classId:'sword',level:120,hierarchy:'Shichibukai',power:128450,points:1160,wins:172,losses:60,draws:1,elo,position:14};
function data(){return {serverNow:'2026-12-06T15:00:00.000Z',season:{id:'2026-12-01',name:'Temporada 1',startsAt:'2026-12-01T03:00:00Z',endsAt:'2026-12-29T03:00:00Z'},self:{...player},hall:{id:HALL},opponents:[{...player,id:RIVAL,name:'Rival',points:100,elo:R.elo(100)}],daily:{limit:10,used:2,remaining:8,resetsAt:'2026-12-07T03:00:00Z'},ranking:[{...player,id:'opponent',position:1,name:'Aurora',factionId:'marine',wins:351}],history:[{id:MATCH,createdAt:'2026-12-06T14:00:00Z',opponent:{...player,id:'rival',name:'Raven'},result:'win',pointDelta:5,pointsAfter:1160,durationMs:8500}],rewards:[{eloId:'ouro',berry:100000}],pendingRewards:[],activeMatch:null};}
const session={available:true,controlled:true,busy:false,pending:null,data:{character:{id:ID}}};

test('arena shows server progression and remaining attempts; zero and pending attempts cannot start',()=>{
  let html=UI.render('arena',data(),{session});
  assert.match(html,/Ouro II/);assert.match(html,/60\s*\/\s*100/);assert.match(html,/40 pontos para Ouro I/);assert.match(html,/8\s*\/\s*10/);
  assert.match(html,/data-coliseu-op="challenge"(?![^>]*disabled)/);
  const exhausted=data();exhausted.daily.remaining=0;exhausted.daily.used=10;
  html=UI.render('arena',exhausted,{session});assert.match(html,/data-coliseu-op="challenge"[^>]*disabled/);assert.match(html,/renovam/i);
  const fighting=data();fighting.activeMatch={id:MATCH,endsAt:'2026-12-06T15:01:00Z'};
  assert.match(UI.render('arena',fighting,{session}),/data-coliseu-op="watch"/);
  assert.match(UI.render('arena',fighting,{session}),/data-coliseu-op="challenge"[^>]*disabled/);
  assert.match(UI.render('arena',data(),{session:{...session,controlled:false}}),/data-coliseu-op="challenge"[^>]*disabled/);
});

test('ranking uses only faction filters, integer wins and a portrait beside each escaped identity',()=>{
  const state=data();state.ranking[0].name='<img src=x onerror=alert(1)>';
  const html=UI.render('ranking',state,{session,faction:'marine',page:1});
  assert.match(html,/data-coliseu-faction="marine"[^>]*aria-pressed="true"/);
  assert.equal((html.match(/data-coliseu-faction=/g)||[]).length,5);
  assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html,/>351<\/td>/);assert.match(html,/128\.450/);
  assert.match(html,/data-faction="marine"/);
  assert.doesNotMatch(html,/onerror=alert\(1\)>|data-coliseu-class|data-coliseu-elo|\d+%/);
  assert.equal((html.match(/data-coliseu-portrait=/g)||[]).length,2,'ranking player and pinned self both have portraits');
  assert.match(html,/data-coliseu-portrait="opponent"[\s\S]*class="coliseu-player-name"/);
});

test('season countdown carries days, hours, minutes and seconds without becoming negative',()=>{
  assert.equal(typeof UI.countdown,'function','the live season clock must format its remaining server time');
  const now=Date.parse('2026-12-06T15:00:00Z');
  for(const [delta,want] of [[990123000,'11D11:02:03'],[86400000,'01D00:00:00'],[86399000,'00D23:59:59'],[1000,'00D00:00:01'],[1,'00D00:00:01'],[0,'00D00:00:00'],[-1000,'00D00:00:00']]){
    assert.equal(UI.countdown(new Date(now+delta).toISOString(),now),want);
  }
  assert.equal(UI.countdown('invalid',now),'—');
});

test('season clock advances from the received server time instead of the device wall clock',async()=>{
  let clock=2000;
  const active={...session,api:async()=>data()},controller=UI.createController({session:()=>active,now:()=>clock});
  await controller.read();
  assert.equal(controller.serverTime,Date.parse('2026-12-06T15:00:00Z'));
  clock=4500;
  assert.equal(controller.serverTime,Date.parse('2026-12-06T15:00:02.500Z'));
});

test('switching accounts releases stale command state without allowing its reply into the new account',async()=>{
  let firstReply,secondReply;
  let active={...session,api:async()=>data(),command:()=>new Promise(resolve=>firstReply=resolve)};
  const controller=UI.createController({session:()=>active});
  await controller.read();const old=controller.challenge(RIVAL);
  active={...session,data:{character:{id:'new-player'}},api:async()=>({...data(),self:{...player,id:'new-player'}}),command:()=>new Promise(resolve=>secondReply=resolve)};
  controller.reset();await controller.read();
  assert.equal(controller.sending,false,'the old account cannot keep the new account busy');
  const next=controller.challenge(RIVAL);assert.equal(controller.sending,true);
  firstReply({coliseu:{matchId:'old-match'}});assert.equal(await old,null);
  assert.equal(controller.sending,true,'a late finally must not release the current command');
  assert.equal(controller.data.self.id,'new-player');
  secondReply({coliseu:{matchId:'new-match'}});assert.equal(await next,'new-match');
  assert.equal(controller.sending,false);
});

test('history derives the balance from actual deltas and gives every match a replay action',()=>{
  const state=data();state.history.push({...state.history[0],id:'third',result:'loss',pointDelta:-10});
  const html=UI.render('history',state,{session});
  assert.match(html,/Saldo[^<]*<[^>]+>−5/);assert.match(html,/Elo muito inferior/);
  assert.match(html,/data-match="22222222-2222-4222-8222-222222222222"/);
  assert.match(html,/Raven/);assert.match(html,/Derrota/);
});

test('active match hides its result and delta and does not count in history totals',()=>{
  const state=data();state.activeMatch={id:MATCH,endsAt:'2026-12-06T15:01:00Z'};
  state.history.push({...state.history[0],id:'finished',result:'loss',pointDelta:-10});
  const html=UI.render('history',state,{session});
  const firstRow=html.match(/<tbody>(<tr>.*?<\/tr>)/)[1];
  assert.match(firstRow,/Em andamento/);assert.doesNotMatch(firstRow,/>Vitória<|>\+5<|Elo muito inferior/);
  const summary=html.match(/class="coliseu-history-summary">(.*?)<\/div>/)[1];
  assert.match(summary,/1 concluído/);assert.match(summary,/1 em andamento/);
  assert.match(summary,/>0<\/b> vitórias/);assert.match(summary,/>1<\/b> derrotas/);assert.match(summary,/>−10<\/b>/);
  state.activeMatch=null;
  const finished=UI.render('history',state,{session});
  assert.match(finished,/>Vitória<\/strong>/);assert.match(finished,/>\+5<\/td>/);
});

test('reopening an active match shows the previous elo and wins without publishing its new position',()=>{
  const state=data();state.season.id='coliseu-1';
  state.self={...state.self,points:1200,elo:R.elo(1200),wins:173};
  state.history[0]={...state.history[0],result:'win',pointDelta:10,pointsAfter:1200};
  state.activeMatch={id:MATCH,seasonId:'coliseu-1',pointsBefore:1190,endsAt:'2026-12-06T15:01:00Z'};
  const html=UI.render('arena',state,{session});
  assert.match(html,/>Ouro II<\/strong>/);assert.match(html,/90 \/ 100 pontos/);
  assert.match(html,/172 vitórias/);assert.doesNotMatch(html,/173 vitórias|Posição (?:geral )?14ª/);
  assert.match(html,/elo anterior/i);assert.equal(state.self.points,1200,'presentation must not mutate the authoritative snapshot');
  state.ranking=[{...state.self}];
  const ranking=UI.render('ranking',state,{session});
  assert.match(ranking,/Sua posição geral · em atualização/);assert.match(ranking,/1\.190 pontos/);assert.doesNotMatch(ranking,/>Ouro I<\/strong>/);
  const rewards=UI.render('rewards',state,{session});assert.match(rewards,/Elo antes do combate/);assert.match(rewards,/>Ouro II<\/strong>/);
  state.activeMatch=null;
  assert.match(UI.render('arena',state,{session}),/>Ouro I<\/strong>/);
});

test('a watched active replay keeps its result visible without releasing another challenge',()=>{
  const state=data();state.season.id='coliseu-1';state.self={...state.self,points:1200,elo:R.elo(1200),wins:173};
  state.history[0]={...state.history[0],result:'win',pointDelta:10,pointsAfter:1200};
  state.activeMatch={id:MATCH,seasonId:'coliseu-1',pointsBefore:1190,endsAt:'2026-12-06T15:01:00Z'};
  const options={session,revealedMatches:[MATCH]},arena=UI.render('arena',state,options);
  assert.match(arena,/>Ouro I<\/strong>/);assert.doesNotMatch(arena,/elo anterior/);
  assert.match(arena,/data-coliseu-op="challenge"[^>]*disabled/);assert.match(arena,/resultado está disponível/i);
  const history=UI.render('history',state,options);assert.match(history,/>Vitória<\/strong>/);assert.match(history,/>\+10<\/td>/);
  assert.doesNotMatch(history,/Em andamento/);
  assert.match(UI.render('rewards',state,options),/Seu elo atual:.*>Ouro I<\/strong>/);
});

test('active matches from the previous season do not replace the new season rating',()=>{
  const state=data();state.season.id='coliseu-2';state.self={...state.self,points:0,elo:R.elo(0),wins:0,position:null};
  state.activeMatch={id:MATCH,seasonId:'coliseu-1',pointsBefore:1190,endsAt:'2026-12-06T15:01:00Z'};
  const html=UI.render('arena',state,{session});
  assert.match(html,/>Bronze V<\/strong>/);assert.match(html,/0 \/ 100 pontos/);assert.match(html,/0 vitórias/);
  assert.doesNotMatch(html,/Ouro II|90 \/ 100 pontos/);
});

test('missing active-match metadata withholds updated rating instead of inventing a previous elo',()=>{
  const state=data();state.activeMatch={id:MATCH,endsAt:'2026-12-06T15:01:00Z'};
  const html=UI.render('arena',state,{session});
  assert.match(html,/Classificação em atualização/);assert.doesNotMatch(html,/>Ouro II<\/strong>|60 \/ 100|172 vitórias/);
});

test('faction rankings distinguish their scope from the pinned global position and explain recorded power',()=>{
  const state=data();state.ranking=[{...state.self,position:1}];
  const html=UI.render('ranking',state,{session,faction:'pirate'});
  assert.match(html,/Classificação: Pirata/);assert.match(html,/Sua posição geral · 14ª/);
  assert.match(html,/aria-describedby="coliseuPowerHelp"/);assert.match(html,/role="tooltip"/);
  assert.match(html,/Poder registrado na última participação/);assert.match(html,/O pareamento usa o poder atual/);
});

test('rewards show final-rank rule and only actual pending claims are actionable',()=>{
  const state=data();state.pendingRewards=[{seasonId:'2026-11-03',seasonName:'Temporada anterior',elo,berry:100000,claimed:false}];
  const html=UI.render('rewards',state,{session});
  assert.match(html,/elo ao encerrar a temporada/i);assert.match(html,/100\.000 Berry/);
  assert.match(html,/data-season="2026-11-03"/);
  const noClaims=UI.render('rewards',data(),{session});
  assert.doesNotMatch(noClaims,/data-coliseu-op="claim"/);
});

test('pending exclusive skins are disclosed without requesting nonexistent artwork',()=>{
  const state=data();state.rewards=[{eloId:'diamante',berry:350000,skinStatus:'pending',skinId:null,titleId:'coliseu-diamante',titleName:'Gladiador de Diamante'}];
  const html=UI.render('rewards',state,{session});
  assert.match(html,/Skin exclusiva/);assert.match(html,/pendente/i);assert.match(html,/Gladiador de Diamante/);
  assert.doesNotMatch(html,/coliseu-skin-preview|data-skin=|Guardião de Diamante/);
});

test('an unavailable session never renders a fake player or a usable challenge',()=>{
  const html=UI.render('arena',null,{session:null});
  assert.match(html,/modo online/i);assert.doesNotMatch(html,/Coruja|data-coliseu-op="challenge"/);
});

test('failed initial state offers a retry instead of an endless loading message',()=>{
  const html=UI.render('arena',null,{session,error:'Serviço indisponível'});
  assert.match(html,/data-coliseu-op="refresh"/);assert.doesNotMatch(html,/Carregando/);
});

test('server eligibility prevents a challenge outside the port',()=>{
  const state=data();state.canChallenge=false;state.challengeBlockedReason='coliseu_return_to_port';
  const html=UI.render('arena',state,{session});
  assert.match(html,/data-coliseu-op="challenge"[^>]*disabled/);assert.match(html,/Retorne ao Porto/);
});

test('challenge deduplicates clicks, never accepts client outcomes and returns the server match',async()=>{
  let release,commands=0;
  const active={...session,api:async()=>data(),command:async(action,payload)=>{commands++;assert.equal(action,'coliseu.execute');assert.deepEqual(payload,{op:'challenge',hallId:HALL,opponentId:RIVAL});await new Promise(resolve=>release=resolve);return {coliseu:{matchId:MATCH}};}};
  const controller=UI.createController({session:()=>active});
  await controller.read();
  const first=controller.challenge(RIVAL);
  assert.equal(await controller.challenge(RIVAL),null);assert.equal(commands,1);assert.equal(controller.sending,true);
  release();assert.equal(await first,MATCH);assert.equal(controller.sending,false);
});

test('late reads cannot replace data after character changes',async()=>{
  let release,current={...session,api:()=>new Promise(resolve=>release=resolve)};
  const controller=UI.createController({session:()=>current});
  const read=controller.read();
  current={...current,data:{character:{id:'another-player'}}};
  release(data());await read;
  assert.equal(controller.data,null);
});

test('no opponent failure retains the server quota and exposes a recoverable message',async()=>{
  const active={...session,api:async()=>data(),command:async()=>{throw Object.assign(new Error('no match'),{code:'coliseu_no_opponent'});}};
  const controller=UI.createController({session:()=>active});await controller.read();
  assert.equal(await controller.challenge(RIVAL),null);
  assert.equal(controller.data.daily.remaining,8);assert.match(controller.error,/adversário compatível/i);
});

test('claim all confirms each pending season once and excludes concurrent individual claims',async()=>{
  const state=data();state.pendingRewards=[{seasonId:'coliseu-1',berry:100,claimed:false},{seasonId:'coliseu-2',berry:200,claimed:false},{seasonId:'coliseu-3',berry:300,claimed:true}];
  let release,balance=0;const calls=[];
  const active={...session,api:async()=>structuredClone(state),command:async(action,payload)=>{
    calls.push(payload.seasonId);assert.equal(action,'coliseu.execute');
    if(calls.length===1)await new Promise(resolve=>release=resolve);
    const reward=state.pendingRewards.find(row=>row.seasonId===payload.seasonId);
    assert(!reward.claimed);reward.claimed=true;balance+=reward.berry;
    return {coliseu:{claimed:true}};
  }};
  const controller=UI.createController({session:()=>active});await controller.read();
  assert.equal(typeof controller.claimAll,'function','all pending seasonal rewards need one action');
  const first=controller.claimAll();assert.equal(controller.sending,true);
  await controller.claimAll();await controller.claim('coliseu-2');assert.deepEqual(calls,['coliseu-1']);
  release();await first;
  assert.deepEqual(calls,['coliseu-1','coliseu-2']);assert.equal(balance,300);assert.equal(controller.sending,false);
  await controller.claimAll();assert.equal(balance,300,'completed rewards are never granted twice');
});

test('claim all stops on failure and leaves later seasonal rewards available',async()=>{
  const state=data();state.pendingRewards=[1,2,3].map(n=>({seasonId:'coliseu-'+n,claimed:false}));const calls=[];
  const active={...session,api:async()=>structuredClone(state),command:async(action,payload)=>{
    calls.push(payload.seasonId);
    if(payload.seasonId==='coliseu-2')throw Object.assign(new Error('offline'),{code:'pending_command'});
    state.pendingRewards.find(row=>row.seasonId===payload.seasonId).claimed=true;
    return {coliseu:{claimed:true}};
  }};
  const controller=UI.createController({session:()=>active});await controller.read();
  assert.equal(typeof controller.claimAll,'function');await controller.claimAll();
  assert.deepEqual(calls,['coliseu-1','coliseu-2']);assert.equal(controller.data.pendingRewards[0].claimed,true);
  assert.equal(controller.data.pendingRewards[2].claimed,false);assert.match(controller.error,/aguarde/i);assert.equal(controller.sending,false);
});

test('combat lock expires using elapsed server time even when the dialog is closed',async()=>{
  let clock=0;const state=data();state.activeMatch={id:MATCH,endsAt:'2026-12-06T15:00:10.000Z'};
  const active={...session,api:async()=>state};
  const stable=UI.createController({session:()=>active,now:()=>clock});await stable.read();
  assert.equal(stable.combatLocked,true);clock=10001;assert.equal(stable.combatLocked,false);
});

test('client intent permits challenge and season claim but rejects injected simulation controls',()=>{
  assert.equal(validIntent('coliseu.execute',{op:'challenge',hallId:HALL,opponentId:RIVAL}),true);
  assert.equal(validIntent('coliseu.execute',{op:'claim',seasonId:'coliseu-1'}),true);
  for(const p of [{op:'challenge',power:9e9},{op:'challenge',opponentId:ID},{op:'challenge',automatic:false},{op:'result',winner:ID},{op:'potion'},{op:'claim',seasonId:'../secret'},{op:'claim',seasonId:'coliseu-0'},{op:'claim',seasonId:'coliseu-12345678'},{op:'claim',seasonId:'coliseu-1',berry:99}])assert.equal(validIntent('coliseu.execute',p),false);
});

test('main game potion consumers cannot send manual or automatic potion commands during Coliseu',()=>{
  const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
  const routine=source.slice(source.indexOf('  function usePotion('),source.indexOf('  let merchantPurchaseBusy='));
  const sent=[],context={window:{MareColiseuUI:{combatLocked:()=>true}},ONLINE_GAME:{busy:false,pending:null},onlineItemCommand:(...args)=>sent.push(args),toast(){}};
  installGamePvp(context);
  vm.runInNewContext(routine+';usePotion(true,"health");usePotion(false,"mana");',context);
  assert.deepEqual(sent,[]);
  context.window.MareColiseuUI.combatLocked=()=>false;
  vm.runInNewContext('usePotion(true,"health");',context);
  assert.equal(sent.length,1);assert.equal(sent[0][0],'potions.use');
  context.window.MareColiseuUI={};
  vm.runInNewContext('usePotion(true,"health");',context);
  assert.equal(sent.length,2,'ordinary potions still work while the Coliseu module is booting');
});

test('main game auto toggle cannot turn off the Coliseu battle',()=>{
  const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
  const line=source.split('\n').find(s=>s.includes("$('autoToggle').addEventListener('click'"));
  let click;const sent=[];
  const context={$:()=>({addEventListener:(_event,fn)=>click=fn}),window:{MareColiseuUI:{combatLocked:()=>true}},scene:'hunt',game:{},ONLINE_GAME:{data:{online:{battle:{auto:true}}}},onlineWorldCommand:(...args)=>sent.push(args)};
  installGamePvp(context);
  vm.runInNewContext(line,context);click();assert.deepEqual(sent,[]);
  context.window.MareColiseuUI.combatLocked=()=>false;click();assert.equal(sent.length,1);assert.equal(sent[0][0],'battle.auto');assert.equal(sent[0][1].enabled,false);
  context.window.MareColiseuUI={};click();assert.equal(sent.length,2,'ordinary auto toggles still work before the Coliseu dialog is mounted');
});

test('rejected activity commands outside the dialog explain the Coliseu lock',()=>{
  require('../apps/account-client/game-ui.js');
  assert.match(globalThis.MareOnlineGameUI.message({code:'coliseu_combat_locked'}),/Coliseu/);
});
