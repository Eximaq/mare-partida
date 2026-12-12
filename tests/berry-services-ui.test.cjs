const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const B=require('../berry-costs.js'),H=require('../haki-system.js'),P=H.progression;
function load(file,extra={}){const context=vm.createContext({console,MareBerryCosts:B,...extra});vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),context);return context;}

test('Haki and hierarchy previews display the exact Berry cost and block insufficient wallets',()=>{
 const haki=load('haki-ui.js',{MareHaki:H,MareHakiProgression:P,MareUI:{button:o=>`<button data-haki-invest ${o.disabled?'disabled':''}>${o.label}</button>`}});
 const defs=[H.book,...P.fragments];let g=H.migrate({level:50,gold:19999,inventory:[{id:'book',def:0}],equipment:{}});g=H.unlock(g,'book',defs).state;g.inventory.push({id:'f',def:1,qty:5});
 const html=haki.MareHakiUI.render(g,H.start(),{defs});assert.match(html,/20\.000 Berry/);assert.match(html,/19\.999/);assert.match(html,/data-haki-invest disabled/);
 const hierarchy=load('hierarchy-ui.js',{MareHierarchy:require('../hierarchy-system.js')});
 const game={name:'Marinheiro',factionId:'marine',hierarchyTier:1,level:20,gold:24999};
 const page=hierarchy.MareHierarchyUI?.render?.({game})??vm.runInContext('MareHierarchyUI.render('+JSON.stringify({game})+')',hierarchy);
 assert.match(page,/25\.000 Berry/);assert.match(page,/Berry insuficientes/);assert.match(page,/data-hierarchy-promote disabled/);
});

test('the Haki confirmation quotes both resources and refreshes the remaining Berry when the wallet changes',()=>{
 const context=load('operation-summary.js',{MareHakiProgression:P}),summary=context.MareOperationSummary;
 const defs=[H.book,...P.fragments];let g=H.migrate({level:50,gold:25000,inventory:[{id:'book',def:0}],equipment:{}});
 g=H.unlock(g,'book',defs).state;g.inventory.push({id:'fragment',def:1,qty:5});
 const before=structuredClone(g),quote=summary.haki(g,'coating',0,defs),berry=quote.costs.find(row=>row.name==='Berry');
 assert(berry,'the confirmation must disclose the paid Berry cost');assert.equal(quote.error,'');assert.equal(berry.needed,20000);assert.equal(berry.available,25000);assert.equal(berry.remaining,5000);
 assert.equal(quote.costs[0].needed,1);assert.match(quote.success,/Berry/);assert.deepEqual(g,before,'quoting never spends resources');
 const invested=P.invest(g,'coating',0,defs,()=>true);assert(invested.ok);assert.equal(invested.state.gold,berry.remaining);
 const changed=summary.haki({...g,gold:25001},'coating',0,defs);assert.notEqual(changed.fingerprint,quote.fingerprint);
 const poor=summary.haki({...g,gold:19999},'coating',0,defs);assert.match(poor.error,/Berry insuficientes/);
 assert.match(summary.haki(g,'coating',1,defs).error,/progresso mudou/);
});

test('the profession panel confirms an explicit price before sending a promotion intent',async()=>{
 const calls=[],listeners={},reset={textContent:''},host={innerHTML:'',addEventListener:(key,fn)=>listeners[key]=fn,removeEventListener(){},querySelector:()=>reset};
 const data={profession:'cook',level:1,experience:400,levelStartXp:0,nextLevelXp:400,promotion:{targetLevel:2,requiredXp:400,goldCost:5000,state:'ready'},choices:[{id:'cook',name:'Cozinheiro'}],daily:null};
 const payload={profession:data,crew:{group:null}},client={available:true,controlled:true,data:{online:{crewAvailable:true},character:{id:'fixture'}}};let confirm;
 const context=load('profession-panel.js',{performance:{now:()=>0},document:{hidden:false,addEventListener(){},removeEventListener(){}},addEventListener(){},removeEventListener(){},setInterval:()=>1,clearInterval(){}});
 const panel=context.MareProfessionPanel.create({client,read:async()=>payload,command:async(action,payload)=>{calls.push({action,payload});},confirm:(...args)=>{confirm=args;}});
 panel.open(host);panel.update(payload);
 assert.match(host.innerHTML,/5\.000 Berry/);assert.match(host.innerHTML,/data-profession-promote/);
 listeners.click({target:{closest:selector=>selector==='[data-profession-promote]'?{}:null}});assert.equal(calls.length,0);assert.match(confirm[1],/5\.000 Berry/);
 await confirm[2]();assert.equal(calls.length,1);assert.equal(calls[0].action,'crew.profession-promote');assert.equal(calls[0].payload.expectedLevel,1);assert.deepEqual(Object.keys(calls[0].payload),['expectedLevel']);panel.dispose();
});
