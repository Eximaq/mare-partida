'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=process.env.REWORK_REPO_ROOT||path.resolve(__dirname,'..'),runtime=file=>require(path.join(ROOT,file));
global.MareHDPosition=runtime('hd-position.js');
const {make,cv}=runtime('tests/rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])runtime(file);
const HP=global.MareHDPosition,world=runtime('paper-doll-96-lobby.js'),weapons=runtime('tools/paper-doll-96-v3/weapons.json'),compositor=runtime('tools/rework-accessories/vendor/compositor.js'),load=runtime('tools/rework-hd-test-loader.cjs').create(ROOT);
const read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
const rgba=im=>Buffer.from(im.getContext('2d').getImageData(0,0,im.width,im.height).data);
const skin=(p,i)=>p[i+3]>200&&p[i]>120&&p[i]>p[i+1]*1.1&&p[i+1]>p[i+2]*1.1&&p[i+2]>40;

test('coat172 North punch retains its own torso, follows both arm endpoints and closes the inner sleeve on both bodies',async()=>{
 let body=null,observe=false;const originalLayer=HP.layer;
 HP.layer=function(ctx,l,image,args){if(observe&&l.id==='skin-arms-phase'){const c=cv.createCanvas(image.width,image.height);c.getContext('2d').drawImage(image,0,0);body=rgba(c);c.width=c.height=1;}return originalLayer.call(this,ctx,l,image,args);};
 let create=make;
 if(process.env.REWORK_RUNTIME_FIXTURE){const Module=require('node:module'),file=path.join(ROOT,'player-rework-native-hd.js'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.REWORK_RUNTIME_FIXTURE,'utf8'),file);create=o=>m.exports.create(o);}
 const api=create({fetchJSON:async f=>read(f),loadImage:p=>load(p),makeCanvas:cv.createCanvas}),bodies=[];
 try{
  await api.ready;await api.warmSwordCheckpoint();
  for(const gender of ['masculino','feminino']){
   const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:gender==='feminino'?'hair-bob':'original'}),equipment:{coat:{def:172},legs:{def:22},boots:{def:148},gloves:{def:173}}},options={consumer:'world',action:'attack-unarmed',direction:'north'},source=world.selectWorldHDOnly(api,weapons,player,options),d=source.pack.directions.north;
   assert.deepEqual(source.omitted,[]);if(gender==='feminino')assert(source.femaleSharedBase);
   for(const id of ['coat-front-core','coat-front-hem','coat-front-LEFT-upper','coat-front-LEFT-lower','coat-front-RIGHT-upper','coat-front-RIGHT-lower'])assert(d.layers.some(l=>l.id===id),'retain complete original coat panel '+id);
   const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
   try{
    const view=bundle.positionView(options);assert.deepEqual(view.set(read('hd-position-approved.json'),false),[]);const frames=[];
    for(let frame=0;frame<8;frame++){
     observe=true;body=null;const canvas=view.frame(frame).canvas,result=rgba(canvas);observe=false;assert(body,'observe the real anatomical punch raster');
     // The torso and the inner upper sleeve are cloth, not deliberately bare skin.
     for(const [label,x0,y0,x1,y1] of [['torso',291,268,345,313],['inner sleeve',263,279,274,295]]){
      let sampled=0,exposed=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*640+x)*4;if(!skin(body,i))continue;sampled++;if(body.readUInt32LE(i)===result.readUInt32LE(i))exposed++;}
      assert(sampled>0,label+' window intersects the actual body');assert(exposed<=1,label+' has no exposed anatomy '+JSON.stringify({gender,frame,sampled,exposed}));
     }
     // Test the observable articulation contract: the distal end of each sleeve
     // reaches the measured animated joint even when the arm is foreshortened.
     for(const layer of compositor.plan(source.pack,'north',frame).filter(l=>/^coat-front-(?:LEFT|RIGHT)-(?:upper|lower)$/.test(l.id))){
      const b=layer.binding.b,point=d.rest[b],target=d.poses[frame][b],m=layer.matrix,x=m[0]*point.x+m[2]*point.y+m[4],y=m[1]*point.x+m[3]*point.y+m[5];
      assert(Math.hypot(x-target.x,y-target.y)<1e-7,'sleeve reaches its animated joint '+layer.id+' F'+frame);
     }
     frames.push(Buffer.from(result.subarray(265*640*4,490*640*4)));
    }
    bodies.push(frames);
   }finally{observe=false;bundle.release();global.gc?.();}
  }
  for(let frame=0;frame<8;frame++)assert(bodies[0][frame].equals(bodies[1][frame]),'shared coat and lower body match in phase '+frame);
 }finally{observe=false;HP.layer=originalLayer;}
});
