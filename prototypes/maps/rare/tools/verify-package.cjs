'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),os=require('node:os'),assert=require('node:assert/strict');
const {createCanvas,Image}=require('@napi-rs/canvas');
const file=path.resolve(process.argv[2]||''),root=path.resolve(__dirname,'..');
const html=fs.readFileSync(file,'utf8'),blocks=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map(match=>match[1]);
assert.equal(blocks.length,8,'Esperados assets incorporados e sete módulos');
assert(!/<script\b[^>]*src\s*=/i.test(html),'Módulo externo encontrado');
const context=vm.createContext({console,Image,document:{hidden:false,createElement:()=>createCanvas(1,1)}});context.window=context;
for(let i=0;i<blocks.length;i++){
 const compiled=new vm.Script(blocks[i],{filename:'script-'+i});
 // The final DOM controller needs a real browser. Compile it without pretending
 // this isolated renderer/asset test is a browser UI test.
 if(i<blocks.length-1)compiled.runInContext(context);
}
(async()=>{
 const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'rare-offline-')),previous=process.cwd();
 try{
  process.chdir(scratch);await context.RareWorld.init();assert(context.RareWorld.ready);
  assert.equal(Object.keys(context.RARE_EMBEDDED_ASSETS).length,10);
  const canvas=createCanvas(393,852),camera=context.DawnCameraProfile.update(null,context.RareMap.spawn,context.RareMap,{width:393,height:852},{zoom:1,snap:true});
  context.RareWorld.draw(canvas.getContext('2d'),camera,2000,{...context.RareMap.spawn,dir:'north',walking:false},{snapshot:true});
  const pixels=canvas.getContext('2d').getImageData(0,0,393,852).data;assert(pixels.some((v,i)=>i%4!==3&&v>100));
  const report={file:path.basename(file),bytes:fs.statSync(file).size,scriptCount:blocks.length,embeddedImages:10,assetsLoadedFromEmptyDirectory:true,rendererInitialized:true,browserUiTested:false,passed:true};
  fs.writeFileSync(path.join(root,'verification/offline-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
 }finally{process.chdir(previous);fs.rmdirSync(scratch);}
})().catch(error=>{console.error(error);process.exitCode=1;});
