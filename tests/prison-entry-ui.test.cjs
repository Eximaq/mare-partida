'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const P=require('../prison-system.js'),U=require('../voyage-ui.js');

test('the HUD permits an unlocked last floor at low level while keeping old reward access',()=>{
 const game={level:1,impelDown:{cleared:99,claimed:[1,2,3,4,5,6,7,8,9]}};
 const html=U.prison({system:P,game,floor:100,enemy:{floor:100,type:'cesar',name:'César'}});
 assert.match(html,/data-prison-floor="100" data-status="available"/);
 assert.doesNotMatch(html,/data-prison-enter disabled/);
 assert.doesNotMatch(html,/Nível de entrada|até o andar|exige nível|Nível \d+ necessário/);
 assert.match(html,/data-prison-claim="10"/);
 assert.match(html,/data-prison-floor="99" data-status="completed"/);
});

test('direct entry sends the intent regardless of level and leaves sequential validation to the server',()=>{
 const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const start=source.indexOf('  function enterImpelDown('),end=source.indexOf('\n  function startImpelFloor(',start);
 const messages=[],sent=[],box={MarePrison:P,game:{level:1},ONLINE_GAME:{},toast:message=>messages.push(message),onlineWorldCommand:(...args)=>sent.push(args)};
 vm.runInNewContext(source.slice(start,end)+';globalThis.enter=enterImpelDown;',box);
 box.enter(100);
 assert.equal(sent.length,1);assert.equal(sent[0][0],'prison.enter');assert.equal(sent[0][1].floor,100);
 assert.deepEqual(messages,[]);
});
