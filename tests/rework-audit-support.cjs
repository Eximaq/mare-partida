'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const ROOT=path.resolve(process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..'));
const ASSET_ROOT=path.resolve(process.env.HD_ASSET_ROOT||ROOT);
const from=p=>require(path.join(ROOT,p));
global.MareHDPosition=from('hd-position.js');
const {make,cv}=from('tests/rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-eye-styles-hd.js','player-rework-original-hair-helmets-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])from(file);
const json=file=>{const p=[path.join(ROOT,file),path.join(ASSET_ROOT,file),path.join(ASSET_ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
const load=require(path.join(ASSET_ROOT,'tools/rework-hd-test-loader.cjs')).create(ASSET_ROOT);
const loadImage=p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p);
const api=make({fetchJSON:async f=>json(f),loadImage});
const world=from('paper-doll-96-lobby.js'),weapons=json('tools/paper-doll-96-v3/weapons.json'),positions=json('hd-position-approved.json');
const items=from('item-catalog.js').create({forge:from('forge-system.js'),prison:from('prison-system.js'),haki:from('haki-system.js'),akuma:from('akuma-system.js'),hakiProgression:from('haki-progression.js')}).items;
const hash=p=>crypto.createHash('sha256').update(p).digest('hex');
async function ready(){await api.ready; if(api.snapshot().state!=='ready')throw Error(JSON.stringify(api.snapshot()));await api.warmSwordCheckpoint();}
function actor(equipment,gender='masculino',look={}){return {classId:equipment.weapon==null?'brawler':items[equipment.weapon].type,appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:gender==='feminino'?'hair-bob':'original',...look}),equipment:Object.fromEntries(Object.entries(equipment).filter(([,v])=>v!=null).map(([k,v])=>[k,{def:v}]))};}
async function prepare(equipment,action,direction,gender='masculino',look={}){
 const player=actor(equipment,gender,look),options={consumer:'world',action,direction},source=world.selectWorldHDOnly(api,weapons,player,options);
 if(!source)throw Error('Unresolved '+JSON.stringify({equipment,action,direction,gender}));
 if(gender==='feminino'&&!source.femaleSharedBase)throw Error('Not shared female route');
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})}),v=bundle.positionView(options);
 if(!v)throw Error('No position view');const positionIssues=v.set(positions,false);
 return {player,options,source,bundle,v,positionIssues};
}
function bounds(canvas){const a=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,w=canvas.width;let x0=w,y0=canvas.height,x1=-1,y1=-1;for(let i=3;i<a.length;i+=4)if(a[i]){let p=(i-3)/4,x=p%w,y=Math.floor(p/w);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return x1<0?null:[x0,y0,x1+1,y1+1];}
function frame640(view,frame){const out=view.frame(frame),canvas=cv.createCanvas(640,640);canvas.getContext('2d').drawImage(out.canvas,320-out.info.pivot.x,512-out.info.pivot.y);return canvas;}
module.exports={frame640,loadImage,ASSET_ROOT,ROOT,from,api,cv,fs,path,json,world,weapons,positions,items,hash,ready,actor,prepare,bounds};
