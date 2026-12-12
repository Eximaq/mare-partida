'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const ROOT=path.resolve(__dirname,'..');
const expected={
 'wind-shot':'gunner','corsair-shot':'gunner','horizon-shot':'gunner','celestial-shot':'gunner',
 'iron-impact':'cyborg','pacifista-shot':'cyborg','hydraulic-impact':'cyborg','seraphim-shot':'cyborg',
 'monsoon-shot':'mage','thunder-shot':'mage','crimson-shot':'mage','calamity-shot':'mage',
 'drum-shot':'healer','sakura-shot':'healer','tides-shot':'healer','miracle-shot':'healer'
};
test('every ranged weapon style ships a matching WebP atlas with 32 visible distinct frames',async()=>{
 const env=vm.createContext({}),file=path.join(ROOT,'weapon-projectile-data.js');
 if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),env);
 const data=env.MareWeaponProjectileData||{styles:{},bindings:{},clips:{}};
 assert.deepEqual(Object.keys(data.styles).sort(),Object.keys(expected).sort(),'All sixteen equipped weapon styles need authored flight art.');
 const source=JSON.parse(fs.readFileSync(path.join(ROOT,'assets/effects/weapon-projectiles-v1/manifest.json'),'utf8'));
 assert.equal(JSON.stringify(data.clips),JSON.stringify(source.clips),'The browser must receive the exact authored frame geometry.');
 assert.equal(JSON.stringify(data.bindings),JSON.stringify(source.bindings));
 for(const[style,kind]of Object.entries(expected)){
  assert.equal(data.styles[style].kind,kind);assert.equal(data.styles[style].mode,kind==='cyborg'?'beam':'projectile');
  const clip=data.clips[data.bindings['weapon:'+style]];assert.ok(clip,style);assert.equal(clip.frames.length,32,style);
  const image=await loadImage(path.join(ROOT,clip.image));assert.deepEqual([image.width,image.height],Array.from(clip.sheet),style+' declared dimensions');
  const atlas=createCanvas(image.width,image.height),ctx=atlas.getContext('2d');ctx.drawImage(image,0,0);
  const hashes=new Set();
  for(const frame of clip.frames){
   assert.ok(frame.x>=0&&frame.y>=0&&frame.x+frame.w<=image.width&&frame.y+frame.h<=image.height,style+' packed rectangle');
   assert.ok(frame.durationMs>0,style+' positive frame duration');
   const pixels=ctx.getImageData(frame.x,frame.y,frame.w,frame.h).data;
   assert.ok(pixels.some((n,i)=>i%4===3&&n>0),style+' visible frame');
   hashes.add(crypto.createHash('sha256').update(pixels).digest('hex'));
  }
  assert.equal(hashes.size,32,style+' must animate with distinct authored poses');
  if(kind==='cyborg')assert.deepEqual(Array.from(clip.anchor),[0,clip.canvas[1]/2],style+' beam begins at the live muzzle');
 }
});
