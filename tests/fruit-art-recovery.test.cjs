'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const scripts=['fruit-art-cache.js','paramecia-rework-manifest.js','paramecia-rework-data.js','doru-data.js','doru-system.js',
 'rank-c-data.js','rank-c-system.js','rank-c-expansion-data.js','rank-c-expansion.js','rank-b-data.js','rank-b-system.js',
 'hoya-data.js','hoya-system.js','jiki-data.js','jiki-assembly-art.js','jiki-system.js','wolf-data.js','wolf-system.js',
 'rank-s-data.js','rank-s-rework-data.js','rank-s-rework.js','rank-s-system.js','rank-a-data.js','rank-a-expansion.js','rank-a-system.js','zoan-art.js'];
function fixture(){
 let now=0,failed=true,draws=0;
 const requests=[];
 class NetworkImage{
  constructor(){this.complete=false;this.naturalWidth=this.naturalHeight=0;this.listeners={};}
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
  set src(url){this.url=url;requests.push(url);this.complete=true;this.naturalWidth=this.naturalHeight=failed?0:8192;
   queueMicrotask(()=>{const event=this.naturalWidth?'load':'error';this['on'+event]?.();for(const fn of this.listeners[event]||[])fn();});}
  decode(){return this.naturalWidth?Promise.resolve():Promise.reject(Error('temporary image transport failure'));}
 }
 class Clock extends Date{static now(){return now;}}
 const scope={Image:NetworkImage,Date:Clock,performance:{now:()=>now}};vm.createContext(scope);
 for(const file of scripts)if(fs.existsSync(path.join(root,file)))vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),scope,{filename:file});
 const context=new Proxy({drawImage(_image,...coordinates){assert(coordinates.every(Number.isFinite),'recovered frame coordinates stay finite');draws++;}},
  {get(target,key){return target[key]??(()=>{});}});
 return {scope,context,requests,settle:()=>new Promise(resolve=>setImmediate(resolve)),get draws(){return draws;},recover(){failed=false;now=1001;},at(value){now=value;}};
}
const cases=[
 ['Ope room',s=>s.MareRankA.preload('akuma_ope_ope'),(s,c)=>s.MareRankA.draw(c,{room:{x:120,y:180,started:10,until:40},jobs:[],trails:[]},10.2,[],'front')],
 ['Mera fire fist',s=>s.MareRankS.preload('akuma_mera_mera'),(s,c)=>s.MareRankS.draw(c,{time:10.2,jobs:[{id:1,kind:'fireFist',started:10,duration:.8,origin:{x:120,y:180},x:170,y:180,direction:[1,0]}],burns:[]},10.2,[],'front')],
 ['Hana punch',s=>s.MareRankB.preload(),(s,c)=>s.MareRankB.draw(c,'punch',120,180,100)],
 ['Horu heal',s=>s.MareRankC.preload(),(s,c)=>s.MareRankC.draw(c,'heal',120,180,100)],
 ['Bomu projectile',s=>s.MareRankCExpansion.preload({actors:false}),(s,c)=>s.MareRankCExpansion.drawEffect(c,'bomb',120,180,100,{mode:'flight'})],
 ['Doru wax',s=>s.MareDoru.preload(),(s,c)=>s.MareDoru.draw(c,{key:'1',x:120,y:180,dx:1,dy:0,phase:'flight',elapsed:100})],
 ['Jiki rocket',s=>s.MareJiki.preload(),(s,c)=>s.MareJiki.draw(c,'rocket',120,180,100,{phase:'flight'})],
 ['Hoya summoning',s=>s.MareHoya.preload({actors:false}),(s,c)=>s.MareHoya.drawEffect(c,'summoner',120,180,100)],
 ['Wolf aura',s=>s.MareWolf.preload({actors:false}),(s,c)=>s.MareWolf.drawEffect(c,'aura',120,180,100)],
 ['Dachshund bite',s=>s.MareZoanArt.preloadVfx('akuma_inu_dachshund'),(s,c)=>s.MareZoanArt.drawVfx(c,'akuma_inu_dachshund',120,180,{time:.1})],
];
for(const [name,preload,draw]of cases)test(name+' recovers a failed sheet and reuses the decoded image',async()=>{
 const f=fixture();await preload(f.scope);await f.settle();draw(f.scope,f.context);await f.settle();
 const initial=f.requests.length;assert(initial>0);assert.equal(f.draws,0,'failed art is never passed to drawImage');
 for(let i=0;i<50;i++)draw(f.scope,f.context);
 f.at(999);draw(f.scope,f.context);assert.equal(f.requests.length,initial,'render frames cannot flood the same failed sheet');
 f.recover();draw(f.scope,f.context);await f.settle();draw(f.scope,f.context);
 assert(f.draws>0,'a transient failure must not permanently hide '+name);
 const recovered=f.requests.length;assert(recovered>initial,'the unavailable resource was requested again');
 f.at(60000);for(let i=0;i<50;i++)draw(f.scope,f.context);
 assert.equal(f.requests.length,recovered,'successful sheets must stay cached');
});
