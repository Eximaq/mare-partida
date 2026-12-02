'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');

async function loadRenderer(){
 const file=path.join(root,'marineford-living.js');
 assert.ok(fs.existsSync(file),'Marineford living renderer must exist for hunts and weekly boss');
 class LocalImage extends Image{set src(value){super.src=String(value).startsWith('file:')?fileURLToPath(value):path.resolve(root,String(value));}get src(){return super.src;}}
 const doc={createElement:()=>createCanvas(1,1),currentScript:{src:pathToFileURL(file).href}};
 const box={console,Image:LocalImage,URL,document:doc,fetch:async value=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(new URL(value),'utf8'))})};
 box.globalThis=box;vm.createContext(box);
 for(const name of ['world-map-exports-data.js','marineford-map-data.js','world-ambient-motion.js','marineford-living-data.js','marineford-living-terrain.js','marineford-living.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),box,{filename:name});
 await box.MareMarinefordLiving.prepare();return box.MareMarinefordLiving;
}

test('Marineford is not claimed when its authoritative map source is absent',()=>{
 const box={};box.globalThis=box;vm.createContext(box);
 vm.runInContext(fs.readFileSync(path.join(root,'marineford-living.js'),'utf8'),box);
 for(const id of ['marineford','marineford-01','marineford-02','marineford-03','marineford-04','marineford-05','marineford-06'])
  assert.equal(box.MareMarinefordLiving.has(id),false,id+' needs its source before taking ownership');
});

// A broad marineford-prefix match could incorrectly replace an unrelated future
// arena; a missing weekly entry would leave the event on the old presentation.
test('one prepared world serves exactly six Marineford hunts and the official weekly arena',async()=>{
 const renderer=await loadRenderer();
 for(const id of ['marineford','marineford-01','marineford-02','marineford-03','marineford-04','marineford-05','marineford-06'])assert.equal(renderer.has(id),true,id);
 for(const id of ['marineford-00','marineford-07','marineford-test','quest-dungeons','arena-espadachins','syrup'])assert.equal(renderer.has(id),false,id);
 assert.equal(renderer.state(),'ready');
 assert.ok(renderer.props().some(p=>p.kind==='fortress'),'headquarters is independent scenery');
 assert.ok(renderer.props().some(p=>p.water),'the bay has independent ships');
});

// Moving floor pixels would mask telegraphs or suggest navigable water. Freezing
// only the tide would leave cloth/fire running when the environment is paused.
test('real Marineford pixels keep the weekly battle floor dry, animate water, and freeze every ambient layer',async()=>{
 const renderer=await loadRenderer(),camera={x:0,y:0,width:3072,height:2304};
 const target=createCanvas(3072,2304),ctx=target.getContext('2d');
 const sample=(x,y,w,h)=>Buffer.from(ctx.getImageData(x,y,w,h).data);
 const render=(time,paused,props=false)=>{ctx.clearRect(0,0,3072,2304);renderer.ground(ctx,camera,3072,2304,time,paused);if(props){for(const p of renderer.props().slice().sort((a,b)=>a.base-b.base))renderer.prop(ctx,p,time,paused);renderer.foreground(ctx,camera,3072,2304,time,paused);}};
 render(0,false);const floor0=sample(1400,1150,280,270),sea0=sample(0,2050,420,200),dock0=sample(1500,2040,70,100);
 render(2,false);assert.deepEqual(sample(1400,1150,280,270),floor0,'weekly arena stone must not move');assert.deepEqual(sample(1500,2040,70,100),dock0,'arrival quay stays dry and stable');assert.notDeepEqual(sample(0,2050,420,200),sea0,'sea must move outside the fort');
 render(3,false,true);const active=sample(0,0,3072,2304);
 render(9,true,true);assert.deepEqual(sample(0,0,3072,2304),active,'pause retains the last complete frame');
 render(38,true,true);assert.deepEqual(sample(0,0,3072,2304),active,'all ambient layers remain paused');
 ctx.clearRect(0,0,3072,2304);const fortress=renderer.props().find(p=>p.kind==='fortress');renderer.prop(ctx,fortress,38,true);
 assert.ok(sample(Math.floor(fortress.x),Math.floor(fortress.y),Math.floor(fortress.w),Math.floor(fortress.h)).some((v,i)=>i%4===3&&v>0),'headquarters draws independently');
 assert.equal(ctx.getImageData(1536,1280,1,1).data[3],0,'one prop cannot paint over the weekly battlefield');
});

module.exports={loadRenderer};
