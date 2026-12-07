'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
global.MareAchievements=require('../achievement-system.js');
const A=global.MareAchievements,U=require('../achievement-ui.js'),source=fs.readFileSync(require.resolve('../game.js'),'utf8');
function extract(name){const start=source.search(new RegExp('  (?:async )?function '+name+'\\('));assert(start>=0);const rest=source.slice(start),end=rest.slice(2).search(/\n  (?:async )?function /);return rest.slice(0,end+2);}
function setup({online=true,failAt=0,failSave=false}={}){
 const sent=[],saved=[];let active=0,maxActive=0;
 const game=A.observe({level:10,gold:77,stats:{kills:100,goldEarned:0},hp:100,energy:100,talentSeq:0});
 if(online)game.onlineAchievements={entries:A.list(game),claimed:[]};
 const box={game,ONLINE_GAME:online?{available:true,controlled:true,busy:false,pending:null,data:{character:{id:'captain'}}}:null,achievementClaimPending:false,currentPanel:'character',characterTab:'achievements',talentDraft:{},talentDraftSeq:0,talentMessage:'',MareAchievements:A,MareAchievementUI:U,session:{},suppressSave:false,saveWriter:{owner:true},
  renderPanel(){},updateNotifications(){},updateUI(){},$(){return {querySelector(){return {focus(){}};}};},
  observeAchievements:g=>A.observe(g),getDerived:()=>({power:0,maxHP:100,maxEnergy:100}),
  localStorage:{setItem(key,value){if(failSave)throw Error('storage full');saved.push(JSON.parse(value));}},STORAGE_KEY:'fixture',
  async onlineItemCommand(action,payload){
   sent.push([action,payload.achievementId]);active++;maxActive=Math.max(maxActive,active);await new Promise(resolve=>setTimeout(resolve,1));active--;
   if(sent.length===failAt)return false;
   const r=A.claim(box.game,payload.achievementId);if(!r.ok)return false;
   box.game={...r.state,onlineAchievements:{entries:A.list(r.state),claimed:r.state.achievements.claimed}};return true;
  }
 };
 vm.createContext(box);vm.runInContext(['claimOnlineAchievement','claimAllAchievements','storeTalentChange'].map(extract).join('\n'),box);
 return {box,sent,saved,maxActive:()=>maxActive};
}
test('batch awaits each confirmed achievement and ignores repeated clicks until it finishes',async()=>{
 const {box,sent,maxActive}=setup();await Promise.all([box.claimAllAchievements(),box.claimAllAchievements()]);
 assert.deepEqual(sent,[['achievement.claim','kills-0'],['achievement.claim','level-0'],['achievement.claim','level-1']]);assert.equal(maxActive(),1);
 assert.equal(A.bonus(box.game),3);assert.equal(box.achievementClaimPending,false);
 await box.claimAllAchievements();assert.equal(sent.length,3);
});
test('partial online failure leaves later rewards pending and a new click resumes only unclaimed rewards',async()=>{
 const {box,sent}=setup({failAt:2});await box.claimAllAchievements();
 assert.equal(sent.length,2);assert.equal(A.bonus(box.game),1);assert.equal(U.summary(box.game).ready,2);assert.match(box.talentMessage,/interrompido/);
 await box.claimAllAchievements();assert.deepEqual(sent.slice(2),[['achievement.claim','level-0'],['achievement.claim','level-1']]);assert.equal(A.bonus(box.game),3);
});
test('offline batch saves once; a storage failure grants no points and can be retried',async()=>{
 const failed=setup({online:false,failSave:true});await failed.box.claimAllAchievements();
 assert.equal(A.bonus(failed.box.game),0);assert.equal(failed.saved.length,0);assert.match(failed.box.talentMessage,/salvar/);
 const ok=setup({online:false});await ok.box.claimAllAchievements();assert.equal(ok.saved.length,1);assert.equal(A.bonus(ok.box.game),3);assert.equal(ok.box.game.gold,77);
});
test('read-only or unresolved sessions never submit a reward claim',async()=>{
 for(const patch of [{controlled:false},{available:false},{busy:true},{pending:{requestId:'pending'}}]){
  const {box,sent}=setup();Object.assign(box.ONLINE_GAME,patch);await box.claimAllAchievements();assert.equal(sent.length,0);
 }
});
