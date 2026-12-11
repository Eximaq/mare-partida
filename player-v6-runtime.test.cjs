'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Runtime=fs.existsSync(require('node:path').join(__dirname,'player-v6-runtime.js'))?require('./player-v6-runtime.js'):{};
const {createCanvas}=require('@napi-rs/canvas');
global.MareCosmetics=require('./cosmetics.js');
require('./headgear-visibility.js');
const CosmeticArt=require('./cosmetic-art.js');

function renderFixture(){
  const directions=Object.fromEntries(['south','north','east'].map(view=>[view,{layers:[{source:view,rect:[0,0,64,64],sourceAnchor:[32,0],anchor:[448,440],scale:2,bone:'torso'}]}]));
  return{schema:'kaizoku-personalization-workbench-v6',version:6,width:896,height:1024,anchors:{foot:[448,858]},rig:{bodyHeight:630.04},sources:Object.fromEntries(['south','north','east','unequipped'].map(id=>[id,{url:id+'.webp',width:64,height:64}])),slots:[{id:'body',required:true,default:'male',options:{male:{directions},female:{directions}}}]};
}

test('presentation preserves item zero, empty slots and the saved female appearance',()=>{
  const player={classId:'sword',appearance96:{version:1,gender:'feminino',hairStyle:'hair-ponytail',hairColor:'blue',eyeStyle:'face-almond',eyeColor:'green',skinColor:'brown'},equipment:{weapon:{def:0,durability:37},coat:{def:151},head:{def:129},ring:{def:10}}};
  const before=JSON.stringify(player);
  const state=Runtime.projectState?.(player,{direction:'left',action:'attack-sword'});
  assert.deepEqual(state?.selection,{body:'female',face:'female-almond',hair:'female-ponytail',weapon:'0',coat:'151',head:'129',legs:'none',boots:'none',gloves:'none'});
  assert.equal(state.view,'west');
  assert.equal(state.action,'attack_sword_sabre');
  assert.equal(state.palettes.skin[2],'#795039');
  assert.equal(state.palettes.hair[2],'#365a96');
  assert.equal(state.palettes.eyes[2],'#45865b');
  assert.equal(JSON.stringify(player),before);
});

test('skill aliases share approved gestures while death and hurt keep priority over weaponless casts',()=>{
  for(const [requested,want]of [['guard','idle_sword_sabre'],['combat-idle','idle_sword_sabre'],['reload','idle_sword_sabre'],['dodge','idle_sword_sabre'],['skill-1','attack_sword_sabre'],['skill-2','attack_sword_sabre'],['combo','attack_sword_sabre'],['heal','cast_palm_shared'],['castPalm','cast_palm_shared'],['death','hurt_sword_sabre']]){
    assert.equal(Runtime.projectState({}, {action:requested}).action,want,requested);
  }
  const p={classId:'gunner',equipment:{weapon:{def:114},coat:{def:151}},preferences:{hideHeadgear:true}};
  const casting=Runtime.projectState(p,{action:'skill',weaponless:true});
  assert.equal(casting.action,'cast_palm_shared');
  assert.equal(casting.selection.weapon,'none');
  assert.equal(casting.selection.coat,'151');
  assert.equal(casting.hideHeadgear,true);
  assert.equal(Runtime.projectState(p,{action:'hurt',weaponless:true}).action,'hurt_sword_sabre');
  assert.equal(Runtime.projectState(p,{action:'death',weaponless:true}).presentationAction,'death');
});

test('visual contact follows the supplied combat progress without changing that clock',()=>{
  const meta={kind:'attack',loop:false,durationMs:620,contactPhases:[.34]},timing={locked:true,hitFrameRatio:.6,duration:.25};
  for(const [progress,want]of [[0,0],[.3,.17],[.6,.34],[.8,.67],[1,1]]){
    const options={progress,time:50,timing};const before=JSON.stringify(options);
    assert.ok(Math.abs((Runtime.sampleClock?.(meta,options)?.phase??-1)-want)<1e-9);
    assert.equal(JSON.stringify(options),before);
  }
  assert.equal(Runtime.sampleClock({kind:'walk',loop:true,durationMs:860},{time:.43,progress:0}).phase,.5);
  assert.equal(Runtime.sampleClock({kind:'death',loop:false,durationMs:900},{time:20}).phase,1);
});

test('preparing an avatar loads only its directional art and shares the engine without losing the first drawable frame',async()=>{
  const loaded=[],manifest=renderFixture();
  const loadImage=async url=>{loaded.push(url);const image=createCanvas(64,64),ctx=image.getContext('2d');ctx.fillStyle='#d18a59';ctx.fillRect(0,0,64,64);return image;};
  const runtime=Runtime.create?.({manifest,baseURL:'https://example.test/game/',profile:'mobile',loadImage,createCanvas});
  assert.ok(runtime,'A V6 runtime must own the avatar preparation.');
  await runtime.ready;
  assert.equal(loaded.length,0,'Readiness must not eagerly download the wardrobe.');
  const player={classId:'sword',equipment:{}};
  assert.equal(await runtime.prepare(player,{direction:'south'}),true);
  const target=createCanvas(300,220);
  assert.equal(runtime.draw(target.getContext('2d'),player,{x:150,y:180,direction:'south',action:'idle',time:0}),true);
  const pixels=target.getContext('2d').getImageData(0,0,300,220).data;
  assert.ok(pixels.some((v,i)=>i%4===3&&v>0),'The prepared character must draw visible pixels.');
  assert.equal(loaded.length,1);
  assert.ok(loaded[0].endsWith('/south.webp'));
  const other=Runtime.create({manifest,baseURL:'https://example.test/game/',profile:'mobile',loadImage,createCanvas});
  await other.prepare(player,{direction:'south'});
  assert.equal(loaded.length,1,'Shared runtimes must not decode the same art twice.');
  assert.equal(await runtime.prepare(player,{direction:'west'}),true);
  assert.equal(loaded.length,2);
  assert.ok(loaded[1].endsWith('/east.webp'));
  assert.equal(runtime.snapshot().cache.pixels<=runtime.snapshot().cache.pixelLimit,true);
});

test('an explicit retry recovers a failed initial manifest and shares the successful result',async()=>{
  let available=false,requests=0;
  const options={baseURL:'https://manifest-retry.test/',profile:'mobile',createCanvas,
    fetchJSON:async()=>{requests++;if(!available)throw Error('Temporary manifest outage');return renderFixture();},
    loadImage:async()=>{const image=createCanvas(64,64);image.getContext('2d').fillRect(0,0,64,64);return image;}};
  const runtime=Runtime.create(options),actor={classId:'sword',equipment:{}};
  assert.equal(await runtime.ready,false);
  assert.equal(await runtime.prepare(actor),false);
  assert.equal(requests,1,'failed draw preparation must not poll the server');
  available=true;
  assert.equal(runtime.retry(),true);
  assert.equal(await runtime.ready,true);
  assert.equal(await runtime.prepare(actor),true);
  assert.equal(runtime.snapshot().state,'ready');
  const other=Runtime.create(options);
  assert.equal(await other.ready,true);assert.equal(requests,2,'successful metadata remains shared');
});

test('a rejected manifest request cannot poison another runtime using the same release',async()=>{
  const base={baseURL:'https://manifest-rejection.test/',createCanvas,profile:'mobile'};
  const first=Runtime.create({...base,fetchJSON:async()=>{throw Error('Temporary manifest outage');}});
  assert.equal(await first.ready,false);
  const second=Runtime.create({...base,fetchJSON:async()=>renderFixture()});
  assert.equal(await second.ready,true);
});

test('death falls into a visible terminal pose and never loops back to the live guard',async()=>{
  const manifest=renderFixture();
  for(const option of Object.values(manifest.slots[0].options))for(const d of Object.values(option.directions)){d.layers[0].rect=[0,0,24,64];d.layers[0].scale=3;}
  const runtime=Runtime.create({manifest,profile:'desktop',createCanvas,loadImage:async()=>{const c=createCanvas(64,64);c.getContext('2d').fillRect(0,0,64,64);return c;}});
  const player={classId:'sword',equipment:{}};await runtime.prepare(player);
  const frame=options=>{const c=createCanvas(400,260);assert.equal(runtime.draw(c.getContext('2d'),player,{x:170,y:220,direction:'south',...options}),true);return c;};
  const live=frame({action:'idle'}),dead=frame({action:'death',progress:1}),held=frame({action:'death',time:20});
  assert.notDeepEqual(dead.toBuffer('image/png'),live.toBuffer('image/png'));
  assert.deepEqual(dead.toBuffer('image/png'),held.toBuffer('image/png'));
  const data=dead.getContext('2d').getImageData(0,0,400,260).data;let left=400,right=0,top=260,bottom=0;
  for(let y=0;y<260;y++)for(let x=0;x<400;x++)if(data[(y*400+x)*4+3]>0){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  assert.ok(right-left>bottom-top,'The terminal body must rest after the fall rather than standing idle.');
});

test('fitted portraits stay inside the consumer canvas without changing its dimensions',async()=>{
  const runtime=Runtime.create({manifest:renderFixture(),profile:'mobile',createCanvas,loadImage:async()=>{const c=createCanvas(64,64);c.getContext('2d').fillRect(0,0,64,64);return c;}});
  const player={classId:'sword',equipment:{}};await runtime.prepare(player);
  const canvas=createCanvas(96,128);
  assert.equal(runtime.drawFittedAvatar?.(canvas.getContext('2d'),player,{fit:true,consumer:'portrait'}),true);
  assert.equal(canvas.width,96);assert.equal(canvas.height,128);
  const data=canvas.getContext('2d').getImageData(0,0,96,128).data;
  assert.ok(data.some((v,i)=>i%4===3&&v>0));
  for(let x=0;x<96;x++)assert.equal(data[x*4+3]+data[((127*96)+x)*4+3],0);
});

test('weapon sockets use the rendered hand transform, scale and west mirror',async()=>{
  const manifest=renderFixture();manifest.sources.weapon={url:'weapon.webp',width:64,height:64};
  const directions=Object.fromEntries(['south','east','north'].map(view=>[view,{layers:[{source:'weapon',rect:[0,0,64,64],sourceAnchor:[12,32],anchor:[420,580],scale:1,bone:'handR',aimPoint:[60,32],aimAxis:[1,0],muzzleFlash:{enabled:true,originUv:[.9375,.5],directionUv:[.015625,0]}}]}]));
  manifest.slots.push({id:'weapon',default:'none',options:{5:{weaponFamily:'musket',gripMode:'single',directions}}});
  const runtime=Runtime.create({manifest,profile:'desktop',createCanvas,loadImage:async()=>{const c=createCanvas(64,64);c.getContext('2d').fillRect(0,0,64,64);return c;}});
  const player={classId:'gunner',equipment:{weapon:{def:5}}};await runtime.prepare(player,{direction:'east'});
  const one=runtime.projectileOrigin?.(player,{x:200,y:180,direction:'east',action:'attack',progress:.34});
  assert.ok(one&&Number.isFinite(one.x)&&Number.isFinite(one.y));
  const two=runtime.projectileOrigin(player,{x:10,y:20,direction:'east',action:'attack',progress:.34,scale:2});
  assert.ok(Math.abs(two.x-(10+(one.x-200)*2))<1e-7);
  assert.ok(Math.abs(two.y-(20+(one.y-180)*2))<1e-7);
  const west=runtime.projectileOrigin(player,{x:200,y:180,direction:'west',action:'attack',progress:.34});
  assert.ok(Math.abs((west.x-200)+(one.x-200))<1e-7);
  assert.equal(one.weapon,'5');
});

test('a prepared weaponless cast needs no extra download and an unknown item cannot draw a partial body',async()=>{
  const manifest=renderFixture();manifest.slots.push({id:'coat',default:'none',options:{}});
  let loads=0;const runtime=Runtime.create({manifest,profile:'mobile',createCanvas,loadImage:async()=>{loads++;const c=createCanvas(64,64);c.getContext('2d').fillRect(0,0,64,64);return c;}});
  const player={classId:'sword',equipment:{}};await runtime.prepare(player,{direction:'north'});
  const before=loads,canvas=createCanvas(220,220),o={direction:'north',action:'skill',weaponless:true,progress:.4,x:110,y:200};
  assert.equal(runtime.canDraw?.(player,o),true);
  assert.equal(runtime.draw(canvas.getContext('2d'),player,o),true);
  assert.equal(loads,before);
  const unknown={...player,equipment:{coat:{def:999}}};
  assert.equal(runtime.canDraw(unknown,o),false);
  assert.equal(runtime.draw(canvas.getContext('2d'),unknown,o),false);
  assert.match(runtime.snapshot().error,/coat.*999/);
});

test('cosmetic preparation gates the complete frame and retains a decoration above the original crop',async()=>{
  let release;const decorationReady=new Promise(resolve=>{release=resolve;});
  const runtime=Runtime.create({manifest:renderFixture(),profile:'mobile',createCanvas,
    loadImage:async()=>{const c=createCanvas(64,64);c.getContext('2d').fillRect(0,0,64,64);return c;},
    prepareDecoration:()=>decorationReady,
    decorateFrame:({canvas})=>{const ctx=canvas.getContext('2d');ctx.fillStyle='#ff0000';ctx.fillRect(500,300,100,30);return{bounds:[500,300,600,330]};}
  });
  const player={classId:'sword',equipment:{}},options={direction:'south',cosmeticSelection:{head:'straw-hat-v3'}};
  await runtime.ready;const pending=runtime.prepare(player,options);
  assert.equal(runtime.canDraw(player,options),false);
  release();assert.equal(await pending,true);
  const canvas=createCanvas(220,220);assert.equal(runtime.draw(canvas.getContext('2d'),player,{...options,x:110,y:190}),true);
  const data=canvas.getContext('2d').getImageData(0,0,220,220).data;
  assert.ok(data.some((v,i)=>i%4===0&&v>200&&data[i+1]<10&&data[i+3]>128),'The composed hat must survive the final crop and world scale.');
});

test('a costume replaces only its visual equipment slots and obeys the hidden head preference',()=>{
  const player={classId:'sword',appearance96:{gender:'masculino'},equipment:{head:{def:18},coat:{def:151},weapon:{def:0}},
    cosmetics:{equipped:{head:'straw-hat-v3',coat:'east-blue-vest'}}};
  const before=JSON.stringify(player),state=Runtime.projectState(player,{});
  assert.equal(state.selection.head,'none');assert.equal(state.selection.coat,'none');
  assert.equal(state.selection.weapon,'0');
  assert.equal(state.selection.hair,'none','a visible cosmetic hat occludes the modular hair');
  assert.deepEqual(state.cosmeticSelection,{head:'straw-hat-v3',coat:'east-blue-vest'});
  const hidden=Runtime.projectState({...player,preferences:{hideHeadgear:true}},{});
  assert.deepEqual(hidden.cosmeticSelection,{coat:'east-blue-vest'});
  assert.equal(JSON.stringify(player),before);
});

test('a cosmetic hat follows the same final fall rotation as the defeated body',async()=>{
  const manifest=renderFixture();
  manifest.rig.skeletons=JSON.parse(fs.readFileSync(__dirname+'/assets/player-v6/manifest.json','utf8')).rig.skeletons;
  const runtime=Runtime.create({manifest,profile:'desktop',createCanvas,loadImage:async(url)=>{
    const hat=url.includes('/player-cosmetics/'),canvas=createCanvas(hat?512:64,hat?512:64),ctx=canvas.getContext('2d');
    ctx.fillStyle=hat?'#ff0000':'#000000';ctx.fillRect(hat?196:0,hat?80:0,hat?120:64,hat?24:64);return canvas;
  }});
  const actor={classId:'sword',equipment:{},cosmetics:{equipped:{head:'straw-hat-v3'}}};
  for(const direction of ['south','north','east','west']){
    await runtime.prepare(actor,{direction,action:'death'});
    const canvas=createCanvas(600,400),ctx=canvas.getContext('2d');
    assert.equal(runtime.draw(ctx,actor,{direction,action:'death',progress:1,x:300,y:240,scale:2}),true,runtime.snapshot().error);
    const pixels=ctx.getImageData(0,0,600,400).data;let l=600,r=-1,t=400,b=-1;
    for(let y=0;y<400;y++)for(let x=0;x<600;x++){const i=(y*600+x)*4;if(pixels[i]>180&&pixels[i+1]<20&&pixels[i+3]>128){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}}
    assert.ok(r>=l,'the hat remains visible after the fall: '+direction);
    assert.ok(b-t>(r-l)*1.7,'the hat must rotate with the head: '+direction);
  }
});

test('a loaded body cannot publish a newly selected costume before its decoration is ready',async()=>{
  let release;const wait=new Promise(resolve=>{release=resolve;});
  const runtime=Runtime.create({manifest:renderFixture(),profile:'mobile',createCanvas,
    loadImage:async()=>{const c=createCanvas(64,64);c.getContext('2d').fillRect(0,0,64,64);return c;},
    prepareDecoration:()=>wait,decorateFrame:()=>({bounds:[500,300,600,330]})});
  const player={classId:'sword',equipment:{}};await runtime.prepare(player);
  assert.equal(runtime.canDraw(player,{}),true);
  const costume={cosmeticSelection:{head:'straw-hat-v3'}};
  const pending=runtime.prepare(player,costume);await Promise.resolve();
  assert.equal(runtime.canDraw(player,costume),false);
  release();assert.equal(await pending,true);
  assert.equal(runtime.canDraw(player,costume),true);
});

test('the production cosmetic art changes the V6 pixels in every direction without changing the saved actor',async()=>{
  const {loadImage}=require('@napi-rs/canvas'),{fileURLToPath,pathToFileURL}=require('node:url');
  const manifest=JSON.parse(fs.readFileSync(__dirname+'/assets/player-v6/manifest.json','utf8'));
  let loads=0;
  const runtime=Runtime.create({manifest,baseURL:pathToFileURL(__dirname+'/').href,profile:'mobile',createCanvas,
    loadImage:async url=>{loads++;return loadImage(fileURLToPath(url));}});
  const player={id:'cosmetic-actor',classId:'sword',appearance96:{gender:'masculino',hairStyle:'hair-wavy'},equipment:{}};
  const render=(actor,direction,extra={})=>{const canvas=createCanvas(240,260);assert.equal(runtime.draw(canvas.getContext('2d'),actor,
    {direction,x:120,y:235,scale:1.8,...extra}),true,runtime.snapshot().error);return canvas;};
  for(const direction of ['south','north','east','west']){
    assert.equal(await runtime.prepare(player,{direction}),true);
    const base=render(player,direction).toBuffer('image/png');
    for(const id of ['straw-hat-v3',...MareCosmetics.demoIds]){
      const actor={...player,cosmetics:{equipped:{[MareCosmetics.get(id).slot]:id}}},before=JSON.stringify(actor);
      assert.equal(await runtime.prepare(actor,{direction}),true,runtime.snapshot().error);
      const painted=render(actor,direction);
      assert.notDeepEqual(painted.toBuffer('image/png'),base,id+' must remain visible in '+direction);
      const preparedLoads=loads;render(actor,direction);assert.equal(loads,preparedLoads,'a cached costume cannot reload its art');
      assert.equal(JSON.stringify(actor),before);
    }
    const hidden={...player,cosmetics:{equipped:{head:'straw-hat-v3'}},preferences:{hideHeadgear:true}};
    await runtime.prepare(hidden,{direction});
    assert.deepEqual(render(hidden,direction).toBuffer('image/png'),base,'hiding the cosmetic keeps the original hair in '+direction);
  }
});

test('a failed cosmetic image is retried only after an explicit visual retry',async()=>{
  let unavailable=true,downloads=0;
  const runtime=Runtime.create({manifest:renderFixture(),profile:'mobile',createCanvas,loadImage:async url=>{
    const hat=url.includes('/player-cosmetics/');if(hat){downloads++;if(unavailable)throw Error('temporary hat failure');}
    const canvas=createCanvas(hat?512:64,hat?512:64);canvas.getContext('2d').fillRect(0,0,canvas.width,canvas.height);return canvas;
  }});
  const actor={classId:'sword',equipment:{},cosmetics:{equipped:{head:'straw-hat-v3'}}};
  assert.equal(await runtime.prepare(actor),false);assert.equal(runtime.canDraw(actor),false);
  assert.equal(await runtime.prepare(actor),false);assert.equal(downloads,1,'render frames must not cause a retry download loop');
  unavailable=false;assert.equal(runtime.retry?.(),true);
  assert.equal(await runtime.prepare(actor),true);assert.equal(downloads,2);assert.equal(runtime.canDraw(actor),true);
});
