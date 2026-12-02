/* Actual Canvas renderer for the Seven Blades art review, without game.js or server state.
 * node tools/render-seven-blades.cjs [--out dir] [--frames [temporary-dir]] [--fps 24]
 * --frames exports exactly 10 seconds; encode the returned JPEG sequence separately. */
'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {fileURLToPath,pathToFileURL}=require('node:url');
const repo=path.resolve(__dirname,'..');
let canvasRuntime;
try{canvasRuntime=require('@napi-rs/canvas');}
catch{canvasRuntime=require(path.join(repo,'prototypes/maps/dawn/node_modules/@napi-rs/canvas'));}
const {createCanvas,Image}=canvasRuntime;
function parseArgs(args){
  const options={out:path.join(repo,'artifacts/seven-blades'),frames:false,framesDir:null,fps:24,duration:10};
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(arg==='--out'){
      if(!args[i+1]||args[i+1].startsWith('--'))throw new Error('--out requires an output directory.');
      options.out=path.resolve(args[++i]);
    }else if(arg==='--frames'){
      options.frames=true;if(args[i+1]&&!args[i+1].startsWith('--'))options.framesDir=path.resolve(args[++i]);
    }else if(arg==='--fps'){
      options.fps=Number(args[++i]);if(!Number.isInteger(options.fps)||options.fps<1||options.fps>60)throw new Error('--fps must be an integer from 1 to 60.');
    }else if(!arg.startsWith('-')&&i===0)options.out=path.resolve(arg);
    else throw new Error('Unknown argument: '+arg);
  }
  if(options.framesDir){
    const relative=path.relative(path.join(repo,'docs'),options.framesDir);
    if(relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative)))throw new Error('Video frames must stay outside docs; use a temporary directory.');
  }
  return options;
}
function localPath(value){
  const raw=String(value);
  if(raw.startsWith('file:'))return fileURLToPath(new URL(raw));
  if(/^https?:/.test(raw))throw new Error('External resources are not loaded by this local renderer: '+raw);
  return path.resolve(repo,raw.split(/[?#]/)[0]);
}
class LocalImage extends Image{
  set src(value){super.src=typeof value==='string'&&!value.startsWith('data:')?localPath(value):value;}
  get src(){return super.src;}
}
async function createRuntime(){
  const document={currentScript:null,createElement(tag){if(tag!=='canvas')throw new Error('Unexpected DOM element: '+tag);return createCanvas(1,1);}};
  const context=vm.createContext({console,URL,document,Image:LocalImage,performance,setTimeout,clearTimeout,Uint8Array,Uint8ClampedArray,Float32Array,Float64Array,Int32Array,Map,Set,Math,
    matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),
    location:{href:pathToFileURL(path.join(repo,'prototypes/maps/seven-blades/index.html')).href},
    async fetch(value){const file=localPath(value),bytes=await fs.promises.readFile(file);return {ok:true,status:200,url:pathToFileURL(file).href,json:async()=>JSON.parse(bytes.toString('utf8')),text:async()=>bytes.toString('utf8'),arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};}
  });
  context.window=context;
  function load(file){document.currentScript={src:pathToFileURL(path.join(repo,file)).href};vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),context,{filename:file});}
  for(const file of ['world-map-exports-data.js','daily-sword-arena-data.js','world-map-exports.js','world-system.js','world-ambient-motion.js','seven-blades-data.js','seven-blades-terrain.js','seven-blades-world.js','daily-sword-boss-art-data.js','prototypes/maps/dawn/assets/luffy/metadata.js'])load(file);
  const renderer=context.MareSevenBlades,meta=context.DawnLuffyMetadata,source=context.MareDailySwordArena;
  if(!renderer)throw new Error('MareSevenBlades was not installed by seven-blades-world.js.');
  const loadImage=file=>new Promise((resolve,reject)=>{const image=new LocalImage();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Image unavailable: '+file));image.src=file;});
  const avatarEntries=Promise.all(['idle','walk'].flatMap(kind=>['north','south','east'].map(async dir=>[kind+'-'+dir,await loadImage('prototypes/maps/dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png')])));
  const actor=context.MareDailySwordBossArtData?.actors?.['daily-mihawk'],clip=actor?.clips?.idle?.south;
  const reference=clip&&fs.existsSync(path.join(repo,clip.image))?{actor,clip,image:await loadImage(clip.image),x:source.bossSpawn.x,y:source.bossSpawn.y,label:'Mihawk · referência de escala'}:null;
  const [,avatarImages]=await Promise.all([renderer.prepare(),avatarEntries]);
  const images=Object.fromEntries(avatarImages),map=context.MareWorld.maps['arena-espadachins'],navigation=new context.MareWorld.Navigation(map,16);
  if(!navigation.walkable(map.spawn.x,map.spawn.y))throw new Error('The original arena spawn is blocked.');
  const referenceClock=context.MareAmbientMotion.createClock();
  function cameraFor(hero,width,height,zoom=1){const camera=new context.MareWorld.Camera();camera.width=width/zoom;camera.height=height/zoom;camera.zoom=zoom;camera.update(hero,map,0,true);return camera;}
  function drawAvatar(ctx,hero,seconds){
    const kind=hero.walking?'walk':'idle',dir=hero.dir==='west'?'east':hero.dir,clip=meta.clips[kind+'_brawler_bare'];
    const index=Math.floor(seconds*clip.fps)%clip.frames[dir].length,frame=clip.frames[dir][index],scale=105/clip.directions[dir].bodyHeight;
    const offset=hero.walking?(meta.worldPresentation?.walkOffsets?.walk_brawler_bare?.[hero.dir]?.[index]||0):0;
    ctx.save();ctx.translate(hero.x+offset*scale,hero.y);ctx.fillStyle='#15383845';ctx.beginPath();ctx.ellipse(0,1,15,5,0,0,Math.PI*2);ctx.fill();
    if(hero.dir==='west')ctx.scale(-1,1);
    ctx.drawImage(images[kind+'-'+dir],...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale);ctx.restore();
  }
  function drawReference(ctx,seconds,reduced){
    if(!reference)return;
    const {clip,image,x,y}=reference,t=referenceClock.sample(seconds,reduced),index=Math.floor(t*clip.fps)%clip.frames;
    const columns=Math.floor(image.width/clip.size),scale=118/(clip.bounds[0][3]-clip.bounds[0][1]);
    ctx.save();ctx.translate(x,y);ctx.fillStyle='#15383840';ctx.beginPath();ctx.ellipse(0,1,19,6,0,0,Math.PI*2);ctx.fill();
    ctx.drawImage(image,index%columns*clip.size,Math.floor(index/columns)*clip.size,clip.size,clip.size,-clip.anchor[0]*scale,-clip.anchor[1]*scale,clip.size*scale,clip.size*scale);ctx.restore();
  }
  function draw(width,height,camera,hero,seconds,reduced=false,target=null){
    const canvas=target||createCanvas(width,height),ctx=canvas.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,width,height);ctx.fillStyle='#1f7881';ctx.fillRect(0,0,width,height);
    ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    renderer.ground(ctx,camera,camera.width,camera.height,seconds,reduced);
    const queue=renderer.props().map(object=>({base:object.base??object.pivotY??object.y+object.h,object}));
    queue.push({base:hero.y,hero:true});if(reference)queue.push({base:reference.y,reference:true});queue.sort((a,b)=>a.base-b.base);
    for(const item of queue)if(item.hero)drawAvatar(ctx,hero,seconds);else if(item.reference)drawReference(ctx,seconds,reduced);else renderer.prop(ctx,item.object,seconds,reduced);
    renderer.foreground(ctx,camera,camera.width,camera.height,seconds,reduced);ctx.restore();return canvas;
  }
  function advance(hero,route,dt){
    const before={x:hero.x,y:hero.y};navigation.follow(hero,route,190,Math.min(1,Math.max(0,dt)));
    const dx=hero.x-before.x,dy=hero.y-before.y;hero.walking=Math.hypot(dx,dy)>.01;
    if(hero.walking)hero.dir=Math.abs(dx)>Math.abs(dy)?(dx<0?'west':'east'):(dy<0?'north':'south');return hero;
  }
  return {context,renderer,source,map,navigation,reference,avatarHeight:105,cameraFor,draw,advance};
}
const cameraRecord=camera=>({x:camera.x,y:camera.y,width:camera.width,height:camera.height,zoom:camera.zoom});
async function run(options=parseArgs(process.argv.slice(2))){
  const started=performance.now(),r=await createRuntime(),output=path.resolve(options.out);
  const {map,source,navigation}=r,spawnHero={...map.spawn,dir:'south',walking:false};
  const detailHero={x:source.bossSpawn.x,y:source.bossSpawn.y+190,dir:'north',walking:false};
  if(!navigation.walkable(detailHero.x,detailHero.y)||!navigation.path(spawnHero,detailHero).length)throw new Error('The review position cannot be reached from the original spawn.');
  fs.mkdirSync(output,{recursive:true});
  const overviewCamera={x:0,y:0,width:map.width,height:map.height,zoom:.75};
  const detailCamera=r.cameraFor(detailHero,1366,768),mobileCamera=r.cameraFor(detailHero,390,844);
  const views=[
    {key:'overview',file:'Sete_Laminas_Visao_Geral.jpg',width:1536,height:1344,camera:overviewCamera,hero:spawnHero,type:'image/jpeg'},
    {key:'detail',file:'Sete_Laminas_Detalhe.png',width:1366,height:768,camera:detailCamera,hero:detailHero,type:'image/png'},
    {key:'mobile',file:'Sete_Laminas_Mobile.png',width:390,height:844,camera:mobileCamera,hero:detailHero,type:'image/png'}
  ];
  const report={renderer:'@napi-rs/canvas with actual MareSevenBlades',browserPlaytest:false,previewPageLayoutTested:false,
    world:{id:map.id,width:map.width,height:map.height},physicalColliders:map.colliders.length,avatarWorldHeight:105,spawnWalkable:true,
    routeToBoss:navigation.path(map.spawn,source.bossSpawn).length>0,objects:r.renderer.props().length,
    reference:r.reference?{actor:'daily-mihawk',label:r.reference.label,x:r.reference.x,y:r.reference.y,worldHeight:118,assignedDailyBoss:false}:null,views:{}};
  for(const view of views){
    const file=path.join(output,view.file),canvas=r.draw(view.width,view.height,view.camera,view.hero,3.7);
    fs.writeFileSync(file,view.type==='image/jpeg'?canvas.toBuffer(view.type,94):canvas.toBuffer(view.type));
    report.views[view.key]={file,width:view.width,height:view.height,camera:cameraRecord(view.camera),hero:{...view.hero}};
  }
  if(options.frames){
    const directory=options.framesDir||fs.mkdtempSync(path.join(os.tmpdir(),'seven-blades-frames-'));
    fs.mkdirSync(directory,{recursive:true});const total=options.duration*options.fps,hero={...spawnHero,dir:'north'},route=navigation.path(hero,detailHero),camera=r.cameraFor(hero,1366,768);
    const frameCanvas=createCanvas(1366,768),memorySamples=[];
    let allWalkable=true;
    for(let i=0;i<total;i++){
      if(i){r.advance(hero,route,1/options.fps);camera.update(hero,map,1/options.fps);}
      allWalkable&&=navigation.walkable(hero.x,hero.y);
      const frame=r.draw(1366,768,camera,hero,3.7+i/options.fps,false,frameCanvas);
      fs.writeFileSync(path.join(directory,'frame-'+String(i).padStart(4,'0')+'.jpg'),frame.toBuffer('image/jpeg',94));
      if(i%options.fps===0||i===total-1)memorySamples.push({frame:i,rssMiB:Math.round(process.memoryUsage().rss/1048576)});
      if(i&&i%options.fps===0)process.stderr.write('Rendered '+i+'/'+total+' frames.\n');
    }
    if(!allWalkable)throw new Error('Frame traversal left the original walkable floor.');
    report.frames={directory,pattern:path.join(directory,'frame-%04d.jpg'),count:total,fps:options.fps,durationSeconds:options.duration,width:1366,height:768,
      startHero:{...spawnHero,dir:'north'},endHero:{...hero},allFramesWalkable:allWalkable,canvasBuffers:1,memorySamples,encodedVideo:false};
  }
  report.renderMs=Math.round(performance.now()-started);report.rendererSnapshot=r.renderer.snapshot();
  fs.writeFileSync(path.join(output,'render-verification.json'),JSON.stringify(report,null,2)+'\n');return report;
}
module.exports={parseArgs,createRuntime,run};
if(require.main===module)run().then(report=>console.log(JSON.stringify(report,null,2))).catch(error=>{console.error(error);process.exitCode=1;});
