'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const {validIntent,mergePartyMotion}=require('../apps/account-client/game-session.js');
const UI=require('../party-ui.js');
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444'];
const group=()=>({id:'party',leaderId:ids[0],targetPolicy:'lowest_hp',lootMemberId:ids[1],preparation:null,activity:{id:'room',kind:'hunt',destination:'dawn'},members:ids.map((id,i)=>({id,name:['Capitão Aurora','Maré Clara','Brisa','Cais'][i],level:50,power:1200+i*100,classId:['swordsman','mage','healer','gunner'][i],factionId:'pirate',hp:600,maxHp:1000,connected:true,ready:false,role:['tank','mage','support','dps'][i],autoFollow:i===1,inActivity:i!==1,appearance96:{body:'masculino'},equipment:{}}))});
const islands=[{id:'dawn',name:'Vila Dawn',region:'east-blue',minLevel:1,area:'beach'},{id:'shells',name:'Cidade das Conchas',region:'east-blue',minLevel:5,area:'shells'}];
function page(g=group(),context={}){
 const dom=new JSDOM(UI.render({group:g,invites:[]},{selfId:ids[0],available:true,busy:false,islands,dungeons:[],selection:{view:'management',kind:'hunt',huntId:'shells'},...context}));
 return {dom,doc:dom.window.document};
}

test('captain sees confirmed roles, target policy and loot recipient in the management view',t=>{
 const {dom,doc}=page();t.after(()=>dom.window.close());
 const pane=doc.querySelector('#party-pane-management');
 assert.ok(pane&&!pane.hidden,'management should be a selectable pane');
 assert.equal(doc.querySelectorAll('[data-party-setting="role"]').length,4);
 assert.deepEqual([...doc.querySelectorAll('[data-party-setting="role"]')].map(n=>n.value),['tank','mage','support','dps']);
 assert.equal(doc.querySelector('[data-party-setting="targetPolicy"]').value,'lowest_hp');
 assert.equal(doc.querySelector('[data-party-setting="lootMemberId"]').value,ids[1]);
 assert.equal(doc.querySelector('[data-party-setting="autoFollow"]').checked,false);
 assert.ok(doc.querySelector('#partyLootMember option[value="random"]'));
});

test('members can set their own automatic travel but cannot edit captain tactics or other roles',t=>{
 const g=group(),{dom,doc}=page(g,{selfId:ids[1]});t.after(()=>dom.window.close());
 const choices=[...doc.querySelectorAll('[data-party-setting]')];
 assert.equal(choices.length,7);
 for(const n of choices)assert.equal(n.disabled,n.dataset.partySetting!=='autoFollow');
 const follow=doc.querySelector('[data-party-setting="autoFollow"]');
 assert.equal(follow.checked,true);
 assert.equal(typeof UI.changeIntent,'function');
 follow.checked=false;
 assert.deepEqual(UI.changeIntent(follow),{action:'party.preferences',payload:{autoFollow:false}});
 assert.equal(UI.changeIntent(doc.querySelector('[data-party-setting="role"]')),null);
});

test('management controls emit only canonical server intents and are disabled during reconciliation',t=>{
 const {dom,doc}=page();t.after(()=>dom.window.close());
 assert.equal(typeof UI.changeIntent,'function');
 const cases=[['role','support',{action:'party.member',payload:{memberId:ids[0],role:'support'}}],['targetPolicy','same',{action:'party.configure',payload:{targetPolicy:'same'}}],['lootMemberId','',{action:'party.configure',payload:{lootMemberId:null}}]];
 for(const [field,value,want]of cases){const n=doc.querySelector('[data-party-setting="'+field+'"]');n.value=value;const intent=UI.changeIntent(n);assert.deepEqual(intent,want);assert.equal(validIntent(intent.action,intent.payload),true);}
 const locked=page(group(),{busy:true});t.after(()=>locked.dom.window.close());
 assert.equal(locked.doc.querySelectorAll('[data-party-setting]:not(:disabled)').length,0);
 for(const n of locked.doc.querySelectorAll('[data-party-setting]'))assert.equal(UI.changeIntent(n),null);
});

test('client rejects malformed tactics, spoofed preference ownership and unrelated payload keys',()=>{
 for(const [action,payload]of [['party.configure',{targetPolicy:'varied'}],['party.configure',{targetPolicy:'same',lootMemberId:ids[2]}],['party.configure',{lootMemberId:'random'}],['party.configure',{lootMemberId:null}],['party.member',{memberId:ids[1],role:'tank'}],['party.preferences',{autoFollow:true}],['party.rejoin',{}]])assert.equal(validIntent(action,payload),true,action);
 for(const [action,payload]of [['party.configure',{}],['party.configure',{targetPolicy:'execute'}],['party.configure',{lootMemberId:'outsider'}],['party.configure',{targetPolicy:'same',gold:999}],['party.member',{memberId:ids[1],role:'admin'}],['party.preferences',{autoFollow:true,memberId:ids[0]}],['party.preferences',{autoFollow:'true'}],['party.rejoin',{roomId:'room'}]])assert.equal(validIntent(action,payload),false,action);
});

test('active parties can prepare another map and detached members can return without leaving the group',t=>{
 const g=group(),captain=page(g,{selection:{view:'adventure',kind:'hunt',huntId:'shells'}});t.after(()=>captain.dom.window.close());
 const prepare=captain.doc.querySelector('[data-party-action="prepare"]');assert.ok(prepare&&!prepare.disabled,'active group must be able to prepare the next map');
 const peer=page(g,{selfId:ids[1],selection:{view:'adventure',kind:'hunt',huntId:'shells'}});t.after(()=>peer.dom.window.close());
 const rejoin=peer.doc.querySelector('[data-party-action="rejoin"]');assert.ok(rejoin&&!rejoin.disabled,'detached member can return to the same party');
 assert.equal(peer.doc.querySelectorAll('[data-party-action="create"]').length,0);
 assert.ok(peer.doc.querySelector('[data-party-action="leave"]'),'leaving the group remains an explicit separate choice');
});

test('detached original dungeon participants can request the same group while the server validates the encounter',t=>{
 const g=group();g.activity={id:'dungeon-room',kind:'dungeon',destination:'morgan'};
 const {dom,doc}=page(g,{selfId:ids[1],selection:{view:'adventure',kind:'dungeon',dungeonId:'morgan'},dungeons:[{id:'morgan',name:'Capitão Morgan',level:1}]});t.after(()=>dom.window.close());
 const rejoin=doc.querySelector('[data-party-action="rejoin"]');
 assert.ok(rejoin&&!rejoin.disabled,'dungeon return must remain available without recreating the party');
 assert.match(doc.querySelector('#partyCompactHelp').content.textContent,/baú/,'help explains the pending chest boundary');
});

test('party travel failures explain original dungeon membership, pending chests and finished encounters',()=>{
 require('../apps/account-client/game-ui.js');
 const messages={party_rejoin_unavailable:/atividade|particip/i,party_dungeon_reward_pending:/baú/i,party_dungeon_finished:/terminou|encerrad/i,party_member_missing:/membro|grupo/i};
 for(const [code,pattern]of Object.entries(messages))assert.match(globalThis.MareOnlineGameUI.message({code}),pattern,code);
});

test('compact roster preserves portraits, readable values and presence separately from combat role',t=>{
 const g=group();g.members[0].name='<img src=x onerror=bad>';
 const dom=new JSDOM(UI.compact(g,false));t.after(()=>dom.window.close());const doc=dom.window.document;
 assert.equal(doc.querySelectorAll('canvas[data-party-portrait]').length,4);
 assert.equal(doc.querySelectorAll('img[onerror]').length,0);
 const member=doc.querySelector('[data-party-member="'+ids[1]+'"]');
 assert.ok(member.querySelector('.party-role')?.textContent.includes('Mago'));
 assert.match(member.querySelector('.party-status').textContent,/Fora do mapa/);
 assert.match(member.querySelector('[data-party-hp]').textContent,/600.*1.000/);
 assert.match(member.querySelector('.party-member-stats').textContent,/1.300/);
});

test('motion refresh carries current settings and activity membership while preserving full appearance',()=>{
 const g=group(),motion={...g,members:g.members.map(m=>({id:m.id,hp:550,role:'dps',autoFollow:false,inActivity:true}))};
 const merged=mergePartyMotion({group:g,invites:[]},{group:motion});
 assert.equal(merged.group.members[1].inActivity,true);assert.equal(merged.group.members[1].role,'dps');
 assert.deepEqual(merged.group.members[1].appearance96,{body:'masculino'});
 assert.deepEqual(merged.group.members[1].equipment,{});
});

test('party portrait adapter reuses cached social crops and skips collapsed or closed panels',t=>{
 const dom=new JSDOM('<section id="partyCompact">'+UI.compact(group(),false)+'</section><section class="hidden"><canvas data-party-portrait="'+ids[0]+'"></canvas></section>',{runScripts:'outside-only'});t.after(()=>dom.window.close());
 const code=fs.readFileSync(path.join(__dirname,'..','game.js'),'utf8');
 const start=code.indexOf('  function drawPartyPortraits(){'),end=code.indexOf('  function updatePartyUI(){',start);
 const draws=[];
 dom.window.ONLINE_GAME={data:{online:{party:{group:group()}}}};
 dom.window.drawContactPortrait=(canvas,member)=>{draws.push([canvas,member.id]);return true;};
 dom.window.HTMLCanvasElement.prototype.getContext=()=>({clearRect(){}});
 dom.window.partyPortraitRenderer=null;dom.window.world={time:0};
 dom.window.MarePlayerVisual={create:()=>({draw(){}}),portraitPlayer:player=>player};
 dom.window.eval(code.slice(start,end)+'\nwindow.paintParty=drawPartyPortraits;');
 dom.window.paintParty();assert.equal(draws.length,4);
 dom.window.document.querySelector('.party-compact-members').hidden=true;
 dom.window.paintParty();assert.equal(draws.length,4,'collapsed party must not redraw offscreen portraits');
});
