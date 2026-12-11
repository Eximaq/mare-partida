'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {resolveObjectURL}=require('node:buffer');
const {createCanvas,Image}=require('@napi-rs/canvas');
const rootDir=path.resolve(__dirname,'..');
const maps=[['dawn','Dawn'],['conchas','Conchas'],['orange','Orange'],['rare','Rare']];

function context(){
  const requested=[];
  class LocalImage extends Image {
    set src(value){
      const url=String(value);
      if(url.startsWith('blob:')){
        this.blobRead=(async()=>{
          const blob=resolveObjectURL(url);
          assert.ok(blob,'generated render layer must reference a registered blob');
          super.src=Buffer.from(await blob.arrayBuffer());
        })();
        return;
      }
      this.blobRead=undefined;
      if(!url.startsWith('data:'))requested.push(url);
      super.src=url.startsWith('file:')?fileURLToPath(value):value;
    }
    get src(){return super.src;}
    async decode(){await this.blobRead;return super.decode();}
  }
  const box={console,Image:LocalImage,URL,performance,setTimeout,clearTimeout,
    document:{hidden:false,createElement:()=>createCanvas(1,1),currentScript:null}};
  vm.createContext(box);
  function load(file){box.document.currentScript={src:pathToFileURL(path.join(rootDir,file)).href};vm.runInContext(fs.readFileSync(path.join(rootDir,file),'utf8'),box,{filename:file});}
  load('world-ambient-motion.js');
  for(const [id] of maps)for(const name of ['map-data','terrain','wind','shore-motion','ambient','world']){
    const file=`prototypes/maps/${id}/${name}.js`;if(fs.existsSync(path.join(rootDir,file)))load(file);
  }
  const adapter='east-blue-modular-world.js';
  assert.ok(fs.existsSync(path.join(rootDir,adapter)),'the game needs a modular renderer, not only prototype previews');
  load(adapter);return {box,requested};
}

for(const [id,prefix]of maps)test(`${id}: game layers load without the demo hero and animate independently of actors`,async()=>{
  const {box,requested}=context(),data=box[prefix+'Map'],renderer=box.MareEastBlueLiving.get(id);
  assert.ok(renderer,'destination resolves to its modular renderer');
  const before=JSON.stringify(data);
  await renderer.prepare();assert.equal(renderer.state(),'ready');
  assert.equal(box.DawnLuffyMetadata,undefined,'the environment does not require the prototype character');
  assert.ok(requested.length>0);
  for(const url of requested){
    assert.ok(!url.includes('/luffy/')&&!url.endsWith('/scene-hd.png'),url);
    assert.ok(fs.existsSync(fileURLToPath(url)),url);
    if(/\/dawn-/.test(url))assert.ok(url.includes('/maps/dawn/assets/'),'shared sheets must not be downloaded again for each map');
  }
  const camera={x:900,y:1450,width:900,height:700};
  function render(seconds,paused=false){
    const canvas=createCanvas(camera.width,camera.height),c=canvas.getContext('2d');c.translate(-camera.x,-camera.y);
    renderer.ground(c,camera,canvas.width,canvas.height,seconds,paused);
    for(const p of renderer.props().slice().sort((a,b)=>a.base-b.base))renderer.prop(c,p,seconds,paused);
    renderer.foreground(c,camera,canvas.width,canvas.height,seconds,paused);return canvas.toBuffer('image/png');
  }
  const a=render(0),b=render(2),paused=render(3,true),still=render(12,true);
  assert.notDeepEqual(a,b,'sea, plants and objects must advance while the actor is stationary');
  assert.deepEqual(b,paused,'reducing motion freezes the last pose instead of snapping the whole map');
  assert.deepEqual(paused,still,'ground, scenery and foreground share the same paused time');
  assert.equal(JSON.stringify(data),before,'animation must not move collision bases or navigation');
  const item=renderer.props().find(p=>p.h>90&&!p.water&&p.x+p.w>=camera.x&&p.x<=camera.x+camera.width&&p.base>=camera.y&&p.y<=camera.y+camera.height);
  assert.ok(item);const isolated=createCanvas(700,700),c=isolated.getContext('2d');c.translate(100-item.x,100-item.y);
  renderer.prop(c,item,12,true);
  assert.ok(c.getImageData(0,0,700,700).data.some((v,i)=>i%4===3&&v),'an independent object is drawn even without a player behind it');
});

test('game routes all four destinations to live layers, passes the clock and exposes loading failures',async()=>{
  const source=fs.readFileSync(path.join(rootDir,'game.js'),'utf8');
  const entry=name=>{const match=source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}','m'));assert.ok(match,name);return match[0];};
  const canvas=createCanvas(32,32),ctx=canvas.getContext('2d');let id='dawn',status='loading';
  const renderer={prepare:()=>status==='failed'?Promise.reject(new Error('missing atlas')):Promise.resolve(),state:()=>status,
    ground(c,cam,w,h,t,reduced){c.fillStyle=t===2.5&&reduced?'#126d75':'#000';c.fillRect(0,0,w,h);}};
  const box={console,MareChroniclesWorld:require('../chronicles-world.js'),ctx,W:32,H:32,camera:{x:0,y:0},world:{time:2.5},ambientReduced:()=>true,
    activeMap:()=>({id}),mapKey:()=>id,
    MareEastBlueLiving:{has:value=>maps.some(([map])=>map===value),get:()=>renderer},
    MareMapExports:{get:()=>({}),prepare:()=>({complete:true,naturalWidth:1}),ground(c){c.fillStyle='#f00';c.fillRect(0,0,32,32);}},
    MareWorldDepth:{state:()=> 'ready'},MareDawnVillage:{state:()=> 'ready'},MareConchasMarine:{state:()=> 'ready'},MareOrangeTown:{state:()=> 'ready'},MareRareAnimals:{state:()=> 'ready'}};
  vm.createContext(box);vm.runInContext(entry('drawBackground')+'\n'+entry('mapImageState'),box);
  for(const [map]of maps){id=map;status='loading';assert.equal(box.mapImageState(),'loading');status='ready';assert.equal(box.mapImageState(),'ready');box.drawBackground();assert.deepEqual(Array.from(ctx.getImageData(1,1,1,1).data),[18,109,117,255]);status='failed';assert.equal(box.mapImageState(),'failed');}
  await new Promise(resolve=>setImmediate(resolve));
});
