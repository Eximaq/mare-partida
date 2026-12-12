'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
function extract(name){
 const match=new RegExp('^  (?:async )?function '+name+'\\(', 'm').exec(source);assert.ok(match,name);
 const next=source.slice(match.index+match[0].length).search(/\n  (?:async )?function /);
 return source.slice(match.index,match.index+match[0].length+next);
}
function rewardFixture(receipt,action='contract.claim'){
 const notices=[],old={state:{gold:'10000',experience:'100',version:1},contracts:{claimed:[]},originalInventory:{inventory:[]}};
 const next={...old,state:{gold:'8000',experience:'300',version:2},contracts:{claimed:['first-hunt']}};
 const box={ONLINE_GAME:{data:{character:{id:'captain'},online:old},async command(){box.ONLINE_GAME.data={character:{id:'captain'},online:next};return receipt;}},questDefs:[{id:'first-hunt'}],syncOnlineGame(){},renderPanel(){},rewardNotice:row=>notices.push(row),onlineUI:{error:error=>{throw error;}}};
 vm.runInNewContext(extract('onlineItemCommand')+';globalThis.send=onlineItemCommand;',box);
 return {box,notices,next,send:()=>box.send(action,action==='contract.claim'?{contractId:'first-hunt'}:{dungeonId:'alvida'})};
}
for(const action of ['contract.claim','dungeon.claim'])test(action+' announces gross issued Berry even when automatic attributes reduce the wallet',async()=>{
 const f=rewardFixture({berryReceipt:{minted:'3000',burned:'5000'}},action);
 assert.equal(await f.send(),true);assert.equal(f.notices.length,1);
 assert.equal(f.notices[0].gold,3000);assert.equal(f.notices[0].xp,200);
});
test('old receipts without monetary metadata never announce a wallet delta as issued Berry',async()=>{
 const f=rewardFixture({});f.next.state.gold='12000';
 assert.equal(await f.send(),true);assert.equal(f.notices[0].gold,0);assert.equal(f.notices[0].xp,200);
});
function saleFixture(factor){
 const plan={fingerprint:'two-items',rows:[{name:'Botas',quantity:2,unitPrice:50,total:100}],total:100};
 const box={ONLINE_GAME:{data:{online:{state:{version:1},berryEconomy:factor==null?undefined:{factor}}}},batchPlan:()=>plan,fmt:n=>Number(n).toLocaleString('pt-BR')};
 vm.runInNewContext(extract('batchSummary')+';globalThis.quote=batchSummary;',box);return box;
}
test('NPC batch confirmation labels the base price and applies the current factor only as an estimate',()=>{
 const f=saleFixture(.5),q=f.quote();
 assert.match(q.result,/estimad[oa].*50 Berry/i);assert.match(q.result,/base.*100 Berry/i);
 assert.match(q.costs[0].detail,/base/i);assert.match(q.notice,/confirma/i);
 assert.doesNotMatch(q.result,/100 Berry serão creditados/);
 f.ONLINE_GAME.data.online.berryEconomy.factor=.25;
 assert.notEqual(f.quote().fingerprint,q.fingerprint,'a changed emission factor produces a fresh quote');
});
test('NPC sale without a policy snapshot shows its base price without promising a credit',()=>{
 const q=saleFixture().quote();assert.match(q.result,/base.*100 Berry/i);assert.match(q.result,/servidor/i);assert.doesNotMatch(q.result,/serão creditados/);
});
