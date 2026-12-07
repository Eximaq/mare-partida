#!/usr/bin/env node
'use strict';
// Reconstruct the signed W15 F0 carry plate from its four original PNGs.
// Emits numeric witnesses only; never edits runtime, images or source metadata.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..'),args=process.argv.slice(2),arg=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];};
const output=arg('--out'),assetRoot=path.resolve(arg('--assets-root')||path.join(ROOT,'dist'));
if(!output){console.error('Usage: node tools/generate-w15-south-carry-witness.cjs --out /absolute/table.json [--assets-root dist] [--attack-witness /absolute/attack-table.json]');process.exit(2);}
const out=path.resolve(output),stem=out.replace(/\.json$/,'');
process.env.HD_PUBLISHED_ROOT=ROOT;process.env.HD_ASSET_ROOT=assetRoot;
const {cv}=require(path.join(ROOT,'tests/rework-integration-support.cjs'));
const skinMaterials=require(path.join(ROOT,'player-rework-skin-hd.js')),api=global.MareAppearance96,A=require(path.join(ROOT,'character-appearance.js'));
const {polygonAreaInPixel}=require(path.join(ROOT,'tools/generate-w15-south-boundary-witness.cjs'));
const ids={crop:'79ca605a6ecb835d3c2eb785f301d48c7e4943665723b9c6bbf588112da324ec',skin:'0b7ee1b711b485637652f65c64610a73741c2fb1c0cf8213759ff7488f929f3e',shorts:'3da05f94849279f5dd3cceb75958b0afaa4d7953429b614a542e248114da5f4f',gear:'3fc83f9af20f59a919cfe299e8f213aedc9b808af243d69ddd5388207c839377'};
const polygon=[[255,343],[270,344],[278,356],[279,369],[272,379],[256,379],[250,365]],W=640;
const canvas=()=>cv.createCanvas(W,W),pix=c=>c.getContext('2d').getImageData(0,0,W,W),pack=(b,i)=>(b[i]|b[i+1]<<8|b[i+2]<<16|b[i+3]<<24)>>>0;
const rgba=n=>[n&255,(n>>>8)&255,(n>>>16)&255,n>>>24];
const trace=x=>{x.beginPath();polygon.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();};
(async()=>{
 const load=require(path.join(ROOT,'tools/rework-hd-test-loader.cjs')).create(assetRoot,ROOT),images={};
 for(const [name,id]of Object.entries(ids))images[name]=await load('tools/rework-weapon-layers-hd/assets/'+id+'.png');
 const bytes={};for(const [name,image]of Object.entries(images)){const c=canvas();c.getContext('2d').drawImage(image,0,0);bytes[name]=Buffer.from(pix(c).data);c.width=1;}
 const restored=canvas(),rx=restored.getContext('2d');trace(rx);rx.fill();const fillMask=Buffer.from(pix(restored).data);restored.width=1;
 const clip=canvas(),cx=clip.getContext('2d');trace(cx);cx.clip();cx.fillStyle='white';cx.fillRect(0,0,W,W);const clipMask=Buffer.from(pix(clip).data);clip.width=1;
 const compose=(skinData=null)=>{
  const t=canvas(),tc=t.getContext('2d'),body=canvas(),bc=body.getContext('2d');
  if(skinData)tc.putImageData(skinData,0,0);else tc.drawImage(images.skin,0,0);
  tc.drawImage(images.shorts,0,0);bc.drawImage(t,0,0);const bodyBytes=Buffer.from(pix(body).data);
  tc.drawImage(images.gear,0,0);const before=Buffer.from(pix(t).data);
  tc.save();trace(tc);tc.clip();tc.drawImage(body,0,0);tc.restore();const after=Buffer.from(pix(t).data);
  t.width=body.width=1;return {body:bodyBytes,before,after};
 };
 const neutral=compose(),supported=[];let sourceMismatches=0;
 for(let i=0;i<bytes.crop.length;i+=4)if(bytes.crop[i+3]){supported.push(i);if(pack(bytes.crop,i)!==pack(neutral.after,i))sourceMismatches++;}
 if(supported.length!==307||sourceMismatches)throw Error('Carry support/source changed: '+JSON.stringify({support:supported.length,sourceMismatches}));
 const attack=arg('--attack-witness')?JSON.parse(fs.readFileSync(path.resolve(arg('--attack-witness')))).frames[0]:null;
 const attackPoints=new Map((attack?.points||[]).map(row=>[row[0],row])),points=[];
 for(const i of supported){
  const pixel=i/4,x=pixel%W,y=Math.floor(pixel/W),area=polygonAreaInPixel(polygon,x,y),fill=fillMask[i+3],coverage=clipMask[i+3];
  if(area>1e-9&&area<1-1e-9||fill>0&&fill<255||coverage>0&&coverage<255)
   points.push({pixel,x,y,area,fillAlpha:fill,clipAlpha:coverage,crop:pack(bytes.crop,i),rawSkin:pack(bytes.skin,i),shorts:pack(bytes.shorts,i),gear:pack(bytes.gear,i),rawBody:pack(neutral.body,i),neutralBefore:pack(neutral.before,i),neutralAfter:pack(neutral.after,i),materials:[]});
 }
 const allRows=[],paletteCounts=[];
 for(const name of Object.keys(A.skins)){
  const c=canvas(),x=c.getContext('2d');x.drawImage(images.skin,0,0);const skinData=pix(c),tone=skinMaterials.mask(skinData.data,W,'anatomy');
  skinData.data.set(api.recolor(skinData.data,tone,api.skins[name].ramp));c.width=1;
  const tinted=compose(skinData),output=new Uint8ClampedArray(bytes.crop);let owned=0;
  for(const i of supported){
   if(!skinData.data[i+3]||bytes.shorts[i+3]===255||(bytes.gear[i+3]===255&&!fillMask[i+3]))continue;
   for(let k=0;k<3;k++)output[i+k]+=tinted.after[i+k]-neutral.after[i+k];owned++;
  }
  if(owned!==51)throw Error('Carry ownership count changed: '+owned);
  paletteCounts.push({palette:name,support:supported.length,owned});
  for(const point of points){
   const i=point.pixel*4,row={palette:name,recoloredSkin:pack(skinData.data,i),recoloredBody:pack(tinted.body,i),beforeClip:pack(tinted.before,i),afterClip:pack(tinted.after,i),output:pack(output,i)};
   const previous=point.materials.find(r=>r.recoloredSkin===row.recoloredSkin);
   if(previous&&(previous.output!==row.output||previous.recoloredBody!==row.recoloredBody))throw Error('A carry material has two canonical outputs');
   point.materials.push(row);
   const prior=attackPoints.get(point.pixel),priorMaterials=prior&&new Map(prior[4]);
   allRows.push({palette:name,pixel:point.pixel,attackPointPresent:!!prior,rawMatchesAttack:prior?.[1]===point.rawBody,gearMatchesAttack:prior?.[2]===point.gear,cropMatchesAttack:prior?.[3]===point.crop,
    materialPresentInAttack:priorMaterials?.has(row.recoloredBody)??false,outputMatchesAttack:priorMaterials?.get(row.recoloredBody)===row.output});
  }
 }
 const summary={positions:points.length,palettes:paletteCounts.length,support:307,owned:51,sourceMismatches,fillAndClipCoverageDiffer:points.filter(p=>p.fillAlpha!==p.clipAlpha).length,
  attackEquality:Object.fromEntries(['attackPointPresent','rawMatchesAttack','gearMatchesAttack','cropMatchesAttack','materialPresentInAttack','outputMatchesAttack'].map(k=>[k,allRows.filter(x=>x[k]).length])),comparisons:allRows.length};
 if(!attack){summary.attackEquality=null;summary.comparisons=0;}
 else if(Object.values(summary.attackEquality).some(n=>n!==summary.comparisons))throw Error('Carry/attack equality was not established');
 const details={scope:'Independent reconstruction of the literal joinedCarryImage F0 operation using its four original PNGs. No carry runtime edit.',ids,polygon,summary,paletteCounts,points,attackComparisons:attack?allRows:[]};
 fs.mkdirSync(path.dirname(out),{recursive:true});
 fs.writeFileSync(stem+'-details.json',JSON.stringify(details,null,2)+'\n');
 const compact={schema:'w15-south-carry-boundary-v1',packing:'unsigned uint32 little-endian RGBA',ids,polygon,expectedSupport:307,expectedOwned:51,
  columns:['pixel','crop','rawSkin','shorts','gear','rawBody','fillAlpha','clipAlpha','materials:[recoloredSkin,recoloredBody,output]'],
  points:points.map(p=>[p.pixel,p.crop,p.rawSkin,p.shorts,p.gear,p.rawBody,p.fillAlpha,p.clipAlpha,[...new Map(p.materials.map(r=>[r.recoloredSkin,[r.recoloredSkin,r.recoloredBody,r.output]])).values()]])};
 const encoded=JSON.stringify(compact);fs.writeFileSync(out,encoded+'\n');summary.jsonBytes=Buffer.byteLength(encoded);summary.gzipBytes=zlib.gzipSync(encoded).length;
 fs.writeFileSync(stem+'-summary.json',JSON.stringify(summary,null,2)+'\n');
 console.log(JSON.stringify(summary));
})().catch(e=>{console.error(e);process.exitCode=1;});
