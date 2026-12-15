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
function setup({budget=5,online=false,build=T.empty()}={}){
  const game=T.migrate({characterId:'preview-owner',classId:'sword',gold:10000000,level:30,talentVersion:3,talentLegacyBudget:budget,talentBuilds:{sword:build},hp:100,energy:50});
  const storage=new Map(),calls=[],saved=[];
  const element={focus(){},scrollIntoView(){}};
  const box={
    game,ONLINE_GAME:online?{available:true,controlled:true,busy:false,pending:null}:null,
    MareTalents:T,MareTalentUI:UI,talentMode:'pve',MareTridente:{mount(body,options){body.innerHTML=require('../tridente-ui.js').render(options);}},selectedTalent:null,talentSelection:null,talentCommitPending:false,
    talentDraft:null,talentDraftSeq:game.talentSeq,talentDraftKey:null,talentMessage:'',
    currentPanel:'character',characterTab:'talents',STORAGE_KEY:'talent-test',session:{talents:null},
    observeAchievements:value=>value,getDerived:()=>({maxHP:100,maxEnergy:100}),updateUI(){},suppressSave:false,saveWriter:{owner:true},
    matchMedia:()=>({matches:false}),$:()=>({querySelector:()=>element}),
    localStorage:{setItem(key,value){if(box.storageFails)throw Error('Storage unavailable');storage.set(key,value);saved.push(JSON.parse(value));}},
    escapeHTML:value=>String(value).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c])),
    renderPanel(){renderTalentSection(body);box.rendered=UI.detailsFor(box.game,box.talentDraft,box.selectedTalent);box.html=body.innerHTML;},
    async onlineItemCommand(action,payload){
      calls.push({action,payload});
      if(box.networkWait)await box.networkWait;
      if(box.networkFails)return false;
      const result=T.commit(box.game,{classId:box.game.classId,expectedSeq:box.game.talentSeq,mode:payload.mode,build:payload.build});
      assert.equal(result.ok,true);box.game=result.state;return true;
    },
  };
  const context=vm.createContext(box);
  vm.runInContext(['talentPreviewIdentity','ensureTalentDraft','talentEditingBlocked','renderTalentPanel','storeTalentChange','confirmTalents','activateTalent','removeTalentPreviewPoint','discardTalentPreview','confirmTalentPreview'].map(extract).join('\n'),context);
  const begin=source.indexOf("    if(characterTab==='talents'){");
  const finish=source.indexOf("    if(characterTab==='swords'){",begin);
  const renderTalentSection=vm.runInContext('(function(body){'+source.slice(begin,finish)+'})',context);
  box.MareTalentUI={...UI,mount(){}};const body={innerHTML:''};box.renderPanel();
  const click=vm.runInContext('(function(e){let b;'+handlers+'})',context);
  async function activate(id='sword-0-0',{shiftKey=false,control='select'}={}){
    const selector='[data-talent-'+control+']',key='talent'+control[0].toUpperCase()+control.slice(1),button={disabled:false,dataset:{[key]:id}};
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

test('second clicks build a temporary distribution and only Confirmar prévia persists the full build',async()=>{
  const {box,activate,saved}=setup();
  await activate();await activate();
  assert.equal(T.spent(T.buildFor(box.game)),0);
  assert.equal(box.talentDraft.nodes['sword-0-0'],1);
  assert.equal(T.available(box.game),5);assert.equal(saved.length,0);
  await activate();
  assert.equal(box.talentDraft.nodes['sword-0-0'],1);assert.equal(saved.length,0);
  await activate();
  assert.equal(box.talentDraft.nodes['sword-0-0'],2);assert.equal(T.spent(T.buildFor(box.game)),0);
  assert.match(box.html,/data-talent-points>3 PT/);assert.match(box.html,/data-talent-pending>2 PT na prévia/);
  assert.equal(box.rendered.savedRank,0);assert.equal(box.rendered.rank,2);assert.equal(box.rendered.bonus,'+0,8% Chance crítica');
  await activate(null,{control:'confirm'});
  assert.equal(T.buildFor(box.game).nodes['sword-0-0'],2);assert.equal(T.available(box.game),3);assert.equal(saved.length,1);
});

test('changing the selected talent never spends a point or confirms the previous selection',async()=>{
  const {box,activate,saved}=setup();
  await activate('sword-0-0');await activate('sword-1-0');await activate('sword-0-0');
  assert.equal(saved.length,0);assert.equal(T.spent(box.talentDraft),0);
  await activate('sword-0-0');
  assert.deepEqual({...box.talentDraft.nodes},{'sword-0-0':1});assert.equal(T.spent(T.buildFor(box.game)),0);
  await activate('sword-1-0');box.renderPanel();
  assert.equal(box.talentDraft.nodes['sword-0-0'],1,'selecting another node and re-rendering preserve the preview');
});

test('locked talents and insufficient points remain inspectable without spending',async()=>{
  const normal=setup();await normal.activate('sword-0-1');await normal.activate('sword-0-1');
  assert.equal(normal.saved.length,0);assert.equal(T.available(normal.box.game),5);
  const empty=setup({budget:0});await empty.activate();await empty.activate();
  assert.equal(empty.box.selectedTalent,'sword-0-0');assert.equal(empty.saved.length,0);assert.equal(T.available(empty.box.game),0);
});

test('the contextual button adds to the preview after selecting a talent and cannot spend by itself',async()=>{
  const {box,activate,saved}=setup();
  await activate();await activate('sword-0-0',{control:'add'});
  assert.equal(box.talentDraft.nodes['sword-0-0'],1);assert.equal(T.spent(T.buildFor(box.game)),0);assert.equal(saved.length,0);
  await activate('sword-0-0',{control:'add'});
  assert.equal(box.talentDraft.nodes['sword-0-0'],2,'the explicit + button stages another point without paying');assert.equal(saved.length,0);
});

test('a changed talent revision invalidates the previously armed confirmation',async()=>{
  const {box,activate,saved}=setup();
  await activate();box.game.talentSeq++;
  await activate();assert.equal(saved.length,0);assert.equal(T.available(box.game),5);
  await activate();assert.equal(saved.length,0);assert.equal(box.talentDraft.nodes['sword-0-0'],1);
});

test('an online commit in flight cannot queue a second spend',async()=>{
  const {box,activate,calls}=setup({online:true});
  let resolve;box.networkWait=new Promise(done=>resolve=done);
  await activate();assert.equal(calls.length,0);
  await activate();assert.equal(calls.length,0);
  await activate(null,{control:'confirm'});assert.equal(calls.length,1);assert.equal(box.talentCommitPending,true);
  await activate();await activate('sword-1-0');await activate(null,{control:'confirm'});await activate('sword-0-0',{control:'remove'});assert.equal(calls.length,1);
  resolve();await tick();assert.equal(T.available(box.game),4);assert.equal(box.talentCommitPending,false);
  await activate();assert.equal(calls.length,1);
  await activate();assert.equal(calls.length,1);assert.equal(T.available(box.game),4);
  await activate(null,{control:'confirm'});assert.equal(calls.length,2);assert.equal(T.available(box.game),3);
});

test('failed persistence preserves the full preview for an explicit confirmation retry',async()=>{
  const {box,activate,saved}=setup();box.storageFails=true;
  await activate();await activate();await activate(null,{control:'confirm'});
  assert.equal(saved.length,0);assert.equal(T.available(box.game),5);assert.equal(T.spent(T.buildFor(box.game)),0);
  assert.equal(box.talentDraft.nodes['sword-0-0'],1);
  box.storageFails=false;await activate(null,{control:'confirm'});assert.equal(saved.length,1);assert.equal(T.available(box.game),4);
});

test('pending online reconciliation blocks additional allocations without discarding the pending command',async()=>{
  const {box,activate,calls}=setup({online:true});
  await activate();box.ONLINE_GAME.pending={requestId:'reconcile-me'};
  await activate();assert.equal(calls.length,0);assert.equal(T.available(box.game),5);
  assert.equal(box.ONLINE_GAME.pending.requestId,'reconcile-me');
});

test('removing and discarding a preview never touch already applied ranks',async()=>{
  const {box,activate,saved}=setup({build:{nodes:{'sword-0-0':2},keystone:null,ultimate:null}});
  await activate();await activate();assert.equal(box.talentDraft.nodes['sword-0-0'],3);
  await activate('sword-0-0',{control:'remove'});assert.equal(box.talentDraft.nodes['sword-0-0'],2);
  await activate('sword-0-0',{control:'remove'});assert.equal(box.talentDraft.nodes['sword-0-0'],2);
  await activate('sword-1-0');await activate('sword-1-0');
  await activate(null,{control:'discard'});assert.deepEqual({...box.talentDraft.nodes},{'sword-0-0':2});
  await activate(null,{control:'confirm'});assert.equal(saved.length,0);assert.equal(T.available(box.game),3);
});

test('removing a prerequisite requires removing its staged dependents first',async()=>{
  const {box,activate}=setup({budget:12,build:{nodes:{'sword-0-0':4},keystone:null,ultimate:null}});
  await activate();await activate();await activate('sword-0-1');await activate('sword-0-1');
  await activate('sword-0-0',{control:'remove'});assert.equal(box.talentDraft.nodes['sword-0-0'],5);assert.match(box.talentMessage,/depend/i);
  await activate('sword-0-1',{control:'remove'});await activate('sword-0-0',{control:'remove'});
  assert.deepEqual({...box.talentDraft.nodes},{'sword-0-0':4});assert.equal(T.spent(T.buildFor(box.game)),4);
});

test('stale owner, class, revision, budget or confirmed ranks invalidate a pending preview before submission',async()=>{
  const changes=[g=>g.characterId='other-owner',g=>g.classId='brawler',g=>g.talentSeq++,g=>g.talentLegacyBudget++,g=>g.talentBuilds.sword.nodes['sword-1-0']=1];
  for(const change of changes){
    const {box,activate,calls}=setup({online:true});await activate();await activate();change(box.game);
    await activate(null,{control:'confirm'});assert.equal(calls.length,0);assert.equal(T.spent(box.talentDraft),T.spent(T.buildFor(box.game)));
    assert.match(box.talentMessage,/mud|atualiz/i);
  }
});

test('unrelated combat refreshes preserve the preview without applying its bonuses',async()=>{
  const {box,activate,calls,saved}=setup({online:true});await activate();await activate();
  box.game=structuredClone({...box.game,hp:61,gold:80});box.renderPanel();
  assert.equal(box.talentDraft.nodes['sword-0-0'],1);assert.deepEqual(T.bonuses(box.game),{});assert.equal(calls.length,0);assert.equal(saved.length,0);
});

test('a declined online batch retains the preview and cannot bypass pending reconciliation',async()=>{
  const {box,activate,calls}=setup({online:true});await activate();await activate();box.networkFails=true;
  await activate(null,{control:'confirm'});assert.equal(calls.length,1);assert.equal(box.talentDraft.nodes['sword-0-0'],1);assert.equal(T.available(box.game),5);
  box.ONLINE_GAME.pending={requestId:'accepted-response-lost'};
  await activate(null,{control:'confirm'});assert.equal(calls.length,1);assert.equal(box.ONLINE_GAME.pending.requestId,'accepted-response-lost');
});

test('staged exclusives can be exchanged and final talents reserve and return their three-point cost',async()=>{
  const mid=setup({budget:12,build:{nodes:{'sword-0-0':5,'sword-2-0':5},keystone:null,ultimate:null}});
  await mid.activate('wear');await mid.activate('wear');assert.equal(T.spent(mid.box.talentDraft),11);
  await mid.activate('wear',{control:'remove'});await mid.activate('parry');await mid.activate('parry');
  assert.equal(mid.box.talentDraft.keystone,'parry');assert.equal(T.buildFor(mid.box.game).keystone,null);
  const build={nodes:Object.fromEntries(T.getTree('sword').branches[0].nodes.filter(n=>!n.side).map(n=>[n.id,10])),keystone:'wear',ultimate:null};
  const final=setup({budget:54,build});await final.activate('asura');await final.activate('asura');
  assert.equal(T.spent(final.box.talentDraft),54);assert.match(final.box.html,/data-talent-points>0 PT/);
  assert.equal(final.box.rendered.bonus,'Passiva na prévia');
  await final.activate('wear',{control:'remove'});assert.equal(final.box.talentDraft.keystone,'wear','applied exclusive cannot be removed');
  await final.activate('asura',{control:'remove'});assert.equal(T.spent(final.box.talentDraft),51);assert.equal(final.box.talentDraft.ultimate,null);
  assert.equal(final.saved.length,0);assert.equal(T.spent(T.buildFor(final.box.game)),51);
});

test('max ranks, two-branch limit and the temporary point budget apply before confirmation',async()=>{
  const full=setup({budget:12,build:{nodes:{'sword-0-0':10},keystone:null,ultimate:null}});
  await full.activate();await full.activate();assert.equal(full.box.talentDraft.nodes['sword-0-0'],10);assert.equal(full.saved.length,0);
  const {box,activate,saved}=setup({budget:2});await activate();await activate();await activate('sword-1-0');await activate('sword-1-0');
  await activate('sword-2-0');await activate('sword-2-0');await activate();await activate();
  assert.deepEqual({...box.talentDraft.nodes},{'sword-0-0':1,'sword-1-0':1});assert.equal(saved.length,0);assert.equal(T.available(box.game),2);
});

test('a late response for another character cannot announce or apply the previous preview there',async()=>{
  const {box,activate}=setup({online:true});let resolve;
  box.onlineItemCommand=()=>new Promise(done=>resolve=done);
  await activate();await activate();await activate(null,{control:'confirm'});
  box.game=T.migrate({...box.game,characterId:'new-owner'});box.renderPanel();
  resolve(true);await tick();
  assert.equal(T.spent(T.buildFor(box.game)),0);assert.equal(T.spent(box.talentDraft),0);assert.doesNotMatch(box.talentMessage,/Prévia confirmada/);
});
