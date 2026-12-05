'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=path.join(__dirname,'../event-notifications.js');
const UI=fs.existsSync(source)?require(source):{};
const openedAt=Date.parse('2026-12-07T00:00:00.000Z');
const expiresAt=openedAt+10000;
const notice={id:'weekly-akainu-2026-12-07',eventType:'weekly-boss',bossId:'akainu',title:'Akainu',phase:'active',openedAt,expiresAt,destination:'weekly-boss',label:'Evento aberto',actionLabel:'Ver evento',available:true};

test('a login four seconds after opening receives only the remaining six seconds',()=>{
 assert.equal(typeof UI.model,'function','The HUD must derive announcements from the server snapshot.');
 const payload={serverNow:openedAt+4000,items:[notice]};
 assert.deepEqual(UI.model(payload,payload.serverNow).map(x=>x.id),['weekly-akainu-2026-12-07']);
 assert.deepEqual(UI.model(payload,expiresAt-1).map(x=>x.id),['weekly-akainu-2026-12-07']);
 assert.deepEqual(UI.model(payload,expiresAt),[]);
 assert.equal(payload.items[0].expiresAt,openedAt+10000);
});

test('a login or reconnect after ten seconds cannot replay an opening while its HUD badge remains available',()=>{
 const payload={serverNow:openedAt+10001,items:[notice],badges:{weeklyBoss:1}};
 assert.deepEqual(UI.model(payload),[]);
 assert.deepEqual(UI.model({...payload,serverNow:openedAt+60000}),[]);
 assert.equal(payload.badges.weeklyBoss,1,'the short banner expiry cannot consume the normal availability badge');
});

test('ending a fight keeps its announcement until its original expiry, with the closed server state',()=>{
 const closed={...notice,phase:'finished',label:'Evento encerrado',actionLabel:'Ver evento',available:false};
 const result=UI.model({serverNow:openedAt+4000,items:[closed]},openedAt+4000);
 assert.equal(result.length,1);
 assert.equal(result[0].available,false);
 assert.equal(result[0].label,'Evento encerrado');
 assert.equal(result[0].expiresAt,expiresAt);
});

test('all concurrent public events remain distinct while duplicate IDs are reconciled',()=>{
 const valley={...notice,id:'valley',eventType:'god-valley',destination:'god-valley',title:'God Valley',openedAt:openedAt+1000};
 const closed={...notice,phase:'finished',available:false,label:'Evento encerrado'};
 const result=UI.model({serverNow:openedAt+2000,items:[notice,valley,closed]},openedAt+2000);
 assert.deepEqual(result.map(x=>x.id),['valley','weekly-akainu-2026-12-07']);
 assert.equal(result.find(x=>x.id===notice.id).available,false);
});

test('future, invalid and expired announcements never become a clickable fake opening',()=>{
 const payload={serverNow:openedAt,items:[
  {...notice,id:'future',openedAt:openedAt+1000},
  {...notice,id:'expired',expiresAt:openedAt},
  {...notice,id:'bad-time',expiresAt:'tomorrow'},
  {...notice,id:'bad-route',destination:'javascript:alert(1)'},
  {...notice,id:'empty-title',title:''}
 ]};
 assert.deepEqual(UI.model(payload,openedAt),[]);
 assert.deepEqual(UI.model(null,openedAt),[]);
});
