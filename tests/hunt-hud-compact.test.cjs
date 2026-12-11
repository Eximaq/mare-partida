'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const game=fs.readFileSync(require.resolve('../game.js'),'utf8');
const part=(a,b)=>{let i=game.indexOf(a),j=game.indexOf(b,i+1);assert(i>=0&&j>i,a);return game.slice(i,j);};
const visible=part('    const hasTarget=',"    if(scene==='hunt'||isOnlinePvpCombat()){");
const hunt=part('  function isArchipelagoHunt()', '  function walkTo(');
for(const [name,scene,area,mode,alive,show] of [
 ['porto','lobby',null,null,true,false],['Dawn','hunt','beach',null,true,false],['Party','hunt','beach','partyInstanceId',true,false],
 ['chefe semanal','hunt','beach','weeklyBossInstanceId',true,true],['duelo','hunt','beach','duelInstanceId',true,true],
 ['sem alvo','hunt','beach','weeklyBossInstanceId',false,false]]){
 test('HUD de alvo · '+name,()=>{
  let hidden;
  const target={alive},state={scene,game:{area},ONLINE_GAME:{data:{online:{battle:mode?{[mode]:'id'}:{}}}},world:{target},
    MareHunt:{get:a=>a==='beach'},impelRun:null,dungeonRun:null,isOnlinePvpCombat:()=>mode==='duelInstanceId',
    $:()=>({classList:{toggle:(key,value)=>{assert.equal(key,'hidden');hidden=value;}}})};
  vm.runInNewContext(hunt+visible,state);assert.equal(!hidden,show);assert.deepEqual(target,{alive});
 });
}
