'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const P=require('../prison-system.js'),UI=require('../voyage-ui.js');
const defs=[{name:'Sabre',slot:'weapon',rarity:'common'},...P.boxes];
function controller({online=false,save=()=>{}}={}){
 const game=P.migrate({characterId:'prison-batch-fixture',inventory:[],equipment:{}});
 game.impelDown.cleared=3;game.impelDown.claimed=[2];
 const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const start=source.indexOf('  function persistImpelVictory('),end=source.indexOf('\n  function activateNPC(',start);
 const box={MarePrison:P,game,itemDefs:defs,currentPanel:'prison',ONLINE_GAME:online?{available:true,controlled:true,busy:false,pending:null,data:{character:{id:'prison-batch-fixture'}}}:null,
  STORAGE_KEY:'fixture-save',suppressSave:false,saveWriter:{owner:true},localStorage:{setItem:save},renderPanel(){},updateUI(){},rewardNotice(){},toast(){}};
 vm.runInNewContext(source.slice(start,end)+';globalThis.claimAll=typeof claimAllImpelRewards==="function"?claimAllImpelRewards:undefined;globalThis.claimOne=claimImpelMilestone;',box);
 assert.equal(typeof box.claimAll,'function','Impel Down must expose the batch claim action');
 return box;
}

test('Impel bulk claim awards only completed unclaimed floors and repeated clicks cannot duplicate boxes',async()=>{
 const saved=[],box=controller({save:(_key,value)=>saved.push(JSON.parse(value))});
 await Promise.all([box.claimAll(),box.claimAll(),box.claimOne(3)]);
 assert.deepEqual([...box.game.impelDown.claimed].sort(),[1,2,3]);
 assert.equal(box.game.inventory.reduce((n,i)=>n+(i.qty??1),0),2);
 assert.equal(saved.length,2);
 const after=JSON.stringify(box.game);await box.claimAll();assert.equal(JSON.stringify(box.game),after);
 assert.equal(saved.length,2);
});

test('Impel bulk claim stops on storage failure, preserves remaining rewards, and releases the batch lock',async()=>{
 let writes=0,fail=true;const box=controller({save:()=>{writes++;if(fail&&writes===2)throw Error('storage full');}});
 await box.claimAll();
 assert.deepEqual([...box.game.impelDown.claimed].sort(),[1,2]);
 assert.equal(box.game.inventory.reduce((n,i)=>n+(i.qty??1),0),1);
 fail=false;await box.claimAll();
 assert.deepEqual([...box.game.impelDown.claimed].sort(),[1,2,3]);
 assert.equal(box.game.inventory.reduce((n,i)=>n+(i.qty??1),0),2);
});

test('Impel bulk claim leaves rewards pending when the inventory cannot accept them',async()=>{
 const box=controller();box.game.inventory=Array.from({length:250},(_,n)=>({id:'sword-'+n,def:0,level:1,rarity:'common'}));
 const before=JSON.stringify(box.game);await box.claimAll();
 assert.equal(JSON.stringify(box.game),before);
 const readonly=controller();readonly.saveWriter.owner=false;await readonly.claimAll();await readonly.claimOne(1);
 assert.deepEqual([...readonly.game.impelDown.claimed],[2]);
});

test('Impel online batch serializes commands and does not collect a floor completed after the click',async()=>{
 const box=controller({online:true}),sent=[];let active=0,max=0;
 box.onlineItemCommand=async(action,{floor})=>{
  assert.equal(action,'prison.claim');sent.push(floor);active++;max=Math.max(max,active);
  await Promise.resolve();box.game.impelDown.claimed.push(floor);box.game.impelDown.cleared=4;active--;return true;
 };
 await Promise.all([box.claimAll(),box.claimAll()]);
 assert.deepEqual(sent,[1,3]);assert.equal(max,1);
 assert.deepEqual([...box.game.impelDown.claimed].sort(),[1,2,3]);
});

test('Impel online batch stops on a failed command or a change of character/control',async()=>{
 for(const condition of ['error','character','control','pending']){
  const box=controller({online:true}),sent=[];
  box.onlineItemCommand=async(_action,{floor})=>{
   sent.push(floor);if(condition==='error')return false;
   box.game.impelDown.claimed.push(floor);
   if(condition==='character')box.ONLINE_GAME.data.character.id='another-character';
   if(condition==='control')box.ONLINE_GAME.controlled=false;
   if(condition==='pending')box.ONLINE_GAME.pending={requestId:'uncertain'};
   return true;
  };
  await box.claimAll();assert.deepEqual(sent,[1],condition);
 }
 const box=controller({online:true});box.ONLINE_GAME.busy=true;
 box.onlineItemCommand=()=>assert.fail('Busy client must not send reward commands');await box.claimAll();await box.claimOne(1);
});

test('Impel reward controls show pending locations and become unavailable while a batch is running',()=>{
 const game={level:1,impelDown:{cleared:3,claimed:[2]}};
 const html=UI.prison({system:P,game,floor:4,enemy:null});
 assert.match(html,/data-prison-claim-all/);
 assert.match(html,/data-prison-claim="1"/);assert.match(html,/data-prison-claim="3"/);
 assert.doesNotMatch(html,/data-prison-claim="(?:2|4)"/);
 assert.match(html,/reward-pending-dot/);
 const busy=UI.prison({system:P,game,floor:4,enemy:null,rewardsBusy:true});
 assert.match(busy,/<button[^>]*data-prison-claim-all[^>]*disabled/);
 assert.match(busy,/<button[^>]*data-prison-claim="1"[^>]*disabled/);
 const complete=UI.prison({system:P,game:{...game,impelDown:{cleared:3,claimed:[1,2,3]}},floor:4,enemy:null});
 assert.doesNotMatch(complete,/data-prison-claim-all|reward-pending-dot/);
});

test('Impel bulk claim collects separate daily boxes from the same floor locally',async()=>{
 const box=controller();Object.assign(box.game.impelDown,{cleared:40,day:'2026-12-10',dailyStart:30,dailyCleared:29,claimed:[],pendingClaims:[{floor:40,day:'2026-12-08'},{floor:40,day:'2026-12-09'}]});
 await box.claimAll();assert.deepEqual(P.pendingFloors(box.game),[]);
 assert.equal(box.game.inventory.reduce((n,i)=>n+(i.qty??1),0),2);
 await box.claimAll();assert.equal(box.game.inventory.reduce((n,i)=>n+(i.qty??1),0),2);
});

test('Impel online bulk claim follows each refreshed receipt of a repeated floor',async()=>{
 const box=controller({online:true}),sent=[];
 Object.assign(box.game.impelDown,{cleared:40,day:'2026-12-10',dailyStart:30,dailyCleared:29,claimed:[],pendingClaimsAuthoritative:true,pendingClaims:[{floor:40,day:'2026-12-08',quantity:2}]});
 box.onlineItemCommand=async(_action,{floor})=>{
  sent.push(floor);await Promise.resolve();box.game.impelDown.pendingClaims=sent.length===1?[{floor:40,day:'2026-12-09'}]:[];return true;
 };
 await Promise.all([box.claimAll(),box.claimAll()]);assert.deepEqual(sent,[40,40]);assert.deepEqual(P.pendingFloors(box.game),[]);
});

test('Impel UI counts boxes across days and shows a historic pending reward ahead of today claimed',()=>{
 const game={impelDown:{cleared:40,day:'2026-12-10',dailyStart:30,dailyCleared:40,claimed:[40],pendingClaimsAuthoritative:true,pendingClaims:[{floor:40,day:'2026-12-08',quantity:2}]}};
 const html=UI.prison({system:P,game,floor:40,enemy:null});
 assert.match(html,/Resgatar tudo \(2\)/);assert.match(html,/2× Caixa de Pérolas/);
 assert.match(html,/<article data-prison-milestone="40" data-status="pending" aria-current="true">/);
 assert.equal(html.match(/data-prison-milestone="\d+"[^>]*aria-current="true"/g)?.length,1);
});
