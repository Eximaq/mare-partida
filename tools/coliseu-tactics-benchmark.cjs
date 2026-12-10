'use strict';
// Reproducible before/after sample using the real equipment and combat engines.
const fs=require('node:fs');
const C=require('../coliseu-combat.cjs'),F=require('./class-balance/fixtures.cjs');
const classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];
const levels=process.env.COLISEU_LEVELS?.split(',').map(Number)||[40,80];
const seeds=process.env.COLISEU_SEEDS?.split(',').map(Number)||[914700,104729],rows=[];
const rng=seed=>{let n=seed;return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
for(const level of levels)for(const classA of classes)for(const classB of classes)for(const seed of seeds){
 const inputs={a:F.fighter(classA,'a',{level}),b:F.fighter(classB,'b',{level})};
 const replay=C.simulate('a','b',inputs,{startedAt:100000,rng:rng(seed)});
 const live=replay.frames.filter(f=>f.actors.every(a=>a.hp>0));
 let contact=0,travel=[0,0],previous=null;
 for(const frame of replay.frames){
  if(!contact&&frame.events.some(e=>e.type==='damage'))contact=frame.atMs;
  if(previous&&contact)for(let i=0;i<2;i++)travel[i]+=Math.hypot(frame.actors[i].hero.x-previous.actors[i].hero.x,frame.actors[i].hero.y-previous.actors[i].hero.y);
  previous=frame;
 }
 rows.push({level,classA,classB,seed,winner:replay.winnerId,durationMs:replay.durationMs,
  timeout:replay.durationMs===90000&&replay.frames.at(-1).actors.every(a=>a.hp>0),
  minimumGap:Math.min(...live.map(f=>Math.hypot(f.actors[0].hero.x-f.actors[1].hero.x,f.actors[0].hero.y-f.actors[1].hero.y))),
  postContactTravel:travel,endingHP:replay.frames.at(-1).actors.map(a=>a.hp/a.maxHP)});
}
const summary={matches:rows.length,timeouts:rows.filter(r=>r.timeout).length,minimumGap:Math.min(...rows.map(r=>r.minimumGap)),
 medianDurationMs:rows.map(r=>r.durationMs).sort((a,b)=>a-b)[Math.floor(rows.length/2)],levels:{}};
for(const level of levels)summary.levels[level]=Object.fromEntries(classes.map(classId=>{
 const matches=rows.filter(r=>r.level===level&&r.classA!==r.classB&&(r.classA===classId||r.classB===classId));
 const wins=matches.filter(r=>r.winner===(r.classA===classId?'a':'b')).length;
 return [classId,{matches:matches.length,wins,rate:Math.round(wins/matches.length*10000)/100}];
}));
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify({summary,rows},null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
