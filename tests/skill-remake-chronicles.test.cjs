'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const {createRenderer}=require('../skill-remake-runtime.js');
const source=fs.readFileSync(require.resolve('../chronicles-art.js'),'utf8');

async function setup(bindings,{grounded=false,phases=false,preload=true}={}){
 const image=createCanvas(32*8,8),p=image.getContext('2d');
 for(let i=0;i<32;i++){p.fillStyle=`rgb(${20+i*6},91,157)`;p.fillRect(i*8,0,8,8);}
 const frames=Array.from({length:32},(_,i)=>({x:i*8,y:0,w:8,h:8,durationMs:35}));
 const clips=Object.fromEntries(bindings.map((binding,i)=>['clip'+i,{image:'effect-'+i+'.webp',sheet:[256,8],canvas:[8,8],anchor:[4,grounded?8:4],frames,phases:phases?{intro:{start:0,end:6},sustain:{start:6,end:26},outro:{start:26,end:32}}:{}}]));
 const manifest={version:1,clips,bindings:Object.fromEntries(bindings.map((binding,i)=>[binding,'clip'+i]))};
 const loaded=[],r=createRenderer({manifest,loadImage:async path=>{loaded.push(path);return image;}});
 if(preload)await r.preload(bindings);
 const env={MareSkillRemake:r,MARE_SKILL_REMAKE_MANIFEST:manifest,Date,Math,performance:{now:()=>0}};
 vm.runInNewContext(source,env);env.MareChroniclesArt.sync(1100);
 return {r,art:env.MareChroniclesArt,loaded,ctx:createCanvas(700,700).getContext('2d')};
}
function bounds(ctx){
 const data=ctx.getImageData(0,0,700,700).data;let minX=700,minY=700,maxX=-1,maxY=-1,colors=new Set();
 for(let i=0;i<data.length;i+=4)if(data[i+3]>200&&data[i+1]===91&&data[i+2]===157){const x=(i/4)%700,y=Math.floor(i/2800);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);colors.add(data[i]);}
 assert.ok(maxX>=0,'The real replacement renderer must paint the skill');return {minX,minY,maxX,maxY,cx:(minX+maxX)/2,cy:(minY+maxY)/2,colors};
}
function actor(id,skillId,shape,direction='east'){
 return {id,type:id,x:200,y:300,direction,chroniclesAction:{id:'cast',skillId,phase:'impact',startedAt:800,impactAt:1000,direction},action:{pulses:[{at:1000,impacted:true,shapes:[shape]}]}};
}

for(const direction of ['north','south','west','east'])test('El Thor stays upright at its confirmed floor point facing '+direction,async()=>{
 const f=await setup(['chronicles:enel:el-thor'],{grounded:true}),m=actor('enel','el-thor',{shape:'circle',center:{x:300,y:300},radius:40},direction),before=JSON.stringify(m);
 try{f.art.vfx(f.ctx,m);const b=bounds(f.ctx);assert.equal(b.maxY,299);assert.equal(b.minY,220);assert.equal(b.cx,299.5);assert.equal(JSON.stringify(m),before);}
 finally{f.r.dispose();}
});

test('a radial magnetic effect is centered on its confirmed target area',async()=>{
 const f=await setup(['chronicles:eustass-kid:magnetic-pull']),m=actor('eustass-kid','magnetic-pull',{shape:'circle',center:{x:360,y:310},radius:60},'south');
 try{f.art.vfx(f.ctx,m);const b=bounds(f.ctx);assert.deepEqual([b.minX,b.maxX,b.minY,b.maxY],[300,419,250,369]);}
 finally{f.r.dispose();}
});

for(const [angle,cx,cy]of [[0,299.5,263.5],[-Math.PI/2,199.5,163.5]])test('a rifle shot follows the confirmed line on its visual clock at angle '+angle,async()=>{
 const f=await setup(['chronicles:benn-beckman:rifle']),m=actor('benn-beckman','rifle',{shape:'line',origin:{x:200,y:300},range:200,width:28,angle}),before=JSON.stringify(m);
 f.art.sync(1225);
 try{f.art.vfx(f.ctx,m);const b=bounds(f.ctx);assert.equal(b.cx,cx);assert.equal(b.cy,cy);assert.equal(JSON.stringify(m),before);}
 finally{f.r.dispose();}
});

test('a directional kick occupies the forward cone instead of the actor center',async()=>{
 const f=await setup(['chronicles:bon-clay:kicks']),m=actor('bon-clay','kicks',{shape:'cone',origin:{x:200,y:300},range:100,spread:1.5,angle:0});
 try{f.art.vfx(f.ctx,m);const b=bounds(f.ctx);assert.equal(b.cx,249.5);assert.equal(b.cy,263.5);}
 finally{f.r.dispose();}
});

test('Amaru has one grounded persistent aura and its sustain does not replay the impact',async()=>{
 const f=await setup(['chronicles:enel:amaru'],{grounded:true,phases:true}),m=actor('enel','amaru',{shape:'ring',center:{x:200,y:300},radius:280,innerRadius:95},'south');
 m.chronicles={phaseUntil:11000};const before=JSON.stringify(m);
 try{
  f.art.vfx(f.ctx,m);assert.equal(f.r.stats().draws,1,'The phase must not paint a second copy for its starting ring');assert.equal(bounds(f.ctx).maxY,299);
  f.ctx.clearRect(0,0,700,700);f.art.sync(4000);f.art.vfx(f.ctx,m);assert.ok([...bounds(f.ctx).colors].every(c=>c>=56&&c<176),'Only sustain poses should repeat');
  f.ctx.clearRect(0,0,700,700);f.art.sync(11000);f.art.vfx(f.ctx,m);assert.equal(f.ctx.getImageData(200,280,1,1).data[3],0);assert.equal(JSON.stringify(m),before);
 }finally{f.r.dispose();}
});

test('entering a guardian warms only that guardian replacement atlases',async()=>{
 const selected=['chronicles:enel:electric-discharge','chronicles:enel:el-thor','chronicles:enel:divine-discharge','chronicles:enel:amaru'];
 const f=await setup([...selected,'chronicles:marco:blue-flames'],{preload:false});
 const loader=f.art.createLoader({fetchJson:async()=>({id:'enel',rects:[],walk:{rects:[]}}),loadImage:async path=>({path})});
 try{await loader.prepare('enel');assert.ok(selected.every(binding=>f.r.ready(binding)));assert.equal(f.r.ready('chronicles:marco:blue-flames'),false);assert.equal(f.loaded.length,4);assert.equal(loader.state('enel'),'ready');}
 finally{f.r.dispose();}
});

test('the last confirmed pulse reaches its dissolve before the server ends the action',async()=>{
 const f=await setup(['chronicles:enel:el-thor'],{grounded:true}),m=actor('enel','el-thor',{shape:'circle',center:{x:300,y:300},radius:40});
 m.chroniclesAction.endsAt=1300;f.art.sync(1299);const before=JSON.stringify(m);
 try{
  f.art.vfx(f.ctx,m);assert.deepEqual([...bounds(f.ctx).colors],[206],'All 32 authored poses must fit the existing 300 ms recovery');
  const emissions=f.art.emissions(m,1299);assert.equal(emissions[0].durationMs,300);
  f.ctx.clearRect(0,0,700,700);f.art.sync(1300);f.art.vfx(f.ctx,m);assert.equal(f.ctx.getImageData(300,280,1,1).data[3],0);
  assert.equal(JSON.stringify(m),before);
 }finally{f.r.dispose();}
});
