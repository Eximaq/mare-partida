'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const file=path.join(__dirname,'../world-ambient-actors.js');
const moduleApi=fs.existsSync(file)?require(file):{};
const catalog=require('../world-catalog.cjs').load();
const asset=name=>path.join(__dirname,'../assets/world-living/'+name+'-v1.webp');
const sheets=Promise.all([loadImage(asset('town-workers')),loadImage(asset('npc-services'))]);
async function instance(options={}){
  assert.equal(typeof moduleApi.create,'function','map-authored living actors must exist');
  const [workerImage,serviceImage]=await sheets;
  return moduleApi.create({workerImage,serviceImage,...options});
}
const viewport=map=>({x:0,y:0,width:map.width,height:map.height});
function step(api,map,time,extra={}){
  const camera=viewport(map);
  api.update(map,1/30,{seconds:time,camera,width:camera.width,height:camera.height,density:1,hero:{x:-1000,y:-1000},...extra});
}

// Missing terrain or a blocked collision footprint must never become a worker route.
test('town routines stay on valid ground away from combat and keep map physics unchanged',async()=>{
  const api=await instance();
  for(const id of ['lobby','dawn','conchas','orange','baratie','syrup','loguetown','alabasta','alubarna-01','sabaody-01','marineford-01','enies-lobby-01','skypiea-01']){
    const map=catalog.maps[id],before=JSON.stringify(map);
    let workers=0;
    for(let i=0;i<500;i++){
      step(api,map,i/30);
      for(const a of api.actors().filter(a=>a.kind==='worker')){
        workers++;
        assert.ok(map.terrainWalkable(a.x,a.base,10),id+': worker over blocked terrain');
        assert.ok(Math.hypot(a.x-map.spawn.x,a.base-map.spawn.y)>100,id+': spawn obstructed');
        for(const c of map.colliders)if(c.isSolid!==false&&c.blocksMovement!==false)
          assert.ok(a.x<c.x-10||a.x>c.x+c.w+10||a.base<c.y-10||a.base>c.y+c.h+10,id+': collider crossed');
        for(const z of map.spawnZones||[])assert.ok(a.x<z.x-32||a.x>z.x+z.w+32||a.base<z.y-32||a.base>z.y+z.h+32,id+': combat occupied');
        assert.equal(a.blocksMovement,false);assert.equal(a.blocksProjectiles,false);
      }
    }
    assert.ok(workers>0,id+': authored town profile needs a visible worker');
    assert.equal(JSON.stringify(map),before,id+': ambient presentation mutated world');
  }
  const blocked={id:'dawn',width:640,height:480,spawn:{x:400,y:350},colliders:[],spawnZones:[],terrainWalkable:()=>false};
  step(api,blocked,20);assert.equal(api.actors().filter(a=>a.kind==='worker').length,0);
});

// An invalid water predicate must suppress every fish, even on an exterior scene.
test('fish use explicit water masks and complete their jump, splash and ripple cycle',async()=>{
  const api=await instance(),map={id:'dawn',width:640,height:480,spawn:{x:500,y:350},colliders:[],spawnZones:[],terrainWalkable:(x)=>x>=240};
  let airborne=0,waterEffects=0;
  const canvas=createCanvas(640,480),ctx=canvas.getContext('2d');
  for(let i=0;i<1200;i++){
    step(api,map,i/30,{environment:{waterAt:(x,y)=>x>=24&&x<220&&y>=24&&y<456}});
    for(const a of api.actors().filter(a=>a.kind==='fish')){airborne++;assert.ok(a.waterX<220&&a.waterX>=24);assert.ok(a.height>0);}
    ctx.clearRect(0,0,640,480);waterEffects+=api.ground(ctx,map,{x:0,y:0},640,480);
  }
  assert.ok(airborne>0,'a full cycle must include an airborne fish');
  assert.ok(waterEffects>0,'landings must leave visible water rings');
  for(const environment of [{waterAt:()=>false},{}]){
    step(api,map,45,{environment});
    assert.equal(api.actors().filter(a=>a.kind==='fish').length,0);
    assert.equal(api.ground(ctx,map,{x:0,y:0},640,480),0);
  }
});

// A hero approaching a perched bird must trigger takeoff without spawning a monster.
test('perched birds react to proximity, while reduced motion and hidden tabs stop decorative work',async()=>{
  const api=await instance(),map=catalog.maps.dawn;
  for(let i=0;i<30;i++)step(api,map,i/30);
  const bird=api.actors().find(a=>a.kind==='bird');assert.ok(bird);
  const spot={x:bird.x,y:bird.base};
  step(api,map,1.1,{hero:spot});
  assert.ok(api.actors().some(a=>a.kind==='bird'&&a.state==='takeoff'));
  const canvas=createCanvas(640,480);
  step(api,map,80,{hero:spot,reduced:true});
  assert.ok(api.actors().every(a=>a.kind!=='fish'&&a.state!=='takeoff'));
  step(api,map,100,{hidden:true});assert.deepEqual(api.actors(),[]);
  assert.equal(api.foreground(canvas.getContext('2d'),map,{x:0,y:0},640,480),0);
  step(api,map,101,{camera:{x:10000,y:10000},width:640,height:480});assert.deepEqual(api.actors(),[]);
});

// The authored galley roof must suppress wildlife without removing kitchen workers.
test('Baratie birds stay outside the real dining and kitchen covers',async()=>{
  require('../baratie-map-data.js');
  const environment=require('../world-environment.js').create({createCanvas}),map=catalog.maps.baratie,api=await instance();
  environment.update(map,1/30,{seconds:0});
  const conditions=environment.conditions();
  assert.equal(conditions.skyAt(2301,947),false,'the observed kitchen location is covered');
  step(api,map,0);
  const indoors=api.actors().find(a=>a.kind==='bird'&&!conditions.skyAt(a.x,a.base));
  assert.ok(indoors,'fixture must reproduce the bird placed in the galley');
  step(api,map,.1,{environment:conditions,hero:{x:indoors.x,y:indoors.base}});
  assert.ok(api.actors().filter(a=>a.kind==='bird').every(a=>conditions.skyAt(a.x,a.base)),'no bird belongs inside a covered room');
  assert.ok(api.actors().some(a=>a.kind==='worker'&&a.role==='cook'),'the cook belongs in the kitchen');
});

// A bird's valid perch does not authorize drawing its flight inside a cutaway room.
test('a departing bird is culled when its flight crosses a covered part of the map',async()=>{
  const api=await instance(),map=catalog.maps.dawn;
  step(api,map,0);const bird=api.actors().find(a=>a.kind==='bird'),home={x:bird.x,y:bird.base};
  const environment={skyAt:(x)=>Math.abs(x-home.x)<5};
  step(api,map,.1,{hero:home,environment});
  assert.equal(api.actors().filter(a=>a.kind==='bird').length,0,'flight over a covered cutaway must not draw');
  const c=createCanvas(640,480);
  assert.equal(api.foreground(c.getContext('2d'),map,{x:home.x-200,y:home.y-200},640,480),0);
});

// New sprites must never force core scene startup to await a request or spin on errors.
test('atlases load after the playable frame, inherit asset version, and fail back harmlessly',async()=>{
  assert.equal(typeof moduleApi.create,'function');
  const requests=[];
  const api=moduleApi.create({scriptBase:'https://example.test/game/world-ambient-actors.js?v=abc123',loadImage:url=>{requests.push(url);return Promise.reject(new Error('offline'));}});
  const map=catalog.maps.lobby;
  step(api,map,0);assert.equal(requests.length,0);
  step(api,map,1,{hidden:true});assert.equal(requests.length,0);
  for(let i=0;i<30;i++)step(api,map,2+i/30);
  const npc={art:'nami',x:450,y:300,visualWidth:33,visualHeight:86};
  api.drawNPC(createCanvas(640,480).getContext('2d'),npc,null,{left:433,top:214,width:33,height:86},{time:3});
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(requests.length>=1&&requests.length<=2);
  assert.ok(requests.every(url=>new URL(url).searchParams.get('v')==='abc123'));
  const count=requests.length;
  for(let i=0;i<60;i++)step(api,map,4+i/30);
  assert.equal(requests.length,count);
  assert.equal(api.drawNPC(createCanvas(640,480).getContext('2d'),npc,null,{left:433,top:214,width:33,height:86},{time:6}),false);
});

// A service gesture changes real poses while retaining the same interaction anchor.
test('service NPC gestures and greetings animate without moving feet or changing click geometry',async()=>{
  for(const [art,width,height]of [['luffy',35,86],['ryuma',46,90],['nami',33,86],['donquixote',66,96]]){
    const api=await instance(),map=catalog.maps.lobby;let stamp=0;
    const npc={art,x:140,y:160,visualWidth:width,visualHeight:height},before=JSON.stringify(npc),bounds={left:140-width/2,top:160-height,width,height};
    const render=(seconds,reduced=false,hero={x:-500,y:-500})=>{
      for(let i=0;i<Math.ceil(seconds*30);i++){stamp+=1/30;step(api,map,stamp,{npcs:[npc],reduced,hero});}
      const c=createCanvas(280,200),ctx=c.getContext('2d');
      assert.equal(api.drawNPC(ctx,npc,null,bounds,{time:stamp,reduced,hero}),true);
      const data=ctx.getImageData(0,0,280,200).data;
      for(let y=163;y<200;y++)for(let x=0;x<280;x++)assert.equal(data[(y*280+x)*4+3],0,'feet descended below service anchor');
      return Buffer.from(data);
    };
    const first=render(1),later=render(3.3);
    assert.notDeepEqual(first,later,art+': occupational gesture must change pixels');
    assert.notDeepEqual(later,render(.1,false,{x:145,y:155}),art+': approach needs a greeting');
    assert.deepEqual(render(.1,true),render(3,true));
    assert.equal(JSON.stringify(npc),before);
  }
});

// Passing the advancing world timestamp must not bypass the paused cosmetic clock.
test('NPC artwork freezes across paused world updates and resumes without catching up',async()=>{
  const api=await instance(),map=catalog.maps.lobby,npc={art:'nami',x:120,y:160,visualHeight:86};
  const render=time=>{const c=createCanvas(240,200);api.drawNPC(c.getContext('2d'),npc,null,{height:86},{time,hero:{x:-1000,y:-1000}});return createHash('sha256').update(c.getContext('2d').getImageData(0,0,240,200).data).digest('hex');};
  for(let i=0;i<96;i++)step(api,map,i/30,{npcs:[npc]});const before=render(3.2);
  step(api,map,120,{paused:true,npcs:[npc]});assert.deepEqual(render(120),before);
  step(api,map,121,{npcs:[npc]});assert.deepEqual(render(121),before);
  for(let i=1;i<=90;i++)step(api,map,121+i/30,{npcs:[npc]});assert.notDeepEqual(render(124),before);
});

// Drawing the same hammer frame many times must not replay its sound every frame.
test('the legacy smith emits an audio-only cue from update when the strike pose starts',async()=>{
  const events=[],api=await instance({onEvent:event=>events.push(event)}),ctx=createCanvas(200,200).getContext('2d');
  const npc={art:'ryuma',x:100,y:150,visualWidth:46,visualHeight:90},map=catalog.maps.lobby;
  for(let i=0;i<900;i++){step(api,map,i/60,{npcs:[npc]});api.drawNPC(ctx,npc,null,{height:90},{time:i/60,hero:{x:-1000,y:-1000}});}
  const strikes=events.filter(e=>e.kind==='hammer');assert.ok(strikes.length>=2&&strikes.length<=6);
  for(const event of strikes){assert.deepEqual({x:event.x,y:event.y},{x:100,y:150});assert.equal(event.action,undefined,'old art has no registered VFX contact');}
  const count=events.length;
  for(let i=0;i<300;i++){step(api,map,20+i/60,{npcs:[npc],reduced:true});api.drawNPC(ctx,npc,null,{height:90},{time:20+i/60,reduced:true});}
  assert.equal(events.length,count);
});
