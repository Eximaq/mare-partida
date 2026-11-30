'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=process.env.REWORK_REPO_ROOT||path.resolve(__dirname,'..'),runtime=file=>require(path.join(ROOT,file));
global.MareHDPosition=runtime('hd-position.js');const {make,cv}=runtime('tests/rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js','player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js','player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js','player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])runtime(file);
const HP=global.MareHDPosition,world=runtime('paper-doll-96-lobby.js'),weapons=runtime('tools/paper-doll-96-v3/weapons.json'),load=runtime('tools/rework-hd-test-loader.cjs').create(ROOT);
const read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
let create=make;if(process.env.REWORK_RUNTIME_FIXTURE){const Module=require('node:module'),file=path.join(ROOT,'player-rework-native-hd.js'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.REWORK_RUNTIME_FIXTURE,'utf8'),file);create=o=>m.exports.create(o);}
const api=create({fetchJSON:async f=>read(f),loadImage:p=>load(p),makeCanvas:cv.createCanvas}),ready=(async()=>{await api.ready;await api.warmSwordCheckpoint();})();
const skin=(p,i)=>p[i+3]>200&&p[i]>120&&p[i]>p[i+1]*1.1&&p[i+1]>p[i+2]*1.1&&p[i+2]>40;
async function frame(coat,direction,gender,f,weapon){
 const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:gender==='feminino'?'hair-bob':'original'}),equipment:{legs:{def:22},boots:{def:148},...(coat?{coat:{def:coat}}:{}),...(weapon?{weapon:{def:weapon}}:{})}},options={consumer:'world',action:'attack-unarmed',direction},source=world.selectWorldHDOnly(api,weapons,player,options);assert.deepEqual(source.omitted,[]);if(gender==='feminino')assert(source.femaleSharedBase);
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});try{const view=bundle.positionView(options);assert.deepEqual(view.set(HP.empty(),false),[]);const c=view.frame(f).canvas;assert.equal(c.width,640);return Buffer.from(c.getContext('2d').getImageData(0,0,640,640).data);}finally{bundle.release();global.gc?.();}
}
function observed(bare,dressed,direction,box){let sampled=0,visible=0;for(let y=box[1];y<box[3];y++)for(let x=box[0];x<box[2];x++){const i=(y*640+(direction==='east'?x:639-x))*4;if(!skin(bare,i))continue;sampled++;if(bare.readUInt32LE(i)===dressed.readUInt32LE(i))visible++;}return {sampled,visible};}
test('six full sleeves follow the extended lateral punch arm on the shared bodies',async()=>{await ready;
 for(const direction of ['east','west'])for(const gender of ['masculino','feminino']){const bare=await frame(null,direction,'masculino',4);
  for(const coat of [130,137,144,158,165,179]){const q=observed(bare,await frame(coat,direction,gender,4),direction,[350,254,400,272]);assert(q.sampled>500);assert(q.visible<=2,JSON.stringify({coat,direction,gender,...q})+' forearm must stay inside the long sleeve');}
 }
});
test('short sleeves retain their exposed foreground forearm during the cross-body punch',async()=>{await ready;
 // The female unequipped receiver has its own mandatory base shirt. Compare
 // the equipped bodies against their shared bare arm, not that base garment.
 for(const direction of ['east','west'])for(const gender of ['masculino','feminino']){const bare=await frame(null,direction,'masculino',3);
  for(const coat of [6,7]){const q=observed(bare,await frame(coat,direction,gender,3),direction,[326,280,348,291]);assert(q.sampled>180);assert(q.visible>=q.sampled-2,JSON.stringify({coat,direction,gender,...q})+' the shirt must not occlude the bare forearm');}
 }
});
test('the registered knuckle2 shares the same sleeve path without replacing its hardware',async()=>{await ready;
 for(const direction of ['east','west']){const bare=await frame(null,direction,'masculino',4,2);for(const coat of [6,130]){const dressed=await frame(coat,direction,'masculino',4,2),q=observed(bare,dressed,direction,[350,254,398,272]);assert(q.sampled>400);if(coat===130)assert(q.visible<=2,JSON.stringify({coat,direction,...q})+' armed forearm must be clothed');else assert(q.visible>350,'short sleeve leaves the distal arm exposed');
  // The signed knuckle at the striking hand remains exactly the bare setup.
  const actor={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender:'masculino',skinColor:'light',hairStyle:'original',hairColor:'black'}),equipment:{weapon:{def:2},legs:{def:22},boots:{def:148}}},source=world.selectWorldHDOnly(api,weapons,actor,{consumer:'world',action:'attack-unarmed',direction}),im=await load(source.wardrobeGrip.ops[4][0].asset),owner=cv.createCanvas(640,640);owner.getContext('2d').drawImage(im,0,0);const mask=owner.getContext('2d').getImageData(0,0,640,640).data;let metal=0;
  for(let y=248;y<284;y++)for(let x=414;x<438;x++){const i=(y*640+(direction==='east'?x:639-x))*4;if(mask[i+3]!==255)continue;metal++;assert.equal(dressed.readUInt32LE(i),bare.readUInt32LE(i),'preserve the original knuckle pixels');}assert(metal>30);
 }}
});
test('the bent upper sleeve stays closed and the cape edge remains on the torso',async()=>{await ready;
 for(const direction of ['east','west'])for(const f of [2,5]){const bare=await frame(null,direction,'masculino',f),coat=await frame(130,direction,'masculino',f),q=observed(bare,coat,direction,[260,240,314,299]);assert(q.sampled>600);assert(q.visible<=2,JSON.stringify({coat:130,direction,f,...q})+' bent upper arm must stay inside its own fabric');}
 const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender:'masculino',skinColor:'light',hairStyle:'original',hairColor:'black'}),equipment:{coat:{def:144},legs:{def:22},boots:{def:148}}},source=world.selectWorldHDOnly(api,weapons,player,{consumer:'world',action:'attack-unarmed',direction:'east'}),part=source.pack.directions.east.layers.find(l=>l.id==='coat144-upper-RIGHT-lower'),own=await load('tools/rework-modular-outfits-hd/assets/'+part.source+'.png'),domain=cv.createCanvas(640,640);domain.getContext('2d').drawImage(own,64,64);const mask=domain.getContext('2d').getImageData(0,0,640,640).data;
 // This authored cape is alpha252/253, including its interior. Its tiny
 // transparent remainder sees a different underlying arm in each phase.
 for(const direction of ['east','west']){const rest=await frame(144,direction,'masculino',0),punch=await frame(144,direction,'masculino',4);let protectedPixels=0;for(let y=298;y<320;y++)for(let x=287;x<299;x++){const alpha=mask[(y*640+x)*4+3];if(alpha<252)continue;protectedPixels++;const i=(y*640+(direction==='east'?x:639-x))*4;for(let k=0;k<4;k++)assert(Math.abs(punch[i+k]-rest[i+k])<=256-alpha,'the source-owned cape must remain fixed within its transparent remainder');}assert.equal(protectedPixels,264);}
});
