'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createCanvas,Image}=require('@napi-rs/canvas');const root=path.resolve(__dirname,'..');process.chdir(root);
global.document={createElement:()=>createCanvas(1,1),hidden:false};global.Image=Image;
const map=require('../map-data.js');require('../../dawn/assets/luffy/metadata.js');require('../terrain.js');const world=require('../world.js');
const camera={x:0,y:0,width:3072,height:2304,zoom:.5},canvas=createCanvas(1536,1152),ctx=canvas.getContext('2d');
function frame(t,snapshot=true){world.draw(ctx,camera,t,null,{snapshot});return ctx.getImageData(0,0,1536,1152).data;}
function compare(a,b,r={x:0,y:0,w:3072,h:2304}){
  let changed=0,total=0;const sx=Math.ceil(r.x*.5),sy=Math.ceil(r.y*.5),ex=Math.floor((r.x+r.w)*.5),ey=Math.floor((r.y+r.h)*.5);
  for(let y=sy;y<ey;y++)for(let x=sx;x<ex;x++){const i=(y*1536+x)*4;total++;if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>3)changed++;}
  return{changed,total,ratio:total?changed/total:0};
}
(async()=>{
  await world.init();const a=frame(1000),b=frame(3100);
  const regions={
    ocean:{x:2090,y:2070,w:420,h:170},
    tree:{x:760,y:165,w:250,h:300},
    fauna:{x:685,y:985,w:110,h:100},
    dock:{x:1480,y:2035,w:35,h:95},
    dryTrail:{x:1490,y:1700,w:30,h:48}
  };
  const differences=Object.fromEntries(Object.entries(regions).map(([id,r])=>[id,compare(a,b,r)]));
  for(const id of ['ocean','tree','fauna'])assert(differences[id].changed>4,'Sem movimento observável: '+id);
  for(const id of ['dock','dryTrail'])assert.equal(differences[id].changed,0,'Água/ambiente moveu chão estável: '+id);
  world.setAmbientMotion(true);frame(0,false);frame(1000,false);world.setAmbientMotion(false);
  const pausedA=frame(1500,false),pausedB=frame(8000,false),pause=compare(pausedA,pausedB);
  assert.equal(pause.changed,0,'A pausa deve congelar todos os pixels do ambiente');
  world.setAmbientMotion(true);const resumed=frame(9000,false);assert.equal(compare(pausedB,resumed).changed,0,'Retomada pulou para outra pose');
  const advanced=frame(9800,false),resume=compare(resumed,advanced);assert(resume.changed>20,'Ambiente não retomou');
  const report={renderer:'Canvas real / RareWorld.draw',browserPlaytestCompleted:false,differences,pause,resume,passed:true};
  fs.mkdirSync(path.join(root,'verification'),{recursive:true});fs.writeFileSync(path.join(root,'verification/motion-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
