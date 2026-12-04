/* QA only: exports the exact game renderer, never a replacement map painting. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {createCanvas,Image}=require('@napi-rs/canvas');
const repo=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||path.join(repo,'artifacts/good-valley'));
class LocalImage extends Image {set src(v){super.src=String(v).startsWith('file:')?fileURLToPath(v):v;}get src(){return super.src;}}
const document={hidden:false,currentScript:null,createElement:()=>createCanvas(1,1)};
const context=vm.createContext({console,Image:LocalImage,URL,document,performance,
  fetch:async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(fileURLToPath(url),'utf8'))})});
function load(file){document.currentScript={src:pathToFileURL(path.join(repo,file)).href};vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),context,{filename:file});}
for(const file of ['world-ambient-motion.js','good-valley-map-data.js','good-valley-terrain.js','good-valley-world.js'])load(file);
const renderer=context.MareGoodValley,data=context.MareGoodValleyData;
function draw(camera,width,height,time=3){
  const canvas=createCanvas(width,height),c=canvas.getContext('2d');c.scale(width/camera.width,height/camera.height);c.translate(-camera.x,-camera.y);
  renderer.ground(c,camera,width,height,time,false);
  for(const p of renderer.props().slice().sort((a,b)=>a.base-b.base))renderer.prop(c,p,time,false);
  renderer.foreground(c,camera,width,height,time,false);return canvas;
}
(async()=>{
  const start=performance.now();await renderer.prepare();fs.mkdirSync(out,{recursive:true});
  const frames=[];
  function save(name,camera,width,height){const canvas=draw(camera,width,height);fs.writeFileSync(path.join(out,name),canvas.toBuffer('image/png'));frames.push({name,width,height,camera});}
  save('overview.png',{x:0,y:0,width:data.width,height:data.height},1536,Math.round(data.height*.4));
  save('center.png',{x:1920-683,y:1536-430,width:1366,height:768},1366,768);
  for(const base of data.bases)save(base.id+'.png',{x:Math.max(0,base.spawn.x-683),y:Math.max(0,base.spawn.y-480),width:1366,height:768},1366,768);
  const marine=data.factions.marine.spawn;save('mobile.png',{x:marine.x-195,y:marine.y-422,width:390,height:844},390,844);
  const report={renderer:'MareGoodValley, same module loaded by the game',browserPlaytest:false,world:{width:data.width,height:data.height},...renderer.snapshot(),renderMs:Math.round(performance.now()-start),frames};
  fs.writeFileSync(path.join(out,'render-check.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
