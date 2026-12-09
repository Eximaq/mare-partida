'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
function fixture(){
 const path=require('node:path').join(__dirname,'../world-ambient-audio.js');
 const api=fs.existsSync(path)?require(path):null;assert.equal(typeof api?.create,'function','ambient audio must be optional and bounded');
 const listeners=new Map(),doc={hidden:false,addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:(name)=>listeners.delete(name)};
 const state={unlocked:false,effectsMuted:false,effectsVolume:.75};let contexts=0,nodes=0,buffers=0,closed=0;
 const param=()=>({value:0,setTargetAtTime(value){this.value=value;},setValueAtTime(value){this.value=value;},linearRampToValueAtTime(value){this.value=value;},cancelScheduledValues(){}});
 const node=()=>{nodes++;return {gain:param(),frequency:param(),Q:param(),connect(){},disconnect(){},start(){},stop(){}};};
 const context={state:'suspended',sampleRate:22050,currentTime:0,destination:{},createGain:node,createBiquadFilter:node,createBufferSource:node,createOscillator:node,createBuffer(ch,n){buffers++;return{getChannelData:()=>new Float32Array(n)};},resume(){this.state='running';return Promise.resolve();},suspend(){this.state='suspended';return Promise.resolve();},close(){closed++;this.state='closed';return Promise.resolve();}};
 const ambient=api.create({document:doc,getState:()=>state,createContext:()=>{contexts++;return context;}});
 const environment={windStrength:1,rain:.2,density:1,waterAt:(x,y)=>x>50},map={id:'dawn'};
 return {ambient,state,doc,listeners,context,map,environment,count:()=>({contexts,nodes,buffers,closed})};
}
test('audio allocates nothing until user unlock and reuses its small noise bank across frames/maps',()=>{
 const f=fixture();for(let i=0;i<30;i++)f.ambient.update(f.map,.1,{hero:{x:0,y:0},environment:f.environment});
 assert.equal(f.count().contexts,0);f.state.unlocked=true;
 f.ambient.update(f.map,.25,{hero:{x:0,y:0},environment:f.environment});const first=f.count();assert.equal(first.contexts,1);assert.equal(first.buffers,1);assert(f.ambient.snapshot().volume>0);
 for(let i=0;i<100;i++)f.ambient.update({id:i%2?'dawn':'baratie'},.1,{hero:{x:0,y:0},environment:f.environment});
 assert.deepEqual(f.count(),first);f.ambient.dispose();assert.equal(f.count().closed,1);
});
test('mute, zero effects volume and hidden tabs stop ambience without needing another animation frame',()=>{
 const f=fixture();f.state.unlocked=true;f.ambient.update(f.map,.25,{hero:{x:0,y:0},environment:f.environment});
 f.state.effectsMuted=true;f.listeners.get('mare-audio-change')();assert.equal(f.ambient.snapshot().volume,0);
 f.state.effectsMuted=false;f.state.effectsVolume=0;f.ambient.update(f.map,.25,{environment:f.environment});assert.equal(f.ambient.snapshot().volume,0);
 f.state.effectsVolume=.8;f.ambient.update(f.map,.25,{environment:f.environment});assert(f.ambient.snapshot().volume>0);
 f.doc.hidden=true;f.listeners.get('visibilitychange')();assert.equal(f.context.state,'suspended');assert.equal(f.ambient.snapshot().volume,0);
 f.ambient.dispose();assert.equal(f.listeners.size,0);
});
test('missing Web Audio and an unavailable audio device cannot interrupt the game',()=>{
 const path=require('node:path').join(__dirname,'../world-ambient-audio.js');const api=fs.existsSync(path)?require(path):null;assert.equal(typeof api?.create,'function');
 const sound=api.create({getState:()=>({unlocked:true,effectsVolume:1}),createContext:()=>{throw Error('device unavailable');}});
 assert.doesNotThrow(()=>sound.update({id:'dawn'},1,{environment:{windStrength:1}}));assert.equal(sound.snapshot().available,false);assert.doesNotThrow(()=>sound.dispose());
});

test('leaving the playable scene silences ambience even when the audio settings remain unlocked',()=>{
 const f=fixture();f.state.unlocked=true;f.state.scene='lobby';f.ambient.update(f.map,.25,{environment:f.environment});
 assert(f.ambient.snapshot().volume>0);f.state.scene=null;f.listeners.get('mare-audio-change')();assert.equal(f.ambient.snapshot().volume,0);
});
