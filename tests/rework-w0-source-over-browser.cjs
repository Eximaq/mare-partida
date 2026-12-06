'use strict';

// The shipped compositor must accept the original signed W0 South planes in
// Chromium without weakening its alpha, head-cut or premultiplied RGB checks.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createServer}=require('node:http');
const {chromium}=require('playwright');
const repo=path.resolve(__dirname,'..');
const assets=path.resolve(process.env.HD_ASSET_ROOT||repo);
const output=path.resolve(process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-w0-source-over'));

// Independent approved under-head PNG references, in animation order. Compare
// their Canvas-decoded rasters with the final composition in the same browser;
// archive/member integrity is checked separately before either is drawn.
const approved=[
 '28a128847a3ee08683a18fc655c205f9fd2951f3ce985ed3daff6de65b299973',
 '03058bef613941f04caaabfbf46a664705ce5b914df7b84e8b6d3203899e8c65',
 '36964a4db3d8e67d78e3a035c75568b757307bd424d1356445933e3a0e8a8a4e',
 'd4286e6cf07fe3dac81dac9dd18ecdb2e5831bcd39d8414ca60d48e96d0a58f1',
 'ce5ae3087c7856c9c961acd12622cc693065dba65187045f6ad02cf80718461d',
 '568383337fac8dd10e5d5ba66f46e64c25b749e5e4877d10fa0ac2627d7d0bcb',
 '27b3092dc2331806f7bb988bac0a8fc68cd46690a25a66d9d3c2c3e134c2f1fa',
 '9e53428cb3137c0bc49dfb603e0c2ba372501c8e3d5160218b7af5326853c46a',
 'eda76830a36b262cf039a56442976cbd45dc5e6a8faf5813f51f7f2bd0f4e41d'
];

async function main(){
 const source=await fs.readFile(path.join(repo,'player-rework-weapon-native-hd.js'),'utf8');
 const literal=name=>{
  const match=source.match(new RegExp('const '+name+'=(.+);\\r?\\n'));
  assert(match,'real signed declaration: '+name);
  return JSON.parse(match[1]);
 };
 const rows=literal('case42W0Material').map(row=>({layers:row.layers}));
 assert.equal(rows.length,9,'all nine signed animation frames');
 const hilt=literal('case42F1OwnVisibleHilt'),cut=literal('w0SouthHistoricalHeadCut');
 const start=source.indexOf(' function buildW0SouthIndependent(');
 const end=source.indexOf(' function removeW0SouthIndependent(',start);
 assert(start>=0&&end>start,'exercise the shipped composition function');
 const implementation=source.slice(start,end);

 global.MareReworkZip=require('../player-rework-zip.js');
 const index=JSON.parse(await fs.readFile(path.join(repo,'tools/rework-weapon-layers-hd/archives/archive-index.json'),'utf8'));
 const archives=new Set();
 const store=require('../player-rework-hd-assets.js').create(index,{
  baseURL:'https://fixture.test/',prefix:'tools/rework-weapon-layers-hd/archives/',
  fetchBytes:async url=>{
   const relative=new URL(url).pathname.slice(1);archives.add(relative);
   return new Uint8Array(await fs.readFile(path.join(assets,relative)));
  },decode:bytes=>bytes
 });
 const images=new Map();
 for(const hash of new Set([...rows.flatMap(row=>row.layers),...approved])){
  // The actual loader checks ZIP SHA256, CRC and each original PNG SHA256.
  images.set(hash,Buffer.from(await store.load('tools/rework-weapon-layers-hd/assets/'+hash+'.png')));
 }

 let server,browser,result;
 await fs.mkdir(output,{recursive:true});
 try{
  server=createServer((req,res)=>{
   const hash=/^\/([a-f0-9]{64})\.png$/.exec(req.url)?.[1];
   if(hash&&images.has(hash))res.writeHead(200,{'Content-Type':'image/png'}).end(images.get(hash));
   else if(req.url==='/')res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Signed W0 composition</title>');
   else res.writeHead(404).end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.addScriptTag({content:`window.composeW0=(()=>{
   const case42W0Material=${JSON.stringify(rows)};
   const case42F1OwnVisibleHilt=${JSON.stringify(hilt)};
   const w0SouthHistoricalHeadCut=${JSON.stringify(cut)};
   ${implementation}
   return buildW0SouthIndependent;
  })();`});
  result=await page.evaluate(async({rows,approved})=>{
   const loaded=new Map();
   for(const hash of new Set([...rows.flatMap(row=>row.layers),...approved])){
    const image=new Image();image.src='/'+hash+'.png';await image.decode();loaded.set(hash,image);
   }
   const make=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
   const copy=image=>{const canvas=make(640,640);canvas.getContext('2d').drawImage(image,0,0);return canvas;};
   const pixels=image=>{
    const canvas=copy(image),data=canvas.getContext('2d').getImageData(0,0,640,640).data;
    canvas.width=1;return data;
   };
   const image=ref=>loaded.get(ref.url.slice(7,-4));
   const request={ownW0SouthIndependent:true,item:0,body:'male',direction:'south',approvedSouthHead:true,nativeCanvas:[640,640]};
   const frames=[];
   for(let frame=0;frame<9;frame++){
    let witness;
    const split=composeW0({...request,w0SouthSplitWitness:value=>witness=value},{state:String(frame)},loaded.get(approved[frame]),image,make);
    const actual=pixels(split.raw),expected=pixels(loaded.get(approved[frame]));
    let differingBytes=0,alphaDifferences=0;
    for(let offset=0;offset<actual.length;offset++)if(actual[offset]!==expected[offset]){
     differingBytes++;if(offset%4===3)alphaDifferences++;
    }
    frames.push({frame,...witness,differingBytes,alphaDifferences});split.raw.width=1;
   }

   const corruptions=[];
   for(const kind of ['stock-alpha','stock-color','source-alpha','head-cut']){
    const stock=copy(loaded.get(approved[0])),ctx=stock.getContext('2d'),offset=231943*4;
    const data=ctx.getImageData(0,0,640,640);let sourceImage=image,changedSource;
    // 255 is the erroneous Canvas result at this pixel. Matching that result
    // must not let a corrupt approved reference through the validator.
    if(kind==='stock-alpha')data.data[offset+3]=255;
    if(kind==='stock-color')data.data[offset]+=24;
    if(kind==='head-cut')data.data[(128*640+317)*4+3]=255;
    ctx.putImageData(data,0,0);
    if(kind==='source-alpha'){
     changedSource=copy(loaded.get(rows[0].layers[1]));
     const sourceCtx=changedSource.getContext('2d'),sourceData=sourceCtx.getImageData(0,0,640,640);
     sourceData.data[offset+3]=0;sourceCtx.putImageData(sourceData,0,0);
     sourceImage=ref=>ref.url==='assets/'+rows[0].layers[1]+'.png'?changedSource:image(ref);
    }
    try{
     const split=composeW0(request,{state:'0'},stock,sourceImage,make);split.raw.width=1;
     corruptions.push({kind,rejected:false});
    }catch(error){corruptions.push({kind,rejected:true,error:error.message});}
    stock.width=1;if(changedSource)changedSource.width=1;
   }
   return {frames,corruptions};
  },{rows,approved});

  await fs.writeFile(path.join(output,'w0-source-over.json'),JSON.stringify({browser:browser.version(),reference:'Canvas raster of the original signed PNG in the same browser',integrity:'ZIP SHA256 + CRC + PNG SHA256',archives:[...archives],...result},null,2));
  assert.equal(result.frames.length,9);
  for(const frame of result.frames){
   assert.equal(frame.differingBytes,0,'all approved Canvas RGBA bytes, frame '+frame.frame);
   assert.equal(frame.alphaDifferences,0,'exact alpha, frame '+frame.frame);
   assert(frame.maxPre<=2,'original premultiplied RGB limit, frame '+frame.frame);
  }
  const expectedErrors={
   'stock-alpha':'W0 source-over alpha','stock-color':'W0 source-over color',
   'source-alpha':'W0 source-over alpha','head-cut':'W0 original head cut changed'
  };
  for(const check of result.corruptions){
   assert.equal(check.rejected,true,'reject '+check.kind);
   assert(check.error.includes(expectedErrors[check.kind]),'specific rejection for '+check.kind+': '+check.error);
  }
  console.log(JSON.stringify({status:'passed',frames:result.frames.length,exactCanvasRGBA:true,corruptions:result.corruptions.length,output}));
 }catch(error){
  await fs.writeFile(path.join(output,'w0-source-over-failure.json'),JSON.stringify({error:error.stack,result},null,2));
  throw error;
 }finally{
  await browser?.close();
  if(server)await new Promise(resolve=>server.close(resolve));
 }
}

if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
