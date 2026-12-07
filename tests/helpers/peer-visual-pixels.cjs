'use strict';
const assert=require('node:assert/strict');

// Render the pose requested by the real map at a common phase and anchor.
// Calling the same map entry point preserves its draw scale, pivot and layers.
async function installPeerPixelProbe(context){
 await context.addInitScript(()=>{
  let lobby;
  window.peerProbes=[];
  window.peerCaptures={};
  window.appliedPeerPositions=[];
  const observedPositions=new Set();
  let positions;
  Object.defineProperty(window,'MareHDPosition',{configurable:true,get:()=>positions,set(api){
   positions=api;
   const session=api.session;
   api.session=function(record,player,options,...rest){
    const editor=session.call(this,record,player,options,...rest),configure=editor.configure;
    editor.configure=function(...args){
     const result=configure.apply(editor,args);
     if(editor.moved){
      const position={name:player.name,source:record.id,action:options.action,direction:record.direction};
      const key=JSON.stringify(position);
      if(!observedPositions.has(key)){
       observedPositions.add(key);
       window.appliedPeerPositions.push(position);
      }
     }
     return result;
    };
    return editor;
   };
  }});
  Object.defineProperty(window,'MarePaperDoll96Lobby',{configurable:true,get:()=>lobby,set(value){
   lobby=value;
   const create=lobby.create;
   lobby.create=function(...args){
    const renderer=create(...args);
    window.preparePeerPixelProbe=async ({player,action,direction,peer})=>{
     const entry=renderer.requestWorldVisual(player,{action,direction,weaponless:false,consumer:'world'},{publish:false,peer});
     await entry.promise;
     return entry.state==='ready';
    };
    for(const [method,side] of [['draw','local'],['drawPeer','remote']]){
     const original=renderer[method];
     if(!original)continue;
     renderer[method]=function(ctx,player,options){
      const drawn=original.call(this,ctx,player,options);
      if(!drawn||ctx.canvas.id!=='worldCanvas'||(side==='local'&&options.consumer!=='world')||!window.peerProbes.length)return drawn;
      const direction=lobby.directionOf(options.direction);
      const pose=side==='local'?renderer.worldVisual()?.displayed:renderer.peerVisual()?.displayed.find(p=>p.id===player.id);
      if(!pose?.exact)return drawn;
      const probe=window.peerProbes.find(p=>p.name===player.name&&p.side===side&&p.action===options.action&&p.direction===direction);
      if(!probe||probe.coat!==undefined&&(player.equipment.coat?.def??null)!==probe.coat)return drawn;
      const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
      const pixels=canvas.getContext('2d');
      if(!original.call(this,pixels,player,{...options,x:96,y:150,time:.22,timing:null,progress:options.action==='walk'?null:.42}))return drawn;
      if(!pixels.getImageData(0,0,192,192).data.some((value,index)=>index%4===3&&value>0))return drawn;
      window.peerCaptures[probe.key]={pixels:canvas.toDataURL(),direction,action:options.action,revision:pose.positionRevision,appearance:player.appearance96,weapon:player.equipment.weapon?.def??null,coat:player.equipment.coat?.def??null};
      window.peerProbes=window.peerProbes.filter(p=>p!==probe);
      return drawn;
     };
    }
    return renderer;
   };
  }});
 });
}

async function armPeerComparison(owner,observer,probe){
 await Promise.all([[owner,'local'],[observer,'remote']].map(([page,side])=>page.evaluate(spec=>window.peerProbes.push(spec),{...probe,side})));
}

async function preparePeerFrames(owner,observer,{name,action,direction}){
 const ready=await Promise.all([[owner,false],[observer,true]].map(([page,peer])=>page.evaluate(probe=>{
  const player=MareGameSession.data.online.party.group.members.find(member=>member.name===probe.name);
  return player&&window.preparePeerPixelProbe({...probe,player});
 },{name,action,direction,peer})));
 assert(ready.every(Boolean),name+': a pose HD da ação deve estar disponível nas duas sessões');
}

async function comparePeerFrames(owner,observer,key,{timeout=90000}={}){
 const [a,b]=await Promise.all([owner,observer].map(page=>page.waitForFunction(key=>window.peerCaptures[key],key,{timeout}).then(h=>h.jsonValue())));
 assert.equal(a.pixels,b.pixels,`${key}: a mesma pose deve produzir os mesmos pixels`);
 assert.deepEqual(a.appearance,b.appearance);
 assert.equal(a.weapon,b.weapon);
 assert.equal(a.coat,b.coat);
 return [a,b];
}

module.exports={installPeerPixelProbe,armPeerComparison,preparePeerFrames,comparePeerFrames};
