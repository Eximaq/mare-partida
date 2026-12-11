'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
globalThis.MareChroniclesRules={policy:{maxPlayers:4,minParty:2,soloLevelAdvantage:20,potionCooldownMs:15000,poneglyphDropChance:.001,materialDropChance:.005,weaponFragmentDropChance:.05},getGuardian:()=>null};
const UI=require('../chronicles-ui.js');
const guardian={id:'bon-clay',name:'Bon Clay',level:80,poneglyphDef:263,materialDef:270,fragmentDef:229,regionId:'alabasta'};
const state={id:'leader',name:'Capitão',level:99,hp:100,mapId:'lobby',available:true,controlled:true};
const encounter={id:'run',guardianId:'bon-clay',nonce:'00000000-0000-4000-8000-000000000001',status:'preparing',leaderId:'leader',members:[{id:'leader',name:'Capitão',level:99,ready:true,connected:true,hasPoneglyph:true},{id:'ally',name:'Médica',level:60,ready:false,connected:true,hasPoneglyph:true}]};
const snapshot={catalog:[guardian],encounter};

test('party readiness and one matching stone per member gate start without changing inventory',()=>{
  const frozen=JSON.stringify(snapshot);
  assert.equal(UI.model(snapshot,state).canStart,false);
  const ready={...snapshot,encounter:{...encounter,members:encounter.members.map(m=>({...m,ready:true}))}};
  assert.equal(UI.model(ready,state).canStart,true);
  assert.equal(UI.model(ready,{...state,id:'ally'}).canStart,false);
  assert.equal(UI.model({...ready,encounter:{...ready.encounter,members:ready.encounter.members.map(m=>({...m,hasPoneglyph:m.id==='leader'}))}},state).canStart,false);
  assert.equal(JSON.stringify(snapshot),frozen);
});

test('a ready solo participant can start below the guardian level while session gates remain enforced',()=>{
  for(const level of [1,60,79,80,99,100]){
    const solo={...snapshot,encounter:{...encounter,members:[{...encounter.members[0],level}]}};
    assert.equal(UI.model(solo,{...state,level}).canStart,true,'solo at level '+level);
    for(const patch of [{available:false},{controlled:false},{busy:true},{pending:true}])assert.equal(UI.model(solo,{...state,level,...patch}).canStart,false);
    for(const patch of [{connected:false},{ready:false},{hasPoneglyph:false}])assert.equal(UI.model({...solo,encounter:{...solo.encounter,members:[{...solo.encounter.members[0],...patch}]}},{...state,level}).canStart,false);
  }
});

test('reconnected active and terminal encounters show authoritative actions, never another start',()=>{
  for(const status of ['active','won','lost','abandoned']){
    const data={...snapshot,encounter:{...encounter,status,rewards:{xp:120,berry:40000,drops:[]},durationMs:65000}};
    const model=UI.model(data,state);
    assert.equal(model.canStart,false);
    const html=UI.render(model);
    assert.ok(!html.includes('data-chronicles-op="start"'));
    assert.ok(!html.includes('data-chronicles-op="prepare"'));
    assert.ok(!html.includes('Aguardando</em>')&&!html.includes('Pronto</em>'));
    if(status==='won'){assert.match(html,/120/);assert.match(html,/40.000/);assert.match(html,/Retornar/);assert.match(html,/1:05/);}
  }
});

test('guardian and participant names are escaped and the confirmation states per-member consumption',()=>{
  const model=UI.model({...snapshot,encounter:{...encounter,members:[{...encounter.members[0],name:'<img onerror="bad">'}]}},state);
  const html=UI.render(model);
  assert.ok(!html.includes('<img onerror='));assert.match(html,/&lt;img/);
  assert.match(html,/1 Poneglyph por participante/);
  assert.match(html,/Desafiar Guardião|Iniciar desafio/);
});

test('inventory relic details expose the challenge, preserve rarity in UI, and never offer equip',()=>{
  const html=UI.itemDetail({item:{id:'stone',qty:2},def:{kind:'poneglyph',name:'Poneglyph de Pluton',guardianId:'bon-clay',id:'poneglyph-pluton'},available:true});
  assert.match(html,/Desafiar Guardião/);assert.match(html,/rarity-legendary/);assert.match(html,/Quantidade: 2/);
  assert.ok(!html.includes('data-equip'));
  const material=UI.itemDetail({item:{id:'material',qty:1},def:{kind:'guardian-material',name:'Insígnia do Okama Kenpo',guardianId:'bon-clay',id:'material-insignia-okama-kenpo'},available:true});
  assert.ok(!material.includes('data-chronicles-challenge'));
});

test('command controller serializes clicks and waits for the server, preserving the challenge nonce',async()=>{
  let resolve;const calls=[];const client={...state,data:{character:{id:state.id,name:state.name},online:{chronicles:snapshot,state:{level:99},world:{mapId:'lobby'},battle:{hp:100}}},command:async(action,payload)=>{calls.push({action,payload});return new Promise(r=>{resolve=r;});}};
  const controller=UI.createController(client);
  const first=controller.execute('ready',{ready:false});
  const second=controller.execute('ready',{ready:false});
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0],{action:'chronicles.execute',payload:{op:'ready',nonce:encounter.nonce,ready:false}});
  assert.equal(client.data.online.chronicles.encounter.members[0].ready,true);
  resolve();await first;assert.equal(await second,false);
});

test('start waits for the selected arena and guardian assets; failed art never sends a consuming command',async()=>{
  const calls=[];let finish;
  const client={...state,data:{online:{chronicles:snapshot}},command:async(action,payload)=>calls.push({action,payload})};
  const controller=UI.createController(client,{prepare:()=>new Promise(resolve=>{finish=resolve;})});
  const starting=controller.execute('start');
  assert.equal(controller.phase(),'assets');assert.equal(calls.length,0);
  assert.equal(await controller.execute('start'),false);
  finish();await starting;assert.equal(calls.length,1);assert.equal(calls[0].payload.op,'start');
  const failed=UI.createController(client,{prepare:async()=>{throw Error('art failed');}});
  await assert.rejects(failed.execute('start'),/art failed/);assert.equal(calls.length,1);
});

test('missing regional stones identify the participant and the shared drop popover exposes the real rate',()=>{
  const missing={...snapshot,encounter:{...encounter,members:encounter.members.map(p=>({...p,hasPoneglyph:p.id==='leader'}))}};
  assert.equal(UI.model(missing,state).reason,'Sem Poneglyph desta região: Médica.');
  const html=UI.dropHTML({guardian,definition:{name:'Poneglyph de Pluton'},chance:.003,inline:true});
  assert.match(html,/0,3%/);assert.match(html,/Bon Clay · Nv. 80/);assert.match(html,/Consumível · Negociável/);
  assert.match(html,/data-hud-help=/);assert.ok(!html.includes('<li'));
});
