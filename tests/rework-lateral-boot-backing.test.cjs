'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto'),Module=require('node:module');
const ROOT=process.env.HD_BOOT_BACKING_ROOT||path.resolve(__dirname,'..');
const baseline=process.env.HD_BOOT_BACKING_BASELINE,candidate=process.env.HD_BOOT_BACKING_CANDIDATE;
if(baseline||candidate)for(const name of ['hd-position.js','player-rework-base-hd.js','player-rework-native-hd.js','player-rework-weapon-carry-hd.js']){
 const changed=['player-rework-base-hd.js','player-rework-weapon-carry-hd.js'].includes(name),source=candidate&&changed?path.join(candidate,name.replace('.js','.candidate.js')):baseline?path.join(baseline,name):null;
 if(!source)continue;const file=path.join(ROOT,name),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(source,'utf8'),file);m.loaded=true;require.cache[file]=m;
}
const from=file=>require(path.join(ROOT,file));global.MareHDPosition=from('hd-position.js');
const {make,cv}=from('tests/rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])from(file);
const world=from('paper-doll-96-lobby.js'),weapons=from('tools/paper-doll-96-v3/weapons.json'),load=from('tools/rework-hd-test-loader.cjs').create(ROOT);
const read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
// Signed pixels from the reviewed native gait: detached backing, useful ankle
// filling, and the visible authored sole. These checks do not recreate the mask.
const fixture={"cases":[{"boot":176,"frame":11,"residue":[[230,438],[231,440],[228,443]],"preservedAnkle":[[270,414,[32,18,12,255]],[268,419,[28,16,10,255]],[266,424,[29,15,9,255]]],"preservedSole":[[220,425,[49,30,31,248]],[255,459,[55,33,33,253]]]},{"boot":176,"frame":13,"residue":[[212,440],[212,446],[209,449]],"preservedAnkle":[],"preservedSole":[[282,450,[29,12,9,208]],[199,444,[26,10,7,246]]]},{"boot":183,"frame":11,"residue":[[232,437],[232,438],[228,441]],"preservedAnkle":[[268,412,[199,122,19,255]],[268,413,[199,122,19,255]],[268,414,[199,122,19,255]]],"preservedSole":[[216,427,[27,12,6,245]],[246,458,[23,9,6,250]]]},{"boot":183,"frame":13,"residue":[[272,415],[264,421],[262,425]],"preservedAnkle":[[221,390,[25,9,6,255]],[215,398,[28,9,6,255]]],"preservedSole":[[263,450,[37,16,9,246]],[207,439,[32,12,8,229]]]}],"controls":[{"boot":141,"legs":140,"hash":"ef81939eaf7b089b00f0175d0312be6e149641c1067c87a04770e49205f0bb7f"},{"boot":155,"legs":154,"hash":"f4f881518e3173b1212302c24681e6ea77e15e9852d92f1f578db0d6410431ae"},{"boot":169,"legs":168,"hash":"301699b331ba6922ebf912bcd386f86e06119fc8df89c9cef0365df6b2f427ca"}],"targets":{"176":[{"receiver":"512x512@256,448@097fc3361af979ff","part":"foot:near","source":"129d7ab3c140b3b6912cb8bc3fed3e091433df2b77605911d8753cd2093211b1"},{"receiver":"512x512@256,448@097fc3361af979ff","part":"foot:far","source":"2d43e303765c1def475e1789a8cddaaa9ae6cd350db3c8dd08acbd525c5b1a60"}],"183":[{"receiver":"512x512@256,448@3ef6a9dab4397bff","part":"foot:near","source":"bbc5d100fdcbee0a90716f85404ba5c142fa8674833645fdd10cafc7efc2ef3f"},{"receiver":"512x512@256,448@3ef6a9dab4397bff","part":"foot:far","source":"3427b4d5c4f8f189fea0c05da132883da3776734d4a8f5b8ea151b97aa03c38b"}]}};

// Reproduced with the signed 0a42bdde runtime and pose: the Windows x64
// canvas backend rounds the edge of this one control differently.
const controlHash=control=>process.platform==='win32'&&process.arch==='x64'&&control.boot===169
 ?'6a303281941210e84d518c985de3b4f203b74061ee73e1ea1890c7454fc81bd9':control.hash;

test('lateral backing stays supported without changing the ankle, sole or saved foot targets',async()=>{
 const api=make({fetchJSON:async file=>read(file),loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});await api.ready;await api.warmSwordCheckpoint();
 const manifest=process.env.HD_BOOT_POSITIONS?JSON.parse(fs.readFileSync(process.env.HD_BOOT_POSITIONS)):read('hd-position-approved.json'),failures=[],male=new Map();
 // Pixel samples were signed before phase adjustments in 3b876535. Keep the
 // original pose for this backing check; the fit suite checks the current pose.
 const identity=row=>JSON.stringify([row.body,row.action,row.direction,row.weapon,row.receiver,row.slot,row.item,row.part,row.source,row.range??null]);
 const signed=new Map(require('./fixtures/lateral-boot-backing-positions.json').records.map(row=>[identity(row),row]));
 const backing={...manifest,records:manifest.records.map(row=>signed.get(identity(row))??row)};
 const check=(fn)=>{try{fn();}catch(e){failures.push(e.message);}};
 async function prepare(boot,legs,gender,weapon){const options={consumer:'world',action:'walk',direction:'west'},player={classId:weapon==null?'brawler':'sword',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairStyle:'original'}),equipment:{coat:{def:6},legs:{def:legs},boots:{def:boot},gloves:{def:25},...(weapon==null?{}:{weapon:{def:weapon}})}};
  const source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
  const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})}),view=bundle.positionView(options);assert.deepEqual(view.set(manifest,false),[]);return{bundle,view};}
 const cases=[{boot:176,legs:175,gender:'masculino',weapon:0},{boot:176,legs:175,gender:'feminino',weapon:0},{boot:183,legs:182,gender:'masculino',weapon:0},{boot:176,legs:175,gender:'masculino',weapon:null},{boot:176,legs:175,gender:'feminino',weapon:null}];
 for(const row of cases){const q=await prepare(row.boot,row.legs,row.gender,row.weapon),name=JSON.stringify(row);
  try{const identity=q.view.targets.filter(t=>t.slot==='boots'&&t.part.startsWith('foot:')).map(({part,receiver,source})=>({part,receiver,source})).sort((a,b)=>a.part.localeCompare(b.part));
   assert.deepEqual(identity,fixture.targets[row.boot].map(({part,receiver,source})=>({part,receiver,source})).sort((a,b)=>a.part.localeCompare(b.part)),'saved foot identity changed '+name);assert.equal(q.view.clock.length,16);
   assert.deepEqual(q.view.set(backing,false),[]);
   for(const sample of fixture.cases.filter(c=>c.boot===row.boot)){const o=q.view.frame(sample.frame),p=o.info.pivot,x=p.x-256,y=p.y-448,ctx=o.canvas.getContext('2d'),pixel=(a,b)=>Array.from(ctx.getImageData(x+a,y+b,1,1).data);
    for(const [a,b]of sample.residue)check(()=>assert.equal(pixel(a,b)[3],0,'detached backing '+name+' F'+sample.frame+' @'+[a,b]));
    for(const [a,b,rgba]of [...sample.preservedAnkle,...sample.preservedSole])check(()=>assert.deepEqual(pixel(a,b),rgba,'ankle/sole changed '+name+' F'+sample.frame+' @'+[a,b]));
    const lower=Buffer.from(ctx.getImageData(x,y+320,512,192).data),key=[row.boot,row.weapon,sample.frame].join('/');if(row.gender==='masculino')male.set(key,lower);else check(()=>assert.deepEqual(lower,male.get(key),'shared female lower pixels differ '+key));
   }
  }finally{q.bundle.release();}}
 for(const c of fixture.controls){const q=await prepare(c.boot,c.legs,'masculino',0);try{const o=q.view.frame(13),p=o.info.pivot,pixels=o.canvas.getContext('2d').getImageData(p.x-128,p.y-58,256,90).data;assert.equal(crypto.createHash('sha256').update(pixels).digest('hex'),controlHash(c),'unrelated boot changed '+c.boot);}finally{q.bundle.release();}}
 assert.deepEqual(failures,[],'backing regression: '+JSON.stringify(failures));
});
