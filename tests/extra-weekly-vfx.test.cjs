'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const engine=require('../skill-remake-runtime.js');
const bindings=['weekly:kizaru:light-flight','weekly:kizaru:chain-light','weekly:aokiji:frozen-shell'];

async function fixture(){
 const image=createCanvas(64,4),ink=image.getContext('2d');
 for(let i=0;i<32;i++){ink.fillStyle=`rgb(${20+i*7},80,140)`;ink.fillRect(i*2,0,2,4);}
 const frames=Array.from({length:32},(_,i)=>({x:i*2,y:0,w:2,h:4,durationMs:25}));
 const clips={ray:{image:'ray.webp',sheet:[64,4],canvas:[2,4],anchor:[0,2],frames,fit:'stretch'},ice:{image:'ice.webp',sheet:[64,4],canvas:[2,4],anchor:[1,4],frames,fit:'height'}};
 const renderer=engine.createRenderer({manifest:{version:1,clips,bindings:{[bindings[0]]:'ray',[bindings[1]]:'ray',[bindings[2]]:'ice'}},loadImage:async()=>image});
 await renderer.preload(bindings);
 const paths=[],env={MareSkillRemake:renderer,MareWeeklyAdmirals:require('../weekly-admirals.js'),Image:class{constructor(){this.complete=false;this.naturalWidth=0;}set src(value){paths.push(value);}},Date,Math};
 vm.runInNewContext(fs.readFileSync(require.resolve('../weekly-admiral-art.js'),'utf8'),env);
 return {renderer,api:env.MareWeeklyAdmiralArt,paths,ctx:createCanvas(400,400).getContext('2d')};
}
function colored(ctx){const data=ctx.getImageData(0,0,400,400).data,points=[];for(let i=0;i<data.length;i+=4)if(data[i+3]>0&&Math.abs(data[i+1]-80)<5&&Math.abs(data[i+2]-140)<5)points.push({x:i/4%400,y:Math.floor(i/1600),red:data[i],alpha:data[i+3]});return points;}
function actor(geometry,hops){return {id:'kizaru',source:'weekly-boss',weeklyAdmiralVersion:1,weeklyBossId:'kizaru',alive:true,x:40,y:160,action:{startedAt:-750,impactAt:0,origin:{x:40,y:160},geometry,hops}};}

test('Kizaru chain uses the animated ray between the current hop endpoints',async()=>{
 const f=await fixture(),a=actor({kind:'chain'},[{from:{x:40,y:160},to:{x:200,y:160}}]),before=JSON.stringify(a);
 f.api.vfx(f.ctx,a,'front',63,false);const pixels=colored(f.ctx);
 assert.ok(pixels.length>0,'The active chain must draw its WebP ray');
 assert.ok(Math.min(...pixels.map(p=>p.x))>=39);assert.ok(Math.max(...pixels.map(p=>p.x))<=121);
 assert.equal(JSON.stringify(a),before);f.renderer.dispose();
});

test('Kizaru chain ray follows west, north and south directions',async()=>{
 for(const [to,axis,testDirection]of [[{x:10,y:160},'x','less'],[{x:40,y:20},'y','less'],[{x:40,y:250},'y','greater']]){
  const f=await fixture(),a=actor({kind:'chain'},[{from:{x:40,y:160},to}]);f.api.vfx(f.ctx,a,'front',63,false);
  const pixels=colored(f.ctx);assert.ok(pixels.length>0,'Rotated ray should remain visible');const origin=axis==='x'?40:121;
  assert.ok(testDirection==='less'?Math.min(...pixels.map(p=>p[axis]))<origin:Math.max(...pixels.map(p=>p[axis]))>origin);f.renderer.dispose();
 }
});

test('Kizaru rain uses animated flight before the existing impact time',async()=>{
 const f=await fixture(),a=actor({kind:'circle',center:{x:200,y:250},radius:60});a.action.origin={x:200,y:250};const before=JSON.stringify(a);
 f.api.vfx(f.ctx,a,'front',-100,false);assert.ok(colored(f.ctx).length>0,'Rain in flight must draw the light atlas');
 assert.equal(JSON.stringify(a),before);f.renderer.dispose();
});

test('Aokiji shell advances frames and follows the actor feet and remaining freeze',async()=>{
 const f=await fixture(),p=Object.freeze({x:200,y:260});
 f.api.frozen(f.ctx,p,100,1000,500);const first=colored(f.ctx);assert.ok(first.length>0,'Frozen actor must draw animated ice');
 assert.ok(Math.max(...first.map(p=>p.y))<=260);assert.ok(Math.min(...first.map(p=>p.y))>=155);
 f.ctx.clearRect(0,0,400,400);f.api.frozen(f.ctx,p,100,1000,525);const second=colored(f.ctx);
 assert.notDeepEqual([...new Set(first.map(p=>p.red))],[...new Set(second.map(p=>p.red))]);
 f.ctx.clearRect(0,0,400,400);f.api.frozen(f.ctx,p,100,1000,990);
 // Unpremultiplication rounds RGB strongly at alpha 12/255. The cleared
 // canvas contains only the verified shell here, so measure its alpha.
 const fading=f.ctx.getImageData(0,0,400,400).data.filter((value,index)=>index%4===3&&value>0);
 assert.ok(fading.length>0);assert.ok(Math.max(...fading)<20);
 f.ctx.clearRect(0,0,400,400);f.api.frozen(f.ctx,p,100,1000,1000);assert.equal(colored(f.ctx).length,0);f.renderer.dispose();
});

test('reduced effects keep warnings and do not draw Kizaru ray textures',async()=>{
 const f=await fixture(),a=actor({kind:'chain'},[{from:{x:40,y:160},to:{x:200,y:160}}]);
 f.api.vfx(f.ctx,a,'front',63,true);assert.equal(colored(f.ctx).length,0);f.renderer.dispose();
});

test('missing extra atlas retains visible legacy frost',async()=>{
 const ctx=createCanvas(400,400).getContext('2d'),env={MareWeeklyAdmirals:require('../weekly-admirals.js'),Date,Math};
 vm.runInNewContext(fs.readFileSync(require.resolve('../weekly-admiral-art.js'),'utf8'),env);
 env.MareWeeklyAdmiralArt.frozen(ctx,{x:200,y:260},100,1000,500);
 assert.ok(ctx.getImageData(0,0,400,400).data.some((value,index)=>index%4===3&&value>0));
});
