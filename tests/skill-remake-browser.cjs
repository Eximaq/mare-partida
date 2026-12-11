'use strict';
// Real Chromium / Canvas / WebP smoke coverage. This fixture does not log in,
// step combat, or claim a device FPS benchmark.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=fs.promises,http=require('node:http'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),vm=require('node:vm');
const {chromium}=require('playwright'),root=path.resolve(__dirname,'..');
const output=path.resolve(process.env.MARE_VFX_QA_DIR||path.join(os.tmpdir(),'kaizoku-skill-remake-qa'));
const sourceScope={};vm.runInNewContext(fs.readFileSync(path.join(root,'skill-remake-manifest.js'),'utf8'),sourceScope);
const sourceCounts=Object.fromEntries(Object.entries(sourceScope.MARE_SKILL_REMAKE_MANIFEST.clips).map(([id,clip])=>{
 const file=path.join(root,'docs/skills-remake-v4/sources',path.basename(clip.image).replace(/\.webp$/,'.json'));
 const source=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
 return [id,{generatedFrames:source.generatedFrames||0,preservedFrames:source.preservedFrames||0,unclassifiedFrames:clip.frames.length-(source.generatedFrames||0)-(source.preservedFrames||0)}];
}));
// These two synchronous scripts precede the deferred consumers in index.html.
// Match that execution order so the real flag feedback and adapters are active.
const modules=['skill-remake-manifest.js','skill-remake-runtime.js','skill-remake-scene.js','fruit-art-cache.js','combat-animation.js','paramecia-rework-manifest.js','paramecia-rework-data.js','doru-data.js','doru-system.js','wolf-data.js','wolf-system.js','rank-c-data.js','rank-c-system.js','rank-c-expansion-data.js','rank-c-expansion.js','rank-b-data.js','rank-b-system.js','hoya-data.js','hoya-system.js','jiki-data.js','jiki-assembly-art.js','jiki-system.js','rank-s-data.js','rank-s-rework-data.js','rank-s-rework.js','rank-s-system.js','rank-a-data.js','rank-a-expansion.js','rank-a-system.js','supa-art.js','zoan-art.js','combat-vfx-data.js','combat-vfx.js'];
modules.push('haki-art.js','zoan-transition-data.js','zoan-transition.js','daily-sword-boss-art-data.js','daily-sword-boss-combat.js','sword-event-art.js','weekly-admirals.js','weekly-admiral-art.js','chronicles-art.js');
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kaizoku Idle · conferência VFX</title><style>body{margin:0;background:#111820;color:#e7edf4;font:15px system-ui}header{padding:20px 24px;border-bottom:1px solid #344554}h1{font-size:22px;margin:0 0 6px}p{margin:0;color:#9fafbf}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;padding:16px}article{background:#182630;border:1px solid #344554;border-radius:8px;overflow:hidden}h2{font-size:12px;padding:10px;margin:0;color:#e2c38a;overflow-wrap:anywhere}canvas{display:block;width:100%;height:auto;image-rendering:pixelated}#probe{display:none}</style></head><body><header><h1>Kaizoku Idle · habilidades</h1><p>Conferência do renderer com WebP real · amostras no mesmo instante</p></header><canvas id="probe" width="360" height="300"></canvas><main></main>'+modules.map(s=>'<script src="/'+s+'"></script>').join('')+'</body></html>';
const served=[],server=http.createServer(async(req,res)=>{try{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end(html);return;}
 if(pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
 const filename=path.resolve(root,'.'+pathname);if(!filename.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 const body=await fsp.readFile(filename);served.push(pathname);res.writeHead(200,{'Content-Type':filename.endsWith('.webp')?'image/webp':filename.endsWith('.js')?'text/javascript':'application/octet-stream','Cache-Control':'public,max-age=3600'});res.end(body);
 }catch{res.writeHead(404);res.end();}});

(async()=>{
 await fsp.mkdir(output,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox','--disable-dev-shm-usage']});
 const report={manifestSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'skill-remake-manifest.js'))).digest('hex'),kind:'real-browser-renderer-and-consumer-fixture',viewports:[]};
 try{
  for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport,deviceScaleFactor:1});const errors=[],requests=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>errors.push(r.url()+': '+r.failure()?.errorText));page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+': '+r.status());});
   page.on('request',r=>requests.push(r.url()));await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
   const result=await page.evaluate(async sourceCounts=>{
    const api=MareSkillRemake,manifest=MARE_SKILL_REMAKE_MANIFEST,ctx=document.querySelector('#probe').getContext('2d'),failures=[],samples=[];
    const count=()=>{const a=ctx.getImageData(0,0,360,300).data;let pixels=0,hash=2166136261,minX=360,minY=300,maxX=-1,maxY=-1;for(let i=0;i<a.length;i++){if(i%4===3&&a[i]){pixels++;if(a[i]>16){const p=(i-3)/4,x=p%360,y=Math.floor(p/360);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}}hash=Math.imul(hash^a[i],16777619)>>>0;}return {pixels,hash,coreBounds:maxX<0?null:{minX,minY,maxX,maxY}};};
    const quality=innerWidth<720?'mobile':'desktop';
    for(const [id,clip]of Object.entries(manifest.clips)){
     api.beginFrame({quality});if(!(await api.preload([id]))[0]){failures.push(id+': decode');continue;}
     const duration=clip.frames.reduce((n,f)=>n+f.durationMs,0),hashes=new Set();let painted=0;
     for(const fraction of [.1,.3,.5,.7,.9]){
      ctx.clearRect(0,0,360,300);const ok=api.draw(ctx,id,{x:180,y:200,width:160,height:160,elapsedMs:duration*fraction,mode:'hold'}),m=count();
      if(!ok)failures.push(id+': draw');painted=Math.max(painted,m.pixels);hashes.add(m.hash);
     }
     const memory=api.stats();if(memory.decodedBytes+memory.reservedBytes>memory.maxDecodedBytes)failures.push(id+': memory budget');
     if(!painted)failures.push(id+': empty');if(clip.frames.length>1&&hashes.size<2)failures.push(id+': frozen samples');
     samples.push({id,runtimeFrames:clip.frames.length,...sourceCounts[id],paintedPixels:painted,distinctSamples:hashes.size});
    }
    const cases=[
     ['rank-c:heal',()=>MareRankC.draw(ctx,'heal',180,180,240,{width:128,loop:false})],
     ['rank-b:slime',()=>MareRankB.draw(ctx,'slime',180,180,240,{width:128,loop:true})],
     ['rank-c-expansion:breath',()=>MareRankCExpansion.drawEffect(ctx,'breath',180,180,240,{width:128,mode:'flight'})],
     ['jiki:rocket:flight',()=>MareJiki.draw(ctx,'rocket',180,180,240,{width:128,phase:'flight'})],
     ['hoya:buff',()=>MareHoya.drawEffect(ctx,'buff',180,180,240,{width:128})],
     ['wolf:bleed',()=>MareWolf.drawEffect(ctx,'bleed',180,230,240)],
     ['supa:slash',()=>MareSupaArt.draw(ctx,null,'slash',180,180,240)],
     ['combat:explosion',()=>MareCombatVfx.draw(ctx,'explosion',180,180,240,{width:128})]
    ];
    const consumers=[];
    for(const [binding,draw]of cases){if(!api.has(binding))continue;api.beginFrame({quality});await api.preload([binding]);ctx.clearRect(0,0,360,300);draw();const m=count();if(!m.pixels)failures.push(binding+': consumer empty');consumers.push({binding,paintedPixels:m.pixels});}
    async function consume(label,bindings,draw,state){
     if(!bindings.every(api.has))return;
     api.beginFrame({quality});await api.preload(bindings);ctx.clearRect(0,0,360,300);
     const before=state&&JSON.stringify(state);draw();const painted=count();
     if(!painted.pixels)failures.push(label+': consumer empty');
     if(state&&JSON.stringify(state)!==before)failures.push(label+': changed confirmed state');
     const memory=api.stats();if(memory.decodedBytes+memory.reservedBytes>memory.maxDecodedBytes)failures.push(label+': memory budget');
     if(!memory.draws)failures.push(label+': replacement did not paint');
     consumers.push({binding:label,paintedPixels:painted.pixels,coreBounds:painted.coreBounds});return painted;
    }
    function checkBounds(label,painted,box){
     const b=painted?.coreBounds;if(!b)return;
     if(b.minX<box[0]-2||b.minY<box[1]-2||b.maxX>box[2]+2||b.maxY>box[3]+2)failures.push(label+': escaped its anchored visual bounds');
    }
    // Literal alpha>16 extents measured from the approved WebP cells, relative
    // to their foot pivots at native display size. They are independent of the
    // adapter and runtime; a missing +38/+height/2 shift must fail this check.
    // Hoya uses frame 6 at 240 ms. Kobu uses frame 2 at 80 ms, before the
    // procedural shockwave starts, so the flag pole itself proves its footing.
    const anchorCases=[
     {binding:'hoya:summoner',kind:'summoner',title:'Hoya · invocador',width:128,elapsed:240,bounds:[-56.22,-96.90,54.43,-.60]},
     {binding:'hoya:buff',kind:'buff',title:'Hoya · fortalecimento',width:128,elapsed:240,bounds:[-50.88,-115.84,51.52,-1.28]},
     {binding:'rank-c-expansion:revolution',kind:'revolution',title:'Kobu · revolução',width:64,elapsed:80,bounds:[-2.59,-59.15,39.43,-.65]},
     {binding:'rank-c-expansion:deposition',kind:'deposition',title:'Kobu · deposição',width:64,elapsed:80,bounds:[-2.43,-53.08,37.31,-.61]}
    ];
    const anchors=[],anchorSection=document.createElement('section');anchorSection.id='anchor-section';
    const anchorTitle=document.createElement('h2');anchorTitle.textContent='Hoya e Kobu · posição dos pés';anchorTitle.style.cssText='font-size:18px;padding:20px 24px 4px';
    const anchorNote=document.createElement('p');anchorNote.textContent='Cruz verde = pés confirmados · linha tracejada = chão · animações nas escalas 1× e 2×';anchorNote.style.cssText='padding:0 24px 8px';
    const anchorGallery=document.createElement('main');anchorGallery.id='anchor-gallery';anchorSection.append(anchorTitle,anchorNote,anchorGallery);document.body.insertBefore(anchorSection,document.querySelector('main'));
    for(const sample of anchorCases)for(const scale of [1,2]){
     const foot={x:180,y:260,scale},width=sample.width*scale,label=sample.binding+':scale-'+scale;
     const draw=()=>sample.binding.startsWith('hoya:')
      ?MareHoya.drawEffect(ctx,sample.kind,foot.x,foot.y-(sample.kind==='summoner'?38:width/2),sample.elapsed,{width,height:width})
      :MareRankCExpansion.drawEffect(ctx,sample.kind,foot.x,foot.y-width/2,sample.elapsed,{width,height:width,mode:sample.kind==='deposition'?'hold':'loop'});
     const painted=await consume(label,[sample.binding],draw,foot),bounds=painted?.coreBounds;
     const expected=sample.bounds.map((value,index)=>(index%2?foot.y:foot.x)+value*scale);
     if(!bounds)failures.push(label+': missing anchored core');
     else{
      const actual=[bounds.minX,bounds.minY,bounds.maxX,bounds.maxY];
      if(actual.some((value,index)=>Math.abs(value-expected[index])>3))failures.push(label+': core moved away from approved foot bounds '+JSON.stringify({actual,expected}));
      if(bounds.maxY<foot.y-5||bounds.maxY>foot.y+2)failures.push(label+': aura or pole is detached from the ground');
     }
     anchors.push({binding:sample.binding,scale,elapsedMs:sample.elapsed,confirmedFeet:{x:foot.x,y:foot.y},expectedCoreBounds:expected,coreBounds:bounds});
     const article=document.createElement('article'),title=document.createElement('h2'),canvas=document.createElement('canvas');title.textContent=sample.title+' · '+scale+'×';canvas.width=360;canvas.height=300;const c=canvas.getContext('2d');
     c.fillStyle='#1c2c31';c.fillRect(0,0,360,300);c.fillStyle='#ab986d';c.fillRect(180,0,180,300);c.drawImage(ctx.canvas,0,0);
     c.strokeStyle='#67edb7';c.lineWidth=1;c.setLineDash([5,5]);c.beginPath();c.moveTo(0,foot.y+.5);c.lineTo(360,foot.y+.5);c.stroke();c.setLineDash([]);c.lineWidth=2;c.beginPath();c.moveTo(foot.x-8,foot.y);c.lineTo(foot.x+8,foot.y);c.moveTo(foot.x,foot.y-8);c.lineTo(foot.x,foot.y+8);c.stroke();
     article.append(title,canvas);anchorGallery.append(article);
    }
    function rotatedBounds(rect,direction){
     const angle={south:Math.PI/2,north:-Math.PI/2,west:Math.PI,east:0}[direction],cos=Math.cos(angle),sin=Math.sin(angle),points=[[rect[0],rect[1]],[rect[2],rect[1]],[rect[2],rect[3]],[rect[0],rect[3]]].map(([x,y])=>[180+x*cos-y*sin,150+x*sin+y*cos]);
     return [Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
    }
    function bodyBounds(rect,direction){const x0=rect[0]-64,x1=rect[2]-64;return [180+(direction==='east'?-x1:x0),220+rect[1]-112,180+(direction==='east'?-x0:x1),220+rect[3]-112];}
    const tideBounds={south:[24.5,23.5,106.5,122.75],north:[24.5,23.5,106.25,122.75],west:[18,22.5,111,122.75]},armamentBounds={south:[39.69,30.5,91.06,110.25],north:[44.15,29.75,86.1,109.5],west:[42.65,30.5,87.85,107.5]};
    for(const direction of ['south','north','west','east']){
     const facing=direction==='east'?'west':direction,hero={x:180,y:220,direction};
     const tide=await consume('tide:'+direction,MareCombatVfx.tideBindings(direction),()=>MareCombatVfx.drawTide(ctx,hero,400),hero);
     checkBounds('tide:'+direction,tide,bodyBounds(tideBounds[facing],direction));
     const armament={active:'armament'};
     const coating=await consume('haki:armament:'+direction,['haki:armament-'+facing],()=>MareHakiArt.draw(ctx,armament,hero,.4,false),armament);
     checkBounds('haki:armament:'+direction,coating,bodyBounds(armamentBounds[facing],direction));
     const dodge={active:'observation',dodgeFX:.2},bindings=['haki:dodge-'+facing+'-back',...(direction==='north'?[]:['haki:dodge-'+facing+'-front'])];
     await consume('haki:dodge:'+direction,bindings,()=>{MareHakiArt.drawBack(ctx,dodge,hero,false);MareHakiArt.draw(ctx,dodge,hero,.15,false);},dodge);
     const wind=await consume('zoan:wind:'+direction,['zoan:wind'],()=>MareZoanArt.drawVfx(ctx,'akuma_tori_albatroz',180,150,{time:.4,direction}));
     checkBounds('zoan:wind:'+direction,wind,rotatedBounds([-145,-74,-22,-11],direction));
     const trail=await consume('zoan:wolf-trail:'+direction,['zoan:wolf-trail'],()=>MareZoanArt.drawRework(ctx,'wolf-trail',180,150,.4,{direction}));
     checkBounds('zoan:wolf-trail:'+direction,trail,rotatedBounds([-86,-8,-16,6],direction));
    }
    for(const kind of ['armorUp','armorDown','buff']){
     const status={icons:[kind],cc:[]};
     await consume('status:'+kind,['combat:'+kind],()=>MareCombatVfx.drawStatuses(ctx,{iconX:180,iconY:160,x:180,ccY:140},status,.4),status);
    }
    const king={kingFX:.6,kingOrigin:{x:180,y:150,radius:80}},nav={map:{width:360,height:300,colliders:[]}};
    await consume('haki:conqueror',['haki:conqueror'],()=>MareHakiArt.drawKing(ctx,king,nav,()=>true,false),king);
    const transition={effect:{started:0,from:'human',to:'akuma_neko_leopard',width:100,height:100}};
    const cover=await consume('zoan-transition:cover',['zoan-transition:cover'],()=>MareZoanTransition.draw(ctx,transition,180,220,.2),transition),coverSize=100*MareZoanTransition.data.padding;
    checkBounds('zoan-transition:cover',cover,[180-coverSize/2,228-coverSize,180+coverSize/2,228]);
    let bossClock=150;globalThis.KaizokuAkainuArt={now:()=>bossClock};
    for(const binding of Object.keys(manifest.bindings).filter(id=>id.startsWith('daily:'))){
     const [,type,phase]=binding.split(':'),actor={id:type,alive:true,type,action:{cast:{startedAt:0,releaseAt:100,impactAt:200,endAt:650,from:{x:70,y:180},to:{x:240,y:180},angle:0,shape:'projectile-line',shapes:[],cancelled:false}}};
     bossClock=phase==='travel'?150:350;
     await consume(binding,[binding],()=>MareSwordEventArt.ground(ctx,actor),actor);
    }
    const weekly=[
     ['akainu','capsule',['fist','steam'],200],['akainu','circle',['meteor','magma_eruption','fist'],-100],
     ['aokiji','capsule',['ice_lance'],200],['aokiji','circle',['frost','steam'],300],
     ['kizaru','circle',['light_rain'],150]
    ];
    for(const [boss,kind,keys,time]of weekly){
     const actor={id:boss,alive:true,source:'weekly-boss',weeklyAdmiralVersion:1,weeklyBossId:boss,x:180,y:180,action:{startedAt:-600,impactAt:0,origin:{x:180,y:180},geometry:kind==='capsule'?{kind,from:{x:80,y:180},to:{x:260,y:180},radius:20}:{kind,center:{x:180,y:180},radius:70}}};
     await consume('weekly:'+boss+':'+kind,keys.map(key=>'weekly:'+boss+':'+key),()=>{for(const layer of ['back','front'])MareWeeklyAdmiralArt.vfx(ctx,actor,layer,time,false);},actor);
    }
    let chroniclesCase=0;
    for(const binding of Object.keys(manifest.bindings).filter(id=>id.startsWith('chronicles:'))){
     const impactAt=1000+(chroniclesCase++)*1000;
     const [,id,skillId]=binding.split(':'),actor={id,type:id,x:180,y:220,direction:'east',chroniclesAction:{id:'cast',skillId,phase:'impact',impactAt,startedAt:impactAt-100,direction:'east'},action:{pulses:[{at:impactAt,impacted:true,shapes:[{shape:'circle',center:{x:180,y:220},radius:60}]}]}};
     // Start each authoritative sample after decoding; network/decode time is
     // not part of the synthetic attack clock in this visual fixture.
     await consume(binding,[binding],()=>{MareChroniclesArt.sync(impactAt+100);MareChroniclesArt.vfx(ctx,actor,'front');},actor);
    }
    const job={id:1,kind:'pillar',started:0,duration:7,until:7,x:180,y:260,origin:{x:180,y:260},direction:[1,0]},state={time:0,jobs:[job],burns:[]},before=JSON.stringify(state);
    api.beginFrame({quality});await api.preload(['rank-s:pillar']);ctx.clearRect(0,0,360,300);MareRankS.draw(ctx,state,.24,[],'back',{x:180,y:260});
    const tornado=count();if(!tornado.pixels)failures.push('Hibashira: consumer empty');if(JSON.stringify(state)!==before)failures.push('Hibashira: changed confirmed state');
    consumers.push({binding:'rank-s:pillar',paintedPixels:tornado.pixels});
    const firstHash=tornado.hash;ctx.clearRect(0,0,360,300);MareRankS.draw(ctx,state,.24,[],'back',{x:180,y:260});if(count().hash!==firstHash)failures.push('Paused clock advances the visual');
    const coldRequests=performance.getEntriesByType('resource').length;
    for(let i=0;i<120;i++){api.beginFrame({quality});ctx.clearRect(0,0,360,300);MareRankS.draw(ctx,state,.24+i/120,[],'back',{x:180,y:260});}
    if(performance.getEntriesByType('resource').length!==coldRequests)failures.push('Warm frame requested another image');
    const selected=['rank-s:pillar','rank-s:fireFist','rank-s:hieFreeze','rank-s:phoenixTotem','rank-b:slime','rank-c:heal','hoya:buff','jiki:rocket:flight','tide:south-front','haki:armament-south','zoan:wind','zoan:wolf-trail','daily:daily-mihawk:travel','weekly:akainu:fist','chronicles:enel:el-thor','combat:buff'];
    for(const binding of selected){if(!api.has(binding))continue;api.beginFrame({quality});await api.preload([binding]);const article=document.createElement('article'),title=document.createElement('h2'),canvas=document.createElement('canvas');title.textContent=binding;canvas.width=320;canvas.height=260;const c=canvas.getContext('2d');
     c.fillStyle='#1c2c31';c.fillRect(0,0,320,260);c.fillStyle='#ab986d';c.fillRect(160,0,160,260);
     c.strokeStyle='#ffffff0b';for(let x=0;x<320;x+=32){c.beginPath();c.moveTo(x,0);c.lineTo(x,260);c.stroke();}for(let y=0;y<260;y+=32){c.beginPath();c.moveTo(0,y);c.lineTo(320,y);c.stroke();}
     const clip=manifest.clips[manifest.bindings[binding]],frames=clip.frames.filter(f=>!f.transparent),ref=clip.referenceCanvas||clip.canvas;
     const left=Math.min(...frames.map(f=>f.offsetX||0)),top=Math.min(...frames.map(f=>f.offsetY||0)),right=Math.max(...frames.map(f=>(f.offsetX||0)+(f.drawW||f.w))),bottom=Math.max(...frames.map(f=>(f.offsetY||0)+(f.drawH||f.h))),scale=Math.min(280/(right-left),220/(bottom-top));
     api.draw(c,binding,{x:160-((left+right)/2-clip.anchor[0])*scale,y:130-((top+bottom)/2-clip.anchor[1])*scale,width:ref[0]*scale,height:ref[1]*scale,fit:'stretch',elapsedMs:400,mode:'loop'});article.append(title,canvas);document.querySelector('body > main').append(article);
    }
    const memory=api.stats(),counts=Object.fromEntries(['runtimeFrames','generatedFrames','preservedFrames','unclassifiedFrames'].map(key=>[key,samples.reduce((n,s)=>n+s[key],0)]));return {quality,clipCount:samples.length,...counts,samples,consumers,anchors,failures,memory,overflow:document.documentElement.scrollWidth>innerWidth};
   },sourceCounts);
   result.viewport=viewport;result.browserErrors=errors;result.pngRequests=requests.filter(p=>/\.png(?:[?#]|$)/i.test(p));
   await page.screenshot({path:path.join(output,'skills-'+viewport.width+'.png'),fullPage:true});await page.locator('#anchor-section').screenshot({path:path.join(output,'anchors-hoya-kobu-'+viewport.width+'.png')});report.viewports.push(result);
   assert.deepEqual(result.failures,[]);assert.deepEqual(errors,[]);assert.deepEqual(result.pngRequests,[]);assert.equal(result.overflow,false);await page.close();
  }
  report.status='passed';await fsp.writeFile(path.join(output,'browser-validation.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({status:report.status,manifestSha256:report.manifestSha256,viewports:report.viewports.map(v=>({viewport:v.viewport,quality:v.quality,clips:v.clipCount,runtimeFrames:v.runtimeFrames,generatedFrames:v.generatedFrames,preservedFrames:v.preservedFrames,unclassifiedFrames:v.unclassifiedFrames,consumers:v.consumers.length,decodedBytes:v.memory.decodedBytes,budget:v.memory.maxDecodedBytes,browserErrors:v.browserErrors.length,pngRequests:v.pngRequests.length})),output},null,2));
 }catch(error){report.status='failed';report.error=String(error);await fsp.writeFile(path.join(output,'browser-validation.json'),JSON.stringify(report,null,2));throw error;}
 finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
