import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema} from '@mare/shared';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {authDatabase} from './auth-support.mjs';

async function actor(f:any,name:string){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id);
 const input=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(command:any)=>f.service.command(login.token,c.id,command);
 const act=async(action:string,payload:object={})=>send(await input(action,payload));
 await act('items.initialize');
 return {login,c,lease,read,input,send,act};
}

async function publicProfile(service:AuthService,viewer:any,owner:any){
 const result=await service.socialState(viewer.login.token,viewer.c.id,{view:'profile',targetId:owner.c.id});
 assert('character' in result);
 assert(result.character.publicProfile);
 return result.character.publicProfile as any;
}

test('free banners survive reconnect, stay owner scoped and retain equipment privacy without economic changes',()=>authDatabase(async f=>{
 const owner=await actor(f,'Capitão Azul'),viewer=await actor(f,'Visitante Verde');
 const before=await owner.read();
 assert.equal((await publicProfile(f.service,viewer,owner)).bannerId,'ocean');
 for(const profileBanner of ['ember','forest','ocean']){
  const request=await owner.input('profile.preferences',{profileBanner,hideItems:true});
  await assert.rejects(f.service.command(viewer.login.token,owner.c.id,request),{code:'character_not_found'});
  const result=await owner.send(request);
  assert.deepEqual(await owner.send(request),result,'network replay is idempotent');
  const view=await owner.read();
  assert.equal(view.profile.preferences.profileBanner,profileBanner);
  assert.equal(view.profile.preferences.hideItems,true);
  assert.equal(view.state.gold,before.state.gold);
  assert.equal(view.state.experience,before.state.experience);
  assert.deepEqual(view.originalInventory,before.originalInventory);
  const publicView=await publicProfile(f.service,viewer,owner);
  assert.equal(publicView.bannerId,profileBanner);
  assert.equal(publicView.equipmentHidden,true);
  assert.deepEqual(publicView.items,{});
  assert.equal('preferences' in publicView,false);
  assert.equal('accountId' in publicView,false);
  assert.equal('inventory' in publicView,false);
 }
 const fresh=new AuthService({pool:f.pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
 const restored=await fresh.onlineState(owner.login.token,owner.c.id);
 assert.equal(restored.profile?.preferences.profileBanner,'ocean');
 assert.equal((await viewer.read()).profile.preferences.profileBanner,undefined);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.profile_events WHERE character_id=$1',[owner.c.id])).rows[0].n,3);
 const request=await owner.input('profile.preferences',{profileBanner:'ember'});
 await f.pool.query("CREATE FUNCTION mare_game.fail_banner() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END $$; CREATE TRIGGER fail_banner BEFORE INSERT ON mare_game.profile_events FOR EACH ROW EXECUTE FUNCTION mare_game.fail_banner()");
 const saved=await owner.read();
 await assert.rejects(owner.send(request));
 assert.deepEqual((await owner.read()).profile,saved.profile,'failed persistence never changes the selected banner');
 assert.deepEqual((await owner.read()).state,saved.state);
}));

test('public title collection contains only titles unlocked by the target and follows the equipped selection',()=>authDatabase(async f=>{
 const owner=await actor(f,'Capitão dos Títulos'),viewer=await actor(f,'Outro Navegante');
 await f.pool.query('UPDATE mare_game.character_hierarchy SET tier=3 WHERE character_id=$1',[owner.c.id]);
 await f.pool.query("INSERT INTO mare_game.character_special_titles(character_id,title_id,label) VALUES($1,'beta-golden-age','Nome antigo'),($2,'private-fixture-title','Título de outro jogador')",[owner.c.id,viewer.c.id]);
 await owner.act('profile.title',{titleId:'beta-golden-age'});
 let profile=await publicProfile(f.service,viewer,owner);
 assert.deepEqual(profile.titles,{selected:'beta-golden-age',options:[
  {id:'hierarchy-1',label:'Pirata Novato',gold:false},
  {id:'hierarchy-2',label:'Pirata Promissor',gold:false},
  {id:'hierarchy-3',label:'Capitão Pirata',gold:false},
  {id:'beta-golden-age',label:'Membro da Era de Ouro',gold:true},
 ]});
 assert.equal(profile.title,'Membro da Era de Ouro');
 await assert.rejects(owner.act('profile.title',{titleId:'hierarchy-8'}),{code:'display_title_locked'});
 await owner.act('profile.title',{titleId:'hierarchy-2'});
 await owner.act('profile.preferences',{hideItems:true});
 profile=await publicProfile(f.service,viewer,owner);
 assert.equal(profile.titles.selected,'hierarchy-2');
 assert.equal(profile.titles.options.length,4);
 assert.equal(profile.title,'Pirata Promissor');
 assert.deepEqual(profile.items,{});
 await owner.act('contact.block',{targetId:viewer.c.id,blocked:true});
 await assert.rejects(publicProfile(f.service,viewer,owner),{code:'contact_blocked'});
}));
