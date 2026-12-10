'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const file=require('node:path').join(__dirname,'../kingdom-war-voyages.js');
const V=fs.existsSync(file)?require(file):{};
const trip=(overrides={})=>({id:'captain',name:'Capitão',crew:'straw',journey:{from:'port',to:'dawn',kind:'occupy',startedAt:1000,arrivesAt:6000},...overrides});
const state=voyages=>({times:{id:'edition'},crews:[{id:'straw',faction:'pirate'}],voyages});
function sample(data,now,options){assert.equal(typeof V.sample,'function','boats must follow authoritative journeys');return V.sample(data,now,options);}

test('outbound ships follow server time across repeated snapshots and never restart on reload',()=>{
  const data=state([trip()]),start=sample(data,1000)[0],middle=sample(data,3500)[0];
  assert.deepEqual([start.x,start.y],[50,96]);
  assert.equal(start.progress,0);assert.equal(middle.progress,.5);
  assert.notDeepEqual([middle.x,middle.y],[start.x,start.y]);
  assert.deepEqual(sample(structuredClone(data),3500),sample(data,3500));
  assert.deepEqual(sample(data,999),[],'not departed yet');
  assert.deepEqual(sample(data,6000),[],'arrival ends animation without fabricating a state change');
  assert.equal(data.voyages[0].journey.kind,'occupy');
});

test('return ships reverse the same sea route and keep the character name visible',()=>{
  const outbound=state([trip()]),back=state([trip({journey:{from:'dawn',to:'port',kind:'return',startedAt:1000,arrivesAt:6000}})]);
  const departure=sample(back,1000)[0];
  assert.deepEqual([departure.x,departure.y],[15,28]);
  assert.equal(departure.name,'Capitão');assert.equal(departure.kind,'return');
  const a=sample(outbound,2250)[0],b=sample(back,4750)[0];
  assert.ok(Math.abs(a.x-b.x)<.00001&&Math.abs(a.y-b.y)<.00001);
  assert.equal(a.facing,-b.facing);
});

test('multiple sailors receive stable separate lanes, and removed orders disappear',()=>{
  const first=trip(),second=trip({id:'crew-2',name:'Navegante'}),data=state([first,second]);
  const a=sample(data,3500),b=sample(state([second,first]),3500);
  assert.equal(a.length,2);assert.notDeepEqual(a[0].offset,a[1].offset);
  assert.deepEqual(a,b,'API order must not shuffle moving boats');
  assert.deepEqual(sample(state([]),3500),[],'cancelled/removed orders have no client-side ghost');
});

test('malformed journeys are ignored and reduced motion shows destination without travel animation',()=>{
  const invalid=[trip({id:'bad-island',journey:{from:'port',to:'unknown',kind:'attack',startedAt:1000,arrivesAt:6000}}),
    trip({id:'bad-clock',journey:{from:'port',to:'dawn',kind:'attack',startedAt:6000,arrivesAt:1000}}),
    trip({id:'bad-time',journey:{from:'port',to:'dawn',kind:'attack',startedAt:NaN,arrivesAt:6000}})];
  assert.deepEqual(sample(state(invalid),3500),[]);
  const before=sample(state([trip()]),1100,{reducedMotion:true})[0],after=sample(state([trip()]),5900,{reducedMotion:true})[0];
  assert.deepEqual([before.x,before.y],[15,28]);
  assert.deepEqual([after.x,after.y],[15,28]);
  assert.equal(before.name,'Capitão');assert.equal(before.kind,'occupy');
  assert.equal(before.remaining,5);assert.equal(after.remaining,1);
});

test('a full twelve-person flotilla keeps every name separate and inside desktop and mobile maps',()=>{
  const people=Array.from({length:12},(_,i)=>trip({id:'sailor-'+String(i).padStart(2,'0'),name:'Navegante '+i}));
  for(const size of [{width:836,height:557},{width:342,height:228}])for(const now of [1000,3500,5999]){
    const boats=sample(state(people),now,size);
    for(const boat of boats){
      assert.ok(boat.screenX-boat.labelWidth/2>=0,'left side of name stays inside map');
      assert.ok(boat.screenX+boat.labelWidth/2<=size.width,'right side of name stays inside map');
      assert.ok(boat.screenY-18>=0&&boat.screenY+18<=size.height,'name and hull stay within map height');
    }
    for(let i=0;i<boats.length;i++)for(let j=i+1;j<boats.length;j++){
      assert.ok(Math.abs(boats[i].screenX-boats[j].screenX)>=boats[i].labelWidth+4||Math.abs(boats[i].screenY-boats[j].screenY)>=40,
        'passengers '+i+' and '+j+' have independent readable names');
    }
  }
});

test('nearby orders sharing a sea lane stay separate and within bounds without changing their server journey',()=>{
  const one=trip({id:'alpha'}),two=trip({id:'bravo',journey:{...one.journey,startedAt:1100,arrivesAt:6100}});
  for(const size of [{width:836,height:557},{width:342,height:228}])for(const now of [1200,3500,5900]){
    const boats=sample(state([one,two]),now,size),[a,b]=boats;
    assert.deepEqual(boats,sample(state([two,one]),now,size),'snapshot order cannot shuffle close ships');
    assert.ok(Math.abs(a.screenY-b.screenY)>=(a.labelHeight+b.labelHeight)/2+4||Math.abs(a.screenX-b.screenX)>=(a.labelWidth+b.labelWidth)/2+4,
      'different departures must not cover each other in the same corridor');
    for(const boat of boats){
      assert.ok(boat.screenY-boat.labelHeight/2>=0&&boat.screenY+boat.labelHeight/2<=size.height,'the entire ship stays inside the map, including at the port');
      const alone=sample(state([boat.id==='alpha'?one:two]),now,size)[0];
      assert.deepEqual([boat.x,boat.y,boat.progress,boat.remaining,boat.to],[alone.x,alone.y,alone.progress,alone.remaining,alone.to],
        'only the visual marker may move; destination and server time remain authoritative');
    }
  }
});
