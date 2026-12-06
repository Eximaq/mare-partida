const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const R=fs.existsSync(require('node:path').join(__dirname,'../coliseu-rules.js'))?require('../coliseu-rules.js'):{};

test('a promotion crosses Bronze I into Prata IV and demotion crosses back',()=>{
 assert.equal(R.elo?.(499)?.label,'Bronze I');
 assert.equal(R.elo?.(500)?.label,'Prata IV');
 assert.equal(R.elo?.(900)?.label,'Ouro IV');
 assert.equal(R.elo?.(1160)?.label,'Ouro II');
 assert.equal(R.elo?.(1160)?.pointsWithinDivision,60);
 assert.equal(R.elo?.(1160)?.pointsToNext,40);
 assert.equal(R.elo?.(2800)?.label,'Lenda dos Mares I');
 assert.equal(R.elo?.(9007199254740991)?.progress,1);
 assert.equal(R.elo?.(-10)?.label,'Bronze V');
});

test('the reduced win reward needs four divisions of difference, and losses never make negative points',()=>{
 assert.equal(R.score?.('win',1160,1100),10);
 assert.equal(R.score?.('win',1160,899),10);
 assert.equal(R.score?.('win',1300,900),5);
 assert.equal(R.score?.('win',900,899),10);
 assert.equal(R.score?.('win',899,900),10);
 assert.equal(R.score?.('loss',1160,899),-10);
 assert.equal(R.applyScore?.(5,'loss',899)?.after,0);
 assert.equal(R.applyScore?.(5,'loss',899)?.delta,-5);
 assert.equal(R.score?.('draw',1160,899),0);
});

test('matchmaking has bounded elo and power widening instead of pairing a sparse pool arbitrarily',()=>{
 const self={id:'a',accountId:'a',points:1000,power:1000};
 const candidate=(id,points,power)=>({id,accountId:id,points,power});
 assert.equal(R.chooseOpponent?.(self,[candidate('far',1801,1000)],{random:()=>0}),null);
 assert.equal(R.chooseOpponent?.(self,[candidate('strong',1000,1751)],{random:()=>0}),null);
 assert.equal(R.chooseOpponent?.(self,[candidate('wide',1000,1500),candidate('close',1100,1100)],{random:()=>0})?.id,'close');
 assert.equal(R.chooseOpponent?.(self,[candidate('wide',1000,1500)],{random:()=>0})?.id,'wide');
});

test('daily allowance resets at midnight UTC minus three, independent of client timezone',()=>{
 assert.equal(R.day?.(Date.parse('2026-12-07T02:59:59Z'))?.key,'2026-12-06');
 assert.equal(R.day?.(Date.parse('2026-12-07T03:00:00Z'))?.key,'2026-12-07');
 assert.equal(R.day?.(Date.parse('2026-12-07T02:59:59Z'))?.resetsAt,'2026-12-07T03:00:00.000Z');
});

test('matchmaker uses nearest elo, rejects own account and excessive power gaps, and accepts offline opponents',()=>{
 const self={id:'self',accountId:'same',points:1000,power:1000};
 const candidate=(id,points,power,extra={})=>({id,accountId:id,points,power,...extra});
 const rows=[candidate('alt',1000,1000,{accountId:'same'}),candidate('whale',1000,100000),
  candidate('far',2000,1000),candidate('offline',1050,1050,{online:false}),candidate('online',1200,1010,{online:true})];
 assert.equal(R.chooseOpponent?.(self,rows,{random:()=>0})?.id,'offline');
 assert.equal(R.chooseOpponent?.(self,[rows[0],rows[1]],{random:()=>0}),null);
});

test('repeat avoidance chooses another compatible opponent but does not strand a two-player pool',()=>{
 const self={id:'a',accountId:'a',points:1000,power:1000};
 const rows=[{id:'b',accountId:'b',points:1000,power:1000},{id:'c',accountId:'c',points:1010,power:1000}];
 assert.equal(R.chooseOpponent?.(self,rows,{recentIds:['b'],random:()=>0})?.id,'c');
 assert.equal(R.chooseOpponent?.(self,[rows[0]],{recentIds:['b'],random:()=>0})?.id,'b');
});

test('season boundaries use configured anchor, and reward is for final elo only',()=>{
 const anchor=Date.parse('2026-12-06T03:00:00Z');
 assert.equal(R.season?.(Date.parse('2027-01-31T02:59:59Z'),anchor)?.number,1);
 assert.equal(R.season?.(Date.parse('2027-01-31T03:00:00Z'),anchor)?.number,2);
 assert.equal(R.reward?.(2100)?.skinStatus,'pending');
 assert.equal(R.reward?.(2100)?.skinId,null);
 assert.equal(R.reward?.(2100)?.berry,500000);
 assert.equal(R.reward?.(900)?.skinId,null);
});
