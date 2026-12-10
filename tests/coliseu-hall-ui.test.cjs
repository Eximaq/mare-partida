'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const UI=require('../coliseu-ui.js');
const R=require('../coliseu-rules.js');
const {validIntent}=require('../apps/account-client/game-session.js');

const id='11111111-1111-4111-8111-111111111111',hallId='22222222-2222-4222-8222-222222222222';
const opponentIds=Array.from({length:5},(_,i)=>'33333333-3333-4333-8333-33333333333'+i);
const base={name:'Navegante',classId:'sword',factionId:'pirate',level:50,power:12000,points:100,elo:R.elo(100)};
const snapshot=()=>({serverNow:'2026-12-09T18:00:00Z',season:{id:'coliseu-1',endsAt:'2027-01-31T03:00:00Z'},self:{...base,id,wins:2},
 daily:{limit:10,used:0,remaining:10,resetsAt:'2026-12-10T03:00:00Z'},hall:{id:hallId},
 opponents:opponentIds.map((id,i)=>({...base,id,name:'Rival '+(i+1),power:12000+i*100})),canChallenge:true,ranking:[],history:[],rewards:[],pendingRewards:[]});
const session={available:true,controlled:true,busy:false,pending:false,data:{character:{id}}};

test('the arena shows five named opponents with portraits, power, elo, and an individual fight action',()=>{
 const html=UI.render('arena',snapshot(),{session});
 assert.equal((html.match(/data-coliseu-op="challenge"/g)||[]).length,5);
 for(const [i,id]of opponentIds.entries()){
  assert.ok(html.includes('data-opponent="'+id+'"'));
  assert.ok(html.includes('data-coliseu-portrait="'+id+'"'));
  assert.ok(html.includes('Rival '+(i+1)));
 }
 assert.match(html,/Lutar/);assert.match(html,/10\s*\/\s*10/);assert.match(html,/12\.400/);assert.match(html,/Bronze IV/);
 assert.doesNotMatch(html,/Buscar adversário/);
 const exhausted=snapshot();exhausted.daily.remaining=0;
 assert.equal((UI.render('arena',exhausted,{session}).match(/data-coliseu-op="challenge"[^>]*disabled/g)||[]).length,5);
});

test('choosing a hall opponent sends that server offer and rejects an arbitrary character before submission',async()=>{
 const sent=[],state=snapshot();
 const live={...session,api:async()=>state,command:async(action,payload)=>{sent.push({action,payload});return {coliseu:{matchId:'match'}};}};
 const controller=UI.createController({session:()=>live,now:()=>0});
 await controller.read();
 assert.equal(await controller.challenge(opponentIds[3]),'match');
 assert.deepEqual(sent,[{action:'coliseu.execute',payload:{op:'challenge',hallId,opponentId:opponentIds[3]}}]);
 assert.equal(await controller.challenge('44444444-4444-4444-8444-444444444444'),null);
 assert.equal(sent.length,1);
});

test('the browser protocol accepts a hall selection and rejects blind or forged challenge payloads',()=>{
 assert.equal(validIntent('coliseu.execute',{op:'challenge',hallId,opponentId:opponentIds[0]}),true);
 for(const payload of [{op:'challenge'},{op:'challenge',opponentId:opponentIds[0]},{op:'challenge',hallId,opponentId:opponentIds[0],result:'win'}])
  assert.equal(validIntent('coliseu.execute',payload),false);
});

test('a displayed rival who is no longer compatible stays visible without an enabled fight action',async()=>{
 const state=snapshot();state.opponents[1].available=false;
 const html=UI.render('arena',state,{session});
 const button=html.match(new RegExp('<button[^>]*data-opponent="'+opponentIds[1]+'"[^>]*>'))[0];
 assert.match(button,/\bdisabled\b/);
 let sent=0;const controller=UI.createController({session:()=>({...session,api:async()=>state,command:async()=>{sent++;}})});
 await controller.read();assert.equal(await controller.challenge(opponentIds[1]),null);assert.equal(sent,0);
});
