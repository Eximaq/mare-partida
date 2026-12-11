'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),test=require('node:test');
const {fixture,alphaBounds,canvas:cv}=require('./helpers/player-v6-fixture.cjs');
const game=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const helpers=game.slice(game.indexOf('  function drawCharacterStatusPreview('),game.indexOf('  function invSymbol('));
function bounds(surface,minAlpha=1){
 const {width:w,height:h}=surface,v=surface.getContext('2d').getImageData(0,0,w,h).data;
 let left=w,right=-1,top=h,bottom=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(v[(y*w+x)*4+3]>=minAlpha){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 return {left,right,top,bottom,height:bottom-top+1,width:right-left+1};
}
function referenceFit(source,preview){
 const {left,top,width,height}=bounds(source,16),w=preview.width,h=preview.height;
 const scale=Math.min((w-20)/width,(h-20)/height),fitted=bounds(preview);
 assert(Math.abs(fitted.left+fitted.right+1-w)<=2,'centered horizontally');
 assert(Math.abs(fitted.top+fitted.bottom+1-h)<=2,'centered vertically');
 assert(Math.abs(fitted.width-(w-20))<=2||Math.abs(fitted.height-(h-20))<=2,'fills a side of the safe area');
 const expected=cv.createCanvas(w,h),ctx=expected.getContext('2d');ctx.imageSmoothingEnabled=false;
 ctx.drawImage(source,left,top,width,height,Math.floor((w-width*scale)/2),Math.floor((h-height*scale)/2),width*scale,height*scale);return expected;
}
test('game status and inventory paint the saved V6 appearance with bounded fitting and no save mutations',async()=>{
 for(const gender of ['masculino','feminino']){
  const f=fixture(),core=f.createCore();await core.ready;
  const who={classId:'sword',appearance96:{gender,skinColor:'ebony',hairStyle:gender==='feminino'?'female-wavy':'hair-spiky',hairColor:'blue'},
    equipment:{weapon:{def:0},coat:{def:6},boots:{def:9}},zoanTransformed:true},saved=JSON.stringify(who);
  const shown=f.Visual.portraitPlayer({...who,zoanTransformed:false});
  assert.equal(shown.equipment.weapon,undefined);assert.equal(who.equipment.weapon.def,0);
  assert.equal(await core.prepareVisual(shown,{action:'idle',direction:'south'}),true);
  const status=cv.createCanvas(272,248),inventory=cv.createCanvas(272,280),expected=cv.createCanvas(272,280);
  status.dataset={};Object.assign(inventory,{dataset:{},clientWidth:272,clientHeight:280});
  const box=vm.createContext({$:id=>id==='characterSprite'?status:null,game:who,world:{time:.375},lobby96:core,
    MarePlayerVisual:f.Visual,MareVisualCompletoRenderer:{equipped:()=>false},inventory});
  vm.runInContext(helpers+'\ndrawCharacterStatusPreview();drawInventoryAvatar(inventory);',box);
  assert.equal(status.dataset.avatarRenderer,'player-v6');assert.equal(inventory.dataset.avatarRenderer,'player-v6');
  for(const surface of [status,inventory]){const b=alphaBounds(surface);assert.ok(b.pixels>100&&b.top>0&&b.bottom<surface.height-1&&b.left>0&&b.right<surface.width-1);}
  const fitted=alphaBounds(inventory);assert.ok(Math.abs(fitted.left+fitted.right+1-inventory.width)<=2);assert.ok(Math.abs(fitted.top+fitted.bottom+1-inventory.height)<=2);
  assert.equal(core.drawWorldPortrait(expected.getContext('2d'),shown,{consumer:'inventory',zoom:2,y:260,fit:true,worldPose:true,time:.375}),true);
  assert.deepEqual(inventory.getContext('2d').getImageData(0,0,272,280).data,expected.getContext('2d').getImageData(0,0,272,280).data);
  assert.equal(status.getContext('2d').getTransform().a,1);assert.equal(JSON.stringify(who),saved);
 }
});

test('full-body cosmetic equipment fits its south map frame in inventory',async()=>{
 const root=process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..');
 const atlas=JSON.parse(fs.readFileSync(path.join(root,'assets/skins/visual-completo/zoro/atlas.json'),'utf8'));
 // Decode the original PNG pixels in the test adapter; native canvas cannot
 // read the C2PA metadata embedded in these unmodified source sheets.
 class Image{
  constructor(){
   const c=cv.createCanvas(1,1);
   Object.defineProperty(c,'src',{set(file){
    const png=require('pngjs').PNG.sync.read(fs.readFileSync(path.join(root,file)));
    c.width=c.naturalWidth=png.width;c.height=c.naturalHeight=png.height;
    c.getContext('2d').putImageData(new cv.ImageData(new Uint8ClampedArray(png.data),png.width,png.height),0,0);
   }});
   c.decode=()=>Promise.resolve();return c;
  }
 }
 const box=vm.createContext({fetch:async()=>({ok:true,json:async()=>atlas}),Image,console,
  document:{createElement:()=>cv.createCanvas(1,1)},MarePlayerVisual:require('../player-visual.js')});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../visual-completo-renderer.js'),'utf8'),box);
 const renderer=box.MareVisualCompletoRenderer;
 const who={classId:'sword',appearance96:{hairColor:'blue'},equipment:{visual_completo:{def:187},weapon:{def:0}}};
 const saved=JSON.stringify(who),actual=cv.createCanvas(272,280);
 let drawn=false;
 for(let i=0;i<6&&!drawn;i++){
  drawn=renderer.draw(actual.getContext('2d'),who,{action:'idle',direction:'south',time:.375,consumer:'inventory',
   inventoryPresentation:true,avatarZoom:null,x:136,y:260,scale:256/46});
  if(!drawn)await new Promise(resolve=>setImmediate(resolve));
 }
 assert(drawn);
 const pose=renderer.pose(atlas,who,{action:'idle',direction:'south'});
 const raw=cv.createCanvas(...pose.frame.rect.slice(2)),[x,y]=pose.frame.anchor;
 assert(renderer.draw(raw.getContext('2d'),who,{action:'idle',direction:'south',x,y,scale:96/46/pose.scale}));
 const expected=referenceFit(raw,actual);
 assert.equal(Buffer.compare(Buffer.from(actual.getContext('2d').getImageData(0,0,272,280).data),Buffer.from(expected.getContext('2d').getImageData(0,0,272,280).data)),0,'skin fits the visible pixels of the south map frame');
 assert.equal(JSON.stringify(who),saved);
});
