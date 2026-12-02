'use strict';
/* Executes the offline scene and compiles its DOM controller. A real browser
 * is still needed to verify UI layout, pointer gestures and accessibility. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),os=require('node:os'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'../..'),file=path.resolve(process.argv[2]||'');
let runtime;try{runtime=require('@napi-rs/canvas');}catch{runtime=require(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'@napi-rs/canvas'));}
const {createCanvas,Image}=runtime,html=fs.readFileSync(file,'utf8');
assert(!/<script\b[^>]*\bsrc\s*=/i.test(html));
const blocks=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map(m=>m[1]);
const context=vm.createContext({console,Image,URL,performance,setTimeout,clearTimeout,document:{hidden:false,currentScript:null,createElement:()=>createCanvas(1,1)},fetch:()=>{throw new Error('Export tentou buscar recurso externo');}});context.window=context;
for(let i=0;i<blocks.length;i++){const script=new vm.Script(blocks[i],{filename:'embedded-'+i});if(i<blocks.length-1)script.runInContext(context);}
(async()=>{
 const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'alubarna-offline-')),previous=process.cwd();
 try{
  process.chdir(temporary);const R=context.MareAlubarnaLiving;await R.prepare();assert.equal(R.state(),'ready');
  const embedded=context.ALUBARNA_EMBEDDED;assert.equal(Object.keys(embedded.images).length,11);
  await Promise.all(Object.values(embedded.images).map(src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=resolve;im.onerror=reject;im.src=src;})));
  const c=createCanvas(393,852),ctx=c.getContext('2d'),camera={x:1339.5,y:1110,width:393,height:852,zoom:1};ctx.translate(-camera.x,-camera.y);
  R.ground(ctx,camera,393,852,1,false);for(const p of R.props())R.prop(ctx,p,1,false);R.foreground(ctx,camera,393,852,1,false);
  const pixels=ctx.getImageData(0,0,393,852).data;assert(pixels.some((v,i)=>i%4!==3&&v>100));
  const report={file:path.basename(file),scriptCount:blocks.length,embeddedImages:11,loadedFromEmptyDirectory:true,externalFetches:0,rendererInitialized:true,browserUiTested:false,passed:true};
  fs.writeFileSync(path.join(repo,'docs/review/alubarna/offline-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
 }finally{process.chdir(previous);fs.rmdirSync(temporary);}
})().catch(e=>{console.error(e);process.exitCode=1;});
