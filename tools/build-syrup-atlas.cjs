'use strict';
// Records alpha bounds only. Generated source PNGs are kept byte-for-byte intact.
const fs=require('node:fs'),path=require('node:path'),{PNG}=require('pngjs');
const dir=path.resolve(__dirname,'../assets/syrup-village/modular-hd');
const sheets={mansion:'syrup-mansion.png',cottages:'syrup-cottages.png',props:'syrup-props.png',nature:'syrup-nature.png',materials:'syrup-materials.png',cliff:'syrup-cliff-face.png'};
const specs=[
 ['mansion','mansion',null],
 ['cottageThatch','cottages',[0,0,512,512]],['cottageTile','cottages',[512,0,482,512]],['tavern','cottages',[994,0,542,512]],
 ['cottageSlate','cottages',[0,512,512,512]],['toolShed','cottages',[512,512,512,512]],['well','cottages',[1024,512,512,512]],
 ...['estateWall','gatePillar','gateLeaf','fence','barrels','bench','garden','logs','rock','bollard','rowboat','laundry'].map((name,i)=>[name,'props',[i%4*362,Math.floor(i/4)*362,362,362]]),
 ...['oakA','oakB','groveTree','shrub','flowers','fernGrass'].map((name,i)=>[name,'nature',[i%3*512,Math.floor(i/3)*512,512,512]])
];
const decoded={},frames={};
for(const [kind,sheet,region]of specs){
 const png=decoded[sheet]||(decoded[sheet]=PNG.sync.read(fs.readFileSync(path.join(dir,sheets[sheet]))));
 const [rx,ry,rw,rh]=region||[0,0,png.width,png.height];let minX=rx+rw,minY=ry+rh,maxX=rx,maxY=ry;
 for(let y=ry;y<ry+rh;y++)for(let x=rx;x<rx+rw;x++)if(png.data[(y*png.width+x)*4+3]>32){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
 minX=Math.max(rx,minX-2);minY=Math.max(ry,minY-2);maxX=Math.min(rx+rw-1,maxX+2);maxY=Math.min(ry+rh-1,maxY+2);
 frames[kind]={sheet,rect:[minX,minY,maxX-minX+1,maxY-minY+1],pivotNormalized:[.5,1]};
}
frames.cottageThatch.effects={smoke:[.72,.035]};
frames.cottageSlate.effects={smoke:[.77,.03]};
frames.laundry.effects={cloth:[[.14,.22,.28,.49],[.46,.23,.17,.43],[.67,.19,.22,.44]]};
fs.writeFileSync(path.join(dir,'atlas.json'),JSON.stringify({version:1,sheets,frames},null,2)+'\n');
console.log(JSON.stringify({frames:Object.keys(frames).length,sheets:Object.keys(sheets).length,framesBounds:frames},null,2));
