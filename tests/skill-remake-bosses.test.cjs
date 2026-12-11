'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const Remake=require('../skill-remake-runtime.js');
async function renderer(bindings){
 const image=createCanvas(64,2),ctx=image.getContext('2d');
 for(let i=0;i<32;i++){ctx.fillStyle=`rgb(${1+7*i},80,140)`;ctx.fillRect(i*2,0,2,2);}
 const clip={image:'boss.webp',sheet:[64,2],canvas:[2,2],anchor:[1,1],frames:Array.from({length:32},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:20})),light:{color:'#ff862c',radius:80,intensity:.5}};
 const r=Remake.createRenderer({manifest:{version:1,clips:{clip},bindings:Object.fromEntries(bindings.map(k=>[k,'clip']))},loadImage:async()=>image});await r.preload(bindings);return r;
}
function environment(extra={}){const paths=[];return {paths,Date,Math,console,performance:{now:()=>0},Image:class{constructor(){this.complete=false;this.naturalWidth=0;}set src(v){paths.push(v);}},...extra};}
function load(file,env){vm.runInNewContext(fs.readFileSync(require.resolve('../'+file),'utf8'),env,{filename:file});return env;}
function colors(ctx){const a=ctx.getImageData(0,0,256,256).data,out=new Set();for(let i=0;i<a.length;i+=4)if(a[i+1]===80&&a[i+2]===140&&a[i+3])out.add(a[i]);return [...out].sort((a,b)=>a-b);}
function dailyFixture(remake){let at=125;const env=environment({MareSkillRemake:remake,KaizokuAkainuArt:{now:()=>at},KaizokuDailySwordBossCombat:require('../daily-sword-boss-combat.js'),MareDailySwordBossArtData:{effects:{'daily-mihawk':{travel:{image:'old-travel.png',size:64,frames:6,anchor:[32,32],nativeFacing:'east'},impact:{image:'old-impact.png',size:64,frames:6,anchor:[32,32]}}}}});load('sword-event-art.js',env);return {env,setTime:t=>{at=t;},actor:{id:'boss',alive:true,type:'daily-mihawk',action:{cast:{startedAt:0,releaseAt:100,impactAt:200,endAt:500,from:{x:30,y:128},to:{x:200,y:128},angle:0,shape:'line',shapes:[],cancelled:false}}}};}

test('daily sword travel samples continuous time and does not download a second legacy sheet',async()=>{
 const r=await renderer(['daily:daily-mihawk:travel','daily:daily-mihawk:impact']),{env,setTime,actor}=dailyFixture(r),ctx=createCanvas(256,256).getContext('2d'),before=JSON.stringify(actor);
 env.MareSwordEventArt.ground(ctx,actor);assert.ok(colors(ctx).includes(57));ctx.clearRect(0,0,256,256);setTime(131);env.MareSwordEventArt.ground(ctx,actor);assert.ok(colors(ctx).includes(64));
 assert.deepEqual(env.paths,[]);assert.equal(JSON.stringify(actor),before);r.dispose();
});

test('daily sword light collection follows the sampled travel point without consuming cast state',async()=>{
 const r=await renderer(['daily:daily-mihawk:travel']),f=dailyFixture(r),calls=[];f.env.MareSkillRemake={...r,submitEffectLight:(binding,p)=>calls.push({binding,...p})};const before=JSON.stringify(f.actor);
 f.env.MareSwordEventArt.collectLights(f.actor,150,'test');assert.equal(calls.length,1);assert.equal(calls[0].binding,'daily:daily-mihawk:travel');assert.equal(calls[0].x,115);assert.equal(JSON.stringify(f.actor),before);r.dispose();
});

test('weekly admiral VFX uses continuous WebP frames without modifying authoritative geometry',async()=>{
 const r=await renderer(['weekly:akainu:fist','weekly:akainu:steam']),env=environment({MareSkillRemake:r,MareWeeklyAdmirals:require('../weekly-admirals.js')}),ctx=createCanvas(256,256).getContext('2d');load('weekly-admiral-art.js',env);
 const actor={id:'akainu',source:'weekly-boss',weeklyAdmiralVersion:1,weeklyBossId:'akainu',alive:true,x:40,y:160,action:{startedAt:-500,impactAt:0,origin:{x:40,y:160},geometry:{kind:'capsule',from:{x:40,y:160},to:{x:180,y:160},radius:20}}},before=JSON.stringify(actor);
 env.MareWeeklyAdmiralArt.vfx(ctx,actor,'front',60,false);assert.ok(colors(ctx).length>0);assert.deepEqual(env.paths,[]);assert.equal(JSON.stringify(actor),before);r.dispose();
});

test('weekly replacement keeps the legacy attachment bias after horizontal and vertical rotation',async()=>{
 const image=createCanvas(2,2);image.getContext('2d').fillStyle='#b4508c';image.getContext('2d').fillRect(0,0,2,2);
 image.complete=true;image.naturalWidth=2;
 const clip={image:'ice.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:530}]};
 const r=Remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'weekly:aokiji:ice_lance':'clip'}},loadImage:async()=>image});await r.preload(['weekly:aokiji:ice_lance']);
 const legacy=environment({MareWeeklyAdmirals:require('../weekly-admirals.js'),Image:class{constructor(){return image;}}}),next=environment({MareWeeklyAdmirals:require('../weekly-admirals.js'),MareSkillRemake:r});
 load('weekly-admiral-art.js',legacy);load('weekly-admiral-art.js',next);
 const center=ctx=>{const data=ctx.getImageData(0,0,400,400).data;let x=0,y=0,n=0;for(let i=0;i<data.length;i+=4)if(data[i+3]>100&&Math.abs(data[i]-180)<3&&Math.abs(data[i+1]-80)<3&&Math.abs(data[i+2]-140)<3){x+=(i/4)%400;y+=Math.floor(i/1600);n++;}assert.ok(n>0);return [x/n,y/n];};
 try{
  for(const to of [{x:280,y:180},{x:140,y:320}]){
   const actor={id:'aokiji',source:'weekly-boss',weeklyAdmiralVersion:1,weeklyBossId:'aokiji',alive:true,x:140,y:180,action:{startedAt:-500,impactAt:0,origin:{x:140,y:180},geometry:{kind:'capsule',from:{x:140,y:180},to,radius:20}}},before=JSON.stringify(actor);
   const oldCtx=createCanvas(400,400).getContext('2d'),newCtx=createCanvas(400,400).getContext('2d');
   legacy.MareWeeklyAdmiralArt.vfx(oldCtx,actor,'front',200,false);next.MareWeeklyAdmiralArt.vfx(newCtx,actor,'front',200,false);
   const expected=center(oldCtx),actual=center(newCtx);
   for(let i=0;i<2;i++)assert.ok(Math.abs(actual[i]-expected[i])<1.5,'The new artwork must retain its old rotated attachment point.');
   assert.equal(JSON.stringify(actor),before);
  }
 }finally{r.dispose();}
});

test('chronicles chooses the specific confirmed skill and preserves pulse state',async()=>{
 const r=await renderer(['chronicles:franky:weapons-left']),env=environment({MareSkillRemake:r}),ctx=createCanvas(256,256).getContext('2d');load('chronicles-art.js',env);env.MareChroniclesArt.sync(1100);
 const actor={id:'franky',type:'franky',x:70,y:160,chroniclesAction:{id:'cast',skillId:'weapons-left',phase:'impact',impactAt:1000,startedAt:900,direction:'east'},action:{pulses:[{at:1000,impacted:true,shapes:[{shape:'line',origin:{x:70,y:160},range:140,width:30,angle:0}]},{at:1300,impacted:false}]}},before=JSON.stringify(actor);
 env.MareChroniclesArt.vfx(ctx,actor,'front');assert.ok(colors(ctx).length>0);assert.equal(JSON.stringify(actor),before);r.dispose();
});

test('chronicles and admiral lights ignore future impacts and keep a finite bounded lifetime',()=>{
 const calls=[],remake={submitEffectLight:(binding,p)=>{calls.push({binding,...p});return true;}},env=environment({MareSkillRemake:remake,MareWeeklyAdmirals:require('../weekly-admirals.js')});load('chronicles-art.js',env);load('weekly-admiral-art.js',env);
 const c={id:'enel',type:'enel',x:100,y:150,chroniclesAction:{skillId:'el-thor',phase:'impact',startedAt:0,impactAt:1000},action:{pulses:[{at:1000,impacted:true,shapes:[{shape:'circle',center:{x:130,y:150},radius:80}]},{at:1300,impacted:false}]}};
 env.MareChroniclesArt.collectLights(c,1100,'c');assert.equal(calls.length,1);assert.equal(calls[0].x,130);assert.equal(calls[0].elapsedMs,100);assert.equal(calls[0].durationMs,450);
 const before=JSON.stringify(c);env.MareChroniclesArt.collectLights(c,2000,'c');assert.equal(calls.length,1);assert.equal(JSON.stringify(c),before);
 const a={id:'akainu',source:'weekly-boss',weeklyAdmiralVersion:1,weeklyBossId:'akainu',alive:true,x:30,y:150,action:{startedAt:0,impactAt:500,origin:{x:30,y:150},geometry:{kind:'capsule',from:{x:30,y:150},to:{x:180,y:150},radius:20}}};env.MareWeeklyAdmiralArt.collectLights(a,650,'a');assert.ok(calls.some(p=>p.binding==='weekly:akainu:fist'&&p.x>30&&p.x<180));
});
