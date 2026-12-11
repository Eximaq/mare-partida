'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {pathToFileURL,fileURLToPath}=require('node:url');
const canvas=require('@napi-rs/canvas');
const Appearance=require('../../character-appearance.js');
const Runtime=require('../../player-v6-runtime.js');
const ROOT=path.resolve(__dirname,'../..');
const master=JSON.parse(fs.readFileSync(path.join(ROOT,'assets/player-v6/manifest.json'),'utf8'));

function fixture({profile='economy',renderer=null,loadImage=null}={}){
  const manifest=structuredClone(master),loads=[],baseURL=pathToFileURL(ROOT+'/').href;
  const read=async url=>{loads.push(url);return canvas.loadImage(fs.readFileSync(fileURLToPath(url)));};
  const runtimeOptions={manifest,baseURL,profile,createCanvas:canvas.createCanvas,loadImage:loadImage||read};
  const scope={URL,Map,Set,WeakMap,Date,Promise,performance,console,
    MareCharacterAppearance:Appearance,MareVisualCompletoRenderer:renderer,
    MarePlayerV6Runtime:{...Runtime,create:options=>Runtime.create({...options,...runtimeOptions})}};
  vm.runInNewContext(fs.readFileSync(path.join(ROOT,'player-visual.js'),'utf8'),scope,{filename:'player-visual.js'});
  return {manifest,loads,scope,Runtime,Appearance,canvas,baseURL,
    createRuntime:()=>Runtime.create(runtimeOptions),createCore:options=>scope.MarePlayerVisual.create(options),
    Visual:scope.MarePlayerVisual};
}
function alphaBounds(surface){
  const {width,height}=surface,data=surface.getContext('2d').getImageData(0,0,width,height).data;
  let left=width,top=height,right=-1,bottom=-1,pixels=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>0){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y;pixels++;
  }
  return {left,top,right,bottom,pixels,width:right-left+1,height:bottom-top+1};
}
module.exports={fixture,alphaBounds,ROOT,master,canvas};
