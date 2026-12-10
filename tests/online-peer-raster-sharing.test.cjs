'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../paper-doll-96-lobby.js'),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));

// The real lobby owns scheduling, identity, references and eviction. This small
// compositor double isolates those contracts from PNG decoding and canvas cost.
async function fixture({deferred=false,byteSize=1024,sharedLobby=false}={}){
 const builds=[],drawn=[],releases=[],waiting=[],persistent=[];
 const native={ready:Promise.resolve(),snapshot:()=>({}),height:()=>96,
  selectVisual:(player,o)=>({id:`${player.equipment.weapon.def}:${o.action}:${o.direction}`}),
  bakedSourceKeyFor:(r,player)=>JSON.stringify([r.id,player.appearance96]),
  async prepareConfiguration([pose],{signal,persistFrames}){
   const id=builds.length;builds.push(pose);persistent.push(persistFrames);
   if(deferred)await new Promise(resolve=>waiting.push(resolve));
   return {byteSize,coverage:[{...pose.options,source:'native-fixture',frames:3}],
    draw(_ctx,player,o){assert(!releases.includes(id),'released pixels must not be drawn');drawn.push({id,player:player.id,action:o.action});return true;},
    projectileOrigin(hero,o,scale){return {x:hero.x+pose.player.equipment.weapon.def*scale,y:hero.y-39*scale,direction:o.direction};},
    release(){assert(!releases.includes(id),'a shared raster must be released once');releases.push(id);}};
  }};
 const root={MareHeadgear:{hidden:()=>false},MareReworkNativeHD:{create:()=>native}};
 const run=new Function('globalThis','URL','fetch','performance','AbortController','console',source+';return globalThis.MarePaperDoll96Lobby;');
 const lobby=run(root,class URL{},async()=>({ok:false}),performance,AbortController,{error(){}}).create({baseURL:'https://fixture.invalid/',sharedLobby});
 await lobby.ready;
 return {lobby,builds,drawn,releases,waiting,persistent};
}
const actor=(id,factionId='pirate',weapon=4)=>({id,classId:'gunner',factionId,appearance96:{gender:'masculino',skinColor:'light'},equipment:{weapon:{def:weapon}}});
const pose={action:'attack',direction:'north',consumer:'world'};
const request=(f,p)=>{
 f.lobby.drawPeer({},p,{...pose,scene:'hunt',progress:.4,clipStartedAt:1000});
 return f.lobby.requestWorldVisual(p,pose,{publish:false,peer:true});
};

test('different remote identities reuse the same immutable north rifle raster',async()=>{
 const f=await fixture(),a=actor('a'),b=actor('b','marine');
 const first=request(f,a),second=request(f,b);
 await Promise.all([first.promise,second.promise]);await settle();
 assert.equal(first.state,'ready');assert.equal(second.state,'ready');
 assert.equal(f.builds.length,3,'idle, walk and attack of the same source and appearance should each be composed once');
 assert(f.persistent.every(value=>value===false),'remote poses must not enter persistent storage');
 f.drawn.length=0;
 assert(first.bundle.draw({},a,{...pose,progress:.4}));
 assert(second.bundle.draw({},b,{...pose,progress:.6}));
 assert.equal(f.drawn[0].id,f.drawn[1].id);
 // Clearing the cache/local scene must not invalidate a peer still using it.
 f.lobby.clearWorldVisual();assert.equal(f.releases.length,0);
 assert(second.bundle.draw({},b,pose));
 f.lobby.retainPeers(new Set());assert.equal(f.releases.length,3);
});

test('only the main local world preparation opts into persistent rasters',async()=>{
 for(const sharedLobby of [false,true]){
  const f=await fixture({sharedLobby});
  f.lobby.primeWorldVisual(actor('local'),{direction:'south'});await settle();
  assert(f.persistent.length>0,'exercise the actual local preparation queue');
  assert(f.persistent.every(value=>value===!sharedLobby));
  f.lobby.clearWorldVisual();
 }
});

test('a different rifle or appearance cannot borrow another player raster',async()=>{
 const f=await fixture(),a=actor('a'),b=actor('b','marine',115),c={...actor('c','revolutionary'),appearance96:{gender:'feminino',skinColor:'ebony'}};
 const entries=[a,b,c].map(p=>request(f,p));await Promise.all(entries.map(e=>e.promise));await settle();
 assert.equal(f.builds.length,9);f.drawn.length=0;
 entries.forEach((e,i)=>assert(e.bundle.draw({},[a,b,c][i],pose)));
 assert.equal(new Set(f.drawn.map(x=>x.id)).size,3);
 f.lobby.retainPeers(new Set());f.lobby.clearWorldVisual();assert.equal(f.releases.length,9);
});

test('a remote rifle emits from its own prepared muzzle without a matching local pose',async()=>{
 const f=await fixture(),peer=actor('rival','marine',115),entry=request(f,peer);
 await entry.promise;await settle();
 const hero={x:800,y:500,direction:'back'};
 assert.deepEqual(f.lobby.projectileOrigin(peer,hero,{action:'attack',direction:'back'},2),{x:1030,y:422,direction:'north'});
 assert.equal(f.lobby.projectileOrigin(actor('not-ready','marine',4),hero,pose),null,'an unprepared different rifle must not borrow the rival muzzle');
});

test('an obsolete remote preparation cannot publish or retain a raster after departure',async()=>{
 const f=await fixture({deferred:true}),entry=request(f,actor('gone'));
 await settle();assert.equal(f.waiting.length,1);
 f.lobby.retainPeers(new Set());f.waiting.shift()();await settle();
 assert.equal(entry.state,'cancelled');assert.equal(entry.bundle,null);
 assert.equal(f.releases.length,1);
 f.lobby.clearWorldVisual();assert.equal(f.releases.length,1);
});

test('cache byte eviction cannot free a north attack still used by a visible peer',async()=>{
 const f=await fixture({byteSize:1024*1024}),firstPlayer=actor('first');
 const first=request(f,firstPlayer);await first.promise;await settle();
 for(let i=0;i<20;i++){
  const entry=request(f,actor('later-'+i,'marine',100+i));
  await entry.promise;await settle();
 }
 assert(f.builds.length*1024*1024>32*1024*1024,'the test must exceed the actual shared byte budget');
 assert(first.bundle.draw({},firstPlayer,{...pose,progress:.6}));
 f.lobby.retainPeers(new Set());f.lobby.clearWorldVisual();
 assert.equal(f.releases.length,f.builds.length,'departure releases both live references and cached references');
});
