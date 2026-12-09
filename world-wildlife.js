/* Presentation-only wildlife. Existing rare-island atlas, independent feeding
 * parts and original Canvas birds; no actors, timers, collisions or save data. */
'use strict';
((root)=>{
  const TAU=Math.PI*2,ASSET='prototypes/maps/rare/assets/rare-fauna-v1.png';
  const scriptBase=typeof document==='undefined'?null:document.currentScript?.src;
  const motion=root.MareAmbientMotion||(typeof require==='function'?require('./world-ambient-motion.js'):null);
  const finite=(v,f=0)=>Number.isFinite(v)?v:f,fract=v=>v-Math.floor(v);
  function seed(id){let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return(h>>>0)/4294967296;}
  // Source coordinates agree with the existing rare map atlas. Heads/claws and
  // the rabbit tail are masked once; stationary body pixels are never warped.
  const species={
    rabbitKangaroo:{rect:[536,15,437,477],w:78,h:86,
      head:[[0,0],[.58,0],[.53,.22],[.36,.3],[.4,.43],[.38,.53],[.44,.57],[.35,.62],[.16,.56],[0,.47]],pivot:[.39,.54],mouth:[.14,.46],
      tail:[[.66,.69],[.8,.62],[.87,.39],[.94,.22],[1,.22],[1,.66],[.85,.82],[.67,.83]],tailPivot:[.69,.75]},
    lionTortoise:{rect:[15,586,470,388],w:94,h:78,
      head:[[0,.14],[.24,.09],[.43,.18],[.49,.39],[.44,.62],[.47,.75],[.31,.81],[.09,.76],[0,.6]],pivot:[.43,.61],mouth:[.13,.54]},
    duckCrocodile:{rect:[1042,84,475,385],w:98,h:80,
      head:[[0,.24],[.13,.19],[.17,.11],[.32,.15],[.4,.31],[.4,.48],[.35,.6],[.22,.64],[0,.59]],pivot:[.35,.51],mouth:[.1,.47]},
    zebraToucan:{rect:[532,531,460,473],w:76,h:82,
      head:[[0,0],[.58,0],[.59,.17],[.47,.31],[.49,.44],[.35,.53],[.22,.49],[0,.55]],pivot:[.4,.43],mouth:[.14,.44]},
    shellCrab:{rect:[1061,588,424,393],w:71,h:66,
      head:[[0,.51],[.18,.48],[.28,.59],[.27,.78],[.2,.9],[.06,.91],[0,.77]],pivot:[.22,.59],mouth:[.21,.7],claw:true}
  };
  function birdKind(id){
    if(/^thriller-bark(?:-0[1-4])?$/.test(id))return 'raven';
    if(id==='alabasta'||/^alubarna-0[1-5]$/.test(id))return 'raptor';
    if(['rare','syrup'].includes(id)||/^sabaody(?:-0[1-4])?$/.test(id))return 'songbird';
    if(['lobby','dawn','conchas','orange','baratie','arlong','loguetown','arena-espadachins'].includes(id)||/^(?:marineford(?:-0[1-6])?|enies-lobby(?:-0[1-5])?|skypiea-0[1-4])$/.test(id))return 'gull';
    return null;
  }
  function polygon(c,points,w,h){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x*w,y*h):c.moveTo(x*w,y*h));c.closePath();}
  function clearGround(map,x,y){
    if(typeof map.terrainWalkable!=='function')return false;
    // A ground collar includes the animal's body and the space beside its food.
    for(let dy=-32;dy<=24;dy+=8)for(let dx=-52;dx<=52;dx+=13){
      const px=x+dx,py=y+dy;if(px<12||py<12||px>map.width-12||py>map.height-12||!map.terrainWalkable(px,py,12))return false;
      if((map.colliders||[]).some(p=>p.isSolid!==false&&p.blocksMovement!==false&&px>p.x-12&&px<p.x+p.w+12&&py>p.y-12&&py<p.y+p.h+12))return false;
    }
    if([map.spawn,map.returnPoint,...(map.interactions||[])].filter(Boolean).some(p=>Math.hypot(x-p.x,y-p.y)<Math.max(190,(p.radius||0)+90)))return false;
    if((map.spawnZones||[]).some(p=>x>=p.x-112&&x<=p.x+p.w+112&&y>=p.y-112&&y<=p.y+p.h+112))return false;
    return !(map.navigationGoals||[]).some(p=>Math.hypot(x-p.x,y-p.y)<80);
  }
  function placements(map){
    const candidates=[],preferred=[[1050,1550],[2200,1290],[1860,1700],[2100,650],[1040,640],[750,1400]];
    for(let y=280;y<map.height-200;y+=112)for(let x=280;x<map.width-200;x+=112)if(clearGround(map,x,y))candidates.push({x,y});
    const selected=[];
    for(const [i,name] of Object.keys(species).entries()){
      const [tx,ty]=preferred[i];let best=null,score=Infinity;
      for(const p of candidates){if(selected.some(q=>Math.hypot(q.cx-p.x,q.base-p.y)<230))continue;
        const d=(p.x-tx)**2+(p.y-ty)**2;if(d<score){score=d;best=p;}}
      if(!best)continue;const s=species[name];
      selected.push({id:'ambient-rare-'+name,species:name,cx:best.x,base:best.y,x:best.x-s.w/2,y:best.y-s.h,w:s.w,h:s.h,
        isSolid:false,blocksMovement:false,blocksProjectiles:false,tall:false,decorative:true,flip:i%2===1,phase:i*1.37});
    }
    return selected;
  }
  function create(options={}){
    const doc=options.document||root.document,media=(options.matchMedia||root.matchMedia)?.call(root,'(prefers-reduced-motion: reduce)');
    const make=options.createCanvas||((w,h)=>{const c=doc.createElement('canvas');c.width=w;c.height=h;return c;});
    const clock=(options.motion||motion).createClock(),cache=new WeakMap(),sprites=new Map();
    let loaded=options.image||null,pending=null,status='idle',time=0;
    function sample(seconds,paused){time=clock.sample(finite(seconds,time),!!paused||!!doc?.hidden||!!media?.matches);return time;}
    function splitAtlas(){
      for(const [name,s]of Object.entries(species)){
        const [sx,sy,w,h]=s.rect,body=make(w,h),bc=body.getContext('2d');bc.drawImage(loaded,sx,sy,w,h,0,0,w,h);
        function part(points){const c=make(w,h),ctx=c.getContext('2d');polygon(ctx,points,w,h);ctx.clip();ctx.drawImage(loaded,sx,sy,w,h,0,0,w,h);
          bc.save();bc.globalCompositeOperation='destination-out';polygon(bc,points,w,h);bc.fill();bc.restore();return c;}
        const head=part(s.head),tail=s.tail?part(s.tail):null;
        if(!s.claw){
          // Retain only the original neck seam at the hinge, not a second head.
          // Five world pixels cover the tiny opening a rotated cutout can reveal.
          bc.save();bc.beginPath();bc.ellipse(s.pivot[0]*w,s.pivot[1]*h,5*w/s.w,5*h/s.h,0,0,TAU);bc.clip();
          bc.drawImage(loaded,sx,sy,w,h,0,0,w,h);bc.restore();
        }
        sprites.set(name,{body,head,tail});
      }
      status='ready';return true;
    }
    function prepare(map){
      if(map?.id!=='rare')return Promise.resolve(false);
      if(pending)return pending;
      if(loaded){pending=Promise.resolve().then(splitAtlas);return pending;}
      const ImageClass=options.Image||root.Image;status='loading';
      pending=new Promise(resolve=>{
        if(typeof ImageClass!=='function'){status='failed';resolve(false);return;}
        const im=new ImageClass();im.onload=()=>{try{loaded=im;resolve(splitAtlas());}catch{status='failed';resolve(false);}};
        im.onerror=()=>{status='failed';resolve(false);};im.src=scriptBase?new URL(ASSET,scriptBase).href:ASSET;
      });return pending;
    }
    function actors(map,seconds,paused=false,interaction={}){
      const t=sample(seconds,paused),density=finite(interaction.density,1);if(map?.id!=='rare'||status!=='ready'||density<=0)return [];
      if(!cache.has(map))cache.set(map,placements(map));
      const camera=interaction.camera,vw=interaction.width??camera?.width??camera?.w,vh=interaction.height??camera?.height??camera?.h;
      const actors=[];
      for(const p of cache.get(map)){
        if(camera&&vw>0&&vh>0&&(p.x+p.w+8<camera.x||p.x-8>camera.x+vw||p.y+p.h+8<camera.y||p.y-8>camera.y+vh))continue;
        if(actors.length>=(density<.5?2:5))break;
        const s=species[p.species],cycle=t*.46+p.phase,feeding=Math.max(0,Math.sin(cycle));
        const proximity=!paused&&!media?.matches&&interaction.hero?Math.hypot(interaction.hero.x-p.cx,interaction.hero.y-p.base):Infinity;
        const attention=Math.max(0,Math.min(1,(145-proximity)/50)),head=-(.035+feeding*.16)+Math.sin(t*3.2+p.phase)*.012;
        actors.push({...p,pose:{head:head*(1-attention)-.015*attention,tail:Math.sin(t*.8+p.phase)*.028*(1-attention*.7),
          chew:feeding*(.55+.45*Math.sin(t*4.7+p.phase))*(1-attention),claw:!!s.claw,alert:attention>0}});
      }
      return actors;
    }
    function drawActor(c,p,camera,w,h){
      const im=sprites.get(p?.species),s=species[p?.species];if(!im||!s||!p.pose)return false;
      if(camera){
        const vw=w??camera.width??camera.w,vh=h??camera.height??camera.h;
        if(vw>0&&vh>0&&(p.x+p.w+8<camera.x||p.x-8>camera.x+vw||p.y+p.h+8<camera.y||p.y-8>camera.y+vh))return false;
      }
      c.save();c.fillStyle='rgba(28,45,32,.18)';c.beginPath();c.ellipse(p.cx,p.base-1,p.w*.36,4,0,0,TAU);c.fill();
      c.translate(p.x+(p.flip?p.w:0),p.y);if(p.flip)c.scale(-1,1);
      c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
      c.drawImage(im.body,0,0,p.w,p.h);
      function movingPart(image,pivot,angle,food){
        const x=pivot[0]*p.w,y=pivot[1]*p.h;c.save();c.translate(x,y);c.rotate(angle);c.translate(-x,-y);c.drawImage(image,0,0,p.w,p.h);
        if(food){const mx=s.mouth[0]*p.w,my=s.mouth[1]*p.h;c.save();c.translate(mx,my);c.rotate(-.3);c.fillStyle='#8aaf48';c.beginPath();c.ellipse(-3,1,5,1.8+p.pose.chew*.35,0,0,TAU);c.fill();c.strokeStyle='#385d30';c.lineWidth=.6;c.beginPath();c.moveTo(-7,1);c.lineTo(1,1);c.stroke();c.restore();}c.restore();
      }
      if(im.tail)movingPart(im.tail,s.tailPivot,p.pose.tail,false);
      movingPart(im.head,s.pivot,s.claw?-p.pose.head:p.pose.head,!s.claw&&!p.pose.alert);
      c.restore();return true;
    }
    function foreground(c,map,camera,w,h,seconds,paused=false){
      const t=sample(seconds,paused),kind=birdKind(map?.id);if(!kind||!(map?.width>0&&map.height>0&&w>0&&h>0))return 0;
      const vx=finite(camera?.x),vy=finite(camera?.y),colors={gull:['#e8ece5','#536a72'],songbird:['#64705a','#303e39'],raven:['#263241','#131c2a'],raptor:['#857153','#423f36']};
      const [fill,stroke]=colors[kind],count=kind==='raptor'?6:9;let drawn=0;c.save();c.lineJoin='round';c.lineCap='round';
      for(let i=0;i<count;i++){
        const group=Math.floor(i/3),member=i%3,p=seed(map.id+':flight:'+group),phase=p*TAU,
          speed=kind==='raptor'?19:kind==='songbird'?32:26,
          x=fract((t*speed+p*(map.width+220))/(map.width+220))*(map.width+220)-110-member*29,
          y=map.height*(.16+.66*fract(p*7.3))+Math.sin(t*.09+phase)*42+(member===1?-17:member===2?20:0);
        if(x<vx-28||x>vx+w+28||y<vy-28||y>vy+h+28)continue;
        const small=kind==='songbird'?.66:kind==='raptor'?1.18:1,flap=.58+.38*Math.sin(t*(kind==='raptor'?1.6:3.8)+phase+member*.25);
        c.save();c.translate(x,y);c.rotate(Math.cos(t*.09+phase)*.08);c.scale(small,small);c.fillStyle=fill;c.strokeStyle=stroke;c.lineWidth=.65;c.globalAlpha=.87;
        for(const side of [-1,1]){c.beginPath();c.moveTo(-3,0);c.bezierCurveTo(-7,side*4*flap,-5,side*10*flap,-1,side*15*flap);c.lineTo(1,side*12*flap);c.lineTo(3,side*13*flap);c.quadraticCurveTo(5,side*6*flap,3,0);c.closePath();c.fill();c.stroke();}
        c.beginPath();c.ellipse(0,0,5,1.8,0,0,TAU);c.fill();c.stroke();c.beginPath();c.moveTo(-4,0);c.lineTo(-8,-2);c.lineTo(-7,0);c.lineTo(-8,2);c.closePath();c.fill();c.beginPath();c.ellipse(4.5,-.15,2,1.7,0,0,TAU);c.fill();c.stroke();c.restore();drawn++;
      }
      c.restore();return drawn;
    }
    return {prepare,actors,drawActor,foreground,state:()=>status};
  }
  const api=create();api.create=create;root.MareWorldWildlife=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
