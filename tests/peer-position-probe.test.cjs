'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),{webcrypto,createHash}=require('node:crypto');
const {createCanvas}=require('@napi-rs/canvas');
const {installPeerPixelProbe,assertAppliedPeerPosition}=require('./helpers/peer-visual-pixels.cjs');
const positionsSource=fs.readFileSync(require.resolve('../hd-position.js'),'utf8');
const lobbySource=fs.readFileSync(require.resolve('../paper-doll-96-lobby.js'),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const actor=(id,name)=>({id,name,classId:'sword',appearance96:{gender:'masculino'},equipment:{coat:{def:6}}});
const pose={action:'idle',direction:'south',consumer:'world',x:0,y:0,time:0};

// Exercise the real position editor, Canvas pixels and lobby raster cache. Only
// PNG selection/decoding is replaced by a tiny signed garment for this contract.
async function fixture({alias=false,configure=true,bake=true,changedManifest=false,unproven=false,reconfigureAfterBake=false}={}){
 const root={URL,AbortController,setTimeout,performance,crypto:webcrypto,TextEncoder,structuredClone,
  console:{error(){}},MareHeadgear:{hidden:()=>false},document:{createElement:()=>createCanvas(1,1)}};
 root.window=root;vm.createContext(root);vm.runInContext(positionsSource,root);
 const positions=root.MareHDPosition;
 const select=(_player,o)=>({id:'signed-garment/'+(alias?'idle':o.action)+'/'+o.direction,
  action:alias?'idle':o.action,resolvedAction:alias?'idle':o.action,direction:o.direction});
 const paint=(editor,capture)=>editor.visit(0,capture,()=>{
  const canvas=createCanvas(12,12),ink=createCanvas(1,1);ink.getContext('2d').fillStyle='red';ink.getContext('2d').fillRect(0,0,1,1);
  positions.blit(canvas.getContext('2d'),'coat','panel','signed-red-garment',ink,[3,4]);
  return {canvas,info:{width:12,height:12,pivot:{x:6,y:11},fps:1}};
 });
 const witness=positions.session(select(actor('seed','Seed'),pose),actor('seed','Seed'),pose,createCanvas);
 const base=paint(witness,true);await witness.finish(base.info,[{frame:0,phase:0}],1);
 const {limits,...identity}=witness.targets.find(t=>t.part==='*');
 const manifest={...positions.empty(),revision:7,records:[{...identity,cycle:[2,1],phases:{}}]};
 const manifestSha256=createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
 const context={async addInitScript(fn,arg){root.__probeArguments=arg;vm.runInContext('('+fn.toString()+')(__probeArguments)',root);delete root.__probeArguments;}};
 await installPeerPixelProbe(context,{approvedManifest:manifest});
 root.MareHDPosition=positions;
 const builds=[];
 root.MareReworkNativeHD={create:()=>({ready:Promise.resolve(),snapshot:()=>({}),height:()=>12,selectVisual:select,
  bakedSourceKeyFor:(record,player,approved)=>JSON.stringify([record.id,player.appearance96,player.equipment,approved]),
  async prepareConfiguration([input],configuration){
   const resolved=unproven?{...input,source:select(input.player,input.options)}:configuration.resolve(input),{source,player,options}=resolved;
   const editor=root.MareHDPosition.session(source,player,options,createCanvas),original=paint(editor,true);
   await editor.finish(original.info,[{frame:0,phase:0}],1);
   const applied=changedManifest?{...configuration.positions,records:configuration.positions.records.map(row=>({...row,cycle:[row.cycle[0]+1,row.cycle[1]]}))}:configuration.positions;
   const diagnostics=configure?editor.configure(applied):[];
   const frame=bake&&editor.moved?paint(editor,false):original;
   if(reconfigureAfterBake)editor.configure(configuration.positions);
   const build={source,player,options,frame};builds.push(build);
   return {byteSize:576,coverage:[{...input.options,resolvedAction:source.resolvedAction,source:source.id,frames:1}],
    positionView:()=>({diagnostics}),
    draw(ctx,_actor){ctx.drawImage(frame.canvas,0,0);return true;},release(){}};
  }})};
 root.fetch=async url=>({ok:url.pathname.endsWith('hd-position-approved.json'),json:async()=>manifest});
 vm.runInContext(lobbySource,root);
 const renderer=root.MarePaperDoll96Lobby.create({baseURL:'https://fixture.invalid/'});
 await renderer.ready;await settle();
 const canvas=createCanvas(192,192);canvas.id='worldCanvas';
 const prepare=async(player,options=pose,peer=true)=>{
  const entry=renderer.requestWorldVisual(player,options,{publish:!peer,peer});await entry.promise;
  assert.equal(entry.state,'ready');return entry;
 };
 const capture=(player,key,options=pose,side='remote')=>{
  root.peerProbes.push({key,name:player.name,action:options.action,direction:options.direction,side});
  assert.equal(renderer[side==='local'?'draw':'drawPeer'](canvas.getContext('2d'),player,options),true);
  const captured=root.peerCaptures[key];assert(captured,'the exact pose must be painted and captured');return captured;
 };
 return {root,renderer,manifest,manifestSha256,builds,canvas,prepare,capture};
}

test('an approved raster reused by another actor carries its position proof into the actual draw',async()=>{
 const f=await fixture(),a=actor('a','Navegante'),b=actor('b','Companheiro');
 const first=await f.prepare(a),second=await f.prepare(b);
 assert.equal(f.builds.length,1,'the real lobby must share the immutable raster');
 const before=f.builds[0].frame.canvas.getContext('2d');
 assert.deepEqual([...before.getImageData(5,5,1,1).data],[255,0,0,255]);
 assert.equal(before.getImageData(3,4,1,1).data[3],0,'approved XY must actually move the garment');
 const own=f.capture(a,'a'),shared=f.capture(b,'b');
 assert.equal(own.pixels,shared.pixels);
 assert.equal(first.bundle.positionView(pose).diagnostics.length,0);
 assert.equal(second.bundle.positionView(pose).diagnostics.length,0);
 assert(!f.root.appliedPeerPositions.some(p=>p.name===b.name&&p.action==='idle'),
  'composition-time names cannot prove who consumes a shared raster');
 assert(shared.positions?.worldDraw?.some(p=>p.applied&&p.actorId===b.id),
  'the displayed shared raster must expose its applied-position proof for the consuming actor');
 assertAppliedPeerPosition(shared,{name:b.name,revision:f.manifest.revision,manifestSha256:f.manifestSha256});
 f.renderer.retainPeers(new Set());f.renderer.clearWorldVisual();
});

test('a requested idle inherits the approved proof of a physically identical walk preparation',async()=>{
 const f=await fixture({alias:true}),a=actor('a','Navegante');
 await f.prepare(a,{...pose,action:'walk'});await f.prepare(a);
 assert.equal(f.builds.length,1);
 const frame=f.capture(a,'idle');
 assert(!f.root.appliedPeerPositions.some(p=>p.name===a.name&&p.action==='idle'),
  'the real cache remaps the requested action without another configure call');
 assert(frame.positions?.worldDraw?.some(p=>p.applied&&p.preparedAction==='walk'&&p.resolvedAction==='idle'),
  'the actual idle draw must retain the proof of the shared resolved source');
 assertAppliedPeerPosition(frame,{name:a.name,revision:f.manifest.revision,manifestSha256:f.manifestSha256});
 f.renderer.retainPeers(new Set());f.renderer.clearWorldVisual();
});

test('the actual local draw is attributed through characterId while the peer uses id',async()=>{
 const f=await fixture(),local={...actor('a','Navegante'),characterId:'a'};delete local.id;
 await f.prepare(local,pose,false);
 const own=f.capture(local,'local',pose,'local');
 assert.equal(own.actorId,'a');
 assertAppliedPeerPosition(own,{name:local.name,revision:f.manifest.revision,manifestSha256:f.manifestSha256});
 const peer=actor('a','Navegante');await f.prepare(peer);
 const observed=f.capture(peer,'remote');assert.equal(observed.actorId,own.actorId);
 assertAppliedPeerPosition(observed,{name:peer.name,revision:f.manifest.revision,manifestSha256:f.manifestSha256});
 assert.equal(own.pixels,observed.pixels);
 f.renderer.retainPeers(new Set());f.renderer.clearWorldVisual();
});

for(const [label,options]of [
 ['configuration never applied',{configure:false}],
 ['configured offsets never baked into the raster',{bake:false}],
 ['another manifest with the same revision',{changedManifest:true}],
 ['an approved configure after an unapproved raster was already baked',{changedManifest:true,reconfigureAfterBake:true}],
 ['a bundle without a linked preparation proof',{unproven:true}]
])test('position verification rejects '+label,async()=>{
 const f=await fixture(options),a=actor('a','Navegante');
 await f.prepare(a);const frame=f.capture(a,'invalid');
 assert.equal(frame.positions.worldDraw[0].applied,false);
 assert.throws(()=>assertAppliedPeerPosition(frame,{name:a.name,revision:f.manifest.revision,manifestSha256:f.manifestSha256}),
  /actually baked offsets/);
 f.renderer.retainPeers(new Set());f.renderer.clearWorldVisual();
});

test('proof belongs to the drawn actor/source and the same bundle as the pixel comparison',async()=>{
 const f=await fixture(),a=actor('a','Navegante');await f.prepare(a);const frame=f.capture(a,'valid');
 const expected={name:a.name,revision:f.manifest.revision,manifestSha256:f.manifestSha256};
 for(const mutate of [
  value=>{value.positions.worldDraw[0].actorId='another actor';},
  value=>{value.positions.worldDraw[0].source='another source';},
  value=>{value.positions.worldDraw[0].direction='north';},
  value=>{value.positions.worldDraw[0].manifestSha256='another manifest';},
  value=>{value.positions.worldDraw[0].revision++;},
  value=>{value.positions.comparisonDraw[0].bundleId++;},
  value=>{value.positions.worldDraw=[];}
 ]){
  const tampered=JSON.parse(JSON.stringify(frame));mutate(tampered);
  assert.throws(()=>assertAppliedPeerPosition(tampered,expected));
 }
 f.renderer.retainPeers(new Set());f.renderer.clearWorldVisual();
});

test('the bounded composition history cannot discard the proof of a later displayed bundle',async()=>{
 const f=await fixture(),a=actor('a','Navegante');
 f.root.appliedPeerPositions.push(...Array.from({length:2000},()=>({name:'earlier actor'})));
 await f.prepare(a);const frame=f.capture(a,'after-limit');
 assert(f.root.peerPositionCounters.dropped>0);
 assertAppliedPeerPosition(frame,{name:a.name,revision:f.manifest.revision,manifestSha256:f.manifestSha256});
 f.renderer.retainPeers(new Set());f.renderer.clearWorldVisual();
});
