'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {createCanvas,Image}=require('@napi-rs/canvas');
const {PNG}=require('pngjs');
const ROOT=path.resolve(__dirname,'../..');

function fixture(){
  const sheets={};
  for(const name of ['structures','props','nature','details']){
    const c=createCanvas(384,384),x=c.getContext('2d');
    const colors={structures:'#a29f8a',props:'#a87b44',nature:'#527c50',details:'#bc5546'};
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
      x.fillStyle=colors[name];x.fillRect(col*128+20,row*128+12,88,108);
      x.fillStyle='#e9d9a5';x.fillRect(col*128+30,row*128+26,12,38);
      x.fillStyle='#304d45';x.fillRect(col*128+55,row*128+60,35,7);
    }
    sheets[name+'.png']=c;
  }
  const materials=createCanvas(768,512),mc=materials.getContext('2d');
  const materialNames=['water','stone','sand','grass','wood','trim'];
  for(const [i,color]of ['#245f81','#8c8d82','#b8a27b','#748465','#8c6645','#637779'].entries()){
    const x=i%3*256,y=Math.floor(i/3)*256;mc.fillStyle=color;mc.fillRect(x,y,256,256);
    mc.strokeStyle='#ffffff16';mc.lineWidth=2;
    for(let n=0;n<256;n+=32){mc.beginPath();mc.moveTo(x+n,y);mc.lineTo(x+n,y+256);mc.stroke();}
  }
  sheets['materials.png']=materials;
  const art={assetPath:'assets/kingdom-war/bastion/',sheets:Object.fromEntries(Object.keys(sheets).map(p=>[p.slice(0,-4),p])),
    materials:Object.fromEntries(materialNames.map((name,i)=>[name,{sheet:'materials',rect:[i%3*256,Math.floor(i/3)*256,256,256],size:256}])),
    frames:{
      bastion:{sheet:'structures',rect:[0,0,128,128],pivotNormalized:[.5,1]},
      tree:{sheet:'nature',rect:[0,0,128,128],motion:'foliage'},
      mast:{sheet:'props',rect:[128,0,128,128]},
      banner:{sheet:'details',rect:[0,0,128,128],motion:'cloth'},
      brazier:{sheet:'props',rect:[0,128,128,128],motion:'fire',effects:{fire:{anchorNormalized:[.5,.25],widthNormalized:.45,heightNormalized:.38}}},
      boat:{sheet:'props',rect:[128,128,128,128],motion:'boat'},
      lantern:{sheet:'details',rect:[128,0,128,128],motion:'lantern'}
    },
    objects:[
      {id:'north-bastion',kind:'bastion',cx:1152,base:465,w:600,h:340,solidVisual:true},
      {id:'western-tree',kind:'tree',cx:160,base:1100,w:130,h:220,solidVisual:true},
      {id:'west-mast',kind:'mast',cx:330,base:465,w:30,h:160,solidVisual:true},
      {id:'west-banner',kind:'banner',cx:400,base:405,w:120,h:80,anchor:'left'},
      {id:'north-brazier',kind:'brazier',cx:1870,base:455,w:64,h:96,solidVisual:true},
      {id:'southern-boat',kind:'boat',cx:160,base:1420,w:190,h:100},
      {id:'north-lantern',kind:'lantern',cx:1650,base:420,w:40,h:64}
    ]};
  const floor={x:256,y:480,w:1792,h:768};
  const map={id:'kingdom-war-bastion',name:'Bastião dos Reinos',width:2304,height:1536,
    spawn:{x:512,y:896},enemySpawn:{x:1792,y:896},colliders:[],
    terrainWalkable:(x,y,r=10)=>x-r>=256&&x+r<=2048&&y-r>=480&&y+r<=1248};
  return {data:{id:map.id,width:2304,height:1536,floor,map},art,sheets};
}

async function load(options={}){
  for(const file of ['kingdom-war-terrain.js','kingdom-war-arena.js'])assert.ok(fs.existsSync(path.join(ROOT,file)),'Guerra dos Reinos requires '+file);
  const input=fixture(),document={hidden:!!options.hidden,currentScript:null,createElement:()=>createCanvas(1,1)};
  const media={matches:!!options.reduced};
  const context=vm.createContext({console,URL,Image,document,matchMedia:()=>media,performance});
  for(const file of ['world-ambient-motion.js','kingdom-war-terrain.js','kingdom-war-arena.js']){
    document.currentScript={src:pathToFileURL(path.join(ROOT,file)).href};
    vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),context,{filename:file});
  }
  if(options.mutate)options.mutate(input);
  const renderer=context.MareKingdomWarArena.create({data:input.data,art:input.art,
    makeCanvas:createCanvas,
    loadImage:async url=>{
      if(String(url).startsWith('data:')){const im=new Image();im.src=url;await im.decode();return im;}
      const key=String(url).split('/').pop();if(options.fail===key)throw Error('Fixture image unavailable');
      const source=input.sheets[key];if(!source)throw Error('Unknown test image '+key);
      const im=new Image();im.src=source.toBuffer('image/png');await im.decode();return im;
    }});
  if(options.prepare!==false)await renderer.prepare();
  return {renderer,context,document,media,...input};
}
function draw(s,time,paused=false,camera={x:0,y:0,width:2304,height:1536},groundOnly=false){
  const canvas=createCanvas(camera.width,camera.height),c=canvas.getContext('2d');
  c.translate(-camera.x,-camera.y);c.imageSmoothingEnabled=false;
  if(!s.renderer.ground(c,camera,camera.width,camera.height,time,paused))throw Error('Ground was not ready');
  if(!groundOnly){
    for(const p of s.renderer.props().slice().sort((a,b)=>a.base-b.base))s.renderer.drawProp(c,p,time,paused);
    s.renderer.foreground(c,camera,camera.width,camera.height,time,paused);
  }
  if(c.imageSmoothingEnabled!==false)throw Error('Renderer changed actor image sampling');
  return canvas;
}
function region(canvas,x,y,w,h){return Buffer.from(canvas.getContext('2d').getImageData(x,y,w,h).data);}
async function loadReal(options={}){
  const loaded=[],media={matches:!!options.reduced};
  class FileImage extends Image {
    set src(value){
      if(String(value).startsWith('data:')){super.src=value;return;}
      const file=String(value).startsWith('file:')?fileURLToPath(value):path.resolve(ROOT,value);
      loaded.push(path.relative(ROOT,file).split(path.sep).join('/'));
      const bytes=fs.readFileSync(file);
      // Only test transport is normalized; original generated PNGs stay intact.
      super.src=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?PNG.sync.write(PNG.sync.read(bytes)):bytes;
    }
  }
  const document={hidden:!!options.hidden,currentScript:null,createElement:()=>createCanvas(1,1)};
  const context=vm.createContext({console,URL,Image:FileImage,document,performance,matchMedia:()=>media});
  for(const file of ['world-ambient-motion.js','kingdom-war-map-data.js','kingdom-war-art-data.js','kingdom-war-terrain.js','kingdom-war-arena.js']){
    assert.ok(fs.existsSync(path.join(ROOT,file)),'The integrated arena requires '+file);
    document.currentScript={src:pathToFileURL(path.join(ROOT,file)).href};
    vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),context,{filename:file});
  }
  const renderer=context.MareKingdomWarArena;if(options.prepare!==false)await renderer.prepare();
  return {renderer,context,document,media,loaded,data:context.MareKingdomWarMapData,art:context.MareKingdomWarArt};
}
module.exports={ROOT,load,loadReal,draw,region,createCanvas};
