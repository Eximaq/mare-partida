'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const species=[['den_den_mushi','Den Den Mushi','D','objectives'],['chouchou','Chouchou','D','vip_purchase'],['gonbe','Gonbe','C','fragments'],['hattori','Hattori','C','objectives'],['suu','Suu','B','objectives'],['karoo','Karoo','B','fragments'],['kung_fu_dugong','Dugongo Kung-Fu','A','fragments'],['salome','Salome','A','fragments'],['komachiyo','Komachiyo','S','fragments'],['onimaru','Onimaru','S','fragments']];
const catalog=species.map(([id,name,rank,kind])=>({id,name,rank,description:'Companheiro dos mares.',passive:{description:'Passiva própria.'},unlock:{kind}}));
catalog.find(pet=>pet.id==='onimaru').passive.pvpDescription='Reduz em 10% o dano recebido no PvP.';
catalog.find(pet=>pet.id==='den_den_mushi').passive.condition='Somente monstros da caçada normal do Mapa do Arquipélago.';
const context={MarePetRules:{catalog,byId:id=>catalog.find(p=>p.id===id)},Intl,console};
const source=path.join(__dirname,'../pet-ui.js');
if(fs.existsSync(source))vm.runInNewContext(fs.readFileSync(source,'utf8'),context);
const api=context.MarePetUI||{};
const state=()=>{assert.equal(typeof api.createState,'function','the Mascote controller is available');return api.createState();};
const snapshot=()=>({equippedId:null,passiveActive:true,mode:'pve',inCombat:false,entries:catalog.map(p=>({id:p.id,unlocked:false,eligible:false,source:null}))});

test('the complete collection is readable before the first unlock and without an online snapshot',()=>{
 const s=state(),m=api.model(null,s);
 assert.equal(m.rows.length,10);
 assert.equal(m.unlockedCount,0);
 assert.equal(m.connected,false);
 assert.equal(m.status.action.disabled,true);
 assert.equal(m.active,null);
});

test('unlock and equipment actions follow the server snapshot rather than client attributes',()=>{
 const data=snapshot(),s=state();s.selected='den_den_mushi';
 data.level=999;data.attributes={strength:999};data.entries[0].eligible=false;
 assert.equal(api.model(data,s).status.action.disabled,true);
 data.entries[0].eligible=true;
 assert.equal(api.model(data,s).status.action.type,'unlock');
 assert.equal(api.model(data,s).status.action.disabled,false);
 data.entries[0].unlocked=true;data.entries[0].eligible=false;
 assert.equal(api.model(data,s).status.action.type,'equip');
 data.equippedId='den_den_mushi';
 assert.equal(api.model(data,s).status.action.type,'unequip');
 data.inCombat=true;
 assert.equal(api.model(data,s).status.action.disabled,true);
});

test('exact fragment species uses usable count, preserving locked-item information',()=>{
 const data=snapshot(),s=state();s.selected='gonbe';
 Object.assign(data.entries[2],{fragments:{total:25,usable:19,required:20},eligible:false});
 const m=api.model(data,s);
 assert.equal(m.status.fragments.total,25);
 assert.equal(m.status.fragments.usable,19);
 assert.equal(m.status.fragments.locked,6);
 assert.equal(m.status.action.disabled,true);
 data.entries[2].fragments.usable=20;data.entries[2].eligible=true;
 assert.equal(api.model(data,s).status.action.disabled,false);
 data.entries[2].unlocked=true;
 assert.equal(api.model(data,s).status.action.type,'equip','an unlocked pet cannot consume fragments again');
});

test('two of three objectives preserves all alternatives without requiring the third',()=>{
 const data=snapshot(),s=state();s.selected='hattori';
 Object.assign(data.entries[3],{eligible:true,requirements:{level:{current:70,required:70,met:true},power:{current:30000,required:30000,met:true},complementary:{completed:2,required:2,objectives:[{id:'attribute',label:'Atributo principal',current:275,required:275,met:true},{id:'bounty',label:'Recompensa do cartaz',current:1750000,required:1750000,met:true},{id:'crew',label:'Nível da tripulação',current:0,required:4,met:false}]}}});
 const m=api.model(data,s);
 assert.equal(m.status.requirements.complementary.completed,2);
 assert.equal(m.status.requirements.complementary.objectives.length,3);
 assert.equal(m.status.action.disabled,false,'a solo character with two confirmed goals can unlock');
});

test('PvP keeps Hattori visible in the HUD while its passive is inactive',()=>{
 const data=snapshot(),s=state();
 data.entries[3].unlocked=true;data.equippedId='hattori';data.mode='pvp';data.passiveActive=false;
 const m=api.model(data,s);
 assert.equal(m.active.id,'hattori');
 assert.equal(m.passiveActive,false);
 assert.match(m.modeNotice,/PvP/);
 assert.equal(m.rows.filter(p=>p.state==='equipped').length,1);
});

test('Onimaru displays the server-confirmed PvP exception at ten percent',()=>{
 const data=snapshot(),s=state();
 data.entries[9].unlocked=true;data.equippedId='onimaru';data.mode='pvp';data.passiveActive=true;
 const m=api.model(data,s);
 assert.equal(m.passiveActive,true);
 assert.equal(m.mode,'pvp');
 assert.match(m.modeNotice,/10%/);
 assert.doesNotMatch(m.modeNotice,/inativa/);
});

test('an equipped hunting companion explains why its passive is inactive in another PvE mode',()=>{
 const data=snapshot(),s=state();data.entries[0].unlocked=true;data.equippedId='den_den_mushi';data.passiveActive=false;
 const m=api.model(data,s);
 assert.match(m.modeNotice,/inativa/);assert.match(m.modeNotice,/caçada normal/);
});

test('rank and accent-insensitive search filter the canonical species and clamp pagination',()=>{
 const s=state();s.query='kung fu';s.page=12;
 let m=api.model(snapshot(),s,{pageSize:4});
 assert.deepEqual(Array.from(m.rows,p=>p.id),['kung_fu_dugong']);
 assert.equal(m.page,0);assert.equal(m.pages,1);
 s.query='';s.rank='S';
 m=api.model(snapshot(),s,{pageSize:4});
 assert.deepEqual(Array.from(m.rows,p=>p.id),['komachiyo','onimaru']);
 s.rank='all';s.page=2;
 m=api.model(snapshot(),s,{pageSize:4});
 assert.deepEqual(Array.from(m.visible,p=>p.id),['komachiyo','onimaru']);
 assert.equal(m.pages,3);
});

test('VIP ownership never derives from a client VIP flag and remains usable after expiry',()=>{
 const data=snapshot(),s=state();s.selected='chouchou';data.vip=true;
 assert.equal(api.model(data,s).status.action.type,'vip');
 data.entries[1].unlocked=true;data.entries[1].source='vip_purchase';data.vip=false;
 assert.equal(api.model(data,s).status.action.type,'equip');
});
