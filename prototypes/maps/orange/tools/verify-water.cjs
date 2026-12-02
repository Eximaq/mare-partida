'use strict';
const fs=require('node:fs'),path=require('node:path'),{createCanvas,Image}=require('@napi-rs/canvas');
process.chdir(path.resolve(__dirname,'..'));
global.document={createElement:()=>createCanvas(1,1)};global.Image=Image;
require('../map-data.js');require('../assets/luffy/metadata.js');require('../terrain.js');require('../wind.js');require('../shore-motion.js');require('../ambient.js');require('../world.js');
(async()=>{
 await OrangeWorld.init();
 function sample(t,x,y,w,h){const c=createCanvas(w,h),ct=c.getContext('2d');OrangeWorld.draw(ct,{x,y,width:w,height:h,zoom:1},t,null);const data=ct.getImageData(0,0,w,h).data;c.width=1;c.height=1;return data;}
 function changed(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>3)n++;return n/(a.length/4);}
 OrangeWorld.setWaterMotion(true);
 const active=changed(sample(1000,2700,2150,300,120),sample(3200,2700,2150,300,120));
 const pier=changed(sample(1000,1512,2030,42,60),sample(3200,1512,2030,42,60));
 // Fixed patch between town props: the moving sea must not alter dry ground.
 const bareLawn={x:1400,y:1380,w:32,h:32};
 const overlaps=OrangeMap.objects.some(p=>p.x<bareLawn.x+bareLawn.w&&p.x+p.w>bareLawn.x&&p.y<bareLawn.y+bareLawn.h&&p.base>bareLawn.y);
 if(overlaps)throw new Error('The bare-lawn isolation sample contains an object; choose a clear ground region.');
 const lawn=changed(sample(1000,bareLawn.x,bareLawn.y,bareLawn.w,bareLawn.h),sample(3200,bareLawn.x,bareLawn.y,bareLawn.w,bareLawn.h));
 OrangeWorld.setWaterMotion(false);
 const paused=changed(sample(1000,2700,2150,300,120),sample(3200,2700,2150,300,120));
 const pausedTown=changed(sample(1000,600,350,1600,1050),sample(3200,600,350,1600,1050));
 if(active<.05||pier>0||lawn>0||paused>0||pausedTown>0)throw new Error('Isolation failed '+JSON.stringify({active,pier,lawn,paused,pausedTown}));
 const report={sceneVersion:OrangeMap.version,passed:true,activeOceanChangedFraction:active,pierChangedFraction:pier,dryGroundChangedFraction:lawn,dryGroundSample:bareLawn,pausedOceanChangedFraction:paused,pausedTownChangedFraction:pausedTown,threshold:'RGB absolute difference sum > 3',scope:'Mar, piso do cais, chão seco e praça de Orange Town com ambiente pausado; runtime Canvas, não navegador.'};
 fs.writeFileSync('verification/motion-isolation.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
