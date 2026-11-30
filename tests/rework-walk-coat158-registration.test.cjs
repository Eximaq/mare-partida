'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..');
global.MareHDPosition=require('../hd-position.js');
const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])require(path.join(ROOT,file));
const HP=global.MareHDPosition,world=require('../paper-doll-96-lobby.js'),weapons=require('../tools/paper-doll-96-v3/weapons.json');
const compositor=require('../tools/rework-accessories/vendor/compositor.js'),load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
const read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
const copy=image=>{const c=cv.createCanvas(image.width,image.height);c.getContext('2d').drawImage(image,0,0);return c;};
const rgba=image=>Buffer.from(image.getContext('2d').getImageData(0,0,image.width,image.height).data);
const skin=(p,i)=>p[i+3]>200&&p[i]>120&&p[i]>p[i+1]*1.1&&p[i+1]>p[i+2]*1.1&&p[i+2]>40;

test('coat158 west walk closes the forearm and torso cutout using its own cloth on both bodies',async()=>{
 const sources=new Map();let observed=null;const originalLayer=HP.layer;
 HP.layer=function(ctx,l,image,args){
  if(observed&&l.id==='handNear'&&!observed.arm)observed.arm=copy(image);
  if(observed&&['coat158-upper-core','coat158-upper-hem','coat158-lower-tail'].includes(l.id)){
   const stock=sources.get(l.source);assert(stock,'the original registered cloth source remains loaded');
   const current=copy(image),a=rgba(current),b=rgba(stock);current.width=current.height=1;
   if(l.id==='coat158-upper-core'){
    for(let i=3;i<b.length;i+=4)if(b[i]===255)assert.equal(a.readUInt32LE(i-3),b.readUInt32LE(i-3),'retain the opaque original torso and belt');
    observed.cores++;
   }else assert(a.equals(b),'retain the original hem and cape');
  }
  return originalLayer.call(this,ctx,l,image,args);
 };
 let create=make;
 if(process.env.REWORK_RUNTIME_FIXTURE){const Module=require('node:module'),filename=path.join(ROOT,'player-rework-native-hd.js'),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.REWORK_RUNTIME_FIXTURE,'utf8'),filename);create=o=>m.exports.create(o);}
 const api=create({fetchJSON:async f=>read(f),loadImage:async f=>{const im=await load(f),hash=/([a-f0-9]{64})\.png$/.exec(f)?.[1];if(hash)sources.set(hash,copy(im));return im;},makeCanvas:cv.createCanvas});
 const bodies=new Map();
 try{
  await api.ready;await api.warmSwordCheckpoint();
  for(const gender of ['masculino','feminino']){
   // Exercise the shared entry with both trouser and sleeve registration active.
   const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairStyle:gender==='feminino'?'hair-bob':'original'}),equipment:{coat:{def:158},legs:{def:133},boots:{def:148},gloves:{def:159}}};
   const options={consumer:'world',action:'walk',direction:'west'},source=world.selectWorldHDOnly(api,weapons,player,options),d=source.pack.directions.west;
   assert.deepEqual(source.omitted,[]);if(gender==='feminino')assert(source.femaleSharedBase);
   observed={arm:null,cores:0};const inspected=observed;
   const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
   try{
    const view=bundle.positionView(options);assert.deepEqual(view.set(HP.empty(),false),[]);assert(inspected.arm);
    const torsoPixels=[];
    for(let frame=0;frame<16;frame++){
     const result=rgba(view.frame(frame).canvas),arm=compositor.plan(source.pack,'west',frame).find(l=>l.id==='handNear');
     const native=cv.createCanvas(512,512),c=native.getContext('2d'),m=arm.matrix;c.imageSmoothingEnabled=false;c.setTransform(m[0],m[1],m[2],m[3],m[4]*4,m[5]*4);c.drawImage(inspected.arm,0,0);const body=rgba(native);native.width=native.height=1;
     const p=d.poses[frame],a=p['RIGHT ELBOW'],b=p['RIGHT ARM'],dx=(b.x-a.x)*4,dy=(b.y-a.y)*4,len2=dx*dx+dy*dy;
     let sampled=0,exposed=0;
     for(let y=220;y<285;y++)for(let x=220;x<295;x++){
      const u=x-a.x*4,v=y-a.y*4,t=(u*dx+v*dy)/len2,dist=Math.abs(u*dy-v*dx)/Math.sqrt(len2),i=(y*512+x)*4,j=(y*512+511-x)*4;
      if(t<.12||t>.76||dist>4||!skin(body,i))continue;sampled++;if(body.readUInt32LE(i)===result.readUInt32LE(j))exposed++;
     }
     assert(sampled>150,'the observation window contains the real forearm');
     assert(exposed<=2,'the sleeve covers its anatomical forearm '+JSON.stringify({gender,frame,sampled,exposed}));
     torsoPixels.push(Buffer.from(result.subarray(200*512*4,315*512*4)));
    }
    assert(inspected.cores>=16,'preserve original torso pixels throughout the cycle');bodies.set(gender,torsoPixels);
   }finally{observed=null;inspected.arm.width=inspected.arm.height=1;bundle.release();global.gc?.();}
  }
  for(let f=0;f<16;f++)assert(bodies.get('masculino')[f].equals(bodies.get('feminino')[f]),'shared sleeve, belt and lower torso match in phase '+f);
 }finally{observed=null;HP.layer=originalLayer;for(const im of sources.values())im.width=im.height=1;}
});
