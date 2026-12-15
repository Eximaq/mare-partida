'use strict';
/* Presentation of approved PR #505 atlases. Never owns damage or combat timing. */
(function(root){
  const ids=new Set(['benn-beckman','bon-clay','enel','franky','brook','eustass-kid','marco']);
  const colors={'benn-beckman':'#ddbbff','bon-clay':'#ffb4d9',enel:'#82eaff',franky:'#c8edf5',brook:'#e5d2ff','eustass-kid':'#f288cf',marco:'#5af4f5'};
  const columns={front:0,south:0,sul:0,back:1,north:1,norte:1,right:2,east:2,leste:2,left:3,west:3,oeste:3};
  const image=path=>new Promise((resolve,reject)=>{
    const img=new root.Image();img.decoding='async';img.onload=()=>resolve(img);
    img.onerror=()=>reject(Error('Não foi possível carregar a arte do guardião.'));img.src=path;
  });
  async function json(path){const response=await root.fetch(path);if(!response.ok)throw Error('Atlas do guardião indisponível.');return response.json();}
  function createLoader({fetchJson=json,loadImage=image}={}){
    const records=new Map();
    function prepare(id){
      if(!ids.has(id))return Promise.reject(Error('Guardião desconhecido.'));
      if(records.has(id))return records.get(id).promise;
      const record={state:'loading',value:null},base='assets/regional-bosses-hd/'+id;
      const bindings=Object.keys(root.MARE_SKILL_REMAKE_MANIFEST?.bindings||{}).filter(binding=>binding.startsWith('chronicles:'+id+':'));
      record.promise=Promise.all([fetchJson(base+'.json'),loadImage(base+'.webp'),loadImage(base+'-walk.webp'),root.MareSkillRemake?.preload(bindings)]).then(([meta,base,walk])=>{
        if(meta.id!==id||!Array.isArray(meta.rects)||!meta.walk?.rects)throw Error('Atlas do guardião inválido.');
        record.value={meta,base,walk};record.state='ready';return record.value;
      }).catch(error=>{record.state='failed';throw error;});
      records.set(id,record);return record.promise;
    }
    return {prepare,get:id=>records.get(id)?.value,state:id=>records.get(id)?.state||'idle',
      retry:id=>{if(records.get(id)?.state==='failed')records.delete(id);return prepare(id);},
      stats:()=>[...records].map(([id,r])=>({id,state:r.state,textures:r.value?2:0}))};
  }
  function frame(meta,m,time=0){
    const action=m.chroniclesAction,column=columns[action?.direction||m.emberFacing||m.direction]??(m.facing===-1?3:0);
    let row=0,sheet='base';
    if(action?.phase==='impact')row=action.kind==='basic'?4:6;
    else if(m.telegraph||action?.phase==='windup')row=1;
    else if(m.hit>0)row=5;
    else if(m.walking||m.moving){sheet='walk';row=Math.floor(Math.max(0,time)*1000/150)%6;}
    else if(m.phaseActive)row=6;
    const data=sheet==='walk'?meta.walk:meta;
    return {sheet,row,column,rect:data.rects[row][column],ratio:data.ratios[column]};
  }
  const loader=createLoader();
  let serverAt=0,receivedAt=0;
  function sync(timestamp){const value=typeof timestamp==='number'?timestamp:Date.parse(timestamp);if(Number.isFinite(value)&&value!==serverAt){serverAt=value;receivedAt=root.performance?.now()||Date.now();}}
  function now(){return serverAt?serverAt+(root.performance?.now()||Date.now())-receivedAt:Date.now();}
  function draw(ctx,m,time=0){
    const id=m.guardianId||m.type,asset=loader.get(id);if(!asset)return false;
    const action=m.chroniclesAction;
    const current={...m,phaseActive:m.chronicles?.phaseUntil>now(),chroniclesAction:action?.endsAt&&now()>action.endsAt?null:action};
    const pose=frame(asset.meta,current,time),r=pose.rect,ratio=pose.ratio;
    ctx.save();ctx.imageSmoothingEnabled=false;
    if(m.hit>0)ctx.filter='brightness(1.35)';
    ctx.drawImage(asset[pose.sheet],r.x,r.y,r.w,r.h,Math.round(m.x-r.px*ratio),Math.round(m.y-r.py*ratio),Math.round(r.w*ratio),Math.round(r.h*ratio));
    ctx.restore();return true;
  }
  async function portrait(canvas,id){
    const asset=await loader.prepare(id);if(!canvas.isConnected&&root.document)return false;
    const ctx=canvas.getContext('2d'),r=asset.meta.rects[0][0],scale=Math.min((canvas.width-12)/r.w,(canvas.height-12)/r.h);
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=false;
    ctx.drawImage(asset.base,r.x,r.y,r.w,r.h,Math.round((canvas.width-r.w*scale)/2),Math.round(canvas.height-6-r.h*scale),Math.round(r.w*scale),Math.round(r.h*scale));
    return true;
  }
  // Same authored colors and shapes as efeitos-preview.js, positioned by server telegraphs.
  function effect(ctx,id,x,y,direction,t,reduced=false,angle=null,binding=null,presentation=null){
    if(t<=0||t>=1)return;
    if(binding){const column=columns[direction]??0,rotation=Number.isFinite(angle)?angle:column===0?Math.PI/2:column===1?-Math.PI/2:0;
      if(root.MareSkillRemake?.draw(ctx,binding,{x,y,width:140,height:140,angle:rotation,flipX:!Number.isFinite(angle)&&column===3,elapsedMs:t*450,durationMs:450,mode:'once',...presentation})||root.MareSkillRemake?.shouldFallback(binding)===false)return;
    }
    ctx.save();ctx.translate(x,y);const column=columns[direction]??0;
    if(Number.isFinite(angle))ctx.rotate(angle);
    else{if(column===0)ctx.rotate(Math.PI/2);if(column===1)ctx.rotate(-Math.PI/2);if(column===3)ctx.scale(-1,1);}
    const color=colors[id],len=70*t,phase=Math.sin(Math.PI*t),tau=Math.PI*2;
    ctx.fillStyle=color;ctx.strokeStyle=color;ctx.globalAlpha=(1-t)*.9;ctx.lineWidth=2;
    const line=points=>{ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();};
    const arc=(x,y,rx,ry,a,b,rotation=0)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,rotation,a,b);ctx.stroke();};
    switch(id){
      case 'benn-beckman':ctx.lineWidth=4;ctx.strokeStyle='#220e36';line([[5+len,-3],[16+len,2],[12+len,-3],[27+len,-3]]);ctx.lineWidth=2;ctx.strokeStyle=color;line([[16+len,0],[26+len,0]]);break;
      case 'bon-clay':ctx.lineWidth=4;arc(10,0,24+14*t,15+7*t,-1.7,1.35,-.22);break;
      case 'enel':for(let k=0;k<(reduced?3:7);k++){const a=k*tau/7,l=18+44*t;line([[0,0],[Math.cos(a+.19)*l*.35,Math.sin(a+.19)*l*.35],[Math.cos(a-.11)*l*.62,Math.sin(a-.11)*l*.62],[Math.cos(a)*l,Math.sin(a)*l]]);}arc(0,0,18+44*t,18+44*t,0,tau);break;
      case 'franky':for(let k=0;k<(reduced?1:4);k++){const q=t-k*.11;if(q>0)arc(8+65*q,0,6+q*7,12+q*14,0,tau);}break;
      case 'brook':for(let k=0;k<3;k++)line([[6+30*t,-16+k*7],[48+35*t,4+k*4]]);break;
      case 'eustass-kid':for(let k=0;k<(reduced?4:11);k++){const a=k*2.4,speed=16+k%5*9,x=10+t*(34+speed*Math.cos(a)),y=t*speed*Math.sin(a);ctx.fillStyle=k%2?'#aab9c6':'#4b3b57';ctx.fillRect(x-2,y-1,5+k%3,3);line([[x-7,y],[x-3,y]]);}break;
      case 'marco':for(let k=0;k<(reduced?4:13);k++){const a=k*tau/13,r=10+30*t;ctx.fillStyle=k%2?'#7bffff':'#169ff8';ctx.fillRect(Math.cos(a)*r,Math.sin(a)*r,2+4*phase,2+7*phase);}break;
    }
    ctx.restore();
  }
  function emissions(m,at=now()){
    const action=m.chroniclesAction;if(!action||action.phase!=='impact')return [];
    const pulses=m.action?.pulses||[{at:action.impactAt??action.startedAt,impacted:true}];
    return pulses.flatMap(p=>{
      const durationMs=Number.isFinite(action.endsAt)?Math.min(450,action.endsAt-p.at):450;
      if(!p.impacted||durationMs<=0||at<p.at||at>=p.at+durationMs)return [];
      return (p.shapes?.length?p.shapes:[null]).map(shape=>({shape,t:(at-p.at)/durationMs,durationMs}));
    });
  }
  const basicSkills={'benn-beckman':'rifle','bon-clay':'kicks',enel:'electric-discharge',franky:'mechanical-strike',brook:'sword-cut','eustass-kid':'metal-arm',marco:'blue-flame-strike'};
  const skillBinding=(id,action)=>{const skill=action?.skillId||(action?.kind==='basic'?basicSkills[id]:null);return skill?'chronicles:'+id+':'+skill:null;};
  function emissionPose(m,a,emission){
    const shape=emission.shape,point=shape?.center||shape?.origin||{x:a.x??m.x,y:a.y??m.y};
    // Area artwork uses its ground pivot. Projectiles keep the existing chest
    // elevation and follow only the line and clock confirmed by the server.
    if(['circle','ring'].includes(shape?.shape)&&Number.isFinite(shape.radius)&&shape.radius>0)return {x:point.x,y:point.y,width:shape.radius*2,height:shape.radius*2,angle:0,flipX:false};
    if(['line','cone'].includes(shape?.shape)&&Number.isFinite(shape.range)&&shape.range>0&&Number.isFinite(shape.angle)){
      const distance=shape.range*(shape.shape==='line'?emission.t:.5),size=shape.shape==='line'?140:shape.range;
      return {x:point.x+Math.cos(shape.angle)*distance,y:point.y+Math.sin(shape.angle)*distance-36,width:size,height:size,angle:shape.angle,flipX:false};
    }
    return {x:point.x,y:point.y-36,width:140,height:140};
  }
  function vfx(ctx,m,layer='front',reduced=false){
    if(layer!=='front')return;
    const id=m.guardianId||m.type,a=m.chroniclesAction,clock=now();
    const cast=m.action;
    if(root.MareCombatVfx?.enemyFlight&&cast?.origin&&cast.skill?.center!=='self'&&!cast.skill?.dash){
      for(const pulse of cast.pulses||[]){
        const travel=Math.min(420,pulse.at-cast.startedAt),u=1+(clock-pulse.at)/travel;
        if(!(u>=0&&u<=1))continue;
        for(const shape of pulse.shapes){
          if(!['line','circle','cone'].includes(shape.shape)||shape.range<130)continue;
          const from={x:cast.origin.x,y:cast.origin.y-56};
          const to=shape.center?{x:shape.center.x,y:shape.center.y-15}:
            {x:from.x+Math.cos(shape.angle)*shape.range,y:from.y+Math.sin(shape.angle)*shape.range};
          root.MareCombatVfx.enemyFlight(ctx,cast.skillId,from,to,u*.76,reduced);
        }
      }
    }
    const phaseActive=id==='enel'&&m.chronicles?.phaseUntil>clock;
    if(m.chronicles?.phaseUntil>clock)effect(ctx,id,m.x,m.y-36,m.emberFacing||m.direction,.1+(clock%1200)/1500,reduced,null,id==='enel'?'chronicles:enel:amaru':null,{x:m.x,y:m.y,width:180,height:220,angle:0,flipX:false,elapsedMs:Math.max(0,10000-(m.chronicles.phaseUntil-clock)),durationMs:10000,mode:'loop'});
    if(!a||a.phase!=='impact')return;
    // The new Amaru sheet already includes its formation. Do not paint a second
    // copy over that persistent aura for the pulse that enabled the same phase.
    if(phaseActive&&a.skillId==='amaru'&&root.MareSkillRemake?.has('chronicles:enel:amaru'))return;
    for(const emission of emissions(m,clock)){
      const shape=emission.shape,point=shape?.center||shape?.origin||{x:a.x??m.x,y:a.y??m.y};
      effect(ctx,id,point.x,point.y-36,a.direction||m.emberFacing||m.direction,emission.t,reduced,shape?.angle,skillBinding(id,a),{...emissionPose(m,a,emission),elapsedMs:emission.t*emission.durationMs,durationMs:emission.durationMs});
    }
  }
  function collectLights(m,at=now(),namespace='chronicles'){
    const id=m?.guardianId||m?.type,a=m?.chroniclesAction,binding=skillBinding(id,a);let count=0;
    if(id==='enel'&&m.chronicles?.phaseUntil>at&&root.MareSkillRemake?.submitEffectLight('chronicles:enel:amaru',{id:namespace+':'+(m.id||id)+':phase',x:m.x,y:m.y,elapsedMs:Math.max(0,10000-(m.chronicles.phaseUntil-at)),durationMs:10000,mode:'loop'}))count++;
    if(!binding)return count;
    if(id==='enel'&&m.chronicles?.phaseUntil>at&&a.skillId==='amaru'&&root.MareSkillRemake?.has(binding))return count;
    for(const [i,emission]of emissions(m,at).entries()){
      const s=emission.shape,p=emissionPose(m,a,emission),grounded=['circle','ring'].includes(s?.shape);
      if(root.MareSkillRemake?.submitEffectLight(binding,{id:namespace+':'+(m.id||id)+':'+(a.id||a.startedAt)+':'+i,x:p.x,y:p.y+(grounded?0:36),elapsedMs:emission.t*emission.durationMs,durationMs:emission.durationMs,mode:'once'}))count++;
    }
    return count;
  }
  function warningShapes(warning){
    if(!warning)return [];
    const candidates=warning.shapes?.length?warning.shapes:warning.lines?.length?warning.lines.map(line=>({...line,shape:'line'})):[warning];
    return candidates.filter(s=>['circle','ring','line','cone'].includes(s.shape));
  }
  function warningPath(ctx,s){
    const origin=s.origin||{x:s.x,y:s.y},center=s.center||origin,angle=Number(s.angle)||0;
    ctx.beginPath();
    if(s.shape==='circle'||s.shape==='ring'){
      ctx.arc(center.x,center.y,Math.max(0,s.radius),0,Math.PI*2);
      if(s.shape==='ring'&&s.innerRadius>0){ctx.moveTo(center.x+s.innerRadius,center.y);ctx.arc(center.x,center.y,s.innerRadius,0,Math.PI*2,true);}
    }else if(s.shape==='cone'){
      const half=s.spread/2;
      ctx.moveTo(origin.x,origin.y);ctx.arc(origin.x,origin.y,s.range,angle-half,angle+half);ctx.closePath();
    }else{
      const x=origin.x,y=origin.y,length=s.range,half=s.width/2,dx=Math.cos(angle),dy=Math.sin(angle);
      ctx.moveTo(x-dy*half,y+dx*half);ctx.lineTo(x+dx*length-dy*half,y+dy*length+dx*half);
      ctx.lineTo(x+dx*length+dy*half,y+dy*length-dx*half);ctx.lineTo(x+dy*half,y-dx*half);ctx.closePath();
    }
  }
  function ground(ctx,m){
    const warning=m.telegraph;if(!warning)return;
    const action=m.chroniclesAction,clock=now();
    const pulses=m.action?.pulses?.filter(p=>!p.impacted),start=warning.startedAt??action?.startedAt;
    const groups=pulses?.length?pulses.map(p=>({shapes:p.shapes,at:p.at})):[{shapes:warningShapes(warning),at:warning.impactAt??action?.endsAt}];
    ctx.save();ctx.lineWidth=2;ctx.strokeStyle='#edbd69';
    for(const group of groups){
      const progress=group.at>start?Math.min(1,Math.max(0,(clock-start)/(group.at-start))):Math.min(1,Math.max(0,1-(warning.remaining??1)/(warning.total||1)));
      ctx.fillStyle='rgba(190,56,49,'+(.12+progress*.17)+')';
      for(const shape of group.shapes){
        warningPath(ctx,shape);ctx.fill('evenodd');ctx.stroke();
        ctx.save();ctx.lineWidth=3;ctx.strokeStyle='#ff8468';ctx.setLineDash([6,7]);ctx.lineDashOffset=-progress*26;ctx.stroke();ctx.restore();
      }
    }
    ctx.restore();
  }
  function pressureLabel(state,at=now()){
    if(state?.phase==='active')return 'Pressão do Guardião';
    if(state?.phase!=='warning')return '';
    const seconds=Math.ceil((state.startsAt-at)/1000);
    return seconds>0?'Pressão em '+seconds+'s':'Pressão iminente';
  }
  function pressure(ctx,m,{y=m.y-height(m)-36}={}){
    const text=pressureLabel(m.chroniclesPressure);if(!text)return false;
    ctx.save();ctx.font='bold 11px Trebuchet MS';ctx.textAlign='center';ctx.textBaseline='middle';
    const width=ctx.measureText(text).width+12;
    ctx.fillStyle='#111b23e8';ctx.fillRect(Math.round(m.x-width/2),Math.round(y-8),Math.ceil(width),16);
    ctx.fillStyle=m.chroniclesPressure.phase==='active'?'#f5b58c':'#e2ca83';ctx.fillText(text,Math.round(m.x),Math.round(y));ctx.restore();return true;
  }
  const height=m=>loader.get(m.guardianId||m.type)?.meta.height||112;
  const API={...loader,createLoader,frame,draw,portrait,sync,now,vfx,effect,emissions,collectLights,ground,warningShapes,warningPath,pressureLabel,pressure,height};
  root.MareChroniclesArt=API;if(typeof module==='object')module.exports=API;
})(globalThis);
