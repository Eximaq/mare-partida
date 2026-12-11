'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const Remake=require('../skill-remake-runtime.js'),RankA=require('../rank-a-system.js');

const cases=[
 ['Hydra','akuma_doku_doku','1','hydra','paramecia:doku:hydra',1.427,'back'],
 ['Red Poison','akuma_doku_doku','3','redPoison','paramecia:doku:redPoison',3.6,'back'],
 ['Parasite','akuma_ito_ito','2','parasite','paramecia:ito:parasite-back',5.332,'back'],
 ['Overheat','akuma_ito_ito','3','overheat','paramecia:ito:overheat',1.8,'back'],
 ['Bari push','akuma_bari_bari','1','bariPush','rank-a:bariPush',.7,'front'],
 ['Bari charge','akuma_bari_bari','3','bariCharge','rank-a:bariCharge',.7,'front']
];

async function rendererFor(binding){
 const image=createCanvas(8,2),c=image.getContext('2d');
 for(const [frame,red]of [37,83,149,227].entries()){
  c.fillStyle=`rgb(${red},100,150)`;c.fillRect(frame*2,0,2,2);
 }
 const clip={image:'phases.webp',sheet:[8,2],canvas:[2,2],anchor:[1,1],
  frames:Array.from({length:4},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:100})),
  phases:{intro:{start:0,end:1},sustain:{start:1,end:3},outro:{start:3,end:4}}};
 const renderer=Remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{[binding]:'clip'}},loadImage:async()=>image});
 await renderer.preload([binding]);return renderer;
}

function cast(fruit,key){
 const state=RankA.create(),hero={x:260,y:300,direction:'right'},target={id:'target',x:420,y:300,hp:10000,maxHP:10000,alive:true,attack:10};
 const context={fruit,key,now:0,hero,target,enemies:[target],clear:()=>true,walkable:()=>true,
  hit:()=>{},stats:{physical:10,elemental:10,attack:10,penetration:0,magicPen:0}};
 assert.equal(RankA.cast(state,context),true);
 return {state,hero,target,context};
}

function strongestPixel(ctx){
 const bytes=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;
 let at=0;for(let i=4;i<bytes.length;i+=4)if(bytes[i+3]>bytes[at+3])at=i;
 return [...bytes.slice(at,at+4)];
}

for(const [name,fruit,key,kind,binding,end,layer]of cases)test(name+' reaches its final authored phase within the existing cast lifetime',async()=>{
 const f=cast(fruit,key),renderer=await rendererFor(binding),previous=global.MareSkillRemake;
 global.MareSkillRemake=renderer;
 try{
  const late=end-.001;
  // The real controller, not a hand-written render-only job, keeps the cast
  // alive immediately before its existing deadline.
  RankA.step(f.state,{...f.context,now:late});
  const job=f.state.expansion.jobs.find(j=>j.kind===kind);
  assert.ok(job,'The controller must still own the effect at this instant.');
  assert.equal(job.duration,undefined,'These cast records do not expose duration.');
  const before=structuredClone({state:f.state,hero:f.hero,target:f.target});
  const ctx=createCanvas(800,640).getContext('2d');
  for(let pass=0;pass<2;pass++){
   ctx.clearRect(0,0,800,640);renderer.beginFrame();
   RankA.draw(ctx,f.state,late,[f.target],layer,f.hero);
   const pixel=strongestPixel(ctx);
   assert.ok(pixel[3]>0,'The effect must remain visible until its existing deadline.');
   assert.ok(Math.abs(pixel[0]-227)<=1,'The last authored pose must be reached before the controller removes the job.');
   assert.deepEqual({state:f.state,hero:f.hero,target:f.target},before,'Painting must not advance or change confirmed gameplay state.');
  }
  RankA.step(f.state,{...f.context,now:end});
  assert.equal(f.state.expansion.jobs.some(j=>j.kind===kind),false,'The original controller must still end the cast at the same deadline.');
 }finally{global.MareSkillRemake=previous;renderer.dispose();}
});
