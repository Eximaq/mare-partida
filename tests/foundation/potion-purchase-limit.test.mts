import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {characterCommandSchema} from '../../packages/shared/src/schemas/character-command.js';

const require=createRequire(import.meta.url);
const {validIntent}=require('../../apps/account-client/game-session.js');
const {potions,potionRules}=require('../../item-catalog.js');
const source=readFileSync(new URL('../../game.js',import.meta.url),'utf8');
const start=source.indexOf('  async function purchasePotion(');
const end=source.indexOf('  function potionDescription(',start);
const envelope={requestId:'00000000-0000-4000-8000-000000000001',expectedVersion:0,control:{epoch:1,token:'a'.repeat(43)}};

test('both potion command boundaries allow 9999 health or mana units and reject quantities above that limit',()=>{
  for(const kind of ['health','mana']){
    for(const quantity of [1,100,9999]){
      const payload={kind,quantity};
      assert.equal(validIntent('potions.buy',payload),true,`${kind} client accepts ${quantity}`);
      assert.equal(characterCommandSchema.safeParse({...envelope,action:'potions.buy',payload}).success,true,`${kind} server accepts ${quantity}`);
    }
    for(const quantity of [0,-1,1.5,10000,NaN,Infinity,'9999']){
      const payload={kind,quantity};
      assert.equal(validIntent('potions.buy',payload),false,`${kind} client rejects ${quantity}`);
      assert.equal(characterCommandSchema.safeParse({...envelope,action:'potions.buy',payload}).success,false,`${kind} server rejects ${quantity}`);
    }
  }
});

function purchaseFixture(gold=400000){
  const writes:string[]=[];
  const box:any={game:{gold,potions:4,manaPotions:2},merchantPurchaseBusy:false,potions,potionRules,ONLINE_GAME:null,
    suppressSave:false,saveWriter:{owner:true},observeAchievements:(state:any)=>state,
    localStorage:{setItem:(_key:string,value:string)=>writes.push(value)},STORAGE_KEY:'isolated-test',
    toast(){},potionReceipt(){},updateUI(){},renderPanel(){},currentPanel:'shop'};
  runInNewContext(source.slice(start,end)+';globalThis.buy=purchasePotion;',box);
  return {box,writes};
}

test('a 9999-unit potion purchase debits 349965 Berry and persists the complete new stock',async()=>{
  for(const [kind,stock,expected,other] of [['health','potions',10003,'manaPotions'],['mana','manaPotions',10001,'potions']] as const){
    const {box,writes}=purchaseFixture(),untouched=box.game[other];
    assert.equal(await box.buy(kind,9999),true);
    assert.equal(box.game.gold,50035);
    assert.equal(box.game[stock],expected);
    assert.equal(box.game[other],untouched);
    assert.equal(writes.length,1);
    assert.deepEqual(JSON.parse(writes[0]!),{gold:50035,potions:kind==='health'?10003:4,manaPotions:kind==='mana'?10001:2});
  }
});

test('large purchases preserve Berry and stock when unaffordable, over the limit or unable to save',async()=>{
  const insufficient=purchaseFixture(349964),before=structuredClone(insufficient.box.game);
  assert.equal(await insufficient.box.buy('health',9999),false);
  assert.deepEqual(insufficient.box.game,before);
  assert.equal(insufficient.writes.length,0);
  const {box,writes}=purchaseFixture(),original=structuredClone(box.game);
  assert.equal(await box.buy('mana',10000),false);
  assert.deepEqual(box.game,original);
  assert.equal(writes.length,0);
  box.localStorage.setItem=()=>{throw new Error('quota');};
  assert.equal(await box.buy('mana',9999),false);
  assert.deepEqual(box.game,original);
  box.game.manaPotions=999990002;
  assert.equal(await box.buy('mana',9999),false);
  assert.equal(box.game.manaPotions,999990002);
  assert.equal(box.game.gold,400000);
});

test('online purchases send the selected 9999 units once and wait for the authoritative stock',async()=>{
  const {box,writes}=purchaseFixture(),before=structuredClone(box.game),calls:any[]=[];
  box.ONLINE_GAME={controlled:true,busy:false,pending:null};
  let resolve:((value:boolean)=>void)|undefined;
  box.onlineItemCommand=(action:string,payload:any)=>{calls.push({action,payload});return new Promise<boolean>(done=>{resolve=done;});};
  const pending=box.buy('mana',9999);
  assert.equal(await box.buy('mana',9999),false,'the in-flight purchase cannot be submitted again');
  assert.equal(calls.length,1);
  assert.equal(calls[0].action,'potions.buy');
  assert.equal(calls[0].payload.kind,'mana');
  assert.equal(calls[0].payload.quantity,9999);
  assert.deepEqual(box.game,before);
  assert.equal(writes.length,0);
  resolve!(true);
  assert.equal(await pending,true);
  assert.equal(box.merchantPurchaseBusy,false);
});
