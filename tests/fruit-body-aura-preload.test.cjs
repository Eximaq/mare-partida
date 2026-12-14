'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const supported=new Set(['akuma_yami_yami','akuma_mera_mera','akuma_hie_hie','akuma_beta_beta','akuma_gura_gura','akuma_tori_phoenix']);
const pending=()=>new Promise(()=>{});

test('the world warms only the distinct equipped and visible body auras without waiting for their images',()=>{
 const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const start=source.indexOf('  function warmCombatImpactArt('),end=source.indexOf('\n  function syncFruitVfx(',start);
 assert(start>=0&&end>start);
 const requested=[],local={id:'akuma_yami_yami'},actors=[
  {classId:'sword',fruitId:'akuma_yami_yami'},
  {classId:'gunner',fruitId:'akuma_mera_mera'},
  {classId:'sword',fruitId:'akuma_mera_mera'},
  {classId:'sword',fruitId:'akuma_kuku_kuku'},
  {classId:'sword',fruitId:null}
 ];
 const original=JSON.stringify(actors),scope={game:{classId:'sword',equipment:{akuma_no_mi:{fruitId:local.id}}},
  session:{},world:{hero:{direction:'south'}},itemDefs:[],
  MareAkuma:{itemData:()=>local,activeSkills:()=>[],byId:id=>({id}),isZoan:()=>false},
  MareSpriteCombatV2:{fruits:{},preload(){}},MareRankA:{has:()=>false},
  MareCombatVfx:{data:{classHits:{},classSkills:{}},preload(){}},
  MareFruitBodyAura:{has:id=>supported.has(id),preload(id){requested.push(id);return pending();}}};
 vm.runInNewContext(source.slice(start,end)+';globalThis.warm=warmCombatImpactArt;',scope);
 assert.equal(scope.warm(actors),undefined,'cosmetic image decoding must not turn roster warming into an async gate');
 assert.deepEqual(requested,['akuma_yami_yami','akuma_mera_mera']);
 assert.equal(JSON.stringify(actors),original,'warming does not edit the confirmed roster');
 requested.length=0;local.id='akuma_hie_hie';scope.warm([]);
 assert.deepEqual(requested,['akuma_hie_hie'],'changing the local fruit warms its new material');
});

for(const outcome of ['pending','failed'])test('the war accepts roster updates while body aura transport is '+outcome,async()=>{
 const source=fs.readFileSync(require.resolve('../kingdom-war-ui.js'),'utf8');
 const start=source.indexOf('    async function read(){'),end=source.indexOf('    async function send(',start);
 assert(start>=0&&end>start);
 const requested=[],state={now:1000,me:{id:'self'},arena:{actors:[
  {id:'a',fruitId:'akuma_yami_yami'},{id:'b',fruitId:'akuma_mera_mera'},
  {id:'c',fruitId:'akuma_mera_mera'},{id:'d',fruitId:'akuma_beri_beri'}
 ],preview:[{id:'e',fruitId:'akuma_tori_phoenix'}]}};
 const original=JSON.stringify(state);let rendered=0,acknowledged=0;
 const session={data:{character:{id:'self'}},api:async url=>{assert.equal(url,'/v1/characters/self/kingdom-war');return state;}};
 const scope={root:{MareGameSession:session,MareFruitBodyAura:{has:id=>supported.has(id),
   preload(id){requested.push(id);return outcome==='pending'?pending():Promise.resolve(false);}}},
  flight:null,session:null,data:null,readyFor:null,preparingFor:null,actorPresentation:null,voyages:null,received:0,
  warmedForms:new Set(),performance:{now:()=>1000},render(){rendered++;},resultTracker:null,
  acknowledgeReady:async()=>{acknowledged++;},dialog:{open:true},message:{textContent:''},errors:{}};
 vm.runInNewContext(source.slice(start,end)+';globalThis.readRoster=read;',scope);
 const completed=await Promise.race([scope.readRoster().then(()=>true),new Promise(resolve=>setImmediate(()=>resolve(false)))]);
 assert.equal(completed,true,'an optional material cannot stall roster rendering or readiness');
 assert.deepEqual(requested,['akuma_yami_yami','akuma_mera_mera','akuma_tori_phoenix']);
 assert.equal(rendered,1);assert.equal(acknowledged,1);
 await scope.readRoster();
 assert.equal(requested.length,3,'polling unchanged fighters must not warm the same materials again');
 assert.equal(rendered,2);assert.equal(acknowledged,2);
 assert.equal(JSON.stringify(state),original);
});
