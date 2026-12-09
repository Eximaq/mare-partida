'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas,Image}=require('@napi-rs/canvas');
const repo=path.resolve(__dirname,'..');

// Chromium materializes a blur's target surface at snapshot/first paint. Without
// a local clip, each prop can filter the entire 3072×2304 shadow atlas (~10 s).
// Observe real Canvas operations, and compare the clipped pixels with the same
// original projection on an unbounded reference surface.
for(const [id,prefix]of [['dawn','Dawn'],['conchas','Conchas'],['orange','Orange']]){
 test(`${id}: soft projected shadows stay local and retain their original pixels`,async()=>{
  const map={width:1024,height:768,step:16,pier:{x:30,y:690,w:60,h:60},land:[[0,0],[900,0],[900,700],[0,700]],interactions:[],
   assets:{materials:'fixture.png'},atlas:{treeA:{sheet:'materials',rect:[0,0,32,64]}},
   objects:[{id:'a',kind:'treeA',x:100,y:140,w:100,h:140,base:280,feet:[]},{id:'b',kind:'treeA',x:600,y:300,w:130,h:190,base:490,feet:[],flip:true}],inside:()=>true,onRoad:()=>false};
  const source=createCanvas(32,64),paint=source.getContext('2d');paint.fillStyle='#59782b';paint.fillRect(3,2,24,56);paint.clearRect(3,2,8,9);
  class FixtureImage extends Image{set src(value){super.src=source.toBuffer('image/png');}get src(){return super.src;}}
  let filtered=0;
  function canvas(){
   const result=createCanvas(1,1),ctx=result.getContext('2d'),methods={};
   for(const name of ['save','restore','beginPath','rect','clip','drawImage'])methods[name]=ctx[name].bind(ctx);
   let rectangle=null,clip=null;const stack=[];
   ctx.save=()=>{stack.push(clip);methods.save();};ctx.restore=()=>{clip=stack.pop()??null;methods.restore();};
   ctx.beginPath=()=>{rectangle=null;methods.beginPath();};
   ctx.rect=(x,y,w,h)=>{rectangle={x,y,w,h};methods.rect(x,y,w,h);};
   ctx.clip=(...args)=>{if(rectangle)clip=rectangle;methods.clip(...args);};
   ctx.drawImage=(...args)=>{
    if(!String(ctx.filter).startsWith('blur(')){methods.drawImage(...args);return;}
    filtered++;
    assert.ok(clip&&clip.w*clip.h<map.width*map.height/10,'a prop blur must not rasterize the whole shadow atlas');
    const reference=createCanvas(result.width,result.height),ref=reference.getContext('2d'),m=ctx.getTransform();
    ref.setTransform(m.a,m.b,m.c,m.d,m.e,m.f);ref.globalAlpha=ctx.globalAlpha;ref.filter=ctx.filter;ref.drawImage(...args);
    methods.drawImage(...args);
    const x=Math.max(0,Math.floor(clip.x)-4),y=Math.max(0,Math.floor(clip.y)-4),w=Math.min(result.width-x,Math.ceil(clip.w)+8),h=Math.min(result.height-y,Math.ceil(clip.h)+8);
    const a=ctx.getImageData(x,y,w,h).data,b=ref.getImageData(x,y,w,h).data;
    // Compare visible 8-bit pixels. Unpremultiplied RGB can differ greatly at
    // alpha 2/255 versus 3/255 even when the displayed edge differs by one level.
    for(let i=0;i<a.length;i+=4){
     assert.ok(Math.abs(a[i+3]-b[i+3])<=1,'soft-edge coverage stays unchanged');
     for(let channel=0;channel<3;channel++){
      const actual=Math.round(a[i+channel]*a[i+3]/255+255-a[i+3]);
      const expected=Math.round(b[i+channel]*b[i+3]/255+255-b[i+3]);
      assert.ok(Math.abs(actual-expected)<=1,'clipping must preserve the visible soft silhouette, including flipped sprites');
     }
    }
   };
   return result;
  }
  const box={console,performance,setTimeout,Image:FixtureImage,document:{createElement:canvas,hidden:false},[prefix+'Map']:map};
  box[prefix+'Terrain']={build(M,atlas,make){return{ground:make(M.width,M.height),water:make(M.width,M.height),foam:make(M.width,M.height),shore:[]};}};
  vm.createContext(box);for(const file of ['world-ambient-motion.js',`prototypes/maps/${id}/world.js`])vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),box,{filename:file});
  await box[prefix+'World'].init({includeHero:false});assert.equal(filtered,map.objects.length,'existing soft shadows remain enabled');
 });
}
