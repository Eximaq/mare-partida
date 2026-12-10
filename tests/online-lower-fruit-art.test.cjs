'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const UI=require('../apps/account-client/game-ui.js'),repo=path.resolve(__dirname,'..'),S=Date.parse('2026-12-06T17:00:00Z')/1000;
const canvas=require('@napi-rs/canvas'),loaded=[];
function runtime(){
 assert(fs.existsSync(path.join(repo,'peer-fruit-art.js')),'remote lower fruit artwork needs a presentation-only renderer');
 global.Image=class LocalImage extends canvas.Image{set src(url){this.qaPath=String(url);super.src=fs.readFileSync(path.join(repo,new URL(String(url),'http://fixture/').pathname));loaded.push(this);}get src(){return this.qaPath;}};
 for(const file of ['akuma-system.js','supa-art.js','zoan-art.js','sprite-combat-v2-data.js','sprite-combat-v2.js'])require(path.join(repo,file));
 return require('../peer-fruit-art.js');
}
const effect=(kind,age=.2,extra={})=>({visualId:kind,kind,started:S-age,until:S+2,...extra});
const payload=(fruitId,lane,item)=>({fruitId,now:S,effects:{shots:[],jobs:[],flags:[],buffs:[],actions:[],jikiShots:[],bursts:[],food:[],marks:[],jikiCharge:null,genie:null,[lane]:['jikiCharge','genie'].includes(lane)?item:[item]}});
const peer={id:'source',x:220,y:240,hp:100,direction:'right'},target={id:'target',x:330,y:240,hp:100,alive:true};
const cases=[
 ['Doru','akuma_doru_doru','shots',effect('doru',.2,{key:'1',x:250,y:220,dx:1,dy:0,phase:'flight',elapsed:200,at:S}),/doru/],
 ['Mato','akuma_mato_mato','shots',effect('mato',.2,{x:250,y:220,elapsed:.2,at:S}),/mato/],
 ['Bomu','akuma_bomu_bomu','shots',effect('bomu',.2,{key:'2',x:250,y:220,elapsed:.2,launch:S-.2,at:S}),/bomu/],
 ['Hana','akuma_hana_hana','jobs',effect('punch',.5,{targetId:'target',point:target}),/hana/],
 ['Beta','akuma_beta_beta','jobs',effect('root',.5,{targetId:'target',point:target}),/beta/],
 ['Kobu revolution','akuma_kobu_kobu','flags',effect('revolution',.5,{x:250,y:220}),/kobu/],
 ['Kobu deposition','akuma_kobu_kobu','flags',effect('deposition',.5,{x:250,y:220}),/kobu/],
 ['Supa shield','akuma_supa_supa','buffs',effect('supa',.5),/supa/],
 ['Horu mutation','akuma_horu_horu','buffs',effect('horu',.5),/horu/],
 ['Giraffe buff','akuma_ushi_giraffe','buffs',effect('ushi',.5),/furia/],
 ['Wolf aura','akuma_inu_wolf','buffs',effect('wolf',.5),/wolf/],
 ['Bison shell','akuma_ushi_bison','buffs',effect('bison',.5),/casco/],
 ['Giraffe sweep','akuma_ushi_giraffe','actions',effect('ushi',.2,{direction:'right'}),/chicote/],
 ['Wolf trail','akuma_inu_wolf','actions',effect('wolf',.2,{direction:'right'}),null],
 ['Bison dust','akuma_ushi_bison','actions',effect('bison',.2,{direction:'right'}),/investida/],
 ['Jiki charge','akuma_jiki_jiki','jikiCharge',effect('jiki-charge',1),null],
 ['Jiki rocket','akuma_jiki_jiki','jikiShots',effect('rocket',.2,{x:250,y:220,elapsed:.2,angle:0,at:S}),/jiki/],
 ['Hoya genie','akuma_hoya_hoya','genie',effect('genie',.2,{x:330,y:240,scale:1,direction:'right',walking:0,attackRemaining:1,attackDuration:1.4,at:S}),/hoya/],
 ['Supa slash','akuma_supa_supa','bursts',effect('supa-slash',.2,{x:250,y:220}),/supa/],
 ['Horu heal','akuma_horu_horu','bursts',effect('horu-heal',.1,{x:250,y:220}),/horu/],
 ['Beta burst','akuma_beta_beta','bursts',effect('beta-burst',.2,{x:250,y:220}),/beta/],
 ['Bomu impact','akuma_bomu_bomu','bursts',effect('bomu-impact',.1,{x:250,y:220,key:'2'}),/bomu/],
 ['Jiki impact','akuma_jiki_jiki','bursts',effect('jiki-impact',.1,{x:250,y:220,projectile:'mass'}),/jiki/],
 ['Uma dust','akuma_uma_uma','bursts',effect('zoan-vfx',.2,{x:250,y:220}),/poeira/],
 ['Dachshund bite','akuma_inu_dachshund','bursts',effect('zoan-vfx',.2,{x:250,y:220}),/mordida/],
 ['Neko confirmed claws','akuma_neko_leopard','bursts',effect('neko-slash',.075,{x:330,y:240,targetId:'target',point:target}),/leopard/],
 ['Albatroz wind','akuma_tori_albatroz','bursts',effect('zoan-vfx',.2,{x:250,y:220}),null],
 ['Kuku food','akuma_kuku_kuku','food',effect('food',.2,{x:250,y:220,ready:S-.2}),/kuku/],
 ['Mato mark','akuma_mato_mato','marks',effect('mato-mark',.4,{targetId:'target',point:target,charges:3}),/mato/],
];
test('approved lower-fruit artwork renders real pixels with no gameplay controller calls',async()=>{
 const Art=runtime(),restore=[];
 for(const name of ['MareDoru','MareRankC','MareRankCExpansion','MareRankB','MareHoya','MareJiki','MareUshi','MareWolf']){
  const api=global[name];for(const key of ['step','stepProjectile','cast','sync','empower','healParty','mark','projectile','create'])if(typeof api?.[key]==='function'){
   restore.push([api,key,api[key]]);api[key]=()=>{throw Error(name+'.'+key+' must never run for a remote visual');};
  }
 }
 try{
  for(const [name,id,lane,item,pattern]of cases){
   await Art.preload(id);await Promise.all(loaded.map(im=>im.decode()));
   const c=canvas.createCanvas(500,400),ctx=c.getContext('2d'),drawn=[],original=ctx.drawImage.bind(ctx);ctx.drawImage=(im,...args)=>{if(im.qaPath)drawn.push(im.qaPath);return original(im,...args);};
   const visual=payload(id,lane,item),before=structuredClone(visual);
   for(const layer of ['back','front'])Art.draw(ctx,visual,peer,[peer,target],layer);
   assert(ctx.getImageData(0,0,500,400).data.some(v=>v),name+' must draw its existing authored effect');
   if(pattern)assert(drawn.some(p=>pattern.test(p)),name+' must use the approved image family: '+drawn.join(','));
   assert.deepEqual(visual,before,name+' drawing cannot change the snapshot');
  }
 }finally{for(const [api,key,fn]of restore)api[key]=fn;}
});

test('Beri uses its approved sheet, retains the body while cold and restores it after expiry/death',async()=>{
 const Art=runtime(),id='akuma_beri_beri',visual=payload(id,'buffs',effect('beri-separation',.2));
 const c=canvas.createCanvas(500,400),ctx=c.getContext('2d');let bodies=0;const body=()=>{bodies++;return true;};
 assert.equal(Art.drawBody(ctx,visual,peer,body),true);assert.equal(bodies,1,'cold VFX must keep the native body visible');
 await Art.preload(id);await Promise.all(loaded.map(im=>im.decode()));
 assert.equal(Art.drawBody(ctx,visual,peer,body),true);assert.equal(bodies,1,'decoded approved separation replaces the body');
 assert(ctx.getImageData(0,0,500,400).data.some(v=>v));
 Art.drawBody(ctx,{...visual,now:S+3},peer,body);assert.equal(bodies,2);
 Art.drawBody(ctx,visual,{...peer,hp:0},body);assert.equal(bodies,3,'death restores normal rendering');
});

test('a Hoya attack clock only consumes confirmed remaining time and never starts again',async()=>{
 const Art=runtime();await Art.preload('akuma_hoya_hoya');await Promise.all(loaded.map(im=>im.decode()));
 const visual=payload('akuma_hoya_hoya','genie',effect('genie',.2,{x:330,y:240,scale:1,direction:'right',walking:0,attackRemaining:.2,attackDuration:1,at:S}));
 const original=MareHoya.drawActor,poses=[];MareHoya.drawActor=(ctx,g)=>poses.push(g.clock.snapshot());
 try{const ctx=canvas.createCanvas(500,400).getContext('2d');Art.draw(ctx,visual,peer,[],'front');Art.draw(ctx,{...visual,now:S+.25},peer,[],'front');
  assert.equal(poses[0].locked,true);assert(Math.abs(poses[0].progress-.8)<1e-8);assert.equal(poses[1].locked,false);
 }finally{MareHoya.drawActor=original;}
});

test('a transient approved-sheet failure retries after bounded backoff while the native body stays visible',async()=>{
 const vm=require('node:vm');let now=0,requests=0,fail=true,bodies=0,drawn=0;
 class Image{constructor(){this.complete=false;this.naturalWidth=0;this.naturalHeight=0;}set src(_value){requests++;this.complete=true;if(!fail){this.naturalWidth=this.naturalHeight=48;}}async decode(){if(fail)throw Error('temporary network failure');}}
 const scope={Image,performance:{now:()=>now},MareAkuma:{byId:()=>({skill_sprite_sheet:'approved.png',skill_frames:1})}};
 vm.runInNewContext(fs.readFileSync(path.join(repo,'peer-fruit-art.js'),'utf8'),scope);
 const Art=scope.MarePeerFruitArt,c={save(){},restore(){},drawImage(){drawn++;}},visual=payload('akuma_beri_beri','buffs',effect('beri-separation'));
 const body=()=>{bodies++;return true;};
 Art.drawBody(c,visual,peer,body);await Art.preload('akuma_beri_beri');
 for(let i=0;i<20;i++)Art.drawBody(c,visual,peer,body);assert.equal(requests,1,'a render loop cannot flood failed image requests');
 now=999;Art.drawBody(c,visual,peer,body);assert.equal(requests,1);
 now=1001;fail=false;await Art.preload('akuma_beri_beri');assert.equal(requests,2,'a recovered connection must get another request after the backoff');
 const before=bodies;Art.drawBody(c,visual,peer,body);assert.equal(bodies,before);assert.equal(drawn,1);
});

test('preloading Zoan peer VFX is safe without a browser Image constructor',async()=>{
 const previous=global.Image;try{delete global.Image;assert.equal(await require('../zoan-art.js').preloadVfx('akuma_uma_uma'),false);}finally{global.Image=previous;}
});
