'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../coliseu-rules.js');

const self={id:'self',accountId:'self-account',points:1000,power:1000};
const player=(id,points,power=1000,extra={})=>({id,accountId:id+'-account',points,power,...extra});

test('the hall offers the five nearest real opponents without rerolling on refresh or input order',()=>{
 const candidates=[player('a',1000),player('b',990),player('c',1010),player('d',1020),player('e',950),player('f',1100),player('g',1200)];
 const ids=list=>list?.map(p=>p.id);
 assert.deepEqual(ids(R.opponentHall?.(self,candidates)),['a','b','c','d','e']);
 assert.deepEqual(ids(R.opponentHall?.(self,[...candidates].reverse())),['a','b','c','d','e']);
});

test('the hall preserves power and elo limits, account isolation, and the recent-opponent preference',()=>{
 const candidates=[self,player('same-account',1000,1000,{accountId:self.accountId}),player('too-strong',1000,1800),
  player('too-far',1801),player('recent',1000),player('fresh',1020),player('other-fresh',1040,1100),player('fallback',1650,1600)];
 assert.deepEqual(R.opponentHall?.(self,candidates,{recentIds:['recent']})?.map(p=>p.id),['fresh','other-fresh','recent','fallback']);
});

test('five compatible offers are filled even when only two opponents are in the preferred group',()=>{
 const candidates=[player('close-a',1000),player('close-b',1030),player('far-a',1500),player('far-b',1600),player('far-c',1700),player('far-d',1750)];
 assert.deepEqual(R.opponentHall(self,candidates).map(p=>p.id),['close-a','close-b','far-a','far-b','far-c']);
});

test('a sparse hall shows real offline opponents and never fabricates missing places',()=>{
 const offline=player('offline',980,1050,{online:false});
 assert.deepEqual(R.opponentHall?.(self,[offline])?.map(p=>p.id),['offline']);
 assert.deepEqual(R.opponentHall?.(self,[player('too-weak',1000,500)]),[]);
 assert.deepEqual(R.opponentHall?.({...self,power:0},[offline]),[]);
});
