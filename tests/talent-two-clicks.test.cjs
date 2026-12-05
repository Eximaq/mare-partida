'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const T=require('../talent-system.js');
const UI=require('../talent-ui.js');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');

// Execute the actual delegated UI handlers and confirmation functions. Only the
// DOM, storage and network boundaries are replaced; talent rules remain real.
function extract(name){
  const match=new RegExp('^  (?:async )?function '+name+'\\(', 'm').exec(source);
  if(!match)return '';
  const after=source.slice(match.index+match[0].length),end=after.search(/\n  (?:async )?function /);
  return source.slice(match.index,match.index+match[0].length+end);
}
const start=source.indexOf("    b=e.target.closest('[data-talent-select]');");
const end=source.indexOf("    b=e.target.closest('[data-inventory-forge]');",start);
const handlers=source.slice(start,end);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup({budget=5,online=false}={}){
  const game=T.migrate({classId:'sword',level:30,talentVersion:3,talentLegacyBudget:budget,talentBuilds:{},hp:100,energy:50});
  const storage=new Map(),calls=[],saved=[];
  const element={focus(){},scrollIntoView(){}};
  const box={
    game,ONLINE_GAME:online?{available:true,controlled:true,busy:false,pending:null}:null,
    MareTalents:T,MareTalentUI:UI,selectedTalent:null,talentSelection:null,talentCommitPending:false,
    talentDraft:structuredClone(T.buildFor(game)),talentDraftSeq:game.talentSeq,talentMessage:'',
    currentPanel:'character',characterTab:'talents',STORAGE_KEY:'talent-test',session:{talents:null},
    observeAchievements:value=>value,getDerived:()=>({maxHP:100,maxEnergy:100}),updateUI(){},
    matchMedia:()=>({matches:false}),$:()=>({querySelector:()=>element}),
    localStorage:{setItem(key,value){if(box.storageFails)throw Error('Storage unavailable');storage.set(key,value);saved.push(JSON.parse(value));}},
    renderPanel(){box.rendered=UI.detailsFor(box.game,T.buildFor(box.game),box.selectedTalent);},
    showConfirmation(){throw Error('A third confirmation is not part of the two-click flow');},
    async onlineItemCommand(action,payload){
      calls.push({action,payload});
      if(box.networkWait)await box.networkWait;
      if(box.networkFails)return false;
      const result=T.commit(box.game,{classId:box.game.classId,expectedSeq:box.game.talentSeq,build:payload.build});
      assert.equal(result.ok,true);box.game=result.state;return true;
    },
  };
  const context=vm.createContext(box);
  vm.runInContext([extract('storeTalentChange'),extract('confirmTalents'),extract('activateTalent')].join('\n'),context);
  const click=vm.runInContext('(function(e){let b;'+handlers+'})',context);
  async function activate(id='sword-0-0',{shiftKey=false,control='select'}={}){
    const selector='[data-talent-'+control+']',button={disabled:false,dataset:{[control==='add'?'talentAdd':'talentSelect']:id}};
    click({shiftKey,target:{closest:query=>query===selector?button:null}});
    await tick();
  }
  return {box,activate,calls,saved,storage};
}

test('first click only selects and exposes current and next bonuses without reserving points',async()=>{
  const {box,activate,saved}=setup();
  await activate();
  assert.equal(box.selectedTalent,'sword-0-0');
  assert.equal(T.spent(box.talentDraft),0);
  assert.equal(T.available(box.game),5);
  assert.equal(saved.length,0);
  assert.equal(box.rendered.savedRank,0);
  assert.equal(box.rendered.bonus,'+0% Chance crítica');
  assert.equal(box.rendered.nextBonus,'+0,4% Chance crítica');
});

test('second click commits one point and every further point needs another pair of clicks',async()=>{
  const {box,activate,saved}=setup();
  await activate();await activate();
  assert.equal(T.buildFor(box.game).nodes['sword-0-0'],1);
  assert.equal(T.available(box.game),4);assert.equal(saved.length,1);
  await activate();
  assert.equal(T.buildFor(box.game).nodes['sword-0-0'],1);assert.equal(saved.length,1);
  await activate();
  assert.equal(T.buildFor(box.game).nodes['sword-0-0'],2);assert.equal(T.available(box.game),3);
});

test('changing the selected talent never spends a point or confirms the previous selection',async()=>{
  const {box,activate,saved}=setup();
  await activate('sword-0-0');await activate('sword-1-0');await activate('sword-0-0');
  assert.equal(saved.length,0);assert.equal(T.spent(box.talentDraft),0);
  await activate('sword-0-0');
  assert.deepEqual({...T.buildFor(box.game).nodes},{'sword-0-0':1});
});

test('locked talents and insufficient points remain inspectable without spending',async()=>{
  const normal=setup();await normal.activate('sword-0-1');await normal.activate('sword-0-1');
  assert.equal(normal.saved.length,0);assert.equal(T.available(normal.box.game),5);
  const empty=setup({budget:0});await empty.activate();await empty.activate();
  assert.equal(empty.box.selectedTalent,'sword-0-0');assert.equal(empty.saved.length,0);assert.equal(T.available(empty.box.game),0);
});

test('the contextual confirm button is the second activation after selecting a talent',async()=>{
  const {box,activate,saved}=setup();
  await activate();await activate('sword-0-0',{control:'add'});
  assert.equal(T.buildFor(box.game).nodes['sword-0-0'],1);assert.equal(saved.length,1);
  await activate('sword-0-0',{control:'add'});
  assert.equal(saved.length,1,'a repeated confirmation cannot silently buy another point');
});

test('a changed talent revision invalidates the previously armed confirmation',async()=>{
  const {box,activate,saved}=setup();
  await activate();box.game.talentSeq++;
  await activate();assert.equal(saved.length,0);assert.equal(T.available(box.game),5);
  await activate();assert.equal(saved.length,1);assert.equal(T.available(box.game),4);
});

test('an online commit in flight cannot queue a second spend',async()=>{
  const {box,activate,calls}=setup({online:true});
  let resolve;box.networkWait=new Promise(done=>resolve=done);
  await activate();assert.equal(calls.length,0);
  await activate();assert.equal(calls.length,1);assert.equal(box.talentCommitPending,true);
  await activate();await activate('sword-1-0');assert.equal(calls.length,1);
  resolve();await tick();assert.equal(T.available(box.game),4);assert.equal(box.talentCommitPending,false);
  await activate();assert.equal(calls.length,1);
  await activate();assert.equal(calls.length,2);assert.equal(T.available(box.game),3);
});

test('failed persistence leaves points unchanged and requires an explicit new pair to retry',async()=>{
  const {box,activate,saved}=setup();box.storageFails=true;
  await activate();await activate();
  assert.equal(saved.length,0);assert.equal(T.available(box.game),5);assert.equal(T.spent(T.buildFor(box.game)),0);
  box.storageFails=false;await activate();assert.equal(saved.length,0);
  await activate();assert.equal(saved.length,1);assert.equal(T.available(box.game),4);
});

test('pending online reconciliation blocks additional allocations without discarding the pending command',async()=>{
  const {box,activate,calls}=setup({online:true});
  await activate();box.ONLINE_GAME.pending={requestId:'reconcile-me'};
  await activate();assert.equal(calls.length,0);assert.equal(T.available(box.game),5);
  assert.equal(box.ONLINE_GAME.pending.requestId,'reconcile-me');
});
