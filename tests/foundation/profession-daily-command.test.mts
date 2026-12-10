import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {characterCommandSchema} from '@mare/shared';

const require=createRequire(import.meta.url);
const {validIntent}=require('../../apps/account-client/game-session.js');
const envelope={requestId:randomUUID(),expectedVersion:3,control:{epoch:1,token:'x'.repeat(43)}};
const accepts=(action:string,payload:unknown)=>characterCommandSchema.safeParse({...envelope,action,payload}).success;
const attemptId=randomUUID();
const actions=[
 {type:'place',slot:0,item:'bandage'},{type:'seal'},
 {type:'order',unit:2,order:'protect'},{type:'execute'},
 {type:'ingredient',item:'rice'},{type:'remove',item:'rice'},{type:'cook',heat:65},{type:'serve'},
 {type:'fit',slot:1,piece:'keel',rotation:3},
 {type:'sail',cell:34},{type:'undo'},{type:'confirm'},
];

test('profession daily commands carry only an attempt and bounded replay actions',()=>{
 for(const [action,payload] of [
  ['profession.daily.start',{}],
  ...actions.map(action=>['profession.daily.finish',{attemptId,actions:[action]}] as const),
 ] as const){
  assert.equal(accepts(action,payload),true,JSON.stringify(payload));
  assert.equal(validIntent(action,payload),true,JSON.stringify(payload));
 }
});

test('client and server reject invented rewards, owner selection and malformed actions',()=>{
 const forbidden=[
  {attemptId,completed:true},{attemptId,actions,experience:50},{attemptId,actions,xp:50},
  {attemptId,actions,profession:'doctor'},{attemptId,actions,characterId:randomUUID()},
  {attemptId:123,actions},{attemptId,actions:[]},
  {attemptId,actions:Array.from({length:257},()=>({type:'seal'}))},
  ...[
   {type:'complete'},{type:'seal',completed:true},{type:'cook',heat:101},{type:'cook',heat:NaN},
   {type:'order',unit:3,order:'protect'},{type:'order',unit:0,order:'win'},
   {type:'sail',cell:35},{type:'sail',cell:1.5},{type:'fit',slot:0,piece:'keel',rotation:4},
   {type:'place',slot:0,item:'x'.repeat(100)},null,[],true,
  ].map(action=>({attemptId,actions:[action]})),
 ];
 for(const payload of forbidden){
  assert.equal(accepts('profession.daily.finish',payload),false,JSON.stringify(payload));
  assert.equal(validIntent('profession.daily.finish',payload),false,JSON.stringify(payload));
 }
 for(const payload of [{profession:'doctor'},{seed:0},{completed:true}]){
  assert.equal(accepts('profession.daily.start',payload),false);
  assert.equal(validIntent('profession.daily.start',payload),false);
 }
});


test('a persisted decision carries its sequence and finishing can settle the stored state',()=>{
 const payload={attemptId,sequence:0,action:{type:'place',slot:0,item:'bandage'}};
 assert.equal(accepts('profession.daily.step',payload),true);
 assert.equal(validIntent('profession.daily.step',payload),true);
 assert.equal(accepts('profession.daily.finish',{attemptId}),true);
 assert.equal(validIntent('profession.daily.finish',{attemptId}),true);
 for(const bad of [
  {...payload,sequence:-1},{...payload,sequence:256},{...payload,sequence:1.5},
  {...payload,xp:50},{...payload,characterId:randomUUID()},
  {...payload,actions:[]},{...payload,action:{type:'seal',score:100}},
 ]){
  assert.equal(accepts('profession.daily.step',bad),false,JSON.stringify(bad));
  assert.equal(validIntent('profession.daily.step',bad),false,JSON.stringify(bad));
 }
});
