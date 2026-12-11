/* Continuous action curves for the approved Kaizoku silhouette.
 * These controls describe motion in a sagittal world plane. They do not replace
 * or resize the character's authored resting proportions. Raster export samples
 * the same curves; frame counts are export counts, not runtime FPS caps.
 */
(function(root){
 'use strict';
 const PI=Math.PI,TAU=PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
 const smooth=t=>t*t*(3-2*t),smoother=t=>t*t*t*(t*(t*6-15)+10);
 const aliases={idle:'idle_sword_sabre',walk:'walk_sword_sabre',run:'run_sword_sabre',attack:'attack_sword_sabre',hurt:'hurt_sword_sabre',tide:'special_sword_tide',horizon:'special_sword_horizon',cast:'cast_palm_shared'};
 const actions=[
  {id:'idle_sword_sabre',label:'Repouso',durationMs:1800,frameCount:24,loop:true,contactFrame:null},
  {id:'walk_sword_sabre',label:'Caminhada',durationMs:900,frameCount:24,loop:true,contactFrame:null},
  {id:'run_sword_sabre',label:'Corrida leve',durationMs:660,frameCount:24,loop:true,contactFrame:null},
  {id:'attack_sword_sabre',label:'Ataque de espada',durationMs:640,frameCount:24,loop:false,contactFrame:8},
  {id:'hurt_sword_sabre',label:'Receber dano',durationMs:480,frameCount:20,loop:false,contactFrame:null},
  {id:'special_sword_tide',label:'Maré cortante',durationMs:840,frameCount:28,loop:false,contactFrame:11},
  {id:'special_sword_horizon',label:'Corte do horizonte',durationMs:900,frameCount:30,loop:false,contactFrame:13},
  {id:'cast_palm_shared',label:'Canalização',durationMs:1000,frameCount:30,loop:false,contactFrame:15}
 ];
 const byId=Object.fromEntries(actions.map(a=>[a.id,a]));
 const resolve=id=>aliases[id]||id||actions[0].id;
 const meta=id=>byId[resolve(id)]||null;
 // Sparse monotonic Hermite curves: no overshoot across a planted contact or turn.
 function keysSample(keys,t){
  let i=0;while(i<keys.length-2&&t>keys[i+1][0])i++;
  const a=keys[i],b=keys[i+1],span=b[0]-a[0],u=clamp((t-a[0])/span,0,1),out={};
  const tangent=(l,r)=>l*r<=0?0:2*l*r/(l+r);
  const all=new Set(keys.flatMap(k=>Object.keys(k[1])));
  for(const key of all){
   const va=a[1][key]??0,vb=b[1][key]??0,slope=(vb-va)/span;
   const prev=keys[Math.max(0,i-1)],next=keys[Math.min(keys.length-1,i+2)];
   const before=i===0?0:(va-(prev[1][key]??0))/(a[0]-prev[0]);
   const after=i+2>=keys.length?0:((next[1][key]??0)-vb)/(next[0]-b[0]);
   const ma=tangent(before,slope),mb=tangent(slope,after),u2=u*u,u3=u2*u;
   out[key]=(2*u3-3*u2+1)*va+(u3-2*u2+u)*span*ma+(-2*u3+3*u2)*vb+(u3-u2)*span*mb;
  }
  return out;
 }
 // f/u are normalized by the character's bind-pose leg length, angles are degrees.
 // The body stays close to vertical; shoulders turn around it instead of collapsing.
 const attack=[
  [0,{}],
  [.15,{rS:24,rE:92,rA:18,lS:15,lE:42,lA:4,yaw:-6,lean:1,f:-.008,u:-.006,wS:124,wE:150,wN:-124}],
  [.23,{rS:34,rE:106,rA:23,lS:24,lE:52,lA:3,yaw:-9,lean:1.8,f:-.008,u:-.009,wS:145,wE:173,wN:-145}],
  [.34,{rS:64,rE:18,rA:13,lS:24,lE:48,lA:3,yaw:10,lean:3.2,f:.025,u:-.012,step:.045,wS:260,wE:320,wN:-260}],
  [.39,{rS:62,rE:12,rA:12,lS:23,lE:44,lA:3,yaw:11,lean:3,f:.027,u:-.012,step:.045,wS:278,wE:326,wN:-278}],
  [.55,{rS:36,rE:12,rA:8,lS:13,lE:28,lA:2,yaw:6,lean:2,f:.014,u:-.007,step:.024,wS:335,wE:349,wN:-335}],
  [.82,{rS:4,rE:6,rA:1,lS:2,lE:5,yaw:.6,lean:.2,f:.002,u:-.001,step:.003,wS:360,wE:360,wN:-360}],
  [1,{wS:360,wE:360,wN:-360}]
 ];
 const tide=[
  [0,{}],
  [.18,{rS:25,rE:88,rA:22,lS:26,lE:45,lA:5,yaw:-8,lean:1.2,f:-.008,u:-.01,wS:128,wE:150,wN:-128}],
  [.3,{rS:38,rE:104,rA:27,lS:32,lE:55,lA:5,yaw:-12,lean:2,f:-.012,u:-.015,wS:150,wE:176,wN:-150}],
  [.4,{rS:70,rE:12,rA:18,lS:30,lE:48,lA:3,yaw:13,lean:4,f:.034,u:-.018,step:.065,wS:268,wE:322,wN:-268}],
  [.48,{rS:60,rE:14,rA:17,lS:24,lE:42,lA:3,yaw:12,lean:3.5,f:.032,u:-.015,step:.06,wS:290,wE:333,wN:-290}],
  [.66,{rS:25,rE:14,rA:7,lS:10,lE:22,lA:2,yaw:4,lean:1.3,f:.012,u:-.006,step:.02,wS:343,wE:353,wN:-343}],
  [.88,{rS:2,rE:2,lS:1,lE:2,wS:360,wE:360,wN:-360}],
  [1,{wS:360,wE:360,wN:-360}]
 ];
 const horizon=[
  [0,{}],
  [.18,{rS:18,rE:60,rA:30,lS:20,lE:42,yaw:-8,lean:1,f:-.008,u:-.01,wS:75,wE:110,wN:-75}],
  [.32,{rS:32,rE:86,rA:38,lS:28,lE:48,lA:3,yaw:-13,lean:1.5,f:-.015,u:-.016,wS:120,wE:145,wN:-120}],
  [.45,{rS:76,rE:6,rA:-5,lS:24,lE:42,lA:4,yaw:15,lean:3.5,f:.04,u:-.017,step:.075,wS:262,wE:306,wN:-262}],
  [.51,{rS:73,rE:9,rA:-7,lS:22,lE:39,lA:3,yaw:14,lean:3.3,f:.036,u:-.015,step:.07,wS:284,wE:322,wN:-284}],
  [.72,{rS:23,rE:16,rA:3,lS:8,lE:18,yaw:4,lean:1,f:.01,u:-.005,step:.02,wS:344,wE:354,wN:-344}],
  [.92,{rS:1,rE:2,lS:1,lE:2,wS:360,wE:360,wN:-360}],
  [1,{wS:360,wE:360,wN:-360}]
 ];
 const hurt=[
  [0,{}],[.13,{rS:5,rE:22,rA:4,lS:8,lE:24,lA:5,lean:-3,f:-.025,u:-.012}],
  [.25,{rS:10,rE:28,rA:6,lS:12,lE:32,lA:6,lean:-4,f:-.032,u:-.019}],
  [.48,{rS:4,rE:13,lS:5,lE:14,lean:-1.2,f:-.012,u:-.008}],
  [.7,{rS:1,rE:3,lS:1,lE:4,lean:.6,f:.003,u:-.002}],
  [1,{}]
 ];
 const cast=[
  [0,{}],[.18,{lS:23,lE:48,lA:10,yaw:3,lean:.7,u:-.003,wL:-15}],
  [.32,{lS:54,lE:28,lA:14,yaw:5,lean:1.2,u:-.005,wL:-25}],
  [.5,{lS:72,lE:10,lA:14,yaw:6,lean:2,f:.014,u:-.006,wL:-35}],
  [.62,{lS:69,lE:13,lA:12,yaw:5,lean:1.6,f:.011,u:-.005,wL:-32}],
  [.82,{lS:24,lE:17,lA:5,yaw:2,lean:.6,f:.004,u:-.002,wL:-12}],
  [1,{}]
 ];
 const curves={attack_sword_sabre:attack,hurt_sword_sabre:hurt,special_sword_tide:tide,special_sword_horizon:horizon,cast_palm_shared:cast};
 const bobKeys=[[0,{v:-.018}],[.125,{v:-.03}],[.25,{v:-.008}],[.375,{v:-.004}],[.5,{v:-.018}]];
 function footCycle(q,isRun){
  const stanceFraction=isRun?.48:.6,travel=isRun?.21:.16,stance=q<stanceFraction;
  let forward,lift,pitch;
  if(stance){
   const t=q/stanceFraction;forward=mix(travel,-travel,t);lift=0;
   // The heel touches first, the sole settles, then the rear toe releases.
   pitch=t<.12?mix(-7,0,smooth(t/.12)):t>.83?mix(0,9,smooth((t-.83)/.17)):0;
  }else{
   const t=(q-stanceFraction)/(1-stanceFraction);
   // Match the rearward ground velocity at both ends of swing. A quintic with
   // zero end velocity makes the foot brake abruptly at lift-off and touchdown.
   const m=-2*travel*(1-stanceFraction)/stanceFraction,t2=t*t,t3=t2*t;
   forward=(2*t3-3*t2+1)*(-travel)+(t3-2*t2+t)*m+(-2*t3+3*t2)*travel+(t3-t2)*m;
   lift=Math.pow(Math.sin(PI*t),2)*(isRun?.115:.065);
   pitch=9*(1-smooth(t))-5*Math.sin(PI*t);
  }
  return{forward,lift,lateral:0,pitch,stance,phase:q,stanceFraction};
 }
 function sample(id,timeMs,view='south'){
  if(view==='west')view='east';
  const a=meta(id);if(!a)throw new Error('Animação indisponível: '+id);
  const input=Number.isFinite(Number(timeMs))?Number(timeMs):0;
  const time=a.loop?((input%a.durationMs)+a.durationMs)%a.durationMs:clamp(input,0,a.durationMs);
  const p=time/a.durationMs,isWalk=a.id==='walk_sword_sabre',isRun=a.id==='run_sword_sabre',isGait=isWalk||isRun;
  const controls={root:{forward:0,lateral:0,up:0},body:{yaw:0,lean:0,roll:0},arms:{R:{swing:0,elbow:0,abduct:0},L:{swing:0,elbow:0,abduct:0}},legs:{R:{forward:0,lift:0,lateral:0,pitch:0,stance:true},L:{forward:0,lift:0,lateral:0,pitch:0,stance:true}},handAngles:{R:null,L:null},secondary:{hair:0,coatR:0,coatL:0}};
  let values={},phaseLabel='repouso',groundMotion=0;
  if(a.id==='idle_sword_sabre'){
   const breath=Math.sin(p*TAU);controls.root.up=breath*.0015;controls.body.lean=breath*.12;
   controls.arms.R.swing=breath*.35;controls.arms.L.swing=-breath*.3;
  }else if(isGait){
   controls.legs.R=footCycle(p,isRun);controls.legs.L=footCycle((p+.5)%1,isRun);
   controls.root.up=keysSample(bobKeys,p%.5).v*(isRun?1.2:1);
   controls.root.lateral=Math.sin(p*TAU)*.0025;
   controls.body.lean=isRun?4:1.8;
   controls.body.yaw=Math.sin(p*TAU)*(isRun?3:1.5);
   controls.body.roll=Math.sin(p*TAU)*.25;
   const swing=Math.cos(p*TAU),amp=isRun?22:14;
   controls.arms.R={swing:-swing*amp*.78,elbow:isRun?20:5,abduct:0};
   controls.arms.L={swing:swing*amp,elbow:isRun?24:6,abduct:0};
   controls.secondary={hair:Math.sin((p-.07)*TAU)*(isRun?1.5:.75),coatR:Math.sin((p-.09)*TAU)*2,coatL:-Math.sin((p-.09)*TAU)*2};
   phaseLabel=['contato','descida','passagem','subida'][Math.floor((p%.5)*8)%4];
   groundMotion=p*(isRun?.84:.64);
  }else{
   values=keysSample(curves[a.id],p);
   controls.root={forward:values.f||0,lateral:values.x||0,up:values.u||0};
   controls.body={yaw:values.yaw||0,lean:values.lean||0,roll:0};
   controls.arms.R={swing:values.rS||0,elbow:values.rE||0,abduct:values.rA||0};
   controls.arms.L={swing:values.lS||0,elbow:values.lE||0,abduct:values.lA||0};
   controls.legs.R.forward=values.step||0;
   if('wS'in values)controls.handAngles.R=view==='east'?values.wE:view==='north'?values.wN:values.wS;
   if('wL'in values)controls.handAngles.L=(values.wL||0)*(view==='north'?-1:1);
   phaseLabel=p<.23?'antecipação':p<.4?'corte':p<.82?'recuperação':'retorno';
   if(a.id==='hurt_sword_sabre')phaseLabel=p<.25?'impacto':'recuperação';
   if(a.id==='cast_palm_shared')phaseLabel=p<.32?'preparação':p<.65?'emissão':'retorno';
   controls.secondary.hair=Math.sin(p*PI)*.6;
  }
  const contactP=a.contactFrame==null?null:a.contactFrame/a.frameCount;
  const handPoses={R:'grip',L:a.id==='cast_palm_shared'&&p>=.12&&p<.85?'open':'grip'};
  return{id:a.id,phase:p,timeMs:time,phaseLabel,controls,root:{x:0,y:0},rotations:{},feet:{R:{x:0,y:0,angle:controls.legs.R.pitch},L:{x:0,y:0,angle:controls.legs.L.pitch}},groundMotion,handPose:handPoses.L,handPoses,contact:contactP!=null&&Math.abs(p-contactP)<.035,effect:a.id==='special_sword_tide'&&p>.36&&p<.66?'tide':a.id==='special_sword_horizon'&&p>.41&&p<.68?'horizon':a.id==='cast_palm_shared'&&p>.32&&p<.7?'cast':null,method:'projected-sagittal-rig',isGait};
 }
 function blend(a,b,weight){
  const t=smooth(clamp(weight,0,1));
  function combine(x,y,key){
   if(typeof x==='number'&&typeof y==='number')return mix(x,y,t);
   if(x===null&&typeof y==='number')return mix(0,y,t);
   if(y===null&&typeof x==='number')return mix(x,Math.round(x/360)*360,t);
   if(y&&typeof y==='object'&&!Array.isArray(y)){const out={};for(const k of new Set([...Object.keys(x||{}),...Object.keys(y)]))out[k]=combine(x?.[k],y[k],k);return out;}
   return t<.5?x:y;
  }
  const controls=combine(a.controls,b.controls);
  // Absolute hand angles may differ by whole turns at the end of a slash.
  for(const side of ['R','L']){const x=a.controls.handAngles[side],y=b.controls.handAngles[side];if(typeof x==='number'&&typeof y==='number'){let d=(y-x)%360;if(d>180)d-=360;if(d< -180)d+=360;controls.handAngles[side]=x+d*t;}}
  const out={...b,controls,transitionWeight:t,groundMotion:mix(a.groundMotion||0,b.groundMotion||0,t)};
  if(t<.5){out.handPose=a.handPose;out.handPoses={...a.handPoses};out.contact=false;out.effect=a.effect;}
  return out;
 }
 const api={actions,aliases,resolve,meta,sample,blend,keysSample};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.KaizokuTimelines=api;root.KaizokuTimelinesV3=api;
})(typeof globalThis!=='undefined'?globalThis:this);

/* V4: pose-to-pose full-body choreography layered on the established public API.
 * V3 hurt remains an explicit approved clip; its other action curves are retired.
 */
(function(root){
 'use strict';
 const Old=root.KaizokuTimelines,TAU=Math.PI*2,PI=Math.PI;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
 const IDs=Old.actions.map(a=>a.id),kinds=['idle','walk','run','attack','hurt','special','special2','cast'];
 const classes={
 sword:{label:'Espadachim',family:'sword',times:[1800,840,620,660,480,840,920,900],labels:['Repouso','Caminhada','Corrida','Corte com avanço','Receber dano','Investida cortante','Corte de corpo inteiro','Impulso de combate'],stride:.225,lift:.095,swing:22,weight:1},
 brawler:{label:'Lutador',family:'gauntlet',times:[1700,820,600,600,480,800,900,860],labels:['Guarda','Caminhada','Corrida','Direto com transferência de peso','Receber dano','Quebra-mar','Sequência de impacto','Concentrar força'],stride:.21,lift:.10,swing:15,weight:1.05},
 gunner:{label:'Atirador',family:'musket',times:[1900,900,680,760,480,1020,1040,1160],labels:['Guarda de tiro','Caminhada','Corrida','Passo e disparo','Receber dano','Salva avançada','Disparo concentrado','Recarga tática'],stride:.20,lift:.085,swing:12,weight:1},
 rogue:{label:'Assassino',family:'dagger',times:[1600,760,560,540,480,760,860,820],labels:['Guarda ágil','Caminhada','Corrida','Corte veloz','Receber dano','Passo das lâminas','Cruzamento de lâminas','Preparar investida'],stride:.24,lift:.105,swing:16,weight:.9},
 cyborg:{label:'Ciborgue',family:'mechanical_fist',times:[2000,940,720,800,480,960,1100,1120],labels:['Sistema ativo','Caminhada pesada','Corrida','Impacto mecânico','Receber dano','Investida hidráulica','Descarga total','Carregar núcleo'],stride:.20,lift:.085,swing:13,weight:1.2},
 strategist:{label:'Mago',family:'orb',times:[2000,880,660,820,480,1060,1180,1200],labels:['Concentração','Caminhada','Corrida','Projeção de energia','Receber dano','Explosão das monções','Tempestade concentrada','Canalizar energia'],stride:.21,lift:.09,swing:16,weight:.95},
 healer:{label:'Curandeiro',family:'staff',times:[2100,900,680,840,480,1080,1220,1280],labels:['Vigília','Caminhada','Corrida','Golpe do foco','Receber dano','Pulso restaurador','Milagre dos mares','Canalizar restauração'],stride:.205,lift:.09,swing:15,weight:1}
 };
 function context(v){const c=typeof v==='string'?{classId:v}:v||{},id=classes[c.classId]?c.classId:'sword';return{...c,classId:id,weaponFamily:c.weaponFamily||classes[id].family};}
 function actionsForClass(classId,weaponFamily){const c=context(typeof classId==='object'?classId:{classId,weaponFamily}),pr=classes[c.classId];return IDs.map((id,i)=>{
  const cp=i===3?[.32]:i===5?(c.classId==='gunner'?[.30,.43,.56]:c.classId==='rogue'?[.29,.48]:[.36]):i===6?(c.classId==='brawler'?[.29,.48,.65]:c.classId==='rogue'?[.29,.48]:[.40]):i===7?[c.classId==='gunner'?.68:.54]:[];
  return{id,kind:kinds[i],label:c.classId==='cyborg'&&c.weaponFamily==='arm_cannon'&&i===3?'Avanço e rajada de pulso':pr.labels[i],classId:c.classId,weaponFamily:c.weaponFamily,durationMs:pr.times[i],frameCount:i===4?20:32,loop:i<3,contactFrame:cp.length?cp[0]*(i===4?20:32):null,contactPhases:cp,method:'full-body-combat-v4'};
 });}
 const meta=(id,c)=>actionsForClass(context(c)).find(a=>a.id===Old.resolve(id))||null;
 const sword=[
 [0,{}],[.12,{rS:-12,rE:56,rA:16,lS:16,lE:44,lA:5,yaw:-11,lean:-2,roll:1.2,f:-.022,u:-.045,wS:92,wE:110,wN:-92}],
 [.23,{rS:-10,rE:91,rA:24,lS:22,lE:52,lA:5,yaw:-19,lean:-2.5,roll:2,f:-.025,u:-.074,wS:143,wE:162,wN:-143}],
 [.32,{rS:73,rE:12,rA:-9,lS:3,lE:35,lA:6,yaw:20,lean:10,roll:-3.1,f:.245,u:-.085,wS:267,wE:304,wN:-267}],
 [.41,{rS:63,rE:11,rA:-15,lS:-9,lE:30,lA:8,yaw:24,lean:11,roll:-3.5,f:.26,u:-.072,wS:304,wE:335,wN:-304}],
 [.57,{rS:37,rE:22,rA:-5,lS:2,lE:24,lA:5,yaw:12,lean:5,roll:-1.8,f:.205,u:-.045,wS:340,wE:353,wN:-340}],
 [.76,{rS:10,rE:12,rA:3,lS:3,lE:10,yaw:3,lean:1.2,roll:-.4,f:.078,u:-.025,wS:358,wE:360,wN:-358}],[1,{wS:360,wE:360,wN:-360}]];
 const swordPower=[
 [0,{}],[.13,{rS:-17,rE:58,rA:21,lS:23,lE:51,lA:8,yaw:-14,lean:-3,roll:1.8,f:-.035,u:-.065,wS:105,wE:112,wN:-105}],
 [.27,{rS:-8,rE:96,rA:28,lS:34,lE:65,lA:7,yaw:-23,lean:-4,roll:2.7,f:-.045,u:-.12,wS:151,wE:177,wN:-151}],
 [.36,{rS:76,rE:9,rA:-10,lS:-8,lE:39,lA:8,yaw:26,lean:12,roll:-4.5,f:.31,u:-.104,wS:273,wE:308,wN:-273}],
 [.44,{rS:65,rE:8,rA:-19,lS:-20,lE:30,lA:10,yaw:29,lean:12,roll:-4.8,f:.32,u:-.085,wS:314,wE:341,wN:-314}],
 [.62,{rS:31,rE:28,rA:-2,lS:4,lE:31,lA:5,yaw:13,lean:5,roll:-2,f:.25,u:-.06,wS:347,wE:356,wN:-347}],
 [.83,{rS:5,rE:9,lS:2,lE:10,yaw:2,lean:1,f:.055,u:-.02,wS:360,wE:360,wN:-360}],[1,{wS:360,wE:360,wN:-360}]];
 const sweep=[
 [0,{}],[.15,{rS:-8,rE:45,rA:30,lS:22,lE:42,lA:6,yaw:-18,lean:-2,roll:3,f:-.03,u:-.058,wS:62,wE:106,wN:-62}],
 [.29,{rS:5,rE:72,rA:39,lS:29,lE:56,lA:6,yaw:-27,lean:-3,roll:4,f:-.042,u:-.118,wS:124,wE:155,wN:-124}],
 [.40,{rS:74,rE:8,rA:-20,lS:-22,lE:32,lA:15,yaw:31,lean:10,roll:-4.8,f:.29,u:-.105,wS:261,wE:299,wN:-261}],
 [.49,{rS:63,rE:12,rA:-30,lS:-27,lE:28,lA:17,yaw:32,lean:9,roll:-4.2,f:.3,u:-.09,wS:306,wE:337,wN:-306}],
 [.67,{rS:30,rE:23,rA:-7,lS:2,lE:26,lA:7,yaw:13,lean:4,f:.21,u:-.054,wS:349,wE:357,wN:-349}],
 [.88,{rS:3,rE:4,lS:1,lE:3,yaw:1,f:.035,u:-.012,wS:360,wE:360,wN:-360}],[1,{wS:360,wE:360,wN:-360}]];
 const punch=[[0,{}],[.12,{rS:-14,rE:16,rA:9,lS:9,lE:6,lA:2,yaw:-12,lean:-2,roll:1.8,f:-.025,u:-.04}],[.23,{rS:-23,rE:19,rA:15,lS:15,lE:9,lA:3,yaw:-22,lean:-3,roll:2.5,f:-.035,u:-.09}],[.32,{rS:67,rE:-54,rA:-11,lS:-8,lE:3,lA:6,yaw:25,lean:11,roll:-4,f:.26,u:-.08}],[.39,{rS:64,rE:-48,rA:-12,lS:-9,lE:5,lA:5,yaw:24,lean:9,roll:-3.5,f:.275,u:-.065}],[.55,{rS:26,rE:-12,rA:-3,lS:3,lE:6,yaw:9,lean:4,f:.19,u:-.05}],[.78,{rS:3,rE:3,yaw:2,lean:1,f:.05,u:-.02}],[1,{}]];
 const combo=[[0,{}],[.13,{rS:-20,rE:20,rA:12,lS:8,lE:7,yaw:-18,lean:-3,f:-.03,u:-.09}],[.29,{rS:62,rE:-51,rA:-10,lS:-10,lE:8,yaw:22,lean:9,roll:-3,f:.22,u:-.075}],[.39,{rS:-6,rE:12,rA:10,lS:-18,lE:20,lA:12,yaw:15,lean:4,roll:2,f:.23,u:-.10}],[.48,{rS:3,rE:8,rA:5,lS:66,lE:-52,lA:-9,yaw:-24,lean:10,roll:3.5,f:.29,u:-.07}],[.57,{rS:-14,rE:24,rA:16,lS:6,lE:6,yaw:-12,lean:-1,f:.27,u:-.12}],[.65,{rS:58,rE:-30,rA:18,lS:-2,lE:10,yaw:27,lean:11,roll:-4,f:.33,u:-.06}],[.77,{rS:18,rE:-7,lS:4,lE:8,yaw:10,lean:3,f:.22,u:-.06}],[1,{}]];
 const dagger=[[0,{}],[.12,{rS:-10,rE:20,rA:10,lS:12,lE:13,lA:6,yaw:-15,lean:-2,roll:2,f:-.025,u:-.07,wS:55,wE:35,wN:-55}],[.23,{rS:-17,rE:30,rA:16,lS:23,lE:14,lA:7,yaw:-22,lean:1,roll:2.4,f:-.02,u:-.105,wS:84,wE:70,wN:-84}],[.32,{rS:65,rE:-30,rA:-18,lS:-18,lE:10,lA:8,yaw:26,lean:13,roll:-4,f:.29,u:-.11,wS:244,wE:287,wN:-244}],[.41,{rS:58,rE:-20,rA:-24,lS:-22,lE:9,lA:12,yaw:27,lean:10,roll:-3.8,f:.30,u:-.09,wS:300,wE:330,wN:-300}],[.62,{rS:17,rE:4,rA:-2,lS:4,lE:3,yaw:7,lean:4,f:.17,u:-.06,wS:350,wE:358,wN:-350}],[1,{wS:360,wE:360,wN:-360}]];
 const cross=[[0,{}],[.15,{rS:-17,rE:28,rA:17,lS:14,lE:18,lA:12,yaw:-19,lean:-2,roll:2.5,f:-.035,u:-.105,wS:83,wE:86,wN:-83,wL:45}],[.29,{rS:66,rE:-25,rA:-18,lS:-12,lE:25,lA:14,yaw:24,lean:12,roll:-4,f:.30,u:-.10,wS:263,wE:297,wN:-263,wL:86}],[.39,{rS:16,rE:10,rA:-8,lS:-20,lE:32,lA:20,yaw:13,lean:3,roll:3,x:.028,f:.315,u:-.125,wS:300,wE:325,wN:-300,wL:110}],[.48,{rS:-6,rE:10,rA:8,lS:66,lE:-25,lA:-19,yaw:-27,lean:12,roll:4.5,x:.04,f:.34,u:-.09,wS:327,wE:340,wN:-327,wL:260}],[.60,{rS:5,rE:12,lS:39,lE:-8,lA:-12,yaw:-16,lean:7,roll:2,x:.02,f:.30,u:-.07,wS:344,wE:351,wN:-344,wL:319}],[.8,{rS:2,rE:4,lS:6,lE:3,yaw:-2,lean:1,f:.07,u:-.025,wS:360,wE:360,wN:-360,wL:360}],[1,{wS:360,wE:360,wN:-360,wL:360}]];
 const shoot=[[0,{}],[.14,{aim:.65,yaw:-5,lean:2,f:-.015,u:-.045}],[.25,{aim:1,yaw:-7,lean:5,roll:-.8,f:.12,u:-.065}],[.32,{aim:1,yaw:-6,lean:7,roll:-1.2,f:.17,u:-.065}],[.36,{aim:1,kick:1,yaw:-9,lean:2,roll:.6,f:.145,u:-.083}],[.46,{aim:1,kick:.1,yaw:-6,lean:6,f:.16,u:-.055}],[.68,{aim:.7,yaw:-3,lean:3,f:.10,u:-.04}],[1,{}]];
 const salvo=[[0,{}],[.16,{aim:.8,yaw:-7,lean:3,f:-.02,u:-.06}],[.28,{aim:1,yaw:-8,lean:7,f:.20,u:-.08}],[.30,{aim:1,yaw:-8,lean:8,f:.22,u:-.08}],[.34,{aim:1,kick:1,yaw:-12,lean:2,f:.19,u:-.095}],[.40,{aim:1,yaw:-8,lean:7,f:.23,u:-.075}],[.43,{aim:1,yaw:-8,lean:8,f:.24,u:-.075}],[.47,{aim:1,kick:1,kickL:.8,yaw:-11,lean:2,f:.21,u:-.095}],[.53,{aim:1,yaw:-7,lean:7,f:.25,u:-.07}],[.56,{aim:1,yaw:-7,lean:8,f:.26,u:-.07}],[.60,{aim:1,kick:1,yaw:-12,lean:2,f:.23,u:-.095}],[.76,{aim:.7,yaw:-3,lean:3,f:.14,u:-.04}],[1,{}]];
 const powerShot=[[0,{}],[.15,{aim:.7,yaw:-8,lean:2,f:-.025,u:-.055}],[.29,{aim:1,yaw:-12,lean:7,roll:-1.5,f:.10,u:-.115}],[.40,{aim:1,yaw:-10,lean:10,roll:-2,f:.22,u:-.11}],[.45,{aim:1,kick:1.6,yaw:-16,lean:-1,roll:2,f:.16,u:-.14}],[.57,{aim:1,kick:.15,yaw:-7,lean:6,roll:-.8,f:.20,u:-.075}],[.77,{aim:.5,yaw:-3,lean:2,f:.095,u:-.04}],[1,{}]];
 const focus=[[0,{}],[.14,{rS:-7,rE:10,rA:4,lS:-5,lE:12,lA:8,yaw:-9,lean:-2,roll:1,f:-.02,u:-.06,charge:.5}],[.24,{rS:-10,rE:18,rA:7,lS:2,lE:22,lA:12,yaw:-15,lean:-3,roll:2,f:-.025,u:-.10,charge:1}],[.32,{rS:32,rE:-18,rA:-6,lS:52,lE:-25,lA:-7,yaw:19,lean:9,roll:-3,f:.22,u:-.075,emit:1}],[.43,{rS:29,rE:-12,rA:-3,lS:49,lE:-18,lA:-3,yaw:18,lean:8,roll:-2.8,f:.23,u:-.06,emit:.9}],[.67,{rS:9,rE:4,lS:17,lE:4,yaw:6,lean:3,f:.12,u:-.035}],[1,{}]];
 const burst=[[0,{}],[.14,{rS:-9,rE:12,rA:6,lS:-4,lE:12,lA:16,yaw:-10,lean:-3,roll:2,f:-.03,u:-.08,charge:.5}],[.28,{rS:0,rE:21,rA:12,lS:15,lE:27,lA:24,yaw:-16,lean:-4,roll:2.5,f:-.035,u:-.135,charge:1}],[.36,{rS:30,rE:-10,rA:5,lS:56,lE:-25,lA:-10,yaw:23,lean:10,roll:-4,f:.26,u:-.07,emit:1}],[.47,{rS:29,rE:-6,rA:7,lS:53,lE:-21,lA:-7,yaw:22,lean:9,roll:-3.8,f:.27,u:-.055,emit:.8}],[.68,{rS:11,rE:6,lS:21,lE:7,lA:7,yaw:8,lean:3,f:.14,u:-.04}],[1,{}]];
 const storm=[[0,{}],[.15,{rS:3,rE:14,rA:14,lS:10,lE:18,lA:24,yaw:-10,lean:-2,f:-.02,u:-.07,charge:.4}],[.29,{rS:17,rE:24,rA:19,lS:23,lE:28,lA:29,yaw:-18,lean:-3,roll:2.5,f:-.03,u:-.14,charge:1}],[.40,{rS:42,rE:-14,rA:9,lS:60,lE:-24,lA:-4,yaw:25,lean:10,roll:-3.8,f:.27,u:-.06,emit:1}],[.52,{rS:40,rE:-10,rA:8,lS:57,lE:-19,lA:3,yaw:23,lean:8,roll:-3,f:.29,u:-.05,emit:.85}],[.70,{rS:17,rE:8,rA:7,lS:28,lE:12,lA:12,yaw:8,lean:3,f:.16,u:-.06}],[.88,{rS:3,rE:3,lS:4,lE:5,yaw:2,f:.035,u:-.02}],[1,{}]];
 const channel=[[0,{}],[.15,{rS:4,rE:6,rA:7,lS:8,lE:14,lA:11,yaw:-4,lean:-1,u:-.045,charge:.3}],[.31,{rS:13,rE:14,rA:13,lS:23,lE:25,lA:23,yaw:-8,lean:-2,roll:1.5,f:-.025,u:-.11,charge:1}],[.48,{rS:29,rE:6,rA:13,lS:49,lE:-12,lA:16,yaw:10,lean:4,roll:-1.5,f:.09,u:-.025,charge:.7,emit:.6}],[.54,{rS:35,rE:-3,rA:9,lS:58,lE:-22,lA:8,yaw:17,lean:8,roll:-2.5,f:.20,u:-.055,emit:1}],[.65,{rS:31,rE:1,rA:8,lS:53,lE:-16,lA:10,yaw:14,lean:6,roll:-2,f:.21,u:-.04,emit:.8}],[.82,{rS:11,rE:6,lS:21,lE:9,lA:9,yaw:5,lean:2,f:.08,u:-.035}],[1,{}]];
 const reload=[[0,{}],[.16,{aim:-.5,load:.45,yaw:7,lean:3,f:-.01,u:-.04}],[.34,{aim:-.8,load:1,yaw:11,lean:4,roll:-2,f:.01,u:-.075}],[.49,{aim:-.6,load:.3,yaw:10,lean:3,f:.02,u:-.07}],[.61,{aim:-.5,load:1,yaw:8,lean:3,roll:-1,f:.015,u:-.065}],[.76,{aim:.5,load:.3,yaw:-3,lean:4,f:.05,u:-.035}],[1,{}]];
 function base(c){const f=c.weaponFamily,id=c.classId;if(id==='brawler'||f==='mechanical_fist')return{rS:8,rE:56,rA:4,lS:12,lE:60,lA:6};if(id==='rogue')return{rS:4,rE:32,rA:3,lS:6,lE:35,lA:4};if(f==='orb'||f==='relic')return{rS:18,rE:45,rA:2,lS:5,lE:26,lA:4};if(f==='staff')return{rS:5,rE:18,rA:1,lS:4,lE:15,lA:4};if(f==='arm_cannon')return{rS:10,rE:37,rA:1,lS:7,lE:45,lA:5};return{};}
 function apply(c,v,b){c.root={forward:v.f||0,lateral:v.x||0,up:v.u||0};c.body={yaw:v.yaw||0,lean:v.lean||0,roll:v.roll||0};for(const side of ['R','L']){const k=side.toLowerCase();c.arms[side]={swing:(b[k+'S']||0)+(v[k+'S']||0),elbow:(b[k+'E']||0)+(v[k+'E']||0),abduct:(b[k+'A']||0)+(v[k+'A']||0)};}}
 function foot(q,run,pr){const support=run?.49:.61,travel=pr.stride*(run?1.34:1),stance=q<support;let forward,lift,pitch;if(stance){const t=q/support;forward=mix(travel,-travel,t);lift=0;pitch=t<.14?mix(-9,0,smooth(t/.14)):t>.79?mix(0,13,smooth((t-.79)/.21)):0;}else{const t=(q-support)/(1-support),m=-2*travel*(1-support)/support,t2=t*t,t3=t2*t;forward=(2*t3-3*t2+1)*(-travel)+(t3-2*t2+t)*m+(-2*t3+3*t2)*travel+(t3-t2)*m;lift=Math.sin(PI*t)**2*pr.lift*(run?1.38:1);pitch=13*(1-smooth(t))-11*Math.sin(PI*t);}return{forward,lift,lateral:0,pitch,stance,phase:q,stanceFraction:support};}
 function step(p,d,start,plant,release,end,lift){let forward=0,height=0,pitch=0,stance=true,stage='plantado';if(p>start&&p<plant){const t=(p-start)/(plant-start);forward=d*smooth(t);height=Math.sin(PI*t)**2*lift;pitch=mix(10,-5,smooth(t));stance=false;stage='avanço';}else if(p>=plant&&p<=release){forward=d;stage='apoio';}else if(p>release&&p<end){const t=(p-release)/(end-release);forward=d*(1-smooth(t));height=Math.sin(PI*t)**2*lift*.75;pitch=-7*Math.sin(PI*t);stance=false;stage='recolhimento';}return{forward,lift:height,lateral:0,pitch,stance,phase:p,stage};}
 function feet(kind,c,p){const melee=['sword','brawler','rogue'].includes(c.classId)||c.weaponFamily==='mechanical_fist',distance=kind==='cast'?.18:kind==='attack'?(melee?.47:.27):melee?.60:.40,contact=kind==='special'?.36:kind==='special2'?.40:kind==='cast'?.54:.32;return{R:step(p,distance,kind==='cast'?.36:.14,contact-.015,kind==='attack'?.58:.66,.92,melee?.075:.055),L:step(p,distance*.28,contact+.04,contact+.20,.76,.98,.04)};}
 function curve(kind,c){if(kind==='cast')return c.classId==='gunner'?reload:channel;if(c.classId==='gunner'||c.weaponFamily==='arm_cannon')return kind==='attack'?shoot:kind==='special'?salvo:powerShot;if(c.classId==='rogue')return kind==='attack'?dagger:cross;if(c.classId==='brawler'||c.weaponFamily==='mechanical_fist')return kind==='special2'?combo:punch;if(c.classId==='sword')return kind==='attack'?sword:kind==='special'?swordPower:sweep;return kind==='attack'?focus:kind==='special'?burst:storm;}
 function sample(id,timeMs,view='south',value){
  const co=context(value),a=meta(id,co);if(!a)throw Error('Animação indisponível: '+id);if(view==='west')view='east';
  if(a.kind==='hurt'){const old=Old.sample(a.id,timeMs,view);return{...old,classId:co.classId,weaponFamily:co.weaponFamily,gripMode:co.gripMode,kind:'hurt',durationMs:a.durationMs};}
  const pr=classes[co.classId],input=Number(timeMs)||0,time=a.loop?((input%a.durationMs)+a.durationMs)%a.durationMs:clamp(input,0,a.durationMs),p=time/a.durationMs,kind=a.kind,gait=kind==='walk'||kind==='run',run=kind==='run',b=base(co);
  const c=Old.sample('idle',0,view).controls;c.weaponAim={R:null,L:null};for(const k of ['aim','kick','kickL','load','charge','emit'])c[k]=0;
  let values={},phaseLabel='repouso',groundMotion=0;
  if(kind==='idle'){const breath=Math.sin(p*TAU);apply(c,{u:breath*.002,lean:breath*.16,rS:breath*.45,lS:-breath*.4},b);}
  else if(gait){c.legs.R=foot(p,run,pr);c.legs.L=foot((p+.5)%1,run,pr);const dip=(1-Math.cos(p*TAU*2))*.5;c.root.up=-(.018+dip*.024)*pr.weight*(run?1.18:1);c.root.lateral=Math.sin(p*TAU)*.006;c.body={lean:run?7:2.8,yaw:Math.sin(p*TAU)*(run?6:3.2),roll:Math.sin(p*TAU)*(run?.9:.6)};const swing=Math.cos(p*TAU),amp=pr.swing*(run?1.3:1);c.arms.R={swing:(b.rS||0)-swing*amp*.72,elbow:(b.rE||0)+(run?13:6),abduct:b.rA||0};c.arms.L={swing:(b.lS||0)+swing*amp,elbow:(b.lE||0)+(run?16:7),abduct:b.lA||0};c.secondary={hair:Math.sin((p-.08)*TAU)*(run?2:.9),coatR:Math.sin((p-.10)*TAU)*(run?4:2.7),coatL:-Math.sin((p-.10)*TAU)*(run?4:2.7)};phaseLabel=['contato','apoio','passagem','avanço'][Math.floor((p%.5)*8)%4];groundMotion=p*pr.stride*4;}
  else{values=Old.keysSample(curve(kind,co),p);apply(c,values,b);c.legs=feet(kind,co,p);if(co.classId==='cyborg'&&co.weaponFamily==='mechanical_fist'){c.root.up*=1.15;c.body.lean*=.9;}if(co.classId==='brawler'&&kind==='special'){c.root.up*=1.15;c.body.yaw*=1.12;c.root.forward*=1.12;}if(co.classId==='healer'){c.body.yaw*=.8;c.body.roll*=.75;}if('wS'in values)c.handAngles.R=view==='east'?values.wE:view==='north'?values.wN:values.wS;if('wL'in values)c.handAngles.L=(values.wL||0)*(view==='north'?-1:1);for(const k of ['aim','kick','kickL','load','charge','emit'])c[k]=values[k]||0;const cp=a.contactPhases[0]??.4;phaseLabel=p<cp-.08?'preparação':p<cp+.075?'impacto':p<.75?'continuação':'recuperação';if(kind==='cast')phaseLabel=p<.32?'concentração':p<.70?'emissão':'retorno';c.secondary={hair:-Math.sin(p*PI)*(c.root.forward*3+1),coatR:-c.body.yaw*.14,coatL:-c.body.yaw*.10};}
  const f=co.weaponFamily,isGun=['musket','dual_pistol','arm_cannon'].includes(f);
  if(isGun){const neutral=view==='east'?30:view==='north'?-60:64,active=view==='east'?-2:view==='north'?-90:88;c.weaponAim.R=mix(neutral,active,clamp(c.aim,0,1))+(c.aim<0?c.aim*(view==='east'?45:30):0)+(view==='north'?-1:1)*c.kick*4;c.weaponAim.L=c.weaponAim.R+(c.kickL-c.kick)*3;c.handTargetMode=f==='arm_cannon'?'cannon':f==='dual_pistol'?'dual-gun':'rifle';c.supportEnabled=co.gripMode==='two_handed'&&c.load<.5;}
  else if(f==='staff')c.weaponAim.R=(view==='east'?-60:view==='north'?-72:-108)+(view==='south'?-1:1)*(c.emit*7-c.charge*3);
  else if(f==='orb'||f==='relic'){c.weaponAim.R=-90;c.handAngles.R=0;c.handAngles.L=0;c.handTargetMode='focus';}
  else if(f==='sword'||f==='dagger'){const ba=view==='east'?64:view==='north'?65:116;c.weaponAim.R=ba+(c.handAngles.R||0);if(f==='dagger')c.weaponAim.L=(view==='east'?64:view==='north'?115:64)+(c.handAngles.L||0);}
  else if(f==='gauntlet'||f==='mechanical_fist'){c.handAngles.R=null;c.handAngles.L=null;}
  const openCast=['strategist','healer'].includes(co.classId)||(kind==='cast'&&!['brawler','gunner','rogue'].includes(co.classId)),handPoses={R:f==='orb'||f==='relic'?'open':'grip',L:openCast&&!gait&&kind!=='idle'&&p>.10&&p<.9?'open':'grip'};if(kind==='cast'&&co.classId==='gunner'&&c.load>.25)handPoses.L='open';
  const contact=a.contactPhases.some(t=>Math.abs(p-t)<.024),eventFamily=isGun?'shot':co.classId==='brawler'||f==='mechanical_fist'?'impact':f==='sword'||f==='dagger'?'slash':co.classId==='healer'?'restore':'energy',effect=['special','special2','cast'].includes(kind)?contact?eventFamily:c.charge>.4?'charge':c.emit>.4?eventFamily:null:contact?eventFamily:null;
  return{id:a.id,kind,classId:co.classId,weaponFamily:f,gripMode:co.gripMode||null,phase:p,timeMs:time,durationMs:a.durationMs,phaseLabel,controls:c,root:{x:0,y:0},rotations:{},feet:{R:{x:0,y:0,angle:c.legs.R.pitch||0},L:{x:0,y:0,angle:c.legs.L.pitch||0}},groundMotion,handPose:handPoses.L,handPoses,contact,effect,eventFamily,contactPhases:a.contactPhases,method:'full-body-combat-v4',isGait:gait};
 }
 function blend(a,b,weight){const out=Old.blend(a,b,weight),t=smooth(weight);for(const side of ['R','L']){const x=a.controls.weaponAim?.[side],y=b.controls.weaponAim?.[side];if(typeof x==='number'&&typeof y==='number'){let d=(y-x)%360;if(d>180)d-=360;if(d< -180)d+=360;out.controls.weaponAim[side]=x+d*t;}}return out;}
 const api={...Old,actions:actionsForClass('sword'),classes,actionsForClass,context,meta,sample,blend};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;root.KaizokuTimelines=api;root.KaizokuTimelinesV4=api;
})(typeof globalThis!=='undefined'?globalThis:this);

/* V5 candidate: short, shared motions. No invented special-attack choreography. */
(function(root){
 'use strict';
 const Old=root.KaizokuTimelines,PI=Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
 const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
 const ids={idle:'idle_sword_sabre',walk:'walk_sword_sabre',run:'run_sword_sabre',attack:'attack_sword_sabre',cast:'cast_palm_shared',hurt:'hurt_sword_sabre'};
 const labels={idle:'Repouso',walk:'Caminhada',run:'Caminhada rápida',attack:'Ataque',cast:'Conjuração',hurt:'Receber dano'};
 function context(v){return Old.context(v);}
 function resolve(id){if(id==='special_sword_tide'||id==='special_sword_horizon')return id;return ids[id]||Old.resolve(id);}
 function kindOf(id,c){id=resolve(id);if(id==='special_sword_tide'||id==='special_sword_horizon')return ['cyborg','strategist','healer'].includes(c.classId)||(c.classId==='brawler'&&id==='special_sword_horizon')?'cast':'attack';return Object.keys(ids).find(k=>ids[k]===id)||'idle';}
 function actionsForClass(value,family){const c=context(typeof value==='string'?{classId:value,weaponFamily:family}:value),f=c.weaponFamily;return ['idle','walk','run','attack','cast','hurt'].map(kind=>({id:ids[kind],kind,label:kind==='attack'?['musket','dual_pistol','arm_cannon'].includes(f)?'Disparo':['gauntlet','mechanical_fist'].includes(f)?'Soco':['orb','relic','staff'].includes(f)?'Projeção':'Corte':labels[kind],classId:c.classId,weaponFamily:f,movementId:kind==='run'?'walk':kind,durationMs:kind==='idle'?1800:kind==='walk'?860:kind==='run'?620:kind==='hurt'?480:kind==='cast'?820:f==='dagger'?520:f==='gauntlet'?560:f==='musket'?640:620,frameCount:32,loop:['idle','walk','run'].includes(kind),contactPhases:['attack','cast'].includes(kind)?[kind==='cast'?.42:.34]:[],contactFrame:['attack','cast'].includes(kind)?32*(kind==='cast'?.42:.34):null,method:'shared-natural-motion-v5'}));}
 function meta(id,value){const c=context(value),kind=kindOf(id,c),a=actionsForClass(c).find(a=>a.kind===kind);return{...a,requestedId:id,alias:resolve(id)!==a.id?resolve(id):null};}
 const viewDefault={sword:{south:-154,east:-22,north:-26},dagger:{south:-151,east:-18,north:-29},staff:{south:-108,east:-60,north:-72},musket:{south:-15,east:-12,north:-165},dual_pistol:{south:-18,east:-12,north:-162},arm_cannon:{south:-15,east:-12,north:-165},orb:{south:-90,east:-90,north:-90},relic:{south:-90,east:-90,north:-90}};
 function guards(f,view){
  if(f==='gauntlet'||f==='mechanical_fist')return view==='east'?{R:{upper:-5,fore:-125},L:{upper:-6,fore:-133}}:view==='north'?{R:{upper:8,fore:145},L:{upper:-8,fore:-145}}:{R:{upper:-8,fore:-145},L:{upper:8,fore:145}};
  if(f==='staff'||f==='orb'||f==='relic')return view==='east'?{R:{upper:-12,fore:-50},L:{upper:0,fore:-4}}:view==='north'?{R:{upper:0,fore:36},L:{upper:0,fore:-4}}:{R:{upper:0,fore:-36},L:{upper:0,fore:4}};
  if(f==='dagger')return view==='east'?{R:{upper:-5,fore:-16},L:{upper:-7,fore:-25}}:view==='north'?{R:{upper:0,fore:10},L:{upper:0,fore:-16}}:{R:{upper:0,fore:-10},L:{upper:0,fore:16}};
  return view==='east'?{R:{upper:-5,fore:-10},L:{upper:0,fore:-3}}:{R:{upper:0,fore:0},L:{upper:0,fore:0}};
 }
 function sample(id,timeMs,view='south',value){
  const co=context(value),a=meta(id,co),kind=a.kind,f=co.weaponFamily;if(view==='west')view='east';
  const time=a.loop?((Number(timeMs)||0)%a.durationMs+a.durationMs)%a.durationMs:clamp(Number(timeMs)||0,0,a.durationMs),p=time/a.durationMs;
  if(kind==='hurt'){const prior=Old.sample('hurt',time,view,co);return{...prior,...a,id:ids.hurt,phase:p,timeMs:time,method:'shared-natural-motion-v5'};}
  let prior=Old.sample(kind==='run'?'walk':kind==='cast'?'idle':kind,time,view,co),c=Old.sample('idle',0,view,{classId:'sword',weaponFamily:'sword'}).controls;
  c.root={forward:0,lateral:0,up:0};c.body={yaw:0,lean:0,roll:0};c.secondary={hair:0,coatR:0,coatL:0};c.handAngles={R:null,L:null};c.weaponAim={R:null,L:null};c.screenArms=guards(f,view);c.supportEnabled=false;c.aim=0;c.kick=0;c.load=0;c.charge=0;c.emit=0;
  const isGun=['musket','dual_pistol','arm_cannon'].includes(f),isFist=['gauntlet','mechanical_fist'].includes(f),isFocus=['staff','orb','relic'].includes(f),isBlade=['sword','dagger'].includes(f);
  const carrier=co.carryAimByView?.[view]??viewDefault[f]?.[view]??90;
  c.weaponAim.R=carrier;if(co.gripMode==='dual'&&!isFist)c.weaponAim.L=view==='east'?carrier:view==='north'?-154:-26;
  if(kind==='walk'||kind==='run'){
   const walk=Old.sample('walk',p*Old.meta('walk',co).durationMs,view,co);prior=walk;c.root={...walk.controls.root,up:walk.controls.root.up*.7};c.body={lean:1.7,yaw:walk.controls.body.yaw*.35,roll:walk.controls.body.roll*.4};c.legs=walk.controls.legs;c.secondary={hair:walk.controls.secondary.hair*.35,coatR:walk.controls.secondary.coatR*.35,coatL:walk.controls.secondary.coatL*.35};
   if(!isFist&&!isGun){const s=Math.cos(p*PI*2)*(view==='east'?9:2);c.screenArms.R.upper-=s*.6;c.screenArms.L.upper+=s;c.screenArms.R.fore-=s*.35;c.screenArms.L.fore+=s*.35;}
  }
  let prep=0,hit=0,follow=0,release=0;
  if(kind==='attack'||kind==='cast'){
   prep=smooth(p/.20)*(1-smooth((p-.20)/.14));hit=smooth((p-.20)/.14)*(1-smooth((p-.40)/.35));follow=smooth((p-.34)/.13)*(1-smooth((p-.50)/.35));release=hit;
   const scale=kind==='cast'?.65:1;c.root.forward=(-.012*prep+.075*hit+.025*follow)*scale;c.root.up=-.014*prep-.009*hit;c.body.lean=(-.7*prep+2.5*hit)*scale;c.body.yaw=(-2*prep+3.5*hit)*scale;c.body.roll=(view==='north'?1:-1)*hit*.45;
   const step=.14*hit;c.legs.R={...c.legs.R,forward:step,lift:.024*Math.sin(PI*clamp((p-.12)/.22,0,1))**2,stance:p<.12||p>.34,pitch:0};c.legs.L={...c.legs.L,forward:.018*hit,lift:0,stance:true,pitch:0};
   if(isFist&&kind==='attack'){
    const target=view==='east'?{upper:-62,fore:-82}:view==='north'?{upper:8,fore:174}:{upper:-18,fore:-35},g=c.screenArms.R;
    g.upper=lerp(g.upper,target.upper,hit);g.fore=lerp(g.fore,target.fore,hit);g.upper+=(view==='north'?1:-1)*prep*2;
    // The other glove keeps its guard; no alternating phantom combo.
   }else if(isBlade&&kind==='attack'){
    const g=c.screenArms.R,pre=view==='east'?{upper:-20,fore:-55}:view==='north'?{upper:-10,fore:25}:{upper:10,fore:-25},end=view==='east'?{upper:-60,fore:-25}:view==='north'?{upper:8,fore:35}:{upper:-8,fore:-35};
    const strength=f==='dagger'?.75:1;for(const key of ['upper','fore'])g[key]+=((pre[key]-g[key])*prep+(end[key]-g[key])*hit)*strength;
    const anticip=view==='east'?-65:view==='north'?-70:-110,contact=view==='east'?-5:view==='north'?10:-190;
    c.weaponAim.R=carrier+(anticip-carrier)*prep*strength+(contact-carrier)*hit*strength+(view==='north'?4:view==='south'?-4:9)*follow*strength;
   }else if(isFocus||kind==='cast'){
    c.charge=prep;c.emit=hit;const g=c.screenArms.R;c.root.forward*=.65;
    if(view==='east'){g.upper-=10*hit;g.fore-=9*hit;}else{const sign=view==='north'?1:-1;g.upper+=sign*3*hit;g.fore+=sign*7*hit;}
    c.screenArms.L.upper+=(view==='north'?-1:1)*(view==='east'?-18:5)*hit;c.screenArms.L.fore+=(view==='north'?-1:1)*(view==='east'?-35:18)*hit;
    if(f==='staff')c.weaponAim.R=carrier+(view==='south'?-1:1)*6*hit;
   }
   if(isGun){c.kick=smooth((p-.34)/.04)*(1-smooth((p-.38)/.14));c.root.forward=.035*hit-.016*c.kick;c.body.lean=1.2*hit-1.8*c.kick;c.body.yaw=0;c.body.roll=0;const fire=co.fireAimByView?.[view]??(view==='east'?-2:view==='north'?-172:-8);c.weaponAim.R=carrier+(fire-carrier)*hit+(view==='north'?-1:1)*2*c.kick;c.weaponAim.L=c.weaponAim.R;c.aim=hit;c.supportEnabled=co.gripMode==='two_handed';}
  }
  if(isGun){delete c.screenArms;c.handTargetMode=f==='arm_cannon'?'cannon':f==='dual_pistol'?'dual-gun':'rifle';c.fixedFirearmGuard=true;c.supportEnabled=co.gripMode==='two_handed';c.kickL=c.kick;for(const side of ['R','L']){const carry=co.carryAimByHand?.[view]?.[side],fire=co.fireAimByHand?.[view]?.[side];if(Number.isFinite(carry))c.weaponAim[side]=carry+((fire??carry)-carry)*hit+(view==='north'?-1:1)*c.kick*2;}}
  if(isFist){c.weaponAim.R=null;c.weaponAim.L=null;const north=view==='north';c.handAngles.R=lerp(north?160:-160,view==='east'?-85:north?135:-105,kind==='attack'?hit:0);c.handAngles.L=view==='east'?-160:north?-160:160;}
  if(isFist&&view!=='east'){
   const mirror=view==='north'?-1:1;
   c.screenPoints={R:{elbow:[-.14*mirror,.25],wrist:[-.06*mirror,.12]},L:{elbow:[.14*mirror,.25],wrist:[.06*mirror,.12]}};
   if(kind==='attack'){
    const strike={elbow:[-.16*mirror,.12],wrist:[.04*mirror,view==='north'?.06:.16]};
    for(const name of ['elbow','wrist'])c.screenPoints.R[name]=c.screenPoints.R[name].map((v,i)=>lerp(v,strike[name][i],hit));
   }
  }
  const open=isFocus||kind==='cast',handPoses={R:['orb','relic'].includes(f)?'open':'grip',L:open&&p>.18&&p<.82?'open':'grip'};
  return{...prior,...a,id:a.id,requestedId:id,phase:p,timeMs:time,controls:c,classId:co.classId,weaponFamily:f,gripMode:co.gripMode,phaseLabel:kind==='attack'||kind==='cast'?p<.20?'preparação':p<.42?'contato':p<.76?'retorno':'repouso':kind,groundMotion:prior.groundMotion||0,handPoses,handPose:handPoses.L,contact:a.contactPhases.some(q=>Math.abs(q-p)<.025),effect:null,method:'shared-natural-motion-v5',isGait:kind==='walk'||kind==='run'};
 }
 const api={...Old,actions:actionsForClass('sword'),context,resolve,meta,sample,actionsForClass,aliases:{...Old.aliases,...ids}};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;root.KaizokuTimelines=api;root.KaizokuTimelinesV5=api;
})(typeof globalThis!=='undefined'?globalThis:this);


/* V6: directional refinements over the approved V5 motion. Unmentioned states
 * return the V5 sample unchanged; no extra action or combo state is introduced. */
(function(root){
 'use strict';
 const V5=root.KaizokuTimelines,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
 const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
 const rise=(p,a,b)=>smooth((p-a)/(b-a));
 const pulse=(p,a,b,c,d)=>rise(p,a,b)*(1-rise(p,c,d));
 const blendPoint=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
 const shortest=(from,to)=>{let d=(to-from)%360;if(d>180)d-=360;if(d< -180)d+=360;return from+d;};
 function polar(a,b,t){if(t<=0)return a.slice();if(t>=1)return b.slice();const aa=Math.atan2(a[1],a[0])*180/Math.PI,bb=shortest(aa,Math.atan2(b[1],b[0])*180/Math.PI),r=lerp(Math.hypot(...a),Math.hypot(...b),t),q=lerp(aa,bb,t)*Math.PI/180;return[Math.cos(q)*r,Math.sin(q)*r];}
 function blendArm(elbow,wrist,targetElbow,targetWrist,t){const e=polar(elbow,targetElbow,t),v=polar(wrist.map((x,i)=>x-elbow[i]),targetWrist.map((x,i)=>x-targetElbow[i]),t);return[e,e.map((x,i)=>x+v[i])];}
 function adaptMeta(a,c){
  if(a.kind==='attack'&&c.weaponFamily==='dagger'){
   const contacts=c.gripMode==='dual'?[.30,.40]:[.30];
   return{...a,durationMs:440,contactPhases:contacts,contactFrame:32*contacts[0],method:'directional-refinement-v6'};
  }
  return a;
 }
 function meta(id,value){const c=V5.context(value);return adaptMeta(V5.meta(id,c),c);}
 function actionsForClass(value,family){const c=V5.context(typeof value==='string'?{classId:value,weaponFamily:family}:value);return V5.actionsForClass(c).map(a=>adaptMeta(a,c));}
 function followHand(c,side,mix=1,baseAim){if(mix<=0)return;(c.independentWeaponAim||(c.independentWeaponAim={}))[side]=true;(c.handFollowsForearm||(c.handFollowsForearm={}))[side]=mix;if(Number.isFinite(baseAim))(c.handBaseAim||(c.handBaseAim={}))[side]=baseAim;}
 function target(c,side,elbow,wrist,mix=1){(c.screenTargets||(c.screenTargets={}))[side]={elbow,wrist,mix};}
 function sample(id,timeMs,view='south',value){
  const co=V5.context(value),oldMeta=V5.meta(id,co),a=adaptMeta(oldMeta,co);
  const t=a.loop?((Number(timeMs)||0)%a.durationMs+a.durationMs)%a.durationMs:clamp(Number(timeMs)||0,0,a.durationMs),p=t/a.durationMs;
  const out=V5.sample(id,a===oldMeta?timeMs:t/a.durationMs*oldMeta.durationMs,view,co),c=out.controls,f=co.weaponFamily,kind=a.kind,v=view==='west'?'east':view;
  const hit=pulse(p,.20,.34,.40,.75),prep=pulse(p,0,.20,.20,.34),follow=pulse(p,.34,.47,.50,.85);
  let changed=false;
  if(f==='sword'&&v==='south'&&(kind==='idle'||kind==='attack')){
   // Carry across the front with a relaxed wrist. The hilt pivots at the palm.
   const guard={elbow:[-.09,.27],wrist:[.10,.40]};
   let elbow=guard.elbow,wrist=guard.wrist,aim=-25;
   if(kind==='attack'){
    [elbow,wrist]=blendArm(elbow,wrist,[-.14,.28],[-.08,.14],prep);
    [elbow,wrist]=blendArm(elbow,wrist,[-.015,.24],[.22,.22],hit);
    [elbow,wrist]=blendArm(elbow,wrist,[.005,.27],[.28,.33],follow*.55);
    aim=-25-70*prep+20*hit+23*follow;
   }
   target(c,'R',elbow,wrist);c.weaponAim.R=aim;followHand(c,'R');changed=true;
  }else if(f==='sword'&&v==='north'&&kind==='attack'){
   c.screenArms.R={...V5.sample('idle',0,v,co).controls.screenArms.R};
   const ready=pulse(p,.08,.23,.48,.84),thrust=pulse(p,.23,.34,.48,.80);
   const elbow=blendPoint([.10,.28],[.15,.23],thrust),wrist=blendPoint([.20,.15],[.16,.025],thrust);
   const baseAim=c.weaponAim.R;target(c,'R',elbow,wrist,ready);c.weaponAim.R=lerp(baseAim,-88,ready);
   // Project the blade toward the north rather than tracing a rear slash.
   c.weaponForeshortening={R:1-.18*thrust};followHand(c,'R',ready,baseAim);changed=true;
  }
  const fist=f==='gauntlet'||f==='mechanical_fist';
  if(fist&&v==='north'&&(kind==='idle'||kind==='attack')){
   const extension=kind==='attack'?pulse(p,.17,.35,.57,.88):0;
   c.screenPoints={R:{elbow:[.085,.30],wrist:[.035,.13]},L:{elbow:[-.085,.30],wrist:[-.035,.13]}};
   c.screenPoints.R.elbow=blendPoint(c.screenPoints.R.elbow,[.13,.035],extension);
   c.screenPoints.R.wrist=blendPoint(c.screenPoints.R.wrist,[.16,-.20],extension);
   c.handAngles.R=-167;c.handAngles.L=166;
   c.v6PunchDirection='north-up';c.v6PunchExtension=extension;changed=true;
  }else if(fist&&v==='south'&&kind==='attack'){
   const extension=pulse(p,.20,.34,.40,.72);
   c.screenPoints.R.elbow=blendPoint(c.screenPoints.R.elbow,[-.045,.13],extension);
   c.screenPoints.R.wrist=blendPoint(c.screenPoints.R.wrist,[.10,.23],extension);
   c.handAngles.R=lerp(-160,-140,extension);
   // A short projected gauntlet silhouette reads as a punch toward the camera.
   c.weaponForeshortening={R:1-.34*extension};
   c.v6PunchDirection='south-camera';c.v6PunchExtension=extension;changed=true;
  }
  if(kind==='attack'&&v!=='east'&&((f==='musket'&&co.gripMode==='single')||f==='dual_pistol')){
   const aim=pulse(p,.13,.31,.47,.80),north=v==='north',sides=co.gripMode==='dual'?['R','L']:['R'];
   for(const side of sides){
    const sign=(side==='R'?1:-1)*(north?1:-1);
    target(c,side,[sign*.09,.25],[sign*.035,north?.08:.25],aim);
    const desired=north?-90:side==='R'?70:110,baseAim=c.weaponAim[side];c.weaponAim[side]=lerp(baseAim,shortest(baseAim,desired),aim);
    followHand(c,side,aim,baseAim);(c.weaponForeshortening||(c.weaponForeshortening={}))[side]=1-.35*aim;
   }
   c.v6ShortFirearmAim=true;changed=true;
  }
  if(f==='dagger'&&kind==='attack'){
   if(v!=='east')c.screenArms=V5.sample('idle',0,v,co).controls.screenArms;
   const sides=co.gripMode==='dual'?['R','L']:['R'];
   for(const side of sides){
    const offset=side==='L'?.10:0,q=clamp(p-offset),load=pulse(q,.03,.18,.18,.30),strike=pulse(q,.18,.30,.34,.54),after=pulse(q,.30,.40,.44,.64),s=side==='R'?1:-1;
    const carry=side==='R'?(co.carryAimByView?.[v]??(v==='east'?-18:v==='north'?-29:-151)):(v==='east'?-18:v==='north'?-154:-26);
    if(v==='east'){
     const base=side==='R'?{upper:-5,fore:-16}:{upper:-7,fore:-25};
     c.screenArms[side]={upper:base.upper-16*load-48*strike-10*after,fore:base.fore-49*load+5*strike+43*after};
     c.weaponAim[side]=carry-56*load+21*strike+43*after;
    }else{
     const n=v==='north'?-1:1;
     let elbow=[-.09*s*n,.27],wrist=[-.13*s*n,side==='R'?.40:.42];
     [elbow,wrist]=blendArm(elbow,wrist,[-.12*s*n,.24],[-.24*s*n,.40],load);
     [elbow,wrist]=blendArm(elbow,wrist,[-.03*s*n,side==='R'?.24:.27],[.13*s*n,side==='R'?.31:.38],strike);
     [elbow,wrist]=blendArm(elbow,wrist,elbow,[.15*s*n,side==='R'?.39:.45],after*.45);
     target(c,side,elbow,wrist,pulse(q,0,.12,.64,.86));
     const tip=v==='south'?(side==='R'?-28:-152):(side==='R'?-152:-28);
     c.weaponAim[side]=carry+(shortest(carry,tip)-carry)*strike+(side==='R'?1:-1)*n*(20*load+27*after);
    }
    followHand(c,side,pulse(q,0,.12,.64,.86),carry);
   }
   if(v==='north')c.northForearmOcclusion=sides.some(side=>{const t=c.screenTargets?.[side];return t&&t.mix>.5&&(side==='R'?-1:1)*t.wrist[0]>.015;});
   changed=true;
  }
  if(['orb','relic','staff'].includes(f)&&kind==='attack'){
   c.screenArms.R={...V5.sample('idle',0,v,co).controls.screenArms.R};
   const offer=pulse(p,.17,.35,.48,.82),north=v==='north';
   const elbow=v==='east'?null:north?[.20,.24]:f==='staff'?[-.16,.25]:[-.055,.24];
   const wrist=v==='east'?[f==='staff'?.43:.46,.18]:north?[.14,.055]:f==='staff'?[.015,.31]:[.15,.30];
   target(c,'R',elbow,wrist,offer);c.root.forward*=1+.20*offer;
   if(f==='staff'){const desired=v==='east'?-30:north?-82:-125,baseAim=c.weaponAim.R;c.weaponAim.R=lerp(baseAim,desired,offer);followHand(c,'R',offer,baseAim);}
   c.v6Offering=offer;changed=true;
  }
  if(!changed&&a===oldMeta)return out;
  if(changed)c.v6JointContinuity=true;
  return{...out,...a,requestedId:id,timeMs:t,phase:p,controls:c,contact:a.contactPhases.some(q=>Math.abs(q-p)<.025),method:changed?'directional-refinement-v6':out.method};
 }
 const api={...V5,meta,actionsForClass,sample,actions:actionsForClass('sword')};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.KaizokuTimelines=api;root.KaizokuTimelinesV6=api;
})(typeof globalThis!=='undefined'?globalThis:this);
