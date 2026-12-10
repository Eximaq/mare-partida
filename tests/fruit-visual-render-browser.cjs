'use strict';
// Local renderer/asset verification using real cast histories. This fixture
// deliberately does not claim an authenticated full-game or production test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),E=require('../world-battle.cjs'),C=require('../character-system.js'),F=require('../forge-system.js');
const A=require('../akuma-system.js'),Visual=require('../fruit-visuals.cjs'),Lower=require('../fruit-lower-visuals.cjs');
const navigation=require('../kingdom-war-navigation.cjs').navigation,root=path.resolve(__dirname,'..');
const out=process.env.MARE_QA_DIR||path.join(require('node:os').tmpdir(),'mare-fruit-visual-audit');
const start=Date.now();
const scripts=['fruit-art-cache.js','paramecia-rework-manifest.js','paramecia-rework-data.js','combat-animation.js',
 'neko-system.js','ushi-rules.js','ushi-art-data.js','ushi-system.js','doru-data.js','doru-system.js','wolf-data.js','wolf-system.js','akuma-passives.js',
 'rank-c-data.js','rank-c-system.js','rank-c-expansion-data.js','rank-c-expansion.js','rank-b-data.js','rank-b-system.js',
 'hoya-data.js','hoya-system.js','jiki-data.js','jiki-assembly-art.js','jiki-system.js','ryu-data.js','ryu-system.js',
 'rank-s-data.js','rank-s-rework-data.js','rank-s-rework.js','rank-s-system.js','rank-a-data.js','rank-a-expansion.js','rank-a-system.js',
 'akuma-system.js','supa-art.js','zoan-art.js','sprite-combat-v2-data.js','sprite-combat-v2.js','peer-fruit-art.js','apps/account-client/game-ui.js'];
function scenario(fruit,key){
 const stats=C.derive({classId:'sword',level:60},E.catalog.classes.sword,E.catalog.factions.pirate,F.aggregate({},[]));stats.maxEnergy=1000;
 const battle=E.create(null,stats,start),hero={x:1100,y:850,direction:'right'};
 Object.assign(battle,{area:'good-valley',hp:stats.maxHP*.5,auto:false,autoSkills:false,
  mobs:[{id:'enemy',alive:true,hp:1e7,maxHP:1e7,x:fruit.id==='akuma_ryu_ryu'||fruit.id==='akuma_neko_leopard'&&key==='2'?1180:1200,y:850,defense:0,magicDefense:0,attack:10}],targetId:'enemy'});
 if(fruit.id==='akuma_kuku_kuku')Object.assign(battle.mobs[0],{alive:false,hp:0,corpseUntil:start+10000});
 const context={hero,nav:navigation(),stats,baseStats:stats,fruitId:fruit.id,classId:'sword',factionId:'pirate',level:60,now:start,
  dt:.05,rng:()=>.5,shared:{actorId:'self',owns:()=>false},pvp:{hit:()=>{}}};
 E.fruitTransform(battle,true,context);
 let from=0;
 if(fruit.id==='akuma_hoya_hoya'&&key==='2'){
  assert(E.fruitCast(battle,'1',context));for(let ms=50;ms<=550;ms+=50)E.step(battle,{...context,now:start+ms});from=550;
 }
 assert(E.fruitCast(battle,key,{...context,now:start+from}),fruit.id+' '+key+' real cast');
 for(let ms=from+50;ms<=1500;ms+=50)E.step(battle,{...context,now:start+ms});
 return {id:fruit.id,name:fruit.name,rank:fruit.rank,key,skill:A.activeSkill(fruit.id,key).name,hero:{...hero,hp:battle.hp},targets:battle.mobs,
  payload:{fruitId:fruit.id,advanced:Visual.view(battle.fruit,(start+1500)/1000)?.advanced,effects:Lower.view(battle.fruit,(start+1500)/1000)}};
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const cases=A.catalog.flatMap(fruit=>A.activeSkills(fruit.id).map(skill=>scenario(fruit,skill.key)));
 const requestCounts=new Map(),errors=[],missing=[];
 const server=http.createServer((req,res)=>{
  const relative=decodeURIComponent(new URL(req.url,'http://fixture/').pathname).slice(1);
  res.setHeader('Cache-Control','no-store');
  if(!relative){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#101d25;color:#e4f1f5;font:14px sans-serif}h1,p{margin:18px 24px}.grid{display:grid;grid-template-columns:repeat(5,220px);gap:8px;margin:16px 24px}.card{background:#18313b;border:1px solid #35505a}.card b{display:block;padding:6px;font-size:12px}.card canvas{display:block;width:220px;height:176px}</style>'+scripts.map(s=>'<script src="/'+s+'"></script>').join(''));return;}
  if(!scripts.includes(relative)&&!/^assets\/(?:akuma|sprites-combat-v2)\/[A-Za-z0-9_./-]+\.(?:png|webp)$/.test(relative)){res.statusCode=404;res.end();return;}
  requestCounts.set(relative,(requestCounts.get(relative)||0)+1);
  const file=path.join(root,relative);if(!fs.existsSync(file)){res.statusCode=404;res.end();return;}
  res.setHeader('Content-Type',relative.endsWith('.js')?'text/javascript':relative.endsWith('.webp')?'image/webp':'image/png');
  fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:900}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)missing.push(r.status()+' '+new URL(r.url()).pathname);});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const retryPath='assets/akuma/reworks/ope/room.png';let attempts=0;
  await page.route('**/'+retryPath,route=>{attempts++;return attempts===1?route.fulfill({status:503,body:'intentional fixture failure'}):route.continue();});
  const first=await page.evaluate(async()=>MareRankA.preload('akuma_ope_ope'));assert.equal(first,false);
  await page.evaluate(()=>{const c=document.createElement('canvas').getContext('2d');for(let i=0;i<40;i++)MareRankA.draw(c,{room:{x:150,y:200,started:0,until:30},jobs:[],trails:[]},.4,[],'front');});
  assert.equal(attempts,1,'rendering cannot flood retries');await page.waitForTimeout(1100);
  assert.equal(await page.evaluate(async()=>MareRankA.preload('akuma_ope_ope')),true);assert.equal(attempts,2);
  const result=await page.evaluate(async({cases,start})=>{
   const images=new Map(),load=async url=>{if(images.has(url))return images.get(url);const im=new Image();im.src=url;await im.decode();images.set(url,im);return im;};
   let frameBounds=0;
   const effects=[...Object.values(MareRankA.effects),...Object.values(MareRankS.effects),...Object.values(MareRankB.effects),...Object.values(MareRankC.effects),
    ...Object.values(MareRankCExpansion.effects),...Object.values(MareDoru.animations),...Object.values(MareJiki.effects),...Object.values(MareHoya.effects),
    ...Object.values(MareWolf.effects),...Object.values(MareSupaArt.animations),...Object.values(MareParameciaReworks.art).flatMap(x=>Object.values(x.effects))];
   for(const e of effects){const im=await load(e.image);for(const f of e.rework?.frames||e.frames){if(f.x<0||f.y<0||f.x+f.w>im.naturalWidth||f.y+f.h>im.naturalHeight)throw Error('Frame outside '+e.image);frameBounds++;}}
   for(const actor of ['tori','uma','inu','neko','ushi','wolf','ryu','bison','hoya','phoenix'])if(!await MareSpriteCombatV2.prepare(actor))throw Error('Native actor decode failed '+actor);
   for(const fruit of MareAkuma.catalog){await MarePeerFruitArt.preload(fruit.id);if(MareRankA.has(fruit.id))await MareRankA.preload(fruit.id);}
   // Confirm decoding of the images used by fire-and-forget module preloads.
   await Promise.all(effects.map(e=>MareFruitArtCache.preload(e.image)));
   const grid=document.createElement('div');grid.className='grid';document.body.insertAdjacentHTML('beforeend','<h1>Akuma no Mi — efeitos atuais</h1><p>30 frutas · renderizadores de produção · históricos de casts reais · Chromium local</p>');document.body.append(grid);
   const rows=[],covered=new Set(),canvas=document.createElement('canvas');canvas.width=500;canvas.height=400;const c=canvas.getContext('2d',{willReadFrequently:true});
   const pixels=()=>{let count=0;const data=c.getImageData(0,0,500,400).data;for(let i=3;i<data.length;i+=4)if(data[i])count++;return count;};
   for(const fixture of cases){
    const p=MareOnlineGameUI.createPeerFruitPresentation(350);p.update(null,new Date(start).toISOString(),0);p.update(fixture.payload,new Date(start+1500).toISOString(),1500);
    let best=null,selected=null;
    for(let ms=50;ms<1500;ms+=50){
     const visual=p.sample(ms+350),used=[];c.clearRect(0,0,500,400);c.save();c.translate(220-fixture.hero.x,260-fixture.hero.y);
     const original=c.drawImage.bind(c);c.drawImage=(im,...args)=>{
      const source=im.src?new URL(im.src,location.href).pathname:'generated-canvas',width=im.naturalWidth||im.width,height=im.naturalHeight||im.height;
      if(args.length===8&&(!args.every(Number.isFinite)||args[0]<0||args[1]<0||args[0]+args[2]>width||args[1]+args[3]>height))throw Error('Invalid rendered source rectangle '+source+' '+JSON.stringify(args));
      used.push(source);return original(im,...args);
     };
     for(const layer of ['back','front']){
      if(visual.advanced)MareRankA.draw(c,visual.advanced,visual.now,fixture.targets,layer,fixture.hero,()=>true);
      MarePeerFruitArt.draw(c,visual,fixture.hero,fixture.targets,layer);
     }
     if(fixture.id==='akuma_beri_beri')MarePeerFruitArt.drawBody(c,visual,fixture.hero,()=>false);
     if(fixture.id==='akuma_ryu_ryu')MareSpriteCombatV2.draw(c,'ryu',fixture.hero.x,fixture.hero.y,{action:fixture.key==='1'?'bite':'tail',direction:'right',time:ms/1000,progress:Math.min(1,ms/1000),hitRatio:.6});
     c.drawImage=original;c.restore();const count=pixels();
     if(fixture.id==='akuma_bari_bari'&&fixture.key==='1'){
      const rgba=c.getImageData(0,0,500,400).data;let matte=0;
      for(let i=0;i<rgba.length;i+=4)if(rgba[i]===129&&rgba[i+1]===125&&rgba[i+2]===129&&rgba[i+3]===255)matte++;
      if(matte>1)throw Error('Bari rendered an opaque gray source mask at '+ms+'ms');
     }
     if(!best||count>best.pixels){best={id:fixture.id,key:fixture.key,skill:fixture.skill,pixels:count,atMs:ms,sources:[...new Set(used)]};selected=canvas.toDataURL();}
    }
    if(!best.pixels)throw Error('No rendered pixels '+fixture.id+' '+fixture.key);
    if(fixture.id==='akuma_neko_leopard'&&!best.sources.some(s=>s.includes('/leopard.png')))throw Error('Neko did not use approved claws');
    rows.push(best);
    if(!covered.has(fixture.id)){covered.add(fixture.id);const card=document.createElement('div');card.className='card';const title=document.createElement('b');title.textContent=fixture.rank+' · '+fixture.name;card.append(title);const thumb=document.createElement('canvas');thumb.width=500;thumb.height=400;const tc=thumb.getContext('2d');tc.fillStyle='#18313b';tc.fillRect(0,0,500,400);const im=await load(selected);tc.drawImage(im,0,0);card.append(thumb);grid.append(card);}
   }
   return {fruitCount:covered.size,skillCount:rows.length,frameBounds,decodedEffectSheets:images.size-covered.size,cases:rows,nativeDiagnostics:MareSpriteCombatV2.diagnostics()};
  },{cases,start});
  assert.equal(result.fruitCount,30);assert.equal(result.skillCount,65);assert.deepEqual(result.nativeDiagnostics,[]);assert.deepEqual(errors,[]);
  assert.deepEqual(missing,['503 /'+retryPath],'only the intentional first-load failure is allowed');
  await page.screenshot({path:path.join(out,'akuma-30-fruits.png'),fullPage:true});
  fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({...result,browser:browser.version(),retry:{attempts,recovered:true},errors,expectedFailures:missing},null,2));
  console.log(JSON.stringify({fruits:result.fruitCount,skills:result.skillCount,frameBounds:result.frameBounds,sheets:result.decodedEffectSheets,retry:attempts,browser:browser.version(),out}));
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
