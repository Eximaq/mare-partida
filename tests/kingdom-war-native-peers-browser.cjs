'use strict';
// Real native compositor + approved Zoan sheets in the shipped arena renderer.
// Only transport/state is a fixture. No body-drawing substitute is installed.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createServer}=require('node:http'),{fixtureHTML}=require('./kingdom-war-arena-browser.cjs');
const repo=path.resolve(__dirname,'..'),published=path.join(repo,'dist');
const output=path.resolve(process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-war-native-peers'));
const mime={'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp'};
async function html(){
 const index=await fs.readFile(path.join(repo,'index.html'),'utf8');
 const native=[...index.matchAll(/<script[^>]* src="([^"]+)"/g)].map(m=>m[1]).filter(f=>/^(?:player-rework-|paper-doll-96-lobby|character-appearance|headgear-visibility|native-head-compat|hd-position\.js|tools\/rework-accessories\/vendor)/.test(f));
 const fruitScripts=[...index.matchAll(/<script[^>]* src="([^"]+)"/g)].map(m=>m[1]).filter(f=>/^(?:neko-system|ushi-(?:rules|art-data|system)|doru-(?:data|system)|wolf-(?:data|system)|akuma-passives|rank-c-(?:data|system|expansion-data|expansion)|rank-b-(?:data|system)|hoya-(?:data|system)|jiki-(?:data|assembly-art|system)|ryu-(?:data|system)|akuma-system|supa-art|zoan-art|sprite-combat-v2(?:-data)?|combat-animation|peer-fruit-art)\.js$/.test(f));
 const modules=[...fruitScripts,...native];
 const setup=`
 fixture.actors.splice(3);fixture.actors.forEach((a,i)=>Object.assign(a,{name:['Mosquete claro','Mosquete ébano','Phoenix'][i],classId:'gunner',side:i===2?'defend':'attack',equipment:{weapon:{def:4}},appearance96:MareCharacterAppearance.normalize({gender:'masculino',skinColor:i?'ebony':'light',hairColor:'black'}),hero:{x:760+i*220,y:850,direction:'back',moving:false}}));
 fixture.actors[2].fruitId='akuma_tori_phoenix';fixture.actors[2].transformed=true;
 fixture.state.roster=fixture.actors.slice(0,2).map(a=>({...a,online:true,present:true,state:'fighting'}));
 fixture.state.me.roster=fixture.actors.slice(0,2).map(a=>a.id);
 fixture.state.phase='open';fixture.state.arena={id:'qa-native',mapId:'kingdom-war-bastion',phase:'fighting',until:1796490720000,ready:true,actors:fixture.actors,preview:null};
 kingdomWarQA.native=[];kingdomWarQA.forms=[];kingdomWarQA.dolls=[];kingdomWarQA.lowerImages=new Set();kingdomWarQA.splitFrames=0;kingdomWarQA.trace=[];kingdomWarQA.longTasks=[];
 performance.setResourceTimingBufferSize(1024);
 new PerformanceObserver(list=>{for(const entry of list.getEntries())if(kingdomWarQA.longTasks.length<128)kingdomWarQA.longTasks.push({start:entry.startTime,duration:entry.duration});}).observe({type:'longtask'});
 kingdomWarQA.resources=()=>performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.zip')).slice(0,48).map(e=>({path:new URL(e.name).pathname,start:e.startTime,duration:e.duration,bytes:e.transferSize}));
 const trace=(event,value={})=>{if(kingdomWarQA.trace.length<256)kingdomWarQA.trace.push({at:performance.now(),event,...value});};
 const createHD=MareReworkNativeHD.create;
 MareReworkNativeHD.create=options=>{const hd=createHD(options),prepare=hd.prepareConfiguration;hd.prepareConfiguration=(poses,...args)=>{
   const identity=poses.map(({player,options})=>({id:player.id,skin:player.appearance96?.skinColor,action:options.action,direction:options.direction})),started=performance.now();
   trace('prepare-start',{poses:identity});const task=prepare.call(hd,poses,...args);
   void task.then(bundle=>trace('prepare-end',{poses:identity,duration:performance.now()-started,coverage:bundle.coverage}),error=>trace('prepare-error',{poses:identity,duration:performance.now()-started,error:error.message}));return task;
 };return hd;};
 const createActors=MareKingdomWarPresentation.createActors;
 MareKingdomWarPresentation.createActors=options=>{const presenter=createActors(options);if(!presenter)return presenter;const update=presenter.update;let previous;
   presenter.update=(next,received,...args)=>{if(next!==previous){previous=next;trace('snapshot',{received,actors:next?.actors?.map(a=>({id:a.id,x:a.hero.x,y:a.hero.y}))});}return update.call(presenter,next,received,...args);};return presenter;
 };
 const nativeImage=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(im,...args){const result=nativeImage.call(this,im,...args);if(im?.src?.includes('/assets/'))kingdomWarQA.lowerImages.add(new URL(im.src).pathname);return result;};
 const createNative=MarePaperDoll96Lobby.create;
 MarePaperDoll96Lobby.create=options=>{const doll=createNative(options),draw=doll.drawPeer,previous=new Map();let walkSamples=0;kingdomWarQA.dolls.push(doll);doll.drawPeer=(ctx,player,pose)=>{
   const shown=draw(ctx,player,pose),visual=doll.peerVisual().displayed.find(v=>v.id===player.id);
   if(pose.x>=0){const key=JSON.stringify([pose.action,pose.direction,shown,visual?.state,visual?.exact,visual?.coverage]);
     if(previous.get(player.id)!==key||pose.action==='walk'&&walkSamples++<80){previous.set(player.id,key);trace('draw',{id:player.id,action:pose.action,direction:pose.direction,x:pose.x,y:pose.y,shown,...visual});}
     if(shown){kingdomWarQA.native.push({id:player.id,action:pose.action,progress:pose.progress,x:pose.x,y:pose.y,...visual});if(kingdomWarQA.native.length>600)kingdomWarQA.native.shift();}
   }return shown;
 };return doll;};
 const drawZoan=MareZoanArt.draw;MareZoanArt.draw=(ctx,id,x,y,pose)=>{const shown=drawZoan(ctx,id,x,y,pose);if(shown){kingdomWarQA.forms.push({id,action:pose.action,progress:pose.progress});if(kingdomWarQA.forms.length>300)kingdomWarQA.forms.shift();}return shown;};
 const fruitBody=MarePeerFruitArt.drawBody;MarePeerFruitArt.drawBody=(c,v,a,body,...args)=>{let calls=0;const result=fruitBody(c,v,a,(...pose)=>{calls++;return body(...pose);},...args);if(result&&calls===0&&v?.fruitId==='akuma_beri_beri')kingdomWarQA.splitFrames++;return result;};
 kingdomWarQA.prepareLower=()=>{for(const [i,id]of ['akuma_doru_doru','akuma_beri_beri','akuma_hoya_hoya'].entries()){Object.assign(fixture.actors[i],{fruitId:id,transformed:false,attackPoses:[],fruitVisual:null});}kingdomWarQA.lowerImages.clear();};
 kingdomWarQA.castLower=()=>{const t=(Date.parse('2026-12-05T17:10:00Z')+performance.now())/1000-.2,base=(kind,until,fields={})=>({visualId:kind,kind,started:t,until:t+until,...fields});fixture.actors[0].fruitVisual={fruitId:'akuma_doru_doru',effects:{shots:[base('doru',1.2,{key:'1',x:900,y:730,dx:1,dy:0,phase:'flight',elapsed:200,samples:[{at:t,x:800,y:730,dx:1,dy:0,key:'1',phase:'flight',elapsed:0},{at:t+.2,x:900,y:730,dx:1,dy:0,key:'1',phase:'flight',elapsed:200}]})]}};fixture.actors[1].fruitVisual={fruitId:'akuma_beri_beri',effects:{buffs:[base('beri-separation',1.5)]}};fixture.actors[2].fruitVisual={fruitId:'akuma_hoya_hoya',effects:{genie:base('genie',10,{x:1320,y:840,direction:'left',scale:1,walking:0,attackRemaining:1.2,attackDuration:1.4,at:t+.2})}};};
 kingdomWarQA.moveNorth=()=>{trace('move-north');fixture.actors[0].hero.y-=64;fixture.actors[1].hero.y-=64;};
 kingdomWarQA.shootNorth=()=>{const startedAt=Date.parse('2026-12-05T17:10:00Z')+performance.now();for(const actor of fixture.actors.slice(0,2))actor.attackPoses=[{startedAt,duration:2,direction:'back'}];fixture.actors[2].attackPoses=[{startedAt,duration:.7,direction:'back',special:true,fruitKey:'1',action:'dash'}];return startedAt;};
 `;
 return fixtureHTML().replace('<script>\nconst fixture =',modules.map(f=>'<script src="/'+f+'"></script>').join('')+'<script>\nconst fixture =')
  .replace(/window\.MarePaperDoll96Lobby = \{create:.*?\n/,'')
  .replace('</script><script src="/kingdom-war-ui.js">',setup+'</script><script src="/kingdom-war-ui.js">');
}
async function main(){
 await fs.mkdir(output,{recursive:true});let server,browser,page;const errors=[],requests=[],archives=new Set();
 try{
  const fixture=await html();
  server=createServer(async(req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(pathname==='/__native'){res.setHeader('content-type',mime['.html']);res.end(fixture);return;}
   const relative=pathname.slice(1);if(relative.split('/').includes('..'))throw Error('outside fixture');
   // Generated indexes from the actual Pages build; code and original archive
   // bytes from this worktree, all same-origin and subject to runtime integrity.
   let data;try{data=await fs.readFile(path.join(relative.startsWith('tools/')?published:repo,relative));}catch{data=await fs.readFile(path.join(repo,relative));}
   res.setHeader('content-type',mime[path.extname(relative)]||'application/octet-stream');res.end(data);
  }catch{res.statusCode=404;res.end('not found');}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
  const {chromium}=require('playwright');browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  page=await browser.newPage({viewport:{width:1366,height:1000}});page.setDefaultTimeout(45000);
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)requests.push({url:r.url(),status:r.status()});else if(r.url().endsWith('.zip'))archives.add(new URL(r.url()).pathname);});
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')||route.request().url().startsWith('data:')?route.continue():route.abort());
  await page.goto(origin+'/__native');await page.locator('#modesQuickMenu .war-entry').click();
  await page.waitForFunction(()=>kingdomWarQA.native.filter(v=>v.action==='idle'&&v.exact&&v.coverage?.some(c=>!c.source.startsWith('native96/'))).length>4&&kingdomWarQA.forms.some(v=>v.action==='idle'));
  const idle=await page.evaluate(()=>kingdomWarQA.native.filter(v=>v.action==='idle'&&v.exact).slice(-2));
  await page.screenshot({path:path.join(output,'native-idle.png'),fullPage:true});
  // drawPeer already queued these six poses. Observe their real completion;
  // an idle frame alone does not mean the full directional walk is prepared.
  await page.waitForFunction(()=>fixture.actors.slice(0,2).every(actor=>['idle','walk','attack'].every(action=>
    kingdomWarQA.trace.some(event=>event.event==='prepare-end'&&event.poses.some(pose=>pose.id===fixture.state.arena.id+':'+actor.id&&pose.action===action&&pose.direction==='north')&&
      event.coverage?.length&&event.coverage.every(pose=>pose.frames>0&&!pose.omitted?.length&&!pose.unsupported?.length)))));
  const prewarm=await page.evaluate(()=>({readyAt:performance.now(),completed:kingdomWarQA.trace.filter(event=>event.event==='prepare-end')}));
  await page.evaluate(()=>kingdomWarQA.moveNorth());
  await page.waitForFunction(()=>fixture.actors.slice(0,2).every(actor=>kingdomWarQA.native.some(v=>v.id===fixture.state.arena.id+':'+actor.id&&v.action==='walk'&&v.exact&&v.y>786&&v.y<850)));
  await page.screenshot({path:path.join(output,'native-walk.png'),fullPage:true});
  await page.waitForFunction(()=>kingdomWarQA.native.at(-1)?.action==='idle'&&kingdomWarQA.native.at(-1)?.y===786);
  await page.evaluate(()=>kingdomWarQA.shootNorth());
  await page.waitForFunction(()=>new Set(kingdomWarQA.native.filter(v=>v.action==='attack'&&v.exact&&v.progress>0&&v.progress<1).map(v=>v.id)).size===2&&kingdomWarQA.forms.some(v=>v.action==='dash'&&v.progress>0));
  await page.screenshot({path:path.join(output,'native-attack-phoenix.png'),fullPage:true});
  const clips=await page.evaluate(()=>kingdomWarQA.native.filter(v=>v.action==='attack'&&v.exact));
  assert(clips.every(v=>v.coverage.some(c=>c.source==='mosquete4-north-native-layers')),'the native Mosquete clip actually drew for both peers');
  await page.waitForFunction(()=>kingdomWarQA.native.at(-1)?.action==='idle'&&kingdomWarQA.forms.at(-1)?.action==='idle');
  const waitLowerAssets=page.waitForResponse(r=>r.url().includes('/assets/akuma/')&&r.url().includes('beri')&&r.status()===200);
  await page.evaluate(()=>kingdomWarQA.prepareLower());await waitLowerAssets;
  await page.evaluate(()=>kingdomWarQA.castLower());
  await page.waitForFunction(()=>kingdomWarQA.splitFrames>0&&[...kingdomWarQA.lowerImages].some(p=>p.includes('/doru/'))&&[...kingdomWarQA.lowerImages].some(p=>p.includes('/hoya/')));
  await page.screenshot({path:path.join(output,'native-lower-fruits.png'),fullPage:true});
  const lower=await page.evaluate(()=>({drawnSheets:[...kingdomWarQA.lowerImages],splitFrames:kingdomWarQA.splitFrames}));
  assert(lower.drawnSheets.some(p=>p.includes('beri')),'the approved Beri sheet must actually draw');
  await page.evaluate(()=>{kingdomWarQA.native=[];});
  await page.waitForFunction(()=>kingdomWarQA.native.some(v=>v.id==='qa-native:fighter-1'&&v.action==='idle'&&v.exact));
  const snapshots=await page.evaluate(()=>kingdomWarQA.dolls.map(d=>({state:d.snapshot().state,errors:d.snapshot().errors,peers:d.peerVisual()})));
  assert.deepEqual(errors,[],'no native browser exceptions or sprite errors');assert.deepEqual(requests,[],'all real native dependencies loaded');
  await fs.writeFile(path.join(output,'report.json'),JSON.stringify({status:'passed',scope:'shipped War UI and native compositor; confirmed fixture transport; two male native appearances idle/walk/attack north, Phoenix idle/dash, Doru/Beri/Hoya with native bodies',idle,prewarm,attackFrames:clips.length,lower,archives:[...archives],snapshots,errors,requests,...await page.evaluate(()=>({trace:kingdomWarQA.trace,longTasks:kingdomWarQA.longTasks,resources:kingdomWarQA.resources()}))},null,2));
  console.log(JSON.stringify({status:'passed',attackFrames:clips.length,archives:[...archives],output}));
 }catch(error){if(page){await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});await fs.writeFile(path.join(output,'failure.json'),JSON.stringify({error:error.stack,errors,requests,diagnostics:await page.evaluate(()=>({dolls:window.kingdomWarQA?.dolls?.map(d=>({snapshot:d.snapshot(),peers:d.peerVisual()})),native:window.kingdomWarQA?.native?.slice(-5),forms:window.kingdomWarQA?.forms?.slice(-5),trace:window.kingdomWarQA?.trace,longTasks:window.kingdomWarQA?.longTasks,resources:window.kingdomWarQA?.resources?.()})).catch(()=>null)},null,2));}throw error;}
 finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));}
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
