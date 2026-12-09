import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as domain from '../../apps/game-server/src/characters/coliseu.js';
const self={id:'me',accountId:'me',points:1000,power:1000};
const choose=()=> (domain as any).chooseColiseuOpponent;
test('matchmaking continues past sixty-four incompatible real-player snapshots',async()=>{
 assert.equal(typeof choose(),'function');
 const calls:number[]=[];
 const result=await choose()(self,async(offset:number,limit:number)=>{
  calls.push(offset);assert.equal(limit,64);
  if(offset===0)return {hasMore:true,candidates:Array.from({length:64},(_,i)=>({id:'strong-'+i,accountId:'account-'+i,points:1000,power:9000}))};
  return {hasMore:false,candidates:[{id:'compatible',accountId:'other',points:1020,power:1100}]};
 },{random:()=>0});
 assert.equal(result.id,'compatible');assert.deepEqual(calls,[0,64]);
});
test('candidate scanning stops after a bounded 256 entries and never invents an opponent',async()=>{
 assert.equal(typeof choose(),'function');
 const calls:number[]=[];
 const result=await choose()(self,async(offset:number)=>{
  calls.push(offset);return {hasMore:true,candidates:Array.from({length:64},(_,i)=>({id:'strong-'+offset+i,accountId:'other',points:1000,power:9000}))};
 },{random:()=>0});
 assert.equal(result,null);assert.deepEqual(calls,[0,64,128,192]);
});
test('the hall continues scanning until five preferred real rivals are offered',async()=>{
 const hall=(domain as any).chooseColiseuHall;assert.equal(typeof hall,'function');
 const calls:number[]=[];
 const result=await hall(self,async(offset:number)=>{
  calls.push(offset);return {hasMore:true,candidates:Array.from({length:offset===0?2:4},(_,i)=>({id:'rival-'+(offset+i),accountId:'account-'+(offset+i),points:1000,power:1000}))};
 });
 assert.equal(result.length,5);assert.deepEqual(calls,[0,64]);
});
