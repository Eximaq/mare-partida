'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const file=path.join(__dirname,'../world-ambient-actions.js');
const actions=fs.existsSync(file)?require(file):{};

function fixture(key='smith'){
  const image=createCanvas(512,96),ctx=image.getContext('2d');
  const frames=Array.from({length:8},(_,i)=>{
    // The crouch is shorter art on the same planted foot, not a smaller person.
    ctx.fillStyle=['#d35d45','#468fbd','#d6a83d','#79995e','#b969a3','#3c8893','#967351','#5277a0'][i];
    ctx.fillRect(i*64+24,i===3?35:11,16,i===3?51:75);
    return{rect:[i*64,0,64,96],foot:[32,86],ms:i===4?60:120,phase:i<2?'anticipation':i===4?'impact':i>4?'settle':'action',contacts:{tool:[42,28],rod:[52,16]}};
  });
  return{image,data:{version:2,image:'assets/world-living/occupational-actions-v2.webp',width:512,height:96,clips:{[key]:{neutralHeight:75,idleFrame:0,rest:[2,2],frames,events:[{frame:4,kind:key==='fisher'?'fisher-cast':'hammer',contact:key==='fisher'?'rod':'tool',duration:.22}]}}}};
}
function rig(options={}){assert.equal(typeof actions.create,'function','authored actions need a metadata-driven player');return actions.create({...fixture(),...options});}
const actor=()=>({id:'worker-17',x:180,y:240,base:240,h:105,flip:false});
function alphaHeight(canvas,threshold=32){const {width:w,height:h}=canvas,data=canvas.getContext('2d').getImageData(0,0,w,h).data;let top=h,bottom=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>threshold){top=Math.min(top,y);bottom=Math.max(bottom,y);}return bottom-top+1;}

// A per-frame fit would inflate a crouch and make a person's scale pump in place.
test('registered body scale stays constant through eight distinct occupational poses',()=>{
  const api=rig(),a=actor(),seen=new Map();
  for(let i=0;i<600;i++){
    const pose=api.update(a.id,'smith',1/60,{actor:a,visible:true,height:105});
    if(pose?.active&&!seen.has(pose.index)){
      const c=createCanvas(360,300);assert.equal(api.draw(c.getContext('2d'),pose,a),true);seen.set(pose.index,alphaHeight(c));
    }
  }
  assert.equal(seen.size,8,'every authored pose must play');
  assert.ok(seen.get(0)>=104&&seen.get(0)<=106,'neutral body matches the normal player height');
  assert.ok(seen.get(3)>=70&&seen.get(3)<=73,'crouching shortens the silhouette without rescaling the body');
  assert.equal(a.x,180);assert.equal(a.base,240);
});

// An event emitted from draw() or every contact frame would duplicate sound/VFX.
test('each action impact emits once per cycle from its registered contact',()=>{
  const events=[],api=rig({onEvent:e=>events.push(e)}),a=actor();
  for(let i=0;i<900;i++){
    const pose=api.update(a.id,'smith',1/60,{actor:a,visible:true,height:105});
    const c=createCanvas(360,300);api.draw(c.getContext('2d'),pose,a);api.draw(c.getContext('2d'),pose,a);
  }
  assert.ok(events.length>=3,'several complete cycles must be exercised');
  assert.equal(new Set(events.map(e=>e.id)).size,events.length,'contact events cannot repeat');
  for(const e of events){assert.equal(e.kind,'hammer');assert.equal(e.sourceId,a.id);assert.equal(e.humanHeight,105);assert.equal(e.duration,.22);assert.ok(Math.abs(e.x-194)<.001);assert.ok(Math.abs(e.y-158.8)<.001);assert.equal(e.base,240);assert.equal(e.direction,1);}
});

// Hidden or paused updates must neither advance an action nor replay missed impacts.
test('pause, reduced motion and viewport suspension do not accumulate event bursts',()=>{
  const events=[],api=rig({onEvent:e=>events.push(e)}),a=actor();let pose;
  for(let i=0;i<400;i++){pose=api.update(a.id,'smith',1/60,{actor:a,visible:true});if(pose?.active&&pose.index===2)break;}
  assert.equal(pose?.index,2);const frozen=pose.index,count=events.length;
  for(const extra of [{paused:true},{visible:false}])for(let i=0;i<100;i++)assert.equal(api.update(a.id,'smith',1,{actor:a,visible:true,...extra}).index,frozen);
  assert.equal(events.length,count);
  const quiet=api.update(a.id,'smith',5,{actor:a,visible:true,reduced:true});assert.equal(quiet.index,0);assert.equal(events.length,count);
  api.update(a.id,'smith',60,{actor:a,visible:true});assert.ok(events.length-count<=1,'resuming cannot replay the time spent hidden');
});

// A launch without positive water geometry would draw fishing lines into town floors.
test('fishing waits for a validated target and carries a persistent rod anchor',()=>{
  const events=[],api=rig({...fixture('fisher'),onEvent:e=>events.push(e)}),a=actor(),target={x:280,y:300};
  for(let i=0;i<300;i++)api.update(a.id,'fisher',1/30,{actor:a,visible:true,target,environment:{waterAt:()=>false}});
  assert.equal(events.length,0);
  for(let i=0;i<300;i++)api.update(a.id,'fisher',1/30,{actor:a,visible:true,target,environment:{waterAt:(x,y)=>x>=250&&x<=310&&y>=280&&y<=320}});
  assert.ok(events.length>0);const e=events[0],anchor=e.anchor;
  assert.equal(e.targetX,280);assert.equal(e.targetY,300);assert.ok(anchor&&Number.isFinite(anchor.x));
  a.x+=20;api.update(a.id,'fisher',1/30,{actor:a,visible:true,target,environment:{waterAt:()=>true}});
  assert.equal(e.anchor,anchor);assert.ok(anchor.x>220,'the fishing line follows the same hand anchor when the actor moves');
});

// Optional art failure must keep the existing atlas drawable and avoid request storms.
test('action atlas preparation is explicit, versioned and falls back after a decode failure',async()=>{
  const calls=[],api=rig({image:null,scriptBase:'https://example.test/game/world-ambient-actions.js?v=revision7',loadImage:async url=>{calls.push(url);throw Error('decode failed');}});
  assert.equal(calls.length,0);assert.equal(api.status(),'idle');
  assert.equal(await api.prepare(),false);assert.equal(await api.prepare(),false);assert.equal(calls.length,1);
  assert.equal(new URL(calls[0]).searchParams.get('v'),'revision7');assert.equal(api.status(),'failed');
  assert.equal(api.update('source','smith',.1,{actor:actor(),visible:true}),null);
});

// A wrong scale in the real actor integration must be visible, even before new art loads.
test('existing worker fallback renders at normal-player body scale without moving its feet',async()=>{
  const api=require('../world-ambient-actors.js').create({workerImage:await loadImage(path.join(__dirname,'../assets/world-living/town-workers-v1.webp'))});
  const map={id:'dawn',width:1000,height:700,navigationGoals:[{id:'partys-bar-door',x:300,y:280}],colliders:[],spawnZones:[],terrainWalkable:()=>true};
  api.update(map,1/30,{seconds:0,camera:{x:0,y:0},width:1000,height:700,reduced:true});
  const a=api.actors().find(a=>a.kind==='worker');assert.ok(a);const c=createCanvas(600,500);api.draw(c.getContext('2d'),a);
  // Ignore the translucent ground shadow: it is not part of the person's body.
  const bodyHeight=alphaHeight(c,64);
  assert.ok(bodyHeight>=102&&bodyHeight<=108,'ambient adult must be as tall as the 105px player reference');
  assert.equal(a.x,470);assert.equal(a.base,360);
});

// Real crop registration must agree with the packed pixels, not just synthetic art.
test('the shipped action atlas keeps all 32 poses planted and all four neutral humans at 105px',async()=>{
  const data=require('../world-ambient-actions-data.js'),image=await loadImage(path.join(__dirname,'../'+data.image));
  const api=actions.create({data,image,immediate:true});
  for(const role of ['smith','fisher','cook','porter']){
    const a={id:'art:'+role,x:180,base:240,h:105},frames=new Map();
    for(let i=0;i<300;i++){
      const pose=api.update(a.id,role,1/60,{actor:a,visible:true,target:{x:290,y:270},environment:{waterAt:()=>true}});
      if(!pose.active||frames.has(pose.index))continue;
      const c=createCanvas(380,320),ctx=c.getContext('2d');api.draw(ctx,pose,a);const pixels=ctx.getImageData(0,0,380,320).data;
      for(let y=245;y<320;y++)for(let x=0;x<380;x++)assert.ok(pixels[(y*380+x)*4+3]<64,role+': feet or prop slipped below the contact plane');
      frames.set(pose.index,createHash('sha256').update(pixels).digest('hex'));
      if(pose.index===data.clips[role].idleFrame){const height=alphaHeight(c,64);assert.ok(height>=102&&height<=108,role+': neutral height is '+height);}
    }
    assert.equal(frames.size,8,role+': all poses must be reachable');
    assert.equal(new Set(frames.values()).size,8,role+': the atlas must contain eight different rendered poses');
  }
});

// Loading/unloading must lock a local route until the crate is back in the hands.
test('an integrated porter stands still through the complete clip and resumes its checked route',async()=>{
  const data=require('../world-ambient-actions-data.js'),[workerImage,actionImage]=await Promise.all([
    loadImage(path.join(__dirname,'../assets/world-living/town-workers-v1.webp')),loadImage(path.join(__dirname,'../'+data.image))]);
  const events=[],api=require('../world-ambient-actors.js').create({workerImage,actionImage,actionData:data,onEvent:e=>events.push(e)});
  const map={id:'conchas',width:1000,height:700,navigationGoals:[{id:'east-street',x:350,y:300}],colliders:[],spawnZones:[],terrainWalkable:()=>true};
  const positions=new Set(),poses=new Set();let planted=null;
  for(let i=0;i<1500;i++){
    api.update(map,1/30,{seconds:i/30,width:1000,height:700,camera:{x:0,y:0},hero:{x:-1000,y:-1000}});
    const a=api.actors().find(a=>a.role==='porter');assert.ok(a);positions.add(Math.round(a.x));
    if(a.actionPose?.active){
      assert.equal(a.moving,false,'the porter cannot walk while supporting the crate');
      poses.add(a.actionPose.index);if(planted)assert.deepEqual([a.x,a.base],planted);planted=[a.x,a.base];
    }else planted=null;
  }
  assert.equal(poses.size,8);assert.ok(positions.size>70,'the route resumes after the action');
  const impacts=events.filter(e=>e.kind==='porter-unload');assert.ok(impacts.length>=2);assert.equal(new Set(impacts.map(e=>e.id)).size,impacts.length);
});

// Native service drawing may be called twice by the renderer; it is not a clock.
test('the integrated smith keeps its action and contact event frozen through pause and repeated draws',async()=>{
  const data=require('../world-ambient-actions-data.js'),[serviceImage,actionImage]=await Promise.all([
    loadImage(path.join(__dirname,'../assets/world-living/npc-services-v1.webp')),loadImage(path.join(__dirname,'../'+data.image))]);
  const events=[],api=require('../world-ambient-actors.js').create({serviceImage,actionImage,actionData:data,onEvent:e=>events.push(e)});
  const map={id:'lobby',width:1000,height:700,navigationGoals:[],colliders:[],spawnZones:[],terrainWalkable:()=>true},npc={art:'ryuma',x:180,y:240,visualHeight:105,visualWidth:54},before=JSON.stringify(npc);
  const canvas=createCanvas(380,320),ctx=canvas.getContext('2d');
  const render=t=>{ctx.clearRect(0,0,380,320);assert.equal(api.drawNPC(ctx,npc,null,{height:105},{time:t,hero:{x:-1000,y:-1000}}),true);return createHash('sha256').update(ctx.getImageData(0,0,380,320).data).digest('hex');};
  let stamp=0;
  for(let i=0;i<600;i++){stamp=i/60;api.update(map,1/60,{seconds:stamp,npcs:[npc],width:1000,height:700,camera:{x:0,y:0}});render(stamp);render(stamp);if(events.some(e=>e.kind==='hammer'))break;}
  assert.equal(events.filter(e=>e.kind==='hammer').length,1);const hash=render(stamp);
  for(let i=0;i<10;i++){api.update(map,1,{seconds:100+i,npcs:[npc],width:1000,height:700,camera:{x:0,y:0},paused:true});assert.equal(render(100+i),hash);}
  assert.equal(events.filter(e=>e.kind==='hammer').length,1);assert.equal(JSON.stringify(npc),before);
});

// A mask can arrive after the playable frame; a failed first probe is retryable.
test('fishing starts only after deferred water geometry becomes available',async()=>{
  const data=require('../world-ambient-actions-data.js'),[workerImage,actionImage]=await Promise.all([
    loadImage(path.join(__dirname,'../assets/world-living/town-workers-v1.webp')),loadImage(path.join(__dirname,'../'+data.image))]);
  const events=[],api=require('../world-ambient-actors.js').create({workerImage,actionImage,actionData:data,onEvent:e=>events.push(e)});
  const map={id:'dawn',width:1000,height:700,navigationGoals:[{id:'pier-approach',x:650,y:450}],colliders:[],spawnZones:[],terrainWalkable:()=>true};
  let ready=false;const environment={waterAt:(x,y)=>ready&&x>500&&x<700&&y>250&&y<400};
  api.update(map,.1,{seconds:0,width:1000,height:700,environment});
  assert.equal(api.actors().find(a=>a.role==='fisher').fishingTarget,null);assert.equal(events.length,0);
  ready=true;
  for(let i=1;i<=450;i++)api.update(map,1/30,{seconds:i/30,width:1000,height:700,environment});
  const fisher=api.actors().find(a=>a.role==='fisher');assert.ok(fisher.fishingTarget,'a missing optional mask must not disable fishing forever');
  const casts=events.filter(e=>e.kind==='fisher-cast');assert.ok(casts.length>0);
  for(const e of casts)assert.ok(environment.waterAt(e.targetX,e.targetY));
});

// Two optional consumers of the same URL must share one browser image/decode.
test('default action loading shares atlas URLs, bounds retained revisions, and ignores disposed consumers',async()=>{
  const created=[];
  class ImageStub{constructor(){this.width=512;this.height=96;}set src(value){this.url=value;created.push(this);}}
  const data=fixture().data,opts={data,Image:ImageStub,scriptBase:'https://pool.test/game/actions.js?v=one'};
  const a=actions.create(opts),b=actions.create(opts),pa=a.prepare(),pb=b.prepare();await new Promise(setImmediate);
  assert.equal(created.length,1,'one URL must have one in-flight image');
  a.dispose();created[0].onload();assert.equal(await pa,false);assert.equal(await pb,true);
  assert.equal(a.status(),'disposed');assert.equal(a.update('a','smith',1,{actor:actor(),visible:true}),null);assert.equal(a.snapshot().sources,0);
  const third=actions.create(opts);assert.equal(await third.prepare(),true);assert.equal(created.length,1);
  for(const version of ['two','three']){
    const api=actions.create({...opts,scriptBase:'https://pool.test/game/actions.js?v='+version}),pending=api.prepare();await new Promise(setImmediate);created.at(-1).onload();assert.equal(await pending,true);api.dispose();
  }
  const again=actions.create(opts),pending=again.prepare();await new Promise(setImmediate);assert.equal(created.length,4,'the oldest of three revisions must be evicted');created.at(-1).onload();await pending;
  b.dispose();third.dispose();again.dispose();
});

// Failed loads leave the shared pool, but the same consumer retries only explicitly.
test('failed shared action decoding can be retried explicitly without an automatic request loop',async()=>{
  const created=[];
  class ImageStub{constructor(){this.width=512;this.height=96;}set src(value){created.push(this);}}
  const options={data:fixture().data,Image:ImageStub,scriptBase:'https://retry.test/game/actions.js?v=test'},api=actions.create(options);
  const failed=api.prepare();await new Promise(setImmediate);created[0].onerror(Error('offline'));assert.equal(await failed,false);
  assert.equal(await api.prepare(),false);assert.equal(created.length,1);
  const replacement=actions.create(options),pending=replacement.prepare();await new Promise(setImmediate);assert.equal(created.length,2);created[1].onload();assert.equal(await pending,true);
  assert.equal(await api.prepare({retry:true}),true);assert.equal(created.length,2,'an explicit retry may reuse the now-decoded shared atlas');api.dispose();replacement.dispose();
});

// Render frequency must not change simulation: service events precede drawing.
test('service actions and contacts advance only from registered visible world updates',async()=>{
  const data=require('../world-ambient-actions-data.js'),actionImage=await loadImage(path.join(__dirname,'../'+data.image)),events=[];
  const api=require('../world-ambient-actors.js').create({actionData:data,actionImage,onEvent:e=>events.push(e)}),npc={art:'ryuma',x:180,y:240,visualHeight:105};
  const map={id:'lobby',width:1000,height:700,navigationGoals:[],colliders:[],spawnZones:[],terrainWalkable:()=>true};
  for(let i=0;i<480;i++)api.update(map,1/60,{seconds:i/60,npcs:[npc],camera:{x:0,y:0},width:640,height:480});
  const count=events.filter(e=>e.kind==='hammer').length;assert.ok(count>0,'update must emit a contact even before anything is drawn');
  const ctx=createCanvas(380,320).getContext('2d');for(let i=0;i<500;i++)api.drawNPC(ctx,npc,null,{height:105},{time:50+i});
  assert.equal(events.filter(e=>e.kind==='hammer').length,count,'drawing is not an event clock');
  for(let i=0;i<480;i++)api.update(map,1/60,{seconds:8+i/60,npcs:[npc],camera:{x:3000,y:3000},width:640,height:480});
  assert.equal(events.filter(e=>e.kind==='hammer').length,count,'offscreen services have no action or contact work');
  api.dispose();assert.equal(api.drawNPC(ctx,npc,null,{height:105}),false);
});
