import assert from 'node:assert/strict';
import {test} from 'node:test';
import {crewSummary,type CrewRow} from '../../apps/game-server/src/characters/crew-store.js';
import * as Rules from '../../apps/game-server/src/characters/crew-elo-rules.js';

const base:CrewRow={id:'crew',name:'Tripulação',tag:'TRP',flag:'1'.repeat(1024),captain_id:'captain',
  policy:'open',min_level:1,xp:'4000',treasury:'300',dissolved_at:null,
  facilities:{hull:1,infirmary:1,galley:1,command:1,workshop:1,navigation:1,warehouse:1}};

test('crew summaries advance elo at each threshold without converting ship XP to prestige',()=>{
  const cases=[
    [0,'bronze',0,1000],[999,'bronze',0,1000],[1000,'prata',1000,3000],
    [3000,'ouro',3000,6000],[6000,'platina',6000,10000],
    [10000,'diamante',10000,15000],[15000,'mestre',15000,22000],
    [21999,'mestre',15000,22000],[22000,'lenda',22000,null],[23000,'lenda',22000,null],
  ] as const;
  for(const [points,id,minPoints,next] of cases){
    const summary=crewSummary({...base,elo_points:String(points)} as CrewRow,12) as any;
    assert.equal(summary.elo?.id,id,`elo at ${points}`);
    assert.equal(summary.elo.points,points);
    assert.equal(summary.elo.minPoints,minPoints);
    assert.equal(summary.elo.next?.minPoints??null,next);
    assert.equal(summary.elo.pointsToNext,next===null?0:next-points);
  }
  assert.equal((crewSummary(base,12) as any).elo.points,0);
});

test('crew elo progress uses the current interval and stays complete at the highest elo',()=>{
  const silver=(crewSummary({...base,elo_points:'1500'} as CrewRow,12) as any).elo;
  assert.equal(silver?.name,'Prata');
  assert.equal(silver.currentPoints,500);
  assert.equal(silver.progress,25);
  assert.equal(silver.pointsToNext,1500);
  const legend=(crewSummary({...base,elo_points:'25000'} as CrewRow,12) as any).elo;
  assert.equal(legend.progress,100);
  assert.equal(legend.currentPoints,3000);
  assert.equal(legend.next,null);
});

test('prestige weeks change on Saturday at 14:00 Sao Paulo even across historical daylight saving',()=>{
  const cases=[
    ['2026-12-05T16:59:59.999Z','2026-11-28'],
    ['2026-12-05T17:00:00.000Z','2026-12-05'],
    ['2026-12-06T01:00:00.000Z','2026-12-05'],
    ['2026-12-12T16:59:59.999Z','2026-12-05'],
    ['2018-12-01T15:59:59.999Z','2018-11-24'],
    ['2018-12-01T16:00:00.000Z','2018-12-01'],
  ];
  for(const [date,week] of cases)assert.equal((Rules as any).crewEloWeek?.(new Date(date!)),week);
});

test('elo never accepts fractional, negative or imprecise persisted point values',()=>{
  for(const points of [-1,1.5,Number.NaN,Number.MAX_SAFE_INTEGER+1]){
    assert.throws(()=>crewSummary({...base,elo_points:String(points)},12),/invalid_crew_elo_points/);
  }
});
