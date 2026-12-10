/* Client-only town routines and wildlife. No collision, save or combat ownership.
 * All movement uses authored landmarks and checked ground. Fish require real water.
 * Atlas requests are deliberately deferred until the scene has been drawable. */
'use strict';
((root)=>{
  const TAU=Math.PI*2,HUMAN_HEIGHT=105,scriptBase=typeof document==='undefined'?null:document.currentScript?.src;
  const finite=(v,f=0)=>Number.isFinite(v)?v:f;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function seed(value){let h=2166136261;for(const c of String(value))h=Math.imul(h^c.charCodeAt(0),16777619);h=Math.imul(h^(h>>>16),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);return((h^(h>>>16))>>>0)/4294967296;}
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const profile=(jobs,bird='gull',water=true)=>({jobs,bird,water});
  // Each job is attached to an existing, versioned scene landmark. The bounded
  // placement search deals with the actual collision mask, never a visual guess.
  const town={
    lobby:profile([{role:'porter',goal:3,dx:-170,dy:135,walk:100},{role:'vendor',goal:1,dx:190,dy:160},{role:'fisher',goal:2,dx:250,dy:140}]),
    dawn:profile([{role:'vendor',goal:'partys-bar-door',dx:170,dy:80},{role:'fisher',goal:'pier-approach',dx:-230,dy:-150}]),
    conchas:profile([{role:'porter',goal:'east-street',dx:190,dy:-120,walk:110},{role:'vendor',goal:'market-center',dx:-180,dy:100}]),
    orange:profile([{role:'vendor',goal:'west-square',dx:-190,dy:90},{role:'porter',goal:'east-square',dx:190,dy:110,walk:90}]),
    baratie:profile([{role:'cook',goal:'galley-approach',dx:190,dy:-30},{role:'waiter',goal:'dining-aisle',dx:-170,dy:110,walk:110},{role:'fisher',goal:'stern-promenade',dx:70,dy:170}]),
    syrup:profile([{role:'vendor',goal:'village-loop',dx:-180,dy:130},{role:'fisher',goal:'arrival-road',dx:160,dy:-200}],'songbird'),
    loguetown:profile([{role:'vendor',goal:'mercado',dx:185,dy:110},{role:'porter',goal:'porto',dx:250,dy:-100,walk:120},{role:'fisher',goal:'porto',dx:-260,dy:120}]),
    arlong:profile([{role:'porter',goal:'west-promenade',dx:160,dy:-100,walk:80}]),
    alabasta:profile([{role:'vendor',goal:'oasis-south',dx:140,dy:170}],'raptor',false),
    alubarna:profile([{role:'vendor',goal:'west-street',dx:170,dy:130},{role:'porter',goal:'southeast-square',dx:190,dy:-110,walk:90}],'raptor',false),
    marineford:profile([{role:'porter',goal:'west-plaza',dx:-160,dy:150,walk:110}]),
    enies:profile([{role:'porter',goal:'praca_central',dx:250,dy:160,walk:110}]),
    skypiea:profile([{role:'vendor',goal:'sky-2',dx:210,dy:190}],'gull',false),
    sabaody:profile([{role:'vendor',goal:'shop',dx:200,dy:110},{role:'porter',goal:'bar',dx:230,dy:170,walk:100}],'songbird'),
    rare:profile([],'songbird'),thriller:profile([],'raven',false),
    valley:profile([],'songbird'),arena:profile([],'gull',false),indoor:profile([],null,false)
  };
  function profileFor(id){
    if(town[id])return town[id];
    if(/^alubarna-/.test(id))return town.alubarna;
    if(/^marineford(?:-|$)/.test(id))return town.marineford;
    if(/^enies-lobby(?:-|$)/.test(id))return town.enies;
    if(/^skypiea-/.test(id))return town.skypiea;
    if(/^sabaody(?:-|$)/.test(id))return town.sabaody;
    if(/^thriller-bark(?:-|$)/.test(id))return town.thriller;
    if(id==='good-valley')return town.valley;
    if(id==='arena-espadachins'||/^dressrosa/.test(id))return town.arena;
    return town.indoor;
  }
  const roleArt={
    porter:{row:0,y:0,height:205,base:202,top:3,anchor:136,worldHeight:HUMAN_HEIGHT,frames:[0,1,2,3]},
    waiter:{row:1,y:205,height:205,base:201,top:7,anchor:137,worldHeight:HUMAN_HEIGHT,frames:[0,1,2,3]},
    cook:{row:2,y:410,height:198,base:198,top:6,anchor:131,worldHeight:HUMAN_HEIGHT,frames:[0,1,3,1,0,4]},
    fisher:{row:3,y:615,height:204,base:194,top:6,anchor:130,worldHeight:HUMAN_HEIGHT,frames:[0,1,3,0,4,0]},
    vendor:{row:4,y:819,height:205,base:200,top:2,anchor:130,worldHeight:HUMAN_HEIGHT,frames:[0,1,2,3,4,0]}
  };
  const services={
    luffy:{row:0,base:251,top:3,anchor:160,frames:[0,0,1,2,3,4,0],period:7.9},
    ryuma:{row:1,base:250,top:1,anchor:160,frames:[0,1,2,1,2,3,4],period:6.5},
    'shimotsuki-kozaburo':{row:1,base:250,top:1,anchor:160,frames:[0,1,2,1,2,3,4],period:6.5},
    nami:{row:2,base:252,top:5,anchor:160,frames:[0,1,2,2,3,4,0],period:8.3},
    donquixote:{row:3,base:254,top:4,anchor:157,frames:[0,1,2,3,3,4,0],period:7.3}
  };
  function visible(p,camera,w,h,pad=160){return !camera||(p.x+pad>=camera.x&&p.x-pad<=camera.x+w&&p.base+pad>=camera.y&&p.base-pad<=camera.y+h);}
  function safeGround(map,x,y,npcs=[],radius=12){
    if(typeof map?.terrainWalkable!=='function'||x<radius||y<radius||x>map.width-radius||y>map.height-radius||!map.terrainWalkable(x,y,radius))return false;
    if((map.colliders||[]).some(c=>c.isSolid!==false&&c.blocksMovement!==false&&x>c.x-radius&&x<c.x+c.w+radius&&y>c.y-radius&&y<c.y+c.h+radius))return false;
    if((map.spawnZones||[]).some(z=>x>=z.x-42&&x<=z.x+z.w+42&&y>=z.y-42&&y<=z.y+z.h+42))return false;
    for(const p of [map.spawn,map.returnPoint,...(map.interactions||[]),...npcs].filter(Boolean))if(Math.hypot(x-p.x,y-p.y)<Math.max(125,(p.radius||0)+70))return false;
    return true;
  }
  function landNear(map,p,npcs,occupied=[]){
    for(const radius of [0,36,72,108,156,204,252])for(let i=0;i<(radius?12:1);i++){
      const angle=i*TAU/12,x=Math.round(p.x+Math.cos(angle)*radius),y=Math.round(p.y+Math.sin(angle)*radius);
      if(safeGround(map,x,y,npcs)&&occupied.every(a=>Math.hypot(a.x-x,a.y-y)>100))return{x,y};
    }
    return null;
  }
  function routeClear(map,a,b,npcs){
    if(map.segmentBlocked?.(a,b,12))return false;
    const steps=Math.max(1,Math.ceil(distance(a,b)/10));
    for(let i=0;i<=steps;i++)if(!safeGround(map,a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,npcs))return false;
    return true;
  }
  function buildScene(map,npcs){
    const p=profileFor(map.id),occupied=[],workers=[],birds=[];
    for(const [index,job]of p.jobs.entries()){
      const goal=typeof job.goal==='number'?map.navigationGoals?.[job.goal]:map.navigationGoals?.find(g=>g.id===job.goal);
      if(!goal)continue;
      const start=landNear(map,{x:goal.x+job.dx,y:goal.y+job.dy},npcs,occupied);if(!start)continue;
      let end=start;
      if(job.walk)for(const direction of [1,-1])for(const length of [job.walk,job.walk*.6]){
        const candidate={x:start.x+length*direction,y:start.y};
        if(end===start&&routeClear(map,start,candidate,npcs))end=candidate;
      }
      occupied.push(start,end);const art=roleArt[job.role],id=map.id+':'+job.role+':'+index;
      workers.push({id,kind:'worker',role:job.role,x:start.x,y:start.y,base:start.y,start,end,w:105,h:art.worldHeight,phase:seed(id)*7,elapsed:0,greeting:0,greetCooldown:0,frame:0,flip:false,moving:false,actionPose:null,stepIndex:-1,blocksMovement:false,blocksProjectiles:false,decorative:true});
    }
    if(p.bird){
      const goals=map.navigationGoals||[];
      for(let i=0;i<Math.min(3,goals.length);i++){
        const g=goals[Math.floor(i*Math.max(1,goals.length/3))]||goals[i],point=landNear(map,{x:g.x+165+(i%2)*90,y:g.y+90},npcs,occupied);
        if(!point)continue;occupied.push(point);
        birds.push({id:map.id+':perch:'+i,kind:'bird',species:p.bird,x:point.x,y:point.y,base:point.y,home:point,w:24,h:20,elapsed:seed(map.id+i)*3,flight:0,state:'perched',cooldown:0,blocksMovement:false,blocksProjectiles:false,decorative:true});
      }
    }
    return{workers,birds,profile:p};
  }
  function create(options={}){
    const base=options.scriptBase||scriptBase,images={workers:options.workerImage||null,services:options.serviceImage||null};
    const imageStates={workers:images.workers?'ready':'idle',services:images.services?'ready':'idle'};
    let cache=new WeakMap();const npcActions=new Map(),clock=(root.MareAmbientMotion||(typeof require==='function'?require('./world-ambient-motion.js'):null))?.createClock();
    let map=null,scene=null,time=0,lastTime=null,warm=0,hidden=false,reduced=false,paused=false,density=1,hero=null,camera=null,width=0,height=0,frameActors=[],fishSlots=[],fishKey='',waterEffects=[],drawn=0,environment=null,disposed=false;
    const onEvent=typeof options.onEvent==='function'?options.onEvent:()=>{};
    const actionData=options.actionData||root.MareAmbientActionData,actionApi=root.MareAmbientActions||(typeof require==='function'?require('./world-ambient-actions.js'):null);
    const actions=actionData&&actionApi?.create({data:actionData,image:options.actionImage,scriptBase:base,loadImage:options.loadImage,Image:options.Image,onEvent});
    function assetUrl(name){
      const path='assets/world-living/'+(name==='workers'?'town-workers':'npc-services')+'-v1.webp';
      if(!base)return path;
      const url=new URL(path,base),version=new URL(base).searchParams.get('v');if(version)url.searchParams.set('v',version);return url.href;
    }
    function request(name){
      if(disposed||imageStates[name]!=='idle'||warm<.3||hidden||density<=0)return;
      imageStates[name]='loading';
      const load=options.loadImage||((url)=>new Promise((resolve,reject)=>{
        const ImageClass=options.Image||root.Image;if(typeof ImageClass!=='function'){reject(new Error('image unavailable'));return;}
        const im=new ImageClass();im.decoding='async';im.onload=()=>resolve(im);im.onerror=reject;im.src=url;
      }));
      Promise.resolve().then(()=>load(assetUrl(name))).then(image=>{if(disposed)return;if(!(image?.width||image?.naturalWidth))throw Error('empty image');images[name]=image;imageStates[name]='ready';}).catch(()=>{if(!disposed)imageStates[name]='failed';});
    }
    function requestActions(){if(actions&&warm>=.3&&!hidden&&!paused&&!reduced&&density>0&&actions.status()==='idle')void actions.prepare();}
    function fishingTarget(a){
      const water=environment?.waterAt;if(typeof water!=='function')return null;
      if(a.waterMask===water&&(a.fishingTarget||time<(a.waterRetry||0)))return a.fishingTarget;
      a.waterMask=water;a.fishingTarget=null;a.waterRetry=time+2;
      for(const radius of [80,112,152,192,240,288,328])for(let i=0;i<16;i++){
        const angle=i*TAU/16,x=a.start.x+Math.cos(angle)*radius,y=a.start.y+Math.sin(angle)*radius;
        if(x<22||y<12||x>map.width-22||y>map.height-12)continue;
        if([[0,0],[-22,0],[22,0],[0,-10],[0,10]].every(([dx,dy])=>water(x+dx,y+dy))){a.fishingTarget={x,y};return a.fishingTarget;}
      }
      return null;
    }
    function npcId(npc){return(map?.id||'preview')+':service:'+(npc.art||npc.sprite)+':'+npc.x+':'+npc.y;}
    function updateServices(npcs,delta,stop){
      for(const npc of npcs){
        const data=services[npc?.art]||services[npc?.sprite];if(!data)continue;
        const id=npcId(npc);let state=npcActions.get(id);
        if(!state){state={actor:{id,x:npc.x,y:npc.y,base:npc.y,h:npc.visualHeight||HUMAN_HEIGHT,flip:false},pose:null,frame:0,elapsed:0,near:false,cueAt:-Infinity,cueFrame:-1};npcActions.set(id,state);}
        const a=state.actor;if(!visible(a,camera,width,height))continue;
        request('services');
        if(!stop){state.elapsed+=delta;state.near=!!hero&&distance({x:a.x,y:a.base},hero)<125;}
        if(reduced)state.near=false;
        if(data.row===1&&actions?.has('smith')){
          requestActions();state.pose=actions.update(id,'smith',delta,{actor:a,height:a.h,visible:true,reduced,paused:stop,allowStart:!state.near,environment});
        }
        const phase=((state.elapsed+seed(npc.art)*2.8)%data.period)/data.period;
        state.frame=reduced?0:state.near?5:data.frames[Math.floor(phase*data.frames.length)];
        // V1 has no registered tool contact. Its sparse cue is audio only.
        if(data.row===1&&!state.pose&&!stop&&delta>0&&state.frame===2&&state.cueFrame!==2&&time-state.cueAt>1.3){state.cueAt=time;onEvent({kind:'hammer',x:a.x,y:a.base});}
        state.cueFrame=state.frame;
      }
    }
    function fishCandidates(){
      const spacing=192,left=Math.max(0,Math.floor((camera?.x||0)/spacing)),top=Math.max(0,Math.floor((camera?.y||0)/spacing));
      const right=Math.min(Math.ceil(map.width/spacing),Math.ceil(((camera?.x||0)+width)/spacing)+1),bottom=Math.min(Math.ceil(map.height/spacing),Math.ceil(((camera?.y||0)+height)/spacing)+1);
      const key=map.id+':'+left+':'+top+':'+right+':'+bottom;if(key===fishKey)return;
      fishKey=key;fishSlots=[];
      for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
        const id=map.id+':fish:'+x+':'+y,s=seed(id);if(s>.62)continue;
        fishSlots.push({id,x:(x+.38+s*.24)*spacing,y:(y+.5)*spacing,seed:s,lastPhase:null});
        if(fishSlots.length>=48)return;
      }
    }
    function update(nextMap,dt,opts={}){
      if(disposed)return;
      hidden=!!opts.hidden||!!root.document?.hidden;reduced=!!opts.reduced;paused=!!opts.paused;density=clamp(finite(opts.density,1),0,1);hero=opts.hero||null;environment=opts.environment||null;
      camera=opts.camera||null;width=finite(opts.width,camera?.width||nextMap?.width||0);height=finite(opts.height,camera?.height||nextMap?.height||0);
      const seconds=finite(opts.seconds,time+Math.max(0,finite(dt))),stop=hidden||reduced||paused||density===0;
      time=clock?clock.sample(seconds,stop):stop?time:seconds;
      const delta=stop||lastTime===null?0:Math.min(.1,Math.max(0,time-lastTime));lastTime=time;
      frameActors.length=0;waterEffects.length=0;drawn=0;
      if(!nextMap||!(nextMap.width>0&&nextMap.height>0))return;
      if(nextMap!==map){map=nextMap;fishKey='';actions?.reset();npcActions.clear();if(!cache.has(map))cache.set(map,buildScene(map,opts.npcs||[]));scene=cache.get(map);for(const a of scene.workers)a.actionPose=null;}
      if(hidden||density===0)return;
      warm+=Math.min(.1,Math.max(0,finite(dt)));
      updateServices(opts.npcs||[],delta,stop);
      const maxWorkers=density<.5?2:5,maxBirds=density<.5?1:3;
      let workers=0,birds=0;
      for(const a of scene.workers){
        if(!visible(a,camera,width,height)||workers>=maxWorkers)continue;
        request('workers');if(actions?.has(a.role))requestActions();
        const acting=!!a.actionPose?.active;
        if(!stop){
          a.greetCooldown=Math.max(0,a.greetCooldown-delta);a.greeting=Math.max(0,a.greeting-delta);
          if(!acting&&hero&&a.greetCooldown===0&&distance({x:a.x,y:a.base},hero)<100){a.greeting=1.25;a.greetCooldown=7;onEvent({kind:'npc-greeting',x:a.x,y:a.base,role:a.role});}
          if(a.greeting===0&&!acting)a.elapsed+=delta;
        }
        const routeLength=distance(a.start,a.end),cycle=a.elapsed+a.phase;
        a.moving=false;
        if(routeLength>0){
          const leg=routeLength/20,period=leg*2+5,p=cycle%period;
          let q=0,moving=false;
          if(p<2.5)q=0;
          else if(p<2.5+leg){q=(p-2.5)/leg;moving=true;}
          else if(p<5+leg)q=1;
          else{q=1-(p-5-leg)/leg;moving=true;}
          a.x=a.start.x+(a.end.x-a.start.x)*q;a.base=a.start.y;a.y=a.base;
          a.flip=(a.end.x<a.start.x)!==(p>=5+leg);
          a.moving=moving&&a.greeting===0;
          a.frame=moving?Math.floor(cycle*6)%4:4;
          if(!moving&&a.role==='porter'&&p<1.1)a.frame=5;
        }else{a.frame=roleArt[a.role].frames[Math.floor(cycle*1.8)%roleArt[a.role].frames.length];}
        if(a.greeting>0&&!reduced){a.frame=a.role==='porter'?4:5;if(hero)a.flip=hero.x<a.x;}
        if(reduced)a.frame=0;
        if(actions?.has(a.role)){
          const target=a.role==='fisher'?fishingTarget(a):null;
          if(target&&a.greeting===0)a.flip=target.x<a.x;
          a.actionPose=actions.update(a.id,a.role,delta,{actor:a,height:HUMAN_HEIGHT,visible:true,reduced,paused:stop,allowStart:!a.moving&&a.greeting===0,target,environment});
        }
        if(a.moving&&!stop){
          const step=Math.floor(cycle*3);
          if(a.stepIndex!==step){a.stepIndex=step;onEvent({id:a.id+'/step/'+step,kind:'step',sourceId:a.id,action:'walk',cycle:Math.floor(cycle),event:step,x:a.x+(step%2?-6:6),y:a.base,base:a.base,direction:a.flip?-1:1,humanHeight:HUMAN_HEIGHT,duration:.35});}
        }
        if(images.workers||a.actionPose){frameActors.push(a);workers++;}
      }
      for(const a of scene.birds){
        if(typeof opts.environment?.skyAt==='function'&&!opts.environment.skyAt(a.home.x,a.home.y))continue;
        if(!visible({x:a.home.x,base:a.home.y},camera,width,height,180)||birds>=maxBirds)continue;
        if(!stop){
          a.elapsed+=delta;a.cooldown=Math.max(0,a.cooldown-delta);
          if(a.state==='perched'&&a.cooldown===0&&hero&&distance(a.home,hero)<85){a.state='takeoff';a.flight=0;onEvent({kind:'bird-takeoff',x:a.x,y:a.base});}
          if(a.state==='takeoff'){
            a.flight+=delta;
            if(a.flight>3.4){a.state='away';a.cooldown=8;a.x=a.home.x;a.y=a.base=a.home.y;}
            else{const direction=seed(a.id)>.5?1:-1;a.x=a.home.x+direction*a.flight*62;a.base=a.home.y-a.flight*12;a.y=a.base-Math.min(95,a.flight*42);}
          }else if(a.state==='away'&&a.cooldown===0&&(!hero||distance(a.home,hero)>120)){a.state='perched';a.cooldown=2;}
        }
        if(reduced){a.state='perched';a.x=a.home.x;a.y=a.base=a.home.y;a.flight=0;}
        if(typeof opts.environment?.skyAt==='function'&&!opts.environment.skyAt(a.x,a.base))continue;
        if(a.state!=='away'){frameActors.push(a);birds++;}
      }
      if(scene.profile.water&&!stop){
        const isWater=typeof opts.environment?.waterAt==='function'?opts.environment.waterAt:null;
        if(isWater){
          fishCandidates();let count=0;
          for(const a of fishSlots){
            if(count>=(density<.5?1:4))break;
            if(![[0,0],[-26,0],[26,0],[0,-9],[0,9]].every(([dx,dy])=>isWater(a.x+dx,a.y+dy)))continue;
            if(!visible({x:a.x,base:a.y},camera,width,height,35))continue;
            const period=13+a.seed*8,phase=(time+a.seed*period)%period;
            if(phase<2.4){
              count++;waterEffects.push({id:a.id,x:a.x,y:a.y,phase,seed:a.seed});
              if(phase>=.4&&phase<1.2){const q=(phase-.4)/.8,altitude=Math.sin(q*Math.PI)*21;
                frameActors.push({id:a.id,kind:'fish',x:a.x-15+q*30,y:a.y-altitude,base:a.y,waterX:a.x,waterY:a.y,height:altitude,q,w:20,h:9,decorative:true,blocksMovement:false,blocksProjectiles:false});}
              if(a.lastPhase!==null&&a.lastPhase<1.2&&phase>=1.2)onEvent({kind:'fish-splash',x:a.x,y:a.y});
            }
            a.lastPhase=phase;
          }
        }
      }
    }
    function drawAtlas(c,image,frame,row,x,y,worldHeight,flip=false){
      const atlasScale=(image.naturalWidth||image.width)/1536,scale=worldHeight/(row.base-row.top),sx=frame*256*atlasScale,sy=row.y*atlasScale;
      c.save();c.translate(Math.round(x),Math.round(y));if(flip)c.scale(-1,1);c.imageSmoothingEnabled=false;
      c.drawImage(image,Math.round(sx),Math.round(sy),Math.round(256*atlasScale),Math.round(row.height*atlasScale),-row.anchor*scale,-row.base*scale,256*scale,row.height*scale);c.restore();
    }
    function drawBird(c,a,air=false){
      const crow=a.species==='raven',song=a.species==='songbird',body=crow?'#23303b':song?'#7c9473':'#e6e9dc',wing=crow?'#121f2b':song?'#3e6554':'#5b7380';
      const t=reduced?0:a.elapsed;c.save();c.translate(Math.round(a.x),Math.round(air?a.y:a.base));
      if(air){const flap=Math.sin(t*27)*7;c.fillStyle=wing;c.beginPath();c.moveTo(-2,-7);c.lineTo(-15,-10-flap);c.lineTo(-7,-3);c.lineTo(1,-4);c.lineTo(7,-3);c.lineTo(15,-10-flap);c.lineTo(4,-7);c.fill();}
      else{c.fillStyle='rgba(17,37,42,.16)';c.beginPath();c.ellipse(0,1,8,2.5,0,0,TAU);c.fill();c.fillStyle='#bf975d';c.fillRect(-3,-2,1,4);c.fillRect(2,-2,1,4);}
      const peck=air?0:Math.max(0,Math.sin(t*1.8))*3;c.fillStyle=body;c.beginPath();c.ellipse(0,-7,7,4,-.15,0,TAU);c.fill();c.fillStyle=wing;c.beginPath();c.ellipse(-1,-7,4,2,-.2,0,TAU);c.fill();
      c.fillStyle=body;c.beginPath();c.arc(5,-10+peck,3,0,TAU);c.fill();c.fillStyle='#d4a659';c.beginPath();c.moveTo(7,-10+peck);c.lineTo(11,-9+peck);c.lineTo(7,-8+peck);c.fill();c.fillStyle='#192a35';c.fillRect(6,-11+peck,1,1);c.restore();
    }
    function draw(c,a,view=camera,w=width,h=height){
      if(disposed||hidden||density===0||!a||!visible(a,view,w,h))return false;
      if(a.kind==='worker'&&(images.workers||a.actionPose)){
        c.save();c.fillStyle='rgba(17,32,37,.16)';c.beginPath();c.ellipse(a.x,a.base-1,18,4.5,0,0,TAU);c.fill();c.restore();
        if(a.actionPose&&(!a.moving||a.actionPose.active)&&(!a.greeting||a.actionPose.active)&&actions.draw(c,a.actionPose,a)){drawn++;return true;}
        if(images.workers){drawAtlas(c,images.workers,a.frame,roleArt[a.role],a.x,a.base,a.h,a.flip);drawn++;return true;}
        return false;
      }
      if(a.kind==='bird'){if(a.state==='takeoff')return false;drawBird(c,a);drawn++;return true;}
      if(a.kind==='fish'){
        c.save();c.translate(Math.round(a.x),Math.round(a.y));c.rotate(-.65+1.3*a.q);c.fillStyle='#306f83';c.beginPath();c.moveTo(-5,0);c.lineTo(-10,-4);c.lineTo(-10,4);c.closePath();c.fill();c.fillStyle='#9fd8d2';c.beginPath();c.ellipse(0,0,7,3.3,0,0,TAU);c.fill();c.fillStyle='#d7ece0';c.fillRect(-3,0,7,1);c.fillStyle='#234550';c.fillRect(4,-1,1,1);c.restore();drawn++;return true;
      }
      return false;
    }
    function ground(c,currentMap,view=camera,w=width,h=height){
      if(currentMap!==map||hidden||reduced||paused||density===0)return 0;
      let n=0;c.save();
      for(const e of waterEffects){
        if(!visible({x:e.x,base:e.y},view,w,h,30))continue;
        const landing=e.phase>=1.2,p=landing?(e.phase-1.2)/1.2:e.phase/.4;
        if(!landing&&e.phase>.4)continue;
        const radius=landing?4+p*20:2+p*7;c.globalAlpha=(1-clamp(p,0,1))*(landing?.52:.28);c.strokeStyle='#c4e7df';c.lineWidth=1;
        for(const k of [1,.62]){c.beginPath();c.ellipse(e.x,e.y,radius*k,radius*k*.28,0,0,TAU);c.stroke();}
        if(landing&&p<.22){for(let i=0;i<5;i++){const angle=i*TAU/5;c.fillStyle='#d0eee8';c.fillRect(e.x+Math.cos(angle)*p*65,e.y-5-Math.sin(i*1.7)*p*45,1.5,2.5);}}
        n++;
      }
      c.restore();return n;
    }
    function foreground(c,currentMap,view=camera,w=width,h=height){
      if(currentMap!==map||hidden||reduced||density===0)return 0;let n=0;
      for(const a of frameActors)if(a.kind==='bird'&&a.state==='takeoff'&&visible(a,view,w,h,130)){drawBird(c,a,true);n++;}
      return n;
    }
    function drawNPC(c,npc,sprite,bounds,opts={}){
      const data=services[npc?.art]||services[npc?.sprite];if(!data||disposed||hidden||density===0)return false;
      const state=npcActions.get(npcId(npc)),quiet=!!opts.reduced||reduced;
      if(state?.pose&&(!quiet||!state.pose.active)&&(!state.near||state.pose.active)&&actions.draw(c,state.pose,state.actor))return true;
      if(!images.services)return false;
      const frame=quiet?0:state?.frame||0;
      drawAtlas(c,images.services,frame,{...data,y:data.row*256,height:256},npc.x,npc.y,bounds?.height||npc.visualHeight||HUMAN_HEIGHT,false);
      return true;
    }
    function snapshot(){return{map:map?.id||null,time,hidden,reduced,density,visible:frameActors.length,workers:frameActors.filter(a=>a.kind==='worker').length,birds:frameActors.filter(a=>a.kind==='bird').length,fish:frameActors.filter(a=>a.kind==='fish').length,water:waterEffects.length,drawn,assets:{...imageStates,actions:actions?.status()||'unavailable'},actions:actions?.snapshot()||null};}
    function dispose(){disposed=true;hidden=true;actions?.dispose();npcActions.clear();cache=new WeakMap();map=null;scene=null;frameActors.length=0;waterEffects.length=0;fishSlots.length=0;images.workers=null;images.services=null;imageStates.workers='disposed';imageStates.services='disposed';}
    return{update,actors:()=>frameActors,draw,ground,foreground,drawNPC,snapshot,dispose};
  }
  root.MareAmbientActors={create};if(typeof module!=='undefined')module.exports=root.MareAmbientActors;
})(globalThis);
