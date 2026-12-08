'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');
function load(name,globals){
 const start=source.indexOf('  function '+name+'('),end=source.indexOf('\n  function ',start+3);
 assert(start>=0&&end>start);
 vm.runInNewContext(source.slice(start,end)+';globalThis.run='+name+';',globals);
 return globals.run;
}
test('the online forge sends the selected star and anchor as instance IDs',async()=>{
 const calls=[],box={ONLINE_GAME:{},game:{forgeHistory:[{success:true}]},renderPanel(){},onlineItemCommand:async(action,payload)=>{calls.push({action,payload});return true;}};
 const run=load('performForgeOperation',box);
 await run({type:'upgrade',itemId:'weapon',expectedSeq:8,successItemId:'star',protectionItemId:'anchor'});
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),{action:'forge.execute',payload:{operation:{type:'upgrade',expectedSeq:8,itemId:'weapon',successItemId:'star',protectionItemId:'anchor'}}});
 await run({type:'upgrade',itemId:'weapon',expectedSeq:9});
 assert.deepEqual(Object.keys(calls[1].payload.operation).sort(),['expectedSeq','itemId','type']);
});
test('the inventory consumables filter includes all new forge and daily reward items',()=>{
 const run=load('itemCategory',{itemBase:item=>item,MareAkuma:{isFruit:()=>false},itemDefs:[]});
 for(const kind of ['forge-booster','berry-box','equipment-box'])assert.equal(run({kind,slot:'consumable'}),'consumables');
});
