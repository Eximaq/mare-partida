'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const acorn=require('acorn'),source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const parsed=acorn.parse(source,{ecmaVersion:'latest'});
function declaration(name){let match;function walk(node){if(!node||typeof node!=='object')return;if(node.type==='FunctionDeclaration'&&node.id.name===name){match=node;return;}for(const value of Object.values(node))if(Array.isArray(value))value.forEach(walk);else if(value&&typeof value==='object')walk(value);}walk(parsed);assert.ok(match,name+' is wired into the game');return source.slice(match.start,match.end);}
test('the shipped Character route mounts Mascote even before the first unlock and submits exact session commands',async()=>{
 const nodes=new Map(),calls=[],online={available:true,controlled:true,busy:false,pending:null,data:{character:{id:'player'},online:{pets:{equippedId:null,entries:[]}}}};
 const context={characterTab:'mascot',ONLINE_GAME:online,petUI:{},petScene:{interact:(...args)=>calls.push(args)},world:{time:4},game:{},
  $:id=>{if(!nodes.has(id))nodes.set(id,{classList:{toggle(){}},remove(){}});return nodes.get(id);},MareTalentUI:{unmount(){}},
  MarePetUI:{mount:(body,options)=>{context.options=options;context.body=body;}},onlineItemCommand:async(...args)=>{calls.push(args);return true;},openPanel:(...args)=>calls.push(args),renderCharacter:()=>assert.fail('Mascote must not fall back to attributes')};
 vm.runInNewContext(declaration('renderCharacterHub'),context);
 const body={};context.renderCharacterHub(body);assert.equal(context.body,body);assert.equal(nodes.get('dialogTitle').textContent,'Mascote');
 assert.equal(context.options.getSnapshot(),online.data.online.pets);assert.equal(context.options.isReady(),true);
 online.busy=true;assert.equal(context.options.isReady(),false);online.busy=false;
 await context.options.command('unlock','den_den_mushi');await context.options.command('unequip');context.options.viewVip();
 assert.deepEqual(calls.map(x=>JSON.parse(JSON.stringify(x))),[['pet.unlock',{petId:'den_den_mushi'}],['pet.unequip',{}],['kairoseki']]);
});
test('world followers use server equipment and owner visibility, including an explicit unequip',()=>{
 const peer={id:'peer',equippedPetId:'onimaru',x:90,y:80,petHidden:true};
 const context={ONLINE_GAME:{data:{character:{id:'self'},online:{pets:{equippedId:null},combatPreview:{equippedPetId:'komachiyo'}}}},game:{hp:30},world:{hero:{x:50,y:60}},session:{talents:{ultimate:{hidden:true}}}};
 vm.runInNewContext(declaration('worldPetOwners'),context);
 const owners=context.worldPetOwners([peer]);assert.equal(owners[0].equippedPetId,null,'explicit unequip must not fall back to stale equipment');
 assert.equal(owners[0].petHidden,true);assert.equal(owners[0].hp,30);assert.equal(owners[1],peer);
 context.ONLINE_GAME.data.online.pets.equippedId='suu';context.session.talents.ultimate.hidden=false;
 assert.equal(context.worldPetOwners([])[0].equippedPetId,'suu');assert.equal(context.worldPetOwners([])[0].petHidden,false);
});
