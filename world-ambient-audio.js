/* Optional, quiet wind/surf synthesized from one short noise bank. No files,
 * autoplay, save fields or per-frame audio nodes. Existing effects controls win. */
'use strict';
((root)=>{
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:a));
 function create(options={}){
  const doc=options.document||root.document,getState=options.getState||(()=>root.MareAudio?.getState?.());
  const createContext=options.createContext||(()=>{const C=root.AudioContext||root.webkitAudioContext;return C?new C({latencyHint:'playback',sampleRate:22050}):null;});
  let context=null,noise=null,master=null,wind=null,surf=null,available=true,disposed=false,resuming=false,clock=.25,volume=0,mapId=null,frame={},age=0,lastCue=-Infinity;
  const sources=[],oneShots=new Set();
  const parameter=(p,value,seconds=.4)=>p.setTargetAtTime(value,context.currentTime,seconds);
  function init(){
   if(context||!available||disposed)return !!context;
   try{
    context=createContext();if(!context){available=false;return false;}
    master=context.createGain();master.gain.value=0;master.connect(context.destination);
    // 176 KiB at 22.05 kHz, reused for both continuous channels and splashes.
    noise=context.createBuffer(1,44100,22050);const samples=noise.getChannelData(0);let seed=17413;
    for(let i=0;i<samples.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;samples[i]=(seed>>>0)/2147483648-1;}
    function channel(frequency){const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();source.buffer=noise;source.loop=true;filter.type='lowpass';filter.frequency.value=frequency;filter.Q.value=.35;gain.gain.value=0;source.connect(filter);filter.connect(gain);gain.connect(master);source.start();sources.push(source);return gain;}
    wind=channel(430);surf=channel(1050);return true;
   }catch(_){available=false;try{context?.close()?.catch?.(()=>{});}catch(_){}context=null;return false;}
  }
  function silence(suspend=false){
   volume=0;if(!context||!master)return;
   parameter(master.gain,0,.04);
   if(suspend&&context.state==='running')void context.suspend().catch(()=>{});
  }
  function sync(){
   if(disposed)return;const state=getState()||{};
   if(!state.unlocked||state.scene===null||state.effectsMuted||!(state.effectsVolume>0)||doc?.hidden||frame.hidden||frame.paused||!mapId){silence(true);return;}
   if(!init())return;
   if(context.state==='suspended'&&!resuming){resuming=true;void context.resume().catch(()=>{}).finally(()=>{resuming=false;});}
   const e=frame.environment||{},windPower=clamp(e.windStrength,0,2),rain=clamp(e.rain,0,1),hero=frame.hero;
   let shore=0;
   if(hero&&e.waterAt){for(const [dx,dy] of [[-180,0],[180,0],[0,-180],[0,180]])if(e.waterAt(hero.x+dx,hero.y+dy)){shore=1;break;}}
   const busy=frame.combat?.45:1;
   volume=clamp(state.effectsVolume,0,1)*.07*busy;
   parameter(master.gain,volume);
   parameter(wind.gain,clamp(windPower*.35+rain*.65,0,1));
   parameter(surf.gain,shore*(.34+.12*Math.sin(age*.65)));
  }
  function update(map,dt,details={}){
   if(disposed)return;mapId=typeof map==='string'?map:map?.id||null;frame=details;
   const step=clamp(dt,0,.25);age+=step;clock+=step;
   if(clock<.25)return;clock=0;sync();
  }
  function cue(event={}){
   if(!context||volume<=0||doc?.hidden||oneShots.size>=3||age-lastCue<.35)return false;
   const hero=frame.hero,distance=hero&&Number.isFinite(event.x)&&Number.isFinite(event.y)?Math.hypot(hero.x-event.x,hero.y-event.y):Infinity;
   if(distance>260||!['splash','hammer','step'].includes(event.kind))return false;
   lastCue=age;
   try{
    const now=context.currentTime,gain=context.createGain(),source=event.kind==='hammer'?context.createOscillator():context.createBufferSource();
    const duration=event.kind==='splash'?.23:.055,level=(1-distance/260)*(event.kind==='splash'?.12:.055);
    if(event.kind==='hammer'){source.type='triangle';source.frequency.value=520;}else source.buffer=noise;
    gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(level,now+.01);gain.gain.linearRampToValueAtTime(0,now+duration);
    source.connect(gain);gain.connect(master);source.onended=()=>{source.disconnect();gain.disconnect();oneShots.delete(source);};
    oneShots.add(source);source.start();source.stop(now+duration+.01);return true;
   }catch(_){return false;}
  }
  const changed=()=>{clock=.25;sync();};
  for(const name of ['pointerdown','keydown','mare-audio-change','visibilitychange'])doc?.addEventListener?.(name,changed);
  function dispose(){if(disposed)return;silence(true);disposed=true;for(const name of ['pointerdown','keydown','mare-audio-change','visibilitychange'])doc?.removeEventListener?.(name,changed);for(const source of [...sources,...oneShots]){try{source.stop();source.disconnect();}catch(_){}}oneShots.clear();try{void context?.close()?.catch?.(()=>{});}catch(_){}context=null;noise=null;}
  return {update,cue,dispose,snapshot:()=>({available,started:!!context,volume,mapId,voices:oneShots.size})};
 }
 root.MareWorldAmbientAudio={create};if(typeof module!=='undefined')module.exports=root.MareWorldAmbientAudio;
})(globalThis);
