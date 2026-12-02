'use strict';
const fs=require('node:fs'),path=require('node:path'),{createCanvas,Image}=require('@napi-rs/canvas');
process.chdir(path.resolve(__dirname,'..'));
global.document={createElement:()=>createCanvas(1,1)};global.Image=Image;
require('../map-data.js');require('../assets/luffy/metadata.js');require('../terrain.js');require('../wind.js');require('../shore-motion.js');require('../../../../world-ambient-motion.js');require('../world.js');
(async()=>{
 await DawnWorld.init();
 function sample(t,x,y,w,h){const c=createCanvas(w,h),ct=c.getContext('2d');DawnWorld.draw(ct,{x,y,width:w,height:h,zoom:1},t,null);const data=ct.getImageData(0,0,w,h).data;c.width=1;c.height=1;return data;}
 function changed(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>3)n++;return n/(a.length/4);}
 DawnWorld.setWaterMotion(true);
 const active=changed(sample(1000,2700,2150,300,120),sample(3200,2700,2150,300,120));
 const pier=changed(sample(1000,1512,2120,42,60),sample(3200,1512,2120,42,60));
 // The V3 lawn sample now contains a deliberately animated fern. Sample bare lawn.
 const bareLawn={x:1560,y:1450,w:50,h:50};
 const overlaps=DawnMap.objects.some(p=>p.x<bareLawn.x+bareLawn.w&&p.x+p.w>bareLawn.x&&p.y<bareLawn.y+bareLawn.h&&p.base>bareLawn.y);
 if(overlaps)throw new Error('The bare-lawn isolation sample contains an object; choose a clear ground region.');
 const lawn=changed(sample(1000,bareLawn.x,bareLawn.y,bareLawn.w,bareLawn.h),sample(3200,bareLawn.x,bareLawn.y,bareLawn.w,bareLawn.h));
 DawnWorld.setWaterMotion(false);
 const paused=changed(sample(1000,2700,2150,300,120),sample(3200,2700,2150,300,120));
 if(active<.05||pier>0||lawn>0||paused>0)throw new Error('Isolation failed '+JSON.stringify({active,pier,lawn,paused}));
 const report={sceneVersion:DawnMap.version,passed:true,activeOceanChangedFraction:active,pierChangedFraction:pier,lawnChangedFraction:lawn,bareLawnSample:bareLawn,pausedOceanChangedFraction:paused,threshold:'RGB absolute difference sum > 3',scope:'Sampled clear water, pier floor and grass without decorative plants; Canvas runtime, not browser'};
 fs.writeFileSync('../dawn-output/water-verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
