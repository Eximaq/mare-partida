const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..'));
const ASSETS=path.resolve(process.env.HD_ASSET_ROOT||ROOT);
const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd','player-rework-skin-hd',
 'player-rework-female-head-palette-data','player-rework-female-head-materials','player-rework-female-hair-parts-hd',
 'player-rework-female-shared-appearance-hd','player-rework-female-base-garment-hd','player-rework-female-body-skin-hd',
 'player-rework-female-atomic-north-hd','player-rework-female-atomic-weapon-hd','player-rework-female-signed-garment-hd',
 'player-rework-female-shared-base-hd'])require(path.join(ROOT,file+'.js'));
const Appearance=require(path.join(ROOT,'character-appearance.js'));
const world=require(path.join(ROOT,'paper-doll-96-lobby.js'));
const json=file=>{const p=path.join(ASSETS,file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
const weapons=json('tools/paper-doll-96-v3/weapons.json');
const classes={sword:0,brawler:2,gunner:4,rogue:12,cyborg:14,strategist:16,healer:31};
const directions=['north','south','east','west'];
const boots=[8,9,134,141,148,155,162,169,176,183];
const actor=(classId,gender,equipment)=>Appearance.commit({classId,equipment:Object.fromEntries(
 Object.entries(equipment).map(([slot,def])=>[slot,{def}]))},
 {gender,skinColor:'light',hairColor:'black',eyeColor:'blue',hairStyle:'original',eyeStyle:'original'},()=>true);
const options=(direction,weaponless=true)=>({action:'attack-unarmed',direction,weaponless,freeHandPower:weaponless,consumer:'world'});
function selected(api,player,o){return world.selectWorldHDOnly(api,weapons,player,o);}
function complete(record,equipment,label){
 assert.ok(record,label+' must resolve a native world pose');
 assert.deepEqual(record.omitted||[],[],label+' must retain each visible item');
 assert.deepEqual(record.unsupported||[],[]);
 for(const [slot,item]of Object.entries(equipment)){
  assert.equal(record.slotRoutes?.[slot]?.item,item,label+'/'+slot+' identity');
  assert.equal(record.slotRoutes?.[slot]?.quality,'hd',label+'/'+slot+' source ownership');
 }
 assert.equal(record.slotRoutes?.weapon,undefined,label+' must keep the temporary free hand pose');
}

test('a cold fruit punch retains its boots before any armed punch warms the pose cache',async()=>{
 const api=make();await api.ready;
 const player=actor('gunner','masculino',{weapon:4,boots:8}),saved=JSON.stringify(player);
 complete(selected(api,player,options('north')),{boots:8},'cold gunner fruit punch');
 assert.equal(JSON.stringify(player),saved,'render selection must not change the equipped weapon or boots');
});

test('free hand boots are independent of class and whether the hidden or visible weapon was requested first',async()=>{
 const api=make();await api.ready;
 for(const [classId,weapon]of Object.entries(classes))for(const gender of ['masculino','feminino']){
  for(const boot of boots)for(const direction of directions){
   const player=actor(classId,gender,{weapon,boots:boot}),saved=JSON.stringify(player),label=[classId,gender,boot,direction].join('/');
   // Each class/body/item/direction reaches the receiver with free hands first.
   complete(selected(api,player,options(direction)),{boots:boot},label+' cold');
   const unarmed={...player,equipment:{boots:player.equipment.boots}};
   complete(selected(api,unarmed,options(direction,false)),{boots:boot},label+' ordinary unarmed');
   complete(selected(api,player,options(direction)),{boots:boot},label+' warm');
   assert.equal(JSON.stringify(player),saved,label+' must preserve the save');
  }
 }
});

test('an armed punch warmed first cannot change subsequent free hand equipment coverage',async()=>{
 const api=make();await api.ready;
 for(const classId of ['brawler','cyborg'])for(const gender of ['masculino','feminino'])for(const direction of directions){
  const player=actor(classId,gender,{weapon:classes[classId],boots:155});
  const armed=selected(api,player,options(direction,false));
  assert.ok(armed);assert.deepEqual(armed.omitted||[],[]);
  assert.equal(armed.slotRoutes?.weapon?.item,classes[classId]);
  complete(selected(api,player,options(direction)),{boots:155},[classId,gender,direction].join('/'));
 }
});

test('real dressed male and female fruit frames match the approved unarmed pose in all eight phases',async()=>{
 const api=make();await api.ready;
 for(const gender of ['masculino','feminino'])for(const clothing of [{boots:8,coat:151,legs:21},{boots:155,coat:151,legs:22}]){
  for(const direction of directions){
   const fruit=actor('gunner',gender,{weapon:4,...clothing}),ordinary=actor('brawler',gender,clothing);
   const saved=JSON.stringify(fruit),images=[];
   for(const [player,o]of [[fruit,options(direction)],[ordinary,options(direction,false)]]){
    const source=selected(api,player,o),label=[gender,clothing.boots,direction,player.classId].join('/');
    complete(source,clothing,label);
    const bundle=await api.prepareConfiguration([{player,options:o}],{resolve:pose=>({...pose,source})});
    try{
     const frames=[];
     for(let frame=0;frame<8;frame++){
      const canvas=cv.createCanvas(640,640),ctx=canvas.getContext('2d');
      const info=bundle.drawNative(ctx,{...o,progress:(frame+.1)/8});
      assert.ok(info,label+' must draw its real PNG layers');
      const pixels=Buffer.from(ctx.getImageData(0,0,640,640).data);
      assert.ok(pixels.some((value,index)=>index%4===3&&value),label+' cannot be blank');
      frames.push(pixels);canvas.width=1;
     }
     images.push(frames);
    }finally{bundle.release();}
   }
   for(let frame=0;frame<8;frame++)assert.ok(images[0][frame].equals(images[1][frame]),
    [gender,clothing.boots,direction,frame].join('/')+' must preserve the exact approved pixels');
   assert.ok(images[0].slice(1).some(frame=>!frame.equals(images[0][0])),'the eight-phase comparison must include actual movement');
   assert.equal(JSON.stringify(fruit),saved,'pixel rendering must retain the equipped gun and character');
  }
 }
});

test('free hand clothing normalization still refuses unknown or variant boots and preserves armed firearm routing',async()=>{
 const api=make();await api.ready;
 for(const gender of ['masculino','feminino']){
  for(const badBoot of [{def:999999},{def:8,variant:'unapproved'}]){
   const player=actor('gunner',gender,{weapon:4});player.equipment.boots=badBoot;
   const record=selected(api,player,options('north'));
   assert.notEqual(record?.slotRoutes?.boots?.quality,'hd','an unsupported item or variant cannot acquire an owned source');
  }
  const player=actor('gunner',gender,{weapon:4});
  const record=selected(api,player,{action:'attack',direction:'north',consumer:'world'});
  assert.ok(record);assert.deepEqual(record.omitted||[],[]);
  assert.equal(record.slotRoutes?.weapon?.item,4);
  assert.equal(record.resolvedAction??record.action,'attack-firearm');
 }
});

test('cold free hand idle retains signed gloves in the pose used to prewarm a fruit cast',async()=>{
 const api=make();await api.ready;
 for(const [classId,weapon]of Object.entries(classes))for(const gender of ['masculino','feminino']){
  for(const gloves of [25,26])for(const direction of directions){
   const clothing={gloves,coat:151,legs:21,boots:8};
   const player=actor(classId,gender,{weapon,...clothing}),saved=JSON.stringify(player);
   const idle={...options(direction),action:'idle',freeHandPower:false};
   complete(selected(api,player,idle),clothing,[classId,gender,gloves,direction,'free hand idle'].join('/'));
   assert.equal(JSON.stringify(player),saved,'warming must retain the actual equipment');
  }
 }
 for(const gender of ['masculino','feminino'])for(const gloves of [25,26])for(const boot of [8,148,155])for(const direction of directions){
  const clothing={gloves,coat:151,legs:21,boots:boot},player=actor('gunner',gender,{weapon:4,...clothing});
  complete(selected(api,player,{...options(direction),action:'idle',freeHandPower:false}),clothing,
   [gender,gloves,boot,direction].join('/'));
 }
 for(const invalid of [{def:999999},{def:25,variant:'unapproved'}]){
  const player=actor('gunner','masculino',{weapon:4});player.equipment.gloves=invalid;
  const record=selected(api,player,{...options('north'),action:'idle',freeHandPower:false});
  assert.notEqual(record?.slotRoutes?.gloves?.quality,'hd');
 }
});

test('real free hand idle pixels preserve gloves and clothing for the equipped Mosquete warmup',async()=>{
 const api=make();await api.ready;
 for(const gender of ['masculino','feminino'])for(const gloves of [25,26])for(const boots of [8,148,155])for(const direction of directions){
  const clothing={gloves,coat:151,legs:21,boots},player=actor('gunner',gender,{weapon:4,...clothing});
  const original=JSON.stringify(player),frames=[];
  for(const weaponless of [true,false]){
   const p=weaponless?player:{...player,equipment:Object.fromEntries(Object.entries(player.equipment).filter(([slot])=>slot!=='weapon'))};
   const o={...options(direction,weaponless),action:'idle',freeHandPower:false};
   const source=selected(api,p,o);complete(source,clothing,[gender,gloves,boots,direction].join('/'));
   const bundle=await api.prepareConfiguration([{player:p,options:o}],{resolve:pose=>({...pose,source})});
   try{
    const canvas=cv.createCanvas(640,640),ctx=canvas.getContext('2d');
    assert.ok(bundle.drawNative(ctx,{...o,progress:0}));
    const pixels=Buffer.from(ctx.getImageData(0,0,640,640).data);
    assert.ok(pixels.some((value,index)=>index%4===3&&value),'idle cannot be blank');
    frames.push(pixels);canvas.width=1;
   }finally{bundle.release();}
  }
  assert.ok(frames[0].equals(frames[1]),[gender,gloves,boots,direction].join('/')+' warmup must use the existing unarmed pixels');
  assert.equal(JSON.stringify(player),original);
 }
});
