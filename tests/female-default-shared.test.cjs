const {test}=require('node:test');
const assert=require('node:assert/strict');
global.MareFemaleSharedBaseHD=require('../player-rework-female-shared-base-hd.js');
const {create}=require('../player-rework-default-hd.js');
const player=()=>({classId:'shooter',appearance96:{gender:'feminino',hairStyle:'hair-long',hairColor:'pink',skinColor:'dark',eyeColor:'green'},equipment:{weapon:{def:4},coat:{def:6},head:{def:129}}});
const options={action:'attack',direction:'north',consumer:'world'};

test('female default rendering selects the complete shared visual and preserves saved appearance and gear',()=>{
 const p=player(),before=JSON.stringify(p),calls=[];
 const native={snapshot:()=>({state:'ready',last:{state:'rendered',action:'attack-firearm'}}),
  select(){assert.fail('female must not enter the subset selector');},
  selectVisual(candidate,o){calls.push(candidate);assert.equal(candidate,p);assert.equal(o,options);return {femaleSharedBase:{}};},
  drawStable(ctx,candidate){assert.equal(candidate,p);return true;}};
 const renderer=create({native});assert.equal(renderer.draw({},p,options),true);
 assert.equal(calls.length,1);assert.equal(JSON.stringify(p),before);
 assert.deepEqual(renderer.snapshot().last.unrepresentedSlots,[]);
 assert.deepEqual(renderer.snapshot().last.unrepresentedAppearance,[]);
 assert.equal(renderer.snapshot().last.appearanceAdapted,false);
});

test('a rejected female visual never falls back to stripped equipment or another appearance',()=>{
 const p=player(),before=JSON.stringify(p);let selected=0,drawn=0;
 const native={snapshot:()=>({state:'ready'}),select(){assert.fail('no female subset fallback');},
  selectVisual(candidate){assert.equal(candidate,p);selected++;return null;},drawStable(){drawn++;return true;}};
 const renderer=create({native});renderer.draw({},p,options);
 assert.equal(selected,1);assert.equal(drawn,0);assert.equal(renderer.snapshot().last.state,'uncovered');
 assert.equal(JSON.stringify(p),before);
});

test('failed female preparation stops after the full requested source fails',async()=>{
 const p=player();let prepared=0;
 const native={ready:Promise.resolve(),snapshot:()=>({state:'ready'}),
  select(){assert.fail('female preparation must not search subsets');},selectVisual:candidate=>{assert.equal(candidate,p);return {};},
  prepareStablePose:async candidate=>{assert.equal(candidate,p);prepared++;return false;}};
 const renderer=create({native});assert.equal(await renderer.prepareStablePose(p,options),false);assert.equal(prepared,1);
});
