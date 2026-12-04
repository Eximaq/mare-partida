'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const lobby=fs.readFileSync(path.join(__dirname,'../paper-doll-96-lobby.js'),'utf8');

function fixture(){
 const prepared=[],released=[],pending=new Map(),drawn=[];
 const root={MareCharacterAppearance:require('../character-appearance.js'),MareHeadgear:{hidden:p=>!!p.preferences?.hideHeadgear},MareReworkNativeHD:{create:()=>native}};
 const native={ready:Promise.resolve(),snapshot:()=>({}),bakedSourceKeyFor:source=>source.id,
  selectVisual(player,o){
   const hidden=!!player.preferences?.hideHeadgear,id=player.equipment.head.def;
   return {id:[id,hidden,o.action,o.direction].join('/'),action:o.action,direction:o.direction,
    body:'male',pack:{directions:{[o.direction]:{clip:{frames:1}}}},
    slotRoutes:hidden?{}:{head:{item:id,quality:'hd',source:'signed-hat-'+id}}};
  },
  async prepareConfiguration([pose],{resolve}){
   const {source}=resolve(pose),id=source.id;prepared.push(id);
   if(pending.has(id))await pending.get(id).promise;
   return {coverage:[source],byteSize:64,draw(){drawn.push(id);return true;},release(){released.push(id);}};
  }
 };
 const load=new Function('globalThis','URL','fetch','performance','AbortController','console',lobby+';return globalThis.MarePaperDoll96Lobby');
 const api=load(root,class URL{},async()=>({ok:false}),performance,AbortController,{error(){}}).create({baseURL:'https://fixture.test/'});
 return {api,prepared,drawn,released,hold(key){let finish;const promise=new Promise(r=>{finish=r;});pending.set(key,{promise});return finish;}};
}
const player=id=>({classId:'sword',appearance96:{gender:'masculino',skinColor:'light'},equipment:{head:{def:id}}});
const clip=(action,direction)=>({consumer:'world',action,direction});

test('cada movimento carrega sua pose enquanto o jogador já pode desenhar outra direção',async()=>{
 const {api,prepared,drawn,hold}=fixture();await api.ready;
 const p=player(19),north=clip('walk','north'),south=clip('idle','south');
 const resume=hold('19/false/walk/north'),walking=api.requestWorldVisual(p,north);
 await api.requestWorldVisual(p,south).promise;
 assert.deepEqual(prepared.sort(),['19/false/idle/south','19/false/walk/north']);
 assert.equal(walking.state,'loading');assert(api.drawWorldVisual({},south,p));
 assert(api.drawWorldVisual({},north,p));
 assert.equal(api.worldVisual().displayed.exact,false);
 assert.deepEqual(drawn,['19/false/idle/south','19/false/idle/south']);
 resume();await walking.promise;assert(api.drawWorldVisual({},north,p));
 assert.equal(drawn.at(-1),'19/false/walk/north');
 assert.equal(api.worldVisual().displayed.exact,true);
});

test('trocas A → B → A reutilizam a pose pronta e a preferência do capacete tem chave própria',async()=>{
 const {api,prepared,drawn}=fixture();await api.ready;
 const o=clip('idle','south'),p=player(19),q=player(18);
 for(const who of [p,q,p]){await api.requestWorldVisual(who,o).promise;assert(api.drawWorldVisual({},o,who));}
 assert.equal(prepared.length,2);assert.deepEqual(drawn,['19/false/idle/south','18/false/idle/south','19/false/idle/south']);
 p.preferences={hideHeadgear:true};await api.requestWorldVisual(p,o).promise;assert(api.drawWorldVisual({},o,p));
 assert.equal(drawn.at(-1),'19/true/idle/south');assert.equal(prepared.length,3);
});

test('Party motion and full state share the same prepared pose regardless of appearance field order',async()=>{
 const {api,prepared}=fixture();await api.ready;
 const own=player(19),peer={...own,id:'peer',appearance96:{skinColor:'light',gender:'masculino'}};
 const options=clip('attack','east'),initial=api.requestWorldVisual(own,options);
 await initial.promise;
 assert.equal(api.requestWorldVisual(peer,options,{publish:false,peer:true}),initial);
 assert.deepEqual(prepared,['19/false/attack/east']);
});


test('a fruit with no body layer preserves the armed pose already displayed',async()=>{
 const {api,prepared}=fixture();await api.ready;
 const p=player(19),q={...p,equipment:{...p.equipment,akuma_no_mi:{def:88}}},options=clip('idle','south');
 const initial=api.requestWorldVisual(p,options);
 await initial.promise;
 assert(api.drawWorldVisual({},options,p));
 assert(api.drawWorldVisual({},options,q));
 assert.equal(api.worldVisual().displayed.exact,true);
 assert.deepEqual(prepared,['19/false/idle/south']);
});

test('changing a piece reuses the raster when the selected pose has identical layers',async()=>{
 const {api,prepared}=fixture();await api.ready;
 const p=player(19),q={...p,equipment:{...p.equipment,coat:{def:151}}};
 const options=clip('idle','south'),actions=[];
 api.primeWorldVisual(p,{actions});
 await api.requestWorldVisual(p,options).promise;
 assert(api.drawWorldVisual({},options,p));
 api.primeWorldVisual(q,{actions});
 await api.requestWorldVisual(q,options).promise;
 assert(api.drawWorldVisual({},options,q));
 assert.equal(prepared.filter(id=>id==='19/false/idle/south').length,1);
 api.clearWorldVisual();
});

test('the requested attack can prepare while background locomotion is waiting on an asset',async()=>{
 const {api,hold}=fixture();await api.ready;
 const p=player(19),options=clip('attack','east');
 const resume=hold('19/false/idle/south');
 try{
  api.primeWorldVisual(p,{direction:'south',actions:[{action:'attack',essential:true}]});
  const swing=api.requestWorldVisual(p,options);
  await swing.promise;
  assert(api.drawWorldVisual({},options,p));
  assert.equal(api.worldVisual().displayed.exact,true);
 }finally{
  resume();api.clearWorldVisual();
 }
});
