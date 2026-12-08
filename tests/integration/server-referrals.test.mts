import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import {test} from 'node:test';
import {characterCommandSchema} from '@mare/shared';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
import {advanceLevel} from '../../apps/game-server/src/characters/progression.js';
import {xpNeeded} from '../../apps/game-server/src/gameplay/character.js';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {authDatabase,setFixtureVip} from './auth-support.mjs';

test('verified referrals qualify once per account and deliver the three milestones once',()=>authDatabase(async({pool,service,vault,provider})=>{
  const origin='https://localhost:9443';
  const server=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service,vault,origin,cookieSeconds:3600})});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
  const cookie=(r:Response,name:string)=>r.headers.getSetCookie().find(v=>v.startsWith(name+'='))?.split(';')[0];
  const read=async(token:string)=>{
    const res=await fetch(base+'/v1/referrals',{headers:{cookie:'__Host-mare_session='+token}});
    assert.equal(res.status,200);
    return res.json();
  };
  async function signup(email:string,ref:string){
    const context=await fetch(base+'/v1/auth/csrf');
    const preauth=cookie(context,'__Host-mare_preauth')!;
    const {csrfToken}=await context.json();
    const start=await fetch(base+'/v1/auth/signup',{method:'POST',headers:{origin,cookie:preauth,'content-type':'application/json','x-csrf-token':csrfToken},body:JSON.stringify({email,password:'Fixture password only',ref})});
    assert.equal(start.status,202);
    const flow=cookie(start,'__Host-mare_flow')!;
    const callback=()=>fetch(base+'/v1/auth/callback?code=test-code',{headers:{cookie:preauth+'; '+flow},redirect:'manual'});
    const confirmed=await callback();
    assert.equal(confirmed.status,303);
    assert.equal((await callback()).status,400);
    return cookie(confirmed,'__Host-mare_session')!.split('=')[1]!;
  }
  const create=(token:string,name:string)=>service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
  async function character(token:string,name:string){
    const {id}=await create(token,name);
    const {epoch,token:lease}=await service.acquireControl(token,id);
    const prepare=async(action:string,payload:object={})=>characterCommandSchema.parse({
      action,payload,requestId:randomUUID(),expectedVersion:(await service.characterState(token,id)).version,control:{epoch,token:lease},
    });
    const send=(cmd:Awaited<ReturnType<typeof prepare>>)=>service.command(token,id,cmd);
    const act=async(action:string,payload:object={})=>send(await prepare(action,payload));
    return {id,act,prepare,send};
  }
  try {
    const inviter='inviter@example.invalid';
    let {token}=await service.login(inviter,'fixture');
    const captain=await character(token,'Capitã');
    await captain.act('items.initialize');
    const initial=await read(token);
    assert.deepEqual([initial.registered,initial.qualified,initial.claimed],[0,0,[]]);
    const link=new URL(initial.link);
    assert.equal(link.origin,origin);
    assert.equal(link.pathname,'/online/');
    const code=link.searchParams.get('ref')!;
    assert.match(code,/^[a-f0-9]{32}$/);
    await assert.rejects(captain.act('referral.claim',{milestone:5}),{code:'referral_not_qualified'});
    await signup(inviter,code);
    await provider.login('provider-only@example.invalid','fixture');
    await signup('provider-only@example.invalid',code);
    await signup('bad-link@example.invalid','0'.repeat(32));
    assert.equal((await read(token)).registered,0);

    await service.logout(token,'local');
    const guestEmail='guest-0@example.invalid';
    const guest=await signup(guestEmail,code);
    const first=await character(guest,'Convidado');
    await first.act('items.initialize');
    const getBoosts=async()=>(await service.onlineState(guest,first.id)).originalInventory!.inventory.filter(i=>getGameCatalog().items[i.def]?.kind==='drop-boost');
    const [boost]=await getBoosts();
    assert.ok(boost);
    assert.equal(boost.binding,'account');
    assert.equal(itemTradeRestriction(boost),'bound');
    await assert.rejects(first.act('items.sell',{itemId:boost.id}),{code:'item_protected'});
    await assert.rejects(first.act('items.initialize'),{code:'inventory_already_initialized'});
    await signup(guestEmail,code);
    assert.equal((await getBoosts()).length,1);
    await first.act('items.use-drop-boost',{itemId:boost.id});
    const shop=(await service.onlineState(guest,first.id)).kairosekiShop!;
    assert.ok(Math.abs(shop.dropBoostUntil-shop.serverNow-3_600_000)<10_000);
    assert.equal((await getBoosts()).length,0);

    const state=await service.characterState(guest,first.id);
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      const requestId=randomUUID();
      const experience=Array.from({length:19},(_,i)=>xpNeeded(i+1)).reduce((a,b)=>a+b,0);
      await client.query('UPDATE mare_game.character_progression SET experience=$2 WHERE character_id=$1',[first.id,experience]);
      await client.query("INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,repeat('a',64),'{}')",[first.id,requestId]);
      await advanceLevel(client,first.id,requestId,state);
      await client.query('COMMIT');
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
    assert.equal((await service.characterState(guest,first.id)).level,20);
    token=(await service.login(inviter,'fixture')).token;
    assert.deepEqual(await read(token),{...initial,registered:1,qualified:0});
    await pool.query('UPDATE mare_game.character_progression SET level=49 WHERE character_id=$1',[first.id]);
    assert.equal((await read(token)).qualified,0);
    await pool.query('UPDATE mare_game.character_progression SET level=50 WHERE character_id=$1',[first.id]);
    await pool.query('UPDATE mare_game.character_progression SET level=51 WHERE character_id=$1',[first.id]);
    await pool.query('UPDATE mare_game.character_progression SET level=49 WHERE character_id=$1',[first.id]);
    assert.deepEqual(await read(token),{...initial,registered:1,qualified:1});

    for(let i=1;i<20;i++){
      const binding=vault.preauth();
      const flow=await service.startFlow('signup','guest-'+i+'@example.invalid','Fixture password only',binding,code);
      const {token:guest}=await service.callback(flow.token,binding,'test-code');
      const {id}=await create(guest,'Marujo'+i);
      await pool.query('UPDATE mare_game.character_progression SET level=50 WHERE character_id=$1',[id]);
      if([5,10,20].includes(i+1))assert.equal((await read(token)).qualified,i+1);
    }
    const active=await character(token,'Capitã');
    await setFixtureVip(pool,active.id);
    const before=(await service.onlineState(token,active.id)).kairosekiShop!.vipUntil;
    const stock=(await service.onlineState(token,active.id)).originalInventory!;
    const fill=Array.from({length:250},()=>({...stock.inventory[0]!,id:randomUUID()}));
    await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[active.id,JSON.stringify(fill)]);
    await assert.rejects(active.act('referral.claim',{milestone:10}),{code:'inventory_full'});
    assert.deepEqual((await read(token)).claimed,[]);
    await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[active.id,JSON.stringify(stock.inventory)]);
    for(const milestone of [5,10,20]){
      const request=await active.prepare('referral.claim',{milestone});
      const [a,b]=await Promise.all([active.send(request),active.send(request)]);
      assert.deepEqual(a,b);
      await assert.rejects(active.act('referral.claim',{milestone}),{code:'referral_already_claimed'});
    }
    const after=await service.onlineState(token,active.id);
    assert.equal(after.kairosekiShop!.vipUntil,before+7*86_400_000);
    for(const materialId of ['epic_weapon_fragment','akuma_fragment_c']){
      const items=after.originalInventory!.inventory.filter(i=>i.materialId===materialId);
      assert.equal(items.length,1);
      assert.equal(items[0]!.quantity,20);
    }
    await service.logout(token,'local');
    assert.deepEqual(await read((await service.login(inviter,'fixture')).token),{...initial,registered:20,qualified:20,claimed:[5,10,20]});
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve=>server.close(()=>resolve()));
  }
}));
