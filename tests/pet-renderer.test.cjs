'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const manifest=require('../prototypes/pets-hd/manifest.json');
const modulePath=path.resolve(__dirname,'../pet-renderer.js');
const renderer=fs.existsSync(modulePath)?require(modulePath):{};
function fixture(){
 const loads=[];
 const api=renderer.create?.({manifest,loadImage:async(url,{width,height})=>{loads.push(url);return {width,height};}});
 assert.ok(api,'The runtime exposes the approved pet animation renderer');
 return {api,loads};
}
function context(){
 const draws=[];return {draws,save(){},restore(){},beginPath(){},ellipse(){},fill(){},
 drawImage(...args){draws.push(args);}};
}
test('two owners share an atlas while their follow positions remain independent',async()=>{
 const {api,loads}=fixture();await Promise.all([api.prepare('gonbe',{world:true,move:true}),api.prepare('gonbe',{world:true,move:true})]);
 assert.equal(loads.length,2);
 const scene=api.createScene(),owners=[{id:'a',equippedPetId:'gonbe',x:100,y:100},{id:'b',equippedPetId:'gonbe',x:400,y:100}];
 const first=scene.actors(owners,0,{mapId:'lobby'});assert.equal(first.length,2);assert.notEqual(first[0].obj.x,first[1].obj.x);
 const prior=first[0].obj.x;owners[0].x+=80;
 const moved=scene.actors(owners,.1,{mapId:'lobby'});assert.ok(moved[0].obj.x>prior);assert.ok(moved[0].obj.x<owners[0].x);
 assert.equal(loads.length,2);assert.equal(scene.snapshot().owners,2);
});
test('owner visibility, departure and map changes do not leave orphan pets',async()=>{
 const {api}=fixture();await api.prepare('onimaru',{world:true});
 const scene=api.createScene(),owner={id:'a',equippedPetId:'onimaru',x:100,y:100};
 assert.equal(scene.actors([owner],0,{mapId:'lobby'}).length,1);
 assert.equal(scene.actors([{...owner,visible:false}],.1,{mapId:'lobby'}).length,0);assert.equal(scene.snapshot().owners,0);
 assert.equal(scene.actors([owner],.2,{mapId:'lobby'}).length,1);
 assert.equal(scene.actors([{...owner,hp:0}],.3,{mapId:'lobby'}).length,0);
 const moved=scene.actors([{...owner,x:1500,y:1800}],.4,{mapId:'dawn'});assert.equal(moved.length,1);
 assert.ok(Math.abs(moved[0].obj.x-1500)<60);assert.ok(Math.abs(moved[0].obj.y-1800)<60);
 assert.equal(scene.actors([],.5,{mapId:'dawn'}).length,0);assert.equal(scene.snapshot().owners,0);
});
test('culling skips outside owners but keeps pets visible in PvP contexts',async()=>{
 const {api}=fixture();await api.prepare('hattori',{world:true});const scene=api.createScene();
 const owners=[{id:'a',equippedPetId:'hattori',x:100,y:100},{id:'b',equippedPetId:'hattori',x:3000,y:3000}];
 const entries=scene.actors(owners,0,{mapId:'good-valley',pvp:true,camera:{x:0,y:0},width:500,height:500});
 assert.equal(entries.length,1);assert.equal(entries[0].obj.ownerId,'a');assert.equal(scene.snapshot().culled,1);
 assert.equal('hp' in entries[0].obj,false);assert.equal('hitbox' in entries[0].obj,false);
});
test('canonical IDs select authored clips, directions and frame bounds without stretching',async()=>{
 const {api}=fixture();await api.prepare('kung_fu_dugong');await api.prepare('den_den_mushi',{gesture:true});
 const c=context();assert.equal(api.metadata('den_den_mushi').artId,'den-den-mushi');assert.equal(api.metadata('kung_fu_dugong').artId,'dugongo-kung-fu');
 assert.equal(api.hasGesture('den_den_mushi'),true);
 api.drawPreview(c,'den_den_mushi',{x:100,y:100,size:100,direction:'north',seconds:31/24,action:'gesture'});
 const [,sx,sy,sw,sh,, ,dw,dh]=c.draws.at(-1);
 assert.equal(sx,7*208);assert.equal(sy,(5+3)*176);assert.ok(Math.abs(sw/sh-dw/dh)<1e-12);
 api.drawPreview(c,'den_den_mushi',{x:100,y:100,size:100,direction:'south',seconds:40/24,action:'gesture'});
 assert.equal(c.draws.at(-1)[1],0);assert.equal(c.draws.at(-1)[2],0);
 assert.equal(api.metadata('onimaru').artId,'onimaru');
});
test('re-equipping and teleports replace a follower without accumulating entities',async()=>{
 const {api}=fixture();await api.prepare('gonbe',{world:true});await api.prepare('salome',{world:true});const scene=api.createScene();
 const owner={id:'a',equippedPetId:'gonbe',x:100,y:100};
 for(let i=0;i<20;i++)assert.equal(scene.actors([owner],i/60,{mapId:'lobby'}).length,1);
 const entries=scene.actors([{...owner,equippedPetId:'salome',x:2000,y:2000}],1,{mapId:'lobby'});
 assert.equal(entries.length,1);assert.equal(entries[0].obj.petId,'salome');assert.ok(Math.abs(entries[0].obj.x-2000)<60);
 assert.equal(scene.snapshot().owners,1);assert.equal(scene.actors([{...owner,equippedPetId:null}],2,{mapId:'lobby'}).length,0);
});
test('gesture is a one-shot visual and movement cancels it',async()=>{
 const {api}=fixture();await api.prepare('chouchou',{world:true,move:true,gesture:true});const scene=api.createScene();
 const owner={id:'a',equippedPetId:'chouchou',x:100,y:100};scene.actors([owner],0,{mapId:'lobby'});
 assert.equal(scene.interact('a',0),true);assert.equal(scene.actors([owner],.5,{mapId:'lobby'})[0].obj.action,'gesture');
 assert.equal(scene.actors([owner],2,{mapId:'lobby'})[0].obj.action,'idle');
 scene.interact('a',2);assert.equal(scene.actors([{...owner,x:180,moving:true}],2.1,{mapId:'lobby'})[0].obj.action,'move');
 assert.equal(owner.x,100);assert.equal(Object.keys(owner).length,4);
});
test('offscreen owners do not start atlas work until their follower enters the viewport',()=>{
 const {api,loads}=fixture(),scene=api.createScene(),owner={id:'far',equippedPetId:'karoo',x:3000,y:3000};
 const view={mapId:'dawn',camera:{x:0,y:0},width:500,height:400};
 assert.equal(scene.actors([owner],0,view).length,0);assert.equal(loads.length,0);
 assert.equal(scene.actors([{...owner,x:100,y:150}],.1,view).length,1);assert.equal(loads.length,2);
});
test('native preview cache is bounded while world atlases remain shared',async()=>{
 const {api}=fixture();await api.prepare('gonbe',{world:true,move:true});
 for(const id of ['hattori','salome','onimaru'])await api.prepare(id,{gesture:true});
 assert.equal(api.snapshot().ready,4);
 const c=context();assert.equal(api.drawPreview(c,'onimaru',{size:100,seconds:0}),true);
});
test('all ten species use compact lossless world atlases within a 20 MiB decoded budget',async()=>{
 const packed=require('../assets/pets/world/manifest.json'),loads=[];
 const api=renderer.create({manifest,worldManifest:packed,loadImage:async(url,{width,height})=>{loads.push(url);return {width,height};}});
 await Promise.all(Object.keys(packed.pets).map(id=>api.prepare(id,{world:true,move:true})));
 assert.ok(api.snapshot().decodedBytes<20*1024*1024,'ten species must not decode the original transparent atlas padding');
 assert.equal(loads.length,20);assert.ok(loads.every(url=>url.includes('assets/pets/world/')));
 const scene=api.createScene(),c=context();const entries=scene.actors([{id:'a',equippedPetId:'gonbe',x:100,y:100}],0,{mapId:'lobby'});
 assert.equal(scene.draw(c,entries[0]),true);assert.ok(c.draws[0][3]<104);assert.ok(c.draws[0][4]<88);
});
