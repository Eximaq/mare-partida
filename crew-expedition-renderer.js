/* Presentation only. The server owns the encounter, damage and rewards. */
(function(root,factory){
 'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.MareCrewExpeditionRenderer=api;
})(typeof globalThis==='object'?globalThis:this,function(root){
 'use strict';
 const MapData=root.MareCrewExpeditionMap||(typeof module==='object'?require('./crew-expedition-map.js'):null);
 const Rig=root.KaizokuSeaKingRig||(typeof module==='object'?require('./assets/monsters/sea-king/neck-rig.cjs'):null);
 const layout=MapData.layout,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const facing=value=>({left:'west',right:'east',front:'south',back:'north'})[value]||value||'south';
 const listeners=new Set(),prepared=new Map();let bossTask=null,dollTask=null;
 function loadBoss(){
  if(!bossTask){bossTask=new Promise((resolve,reject)=>{const image=new root.Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Não foi possível carregar o Rei dos Mares. Tente novamente.'));image.src='assets/monsters/sea-king/idle.webp';});void bossTask.catch(()=>{bossTask=null;});}
  return bossTask;
 }
 function getDoll(){
  if(!dollTask){dollTask=(async()=>{if(!root.MarePaperDoll96Lobby?.create)throw Error('A aparência do personagem ainda não está disponível.');const doll=root.MarePaperDoll96Lobby.create({onChange:()=>{for(const draw of listeners)draw();}});await doll.ready;return doll;})();void dollTask.catch(()=>{dollTask=null;});}
  return dollTask;
 }
 function actorPlayer(actor){return {...actor,zoanTransformed:!!actor.transformed,preferences:{...actor.preferences,hideHeadgear:!!(actor.hideHeadgear??actor.preferences?.hideHeadgear)}};}
 function actionFor(actor){
  const pose=actor.pose;if(!pose)return actor.hero?.moving?'walk':'idle';
  if(pose.weaponless)return 'attack-unarmed';
  if(pose.skillIndex!=null)return actor.classId==='sword'&&root.MareVisualCompletoRenderer?.skinId?.(actor)==='visual_completo_zoro'?['specialTide','specialHorizon'][pose.skillIndex]||'attack':'skill';
  return 'attack';
 }
 function formFor(actor){const key=root.MareSpriteCombatV2?.fruits?.[actor.fruitId],entry=root.MareSpriteCombatV2Data?.[key];return key&&entry?{key,entry}:null;}
 function formScale(key,entry){const base=key==='tori'?104/64:['uma','inu'].includes(key)?74/48:key==='neko'?root.MareNeko?.visuals?.worldScale:key==='ushi'?root.MareUshi?.visuals?.worldScale:key==='wolf'?root.MareWolf?.visuals?.worldScale:key==='bison'?(root.MareRankCExpansion?.rules?.bison?.visuals?.worldSize??64)/64:1;return (Number.isFinite(base)?base:1)*(entry.world_scale??1);}
 async function preparePlayer(actor){
  if(!actor?.classId)throw Error('Atualize os dados do personagem antes de desafiar.');
  const player=actorPlayer({...actor,transformed:false}),key=JSON.stringify([player.id,player.classId,player.appearance96,player.equipment,player.cosmetics,player.preferences?.hideHeadgear,player.fruitId]);
  if(!prepared.has(key)){
   const task=(async()=>{
    const full=root.MareVisualCompletoRenderer?.equipped(player),doll=full?null:await getDoll(),clips=[];
    for(const direction of ['south','east','north','west'])for(const action of ['idle','walk','attack'])clips.push({direction,action});
    for(const skillIndex of [0,1])clips.push({direction:'west',action:full&&root.MareVisualCompletoRenderer.skinId(player)==='visual_completo_zoro'?['specialTide','specialHorizon'][skillIndex]:'skill',skillIndex});
    if(player.fruitId)clips.push({direction:'west',action:'attack-unarmed',weaponless:true,freeHandPower:true});
    for(const clip of clips){const ok=full?await root.MareVisualCompletoRenderer.prepare(player,{...clip,consumer:'shared-lobby'}):await doll.prepareVisual(player,{...clip,consumer:'world'});if(!ok)throw Error('Não foi possível preparar a aparência do personagem. Tente novamente.');}
    const form=formFor(player);if(form&&!await root.MareSpriteCombatV2.prepare(form.key))throw Error('Não foi possível preparar a transformação da Akuma no Mi.');
    return doll;
   })();prepared.set(key,task);void task.catch(()=>{prepared.delete(key);});while(prepared.size>12)prepared.delete(prepared.keys().next().value);
  }
  return prepared.get(key);
 }
 async function preload(player){await Promise.all([loadBoss(),preparePlayer(player)]);}
 function create(options={}){
  const canvas=options.canvas,ctx=canvas?.getContext?.('2d');if(!ctx)throw Error('A arena precisa de um canvas disponível.');
  const doc=options.document||root.document,clock=options.now||(()=>root.performance.now());
  const request=options.requestFrame||root.requestAnimationFrame?.bind(root),cancel=options.cancelFrame||root.cancelAnimationFrame?.bind(root);
  const reduced=options.reducedMotion??root.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  let image=null,doll=null,snapshot=null,receivedAt=0,previousHero=null,heroAt=0,ready=false,disposed=false,handle=null,lastFrame=-Infinity,highestEvent=-1,recentPose=null;
  const impacts=[];
  function frame(){handle=null;if(disposed||!ready)return;if(!doc?.hidden&&clock()-lastFrame>=(reduced?100:32)){lastFrame=clock();draw();}requestNext();}
  function requestNext(){if(handle==null&&!disposed&&ready&&request)handle=request(frame);}
  function view(){
   const rect=canvas.getBoundingClientRect?.(),ratio=clamp(Number(root.devicePixelRatio)||1,1,2);
   if(rect?.width>0&&rect?.height>0){const width=Math.round(rect.width*ratio),height=Math.round(rect.height*ratio);if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;}
   const scale=Math.min(canvas.width/layout.width,canvas.height/layout.height);
   return {scale,x:(canvas.width-layout.width*scale)/2,y:(canvas.height-layout.height*scale)/2,rect,ratio};
  }
  function toWorld(x,y){
   if(!Number.isFinite(x)||!Number.isFinite(y))return null;const v=view(),r=v.rect;if(!r||!r.width||!r.height)return null;
   const point={x:((x-r.left)*canvas.width/r.width-v.x)/v.scale,y:((y-r.top)*canvas.height/r.height-v.y)/v.scale};
   return point.x>=0&&point.y>=0&&point.x<=layout.width&&point.y<=layout.height?point:null;
  }
  function actor(now){
   if(!snapshot?.player)return null;const player={...snapshot.player,hero:{...snapshot.player.hero}};
   if(previousHero){const t=clamp((now-heroAt)/170,0,1);player.hero.x=previousHero.x+(player.hero.x-previousHero.x)*t;player.hero.y=previousHero.y+(player.hero.y-previousHero.y)*t;}
   if(player.pose){const progress=(player.pose.progress||0)+Math.max(0,now-receivedAt)/(player.pose.duration*1000||1);player.pose=progress<1?{...player.pose,progress}:null;}
   if(!player.pose&&recentPose&&now<recentPose.receivedAt+recentPose.duration*1000)player.pose={startedAt:recentPose.startedAt,duration:recentPose.duration,progress:(now-recentPose.receivedAt)/(recentPose.duration*1000),direction:recentPose.direction,weaponless:recentPose.type==='fruitPose',...(recentPose.index==null?{}:{skillIndex:recentPose.index})};
   return player;
  }
  function update(next){
   if(disposed||!next)return;const now=clock();previousHero=actor(now)?.hero||next.player?.hero;heroAt=now;snapshot=next;receivedAt=now;
   for(const event of next.events||[]){if(!Number.isFinite(event.seq)||event.seq<=highestEvent)continue;highestEvent=event.seq;
    if(['attack','skill','fruitPose'].includes(event.type)&&event.duration>0)recentPose={...event,receivedAt:now};
    if(['damage','hurt','miss','dodge','potion'].includes(event.type))impacts.push({...event,receivedAt:now});
   }
   while(impacts.length>16)impacts.shift();if(ready)draw();
  }
  function sea(time){
   const water=ctx.createLinearGradient(0,0,0,layout.height);water.addColorStop(0,'#153c46');water.addColorStop(.55,'#103746');water.addColorStop(1,'#0a293a');ctx.fillStyle=water;ctx.fillRect(0,0,layout.width,layout.height);
   ctx.globalAlpha=.07;ctx.fillStyle='#8bb8ae';for(let y=0;y<layout.height;y+=32)for(let x=(y/32%2)*31;x<layout.width;x+=117)ctx.fillRect(x,y,31+(y%19),3);ctx.globalAlpha=1;
   ctx.globalAlpha=.18;ctx.strokeStyle='#79b9ba';ctx.lineWidth=2;
   for(let i=0;i<32;i++){const x=(i*83+Math.sin(time*.65+i)*12)%layout.width,y=(i*47)%layout.height;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+12,y);ctx.lineTo(x+16,y-3);ctx.lineTo(x+32,y-3);ctx.stroke();}ctx.globalAlpha=1;
   const {x,y,width:w,height:h}=layout.deck;
   ctx.fillStyle='#081d29';ctx.fillRect(x-14,y+10,w+29,h+36);
   ctx.fillStyle='#392c20';ctx.fillRect(x-10,y-4,w+20,h+30);
   ctx.fillStyle='#b48950';ctx.fillRect(x-10,y-8,w+20,h+8);
   for(let row=0;row<12;row++){ctx.fillStyle=['#85643e','#936e43','#a17c4b'][row%3];ctx.fillRect(x-6,y-4+row*19,w+12,17);ctx.fillStyle='#5a432d';const seam=x+30+(row%3)*65;ctx.fillRect(seam,y-4+row*19,2,17);ctx.fillStyle='#c19a65';ctx.fillRect(x-3,y-3+row*19,w+5,1);}
   ctx.fillStyle='#3f3025';ctx.fillRect(x-10,y+h-4,w+20,14);
   for(const px of [x-10,x+w+2])for(const py of [y-10,y+h-9]){ctx.fillStyle='#312b24';ctx.fillRect(px-3,py,16,28);ctx.fillStyle='#9d7a48';ctx.fillRect(px-4,py-4,18,11);ctx.fillStyle='#d3b075';ctx.fillRect(px-1,py-2,12,3);}
   ctx.strokeStyle='#ad956a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x-7,y+h+7);ctx.quadraticCurveTo(x+w/2,y+h+20,x+w+7,y+h+7);ctx.stroke();
  }
  function boss(time,serverNow){
   const anchor=snapshot?.boss?.anchor||layout.bossAnchor,attack=snapshot?.boss?.attack;
   ctx.fillStyle='#0d243bad';ctx.beginPath();ctx.ellipse(anchor.x,anchor.y+3,108,25,0,0,Math.PI*2);ctx.fill();
   const elapsed=attack?.plan?serverNow-(attack.impactAt-attack.plan.impactMs):-1;
   if(attack?.plan&&elapsed>=0&&elapsed<=attack.plan.durationMs&&Rig)Rig.draw(ctx,image,attack.plan,elapsed);
   else{const frame=reduced?0:Math.floor(time*1000/110)%8;ctx.drawImage(image,(frame%4)*664,Math.floor(frame/4)*480,664,480,anchor.x-226,anchor.y-417,664,480);}
   ctx.strokeStyle='#91d1ce';ctx.globalAlpha=.45;ctx.lineWidth=2;
   for(let i=0;i<3;i++){const wave=reduced?i/3:(time*.22+i/3)%1;ctx.beginPath();ctx.ellipse(anchor.x,anchor.y+6,87+wave*45,13+wave*13,0,0,Math.PI*2);ctx.stroke();}ctx.globalAlpha=1;
   if(attack&&serverNow<attack.impactAt){const d=layout.deck;ctx.fillStyle='#dfa64b';ctx.globalAlpha=.12+Math.sin(time*10)*.06;ctx.fillRect(d.x,d.y,d.width,d.height);ctx.globalAlpha=1;ctx.strokeStyle='#e6b668';ctx.lineWidth=2;ctx.strokeRect(d.x+2,d.y+2,d.width-4,d.height-4);ctx.fillStyle='#ffe1a2';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#14212a';ctx.lineWidth=4;ctx.strokeText('Ressaca!',d.x+d.width/2,d.y-18);ctx.fillText('Ressaca!',d.x+d.width/2,d.y-18);}
   if(attack&&serverNow>=attack.impactAt&&serverNow<attack.impactAt+600){const t=(serverNow-attack.impactAt)/600,d=layout.deck;ctx.globalAlpha=(1-t)*.55;ctx.fillStyle='#b7eff0';for(let i=0;i<5;i++)ctx.fillRect(d.x-6,d.y-20+t*(d.height+30)+i*8,d.width+12,4);ctx.globalAlpha=1;}
  }
  function drawPlayer(player,time){
   if(!player)return;const p=actorPlayer(player),pose=player.pose,form=player.transformed?formFor(player):null;
   ctx.save();if(player.hp<=0)ctx.globalAlpha=.42;
   const body=(c,x,y)=>{
    if(options.drawActor)return options.drawActor(c,{...player,hero:{...player.hero,x,y}})!==false;
    if(form)return !!root.MareSpriteCombatV2.draw(c,form.key,x,y,{action:pose?'attack':player.hero.moving?'walk':'idle',direction:facing(pose?.direction||player.hero.direction),time,progress:pose?.progress??null,scale:formScale(form.key,form.entry),height:form.key==='ryu'?form.entry.worldHeight:null});
    if(player.transformed)return false;
    const visual={scene:'hunt',action:actionFor(player),direction:facing(pose?.direction||player.hero.direction),time,progress:pose?.progress??null,clipStartedAt:pose?.startedAt,weaponless:pose?.weaponless,freeHandPower:pose?.weaponless,skillIndex:pose?.skillIndex,classId:player.classId,x,y};
    if(root.MareVisualCompletoRenderer?.equipped(p))return !!root.MareVisualCompletoRenderer.draw(c,p,{...visual,consumer:'shared-lobby'});
    return !!doll?.drawPeer(c,p,visual);
   };
   const height=form?(form.entry.world_header_height||form.entry.worldHeight*(form.entry.world_scale??1)):96;
   const drawn=body(ctx,player.hero.x,player.hero.y);
   if(drawn&&player.hp>0)root.MareFruitBodyAura?.draw(ctx,player.fruitId,player.hero.x,player.hero.y,time,clamp(height/96,.65,2.5),body,{reduced});
   ctx.restore();ctx.textAlign='center';ctx.font='bold 13px sans-serif';ctx.lineWidth=4;ctx.strokeStyle='#11232c';ctx.fillStyle='#f2e4c3';const y=player.hero.y-Math.max(100,height)-12;
   ctx.strokeText(player.name||'Desafiante',player.hero.x,y,150);ctx.fillText(player.name||'Desafiante',player.hero.x,y,150);
   if(!drawn){ctx.font='12px sans-serif';ctx.fillText('Carregando aparência…',player.hero.x,player.hero.y-30);}
  }
  function drawImpacts(now,player){
   for(let i=impacts.length-1;i>=0;i--){const event=impacts[i],age=now-event.receivedAt;if(age>1000){impacts.splice(i,1);continue;}const hurt=event.type==='hurt'||event.type==='potion',point=hurt?player?.hero:layout.hitPoint;if(!point)continue;
    ctx.globalAlpha=clamp(1-age/1100,0,1);ctx.textAlign='center';ctx.font=(event.critical?'bold 21px':'bold 17px')+' sans-serif';ctx.strokeStyle='#13212c';ctx.lineWidth=4;ctx.fillStyle=event.type==='potion'?'#a9e6ab':hurt?'#ffb09e':event.critical?'#ffe096':'#f4e9d6';
    const text=event.type==='miss'?'Errou':event.type==='dodge'?'Esquiva':(event.type==='potion'?'+':'')+Math.floor(event.amount||0).toLocaleString('pt-BR'),x=point.x+(i%3-1)*18,y=point.y-(hurt?95:35)-age*.045;
    ctx.strokeText(text,x,y);ctx.fillText(text,x,y);
   }ctx.globalAlpha=1;
  }
  function draw(){
   if(disposed||!ready||!image)return false;const now=clock(),v=view(),serverNow=(snapshot?.serverNow||0)+Math.max(0,now-receivedAt),time=reduced?0:((snapshot?.elapsedMs||0)+now-receivedAt)/1000;
   ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#081d28';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.save();ctx.translate(v.x,v.y);ctx.scale(v.scale,v.scale);ctx.imageSmoothingEnabled=false;ctx.beginPath();ctx.rect(0,0,layout.width,layout.height);ctx.clip();
   sea(time);boss(time,serverNow);const player=actor(now);drawPlayer(player,time);drawImpacts(now,player);ctx.restore();return true;
  }
  async function prepare(player){
   if(disposed)return;const [loaded,preparedDoll]=await Promise.all([(options.loadBoss||loadBoss)(),options.drawActor?null:preparePlayer(player)]);if(disposed)return;image=loaded;doll=preparedDoll;ready=true;listeners.add(draw);draw();requestNext();
  }
  function dispose(){if(disposed)return;disposed=true;ready=false;listeners.delete(draw);if(handle!=null)cancel?.(handle);handle=null;impacts.length=0;}
  return {prepare,update,toWorld,draw,dispose};
 }
 return {create,preload};
});
