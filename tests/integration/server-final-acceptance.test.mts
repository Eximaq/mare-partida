import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {authDatabase} from './auth-support.mjs';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';
import {characterCommandSchema} from '@mare/shared';
import {tickWorldBattles} from '../../apps/game-server/src/characters/battle.js';
const require=createRequire(import.meta.url),A=require('../../character-appearance.js'),T=require('../../talent-system.js');
async function actor(f:any,cls='sword'){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture'),c=await f.service.createCharacter(login.token,{name:'Navegante '+randomUUID().slice(0,8),classId:cls,factionId:'pirate'}),lease=await f.service.acquireControl(login.token,c.id),read=()=>f.service.onlineState(login.token,c.id);
 const input=async(action:string,payload:any={})=>characterCommandSchema.parse({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}}),send=async(action:string,payload:any={})=>f.service.command(login.token,c.id,await input(action,payload));
 await send('items.initialize');await send('world.initialize');await send('battle.start');return{login,c,lease,read,input,send};
}
test('every command rejects injected authority, foreign character, absent CSRF and obsolete controller',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),ids=['items.equip','items.sell','items.open-box','items.use-xp-boost','items.store','items.withdraw','fruit.register','haki.unlock','dungeon.acknowledge','attributes.reset','talents.reset'],empty=['state.sync','journey.begin','hunt.begin','hunt.claim','combat.begin','combat.attack','combat.claim','items.initialize','items.buy-coby','items.buy-transfer-medal','potions.buy','potions.use','world.initialize','world.stop','world.return','battle.start','battle.first','haki.cast','profession.daily.start','dailyLogin.claim'];
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '1 day'");
 const coliseu=await f.service.coliseu(a.login.token,a.c.id);
 const values:any=Object.fromEntries([...ids.map(k=>[k,{itemId:'fixture-owned-item'}]),...empty.map(k=>[k,{}])]);Object.assign(values,{
  'kairoseki.buy':{product:'vip-7d'},'items.use-drop-boost':{itemId:'fixture-owned-item'},
  'swords.activate':{swordId:'kibarachi'},'cosmetics.claim-demo':{},
  'cosmetics.equip':{cosmeticId:'east-blue-hat'},'cosmetics.unequip':{slot:'head'},
 'profile.appearance':{appearance:A.defaults},'profile.preferences':{hideItems:true},'fruit.cast':{key:'1'},'fruit.transform':{enabled:true},'fruit.move':{x:10,y:10},'hierarchy.promote':{expectedTier:1},'haki.invest':{nodeId:'coating',expectedSeq:0},'haki.configure':{branch:'armament',enabled:true},'haki.toggle':{branch:'armament'},'dungeon.enter':{dungeonId:'alvida'},'dungeon.claim':{dungeonId:'alvida'},'dungeon.craft':{expectedSeq:0},'prison.prepare':{floor:1},'prison.enter':{floor:1},'prison.claim':{floor:5},'achievement.claim':{achievementId:'kills-0'},'talents.commit':{build:T.empty()},'attributes.allocate':{allocation:{strength:1,dexterity:0,vitality:0,intelligence:0,spirit:0}},'inventory.buy':{itemId:'training-weapon-v1',quantity:1},'inventory.sell':{itemId:'training-weapon-v1',quantity:1},'equipment.equip':{itemId:'training-weapon-v1'},'equipment.unequip':{slot:'weapon'},'items.unequip':{slot:'weapon'},'items.lock':{itemId:'fixture-owned-item',locked:true},'forge.execute':{operation:{type:'upgrade',itemId:'fixture-owned-item',expectedSeq:0}},'world.move':{x:10,y:10},'world.travel':{islandId:'dawn'},'battle.auto':{enabled:true},'battle.target':{targetId:null},'battle.skill':{index:0},'contract.claim':{contractId:'crab'},'party.create':{},'party.leave':{},'party.invite':{name:'Navegante'},'party.respond':{inviteId:randomUUID(),accept:true},'party.kick':{memberId:randomUUID()},'party.promote':{memberId:randomUUID()},'party.prepare':{kind:'hunt',destination:'dawn'},'party.ready':{nonce:randomUUID(),ready:true},'party.start':{nonce:randomUUID()}});
 Object.assign(values,{
  'attributes.build':{profile:'sword',automatic:false},'attributes.distribute':{profile:'sword',count:1},
  'profession.daily.finish':{attemptId:randomUUID(),actions:[{type:'seal'}]},
  'coliseu.execute':{op:'challenge',hallId:coliseu.hall!.id,opponentId:coliseu.opponents[0]!.id},'godValley.execute':{op:'register'},'war.execute':{op:'presence'},
  'referral.claim':{milestone:5},'lobby.channel':{channelId:1},'profile.title':{titleId:'beta-golden-age'},
  'profile.change-class':{itemId:'fixture-owned-item',classId:'brawler'},'profile.change-faction':{itemId:'fixture-owned-item',factionId:'marine'},
  'items.lock-batch':{itemIds:['fixture-owned-item'],locked:true},'items.sell-batch':{items:[{itemId:'fixture-owned-item',quantity:1,unitPrice:1}]},
  'crew.create':{name:'Maré Azul',tag:'MA',flag:'1'.repeat(1024),policy:'open',minLevel:1},
  'crew.rename':{name:'Nova Maré'},'crew.flag':{flag:'2'.repeat(1024)},
  'crew.join':{crewId:randomUUID()},'crew.apply':{crewId:randomUUID()},'crew.invite':{name:'Navegante'},
  'crew.respond':{requestId:randomUUID(),accept:true},'crew.recruitment':{policy:'approval',minLevel:20},
  'crew.role':{memberId:randomUUID(),role:'officer'},'crew.transfer':{memberId:randomUUID()},'crew.kick':{memberId:randomUUID()},
  'crew.leave':{},'crew.dissolve':{confirmed:true},'crew.donate':{amount:100},'crew.upgrade':{facility:'hull',expectedLevel:1},
  'crew.profession':{profession:'navigator'},
  'crew.claim-coins':{missionId:randomUUID()},'crew.buy-fragment':{},'crew.appearance':{appearance:'classic'},
  'chronicles.execute':{op:'leave'},'duel.execute':{op:'leave'},
  'fruit.awaken':{fruitId:'akuma_mera_mera',expectedTier:1},
  'items.split':{itemId:'fixture-owned-item',quantity:1},'items.merge':{itemId:'fixture-owned-item'},
  'party.configure':{targetPolicy:'lowest_hp'},'party.member':{memberId:b.c.id,role:'mage'},
  'party.preferences':{autoFollow:true},'party.rejoin':{},
  'profession.daily.step':{attemptId:randomUUID(),sequence:0,action:{type:'place',slot:0,item:'iron'}},
  'profile.rename':{name:'Novo Nome'},
  'weeklyBoss.execute':{op:'test'},
  'friend.request':{targetId:b.c.id},'friend.remove':{targetId:b.c.id},'friend.respond':{requestId:randomUUID(),accept:true},'friend.cancel':{requestId:randomUUID()},
  'contact.block':{targetId:b.c.id,blocked:true},'message.send':{targetId:b.c.id,body:'Olá'},'message.read':{targetId:b.c.id,throughId:'1'},
  'mail.read':{mailId:randomUUID()},'mail.claim':{mailId:randomUUID()},'mail.archive':{mailId:randomUUID()},'mail.claim-all':{},'mail.archive-claimed':{},
  'trade.invite':{targetId:b.c.id},'trade.respond':{tradeId:randomUUID(),accept:true},'trade.cancel':{tradeId:randomUUID()},
  'trade.offer':{tradeId:randomUUID(),expectedOfferVersion:1,itemId:'fixture-owned-item',quantity:1},'trade.lock':{tradeId:randomUUID(),expectedOfferVersion:1,locked:true},
  'trade.confirm':{tradeId:randomUUID(),expectedOfferVersion:1},
  'market.execute':{kind:'market_publish',itemId:'fixture-owned-item',quantity:1,mode:'direct',price:100,hours:24},
 });
 const expected=characterCommandSchema.options.flatMap(s=>{const a:any=s.shape.action;return a.options??[a.value];});assert.deepEqual(Object.keys(values).sort(),expected.sort(),'new actions must be added to the adversarial matrix');
 const invalidValues:any={
  'attributes.reset':{itemId:''},'talents.reset':{},'potions.buy':{quantity:0},
  'profession.daily.start':{profession:'navigator'},'profession.daily.finish':{attemptId:randomUUID(),actions:[]},
  'dailyLogin.claim':{dayKey:'2026-12-09'},'coliseu.execute':{op:'claim',seasonId:'unknown'},
  'godValley.execute':{op:'buy',branch:'conqueror'},'war.execute':{op:'attack',territory:'dawn'},
  'referral.claim':{milestone:1},'lobby.channel':{channelId:0},'profile.title':{titleId:'invalid title'},
  'profile.change-class':{itemId:'fixture-owned-item',classId:'pirate'},'profile.change-faction':{itemId:'fixture-owned-item',factionId:'sword'},
  'items.buy-coby':{quantity:2},'items.buy-transfer-medal':{quantity:2},'items.store':{itemIds:[]},'items.withdraw':{itemId:''},
 };
 const server=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9443',cookieSeconds:3600})});server.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${(server.address() as any).port}`,before=await a.read();
 const post=async(v:any,id:string,csrf=true)=>{const r=await fetch(base+`/v1/characters/${id}/commands`,{method:'POST',headers:{'content-type':'application/json',origin:'https://localhost:9443',cookie:`__Host-mare_session=${a.login.token}`,...(csrf?{'x-csrf-token':f.vault.csrf(a.login.token)}:{})},body:JSON.stringify(v)});await r.arrayBuffer();return r.status;};
 try{await f.service.acquireControl(a.login.token,a.c.id,a.lease.epoch);for(const [action,payload]of Object.entries(values)){
 const v=await a.input(action,payload);for(const k of ['ownerId','accountId','characterId','gold','xp','damage','hp','now','cooldown','reward','rng'])assert(!characterCommandSchema.safeParse({...v,payload:{...payload as any,[k]:999}}).success,action+':'+k);
 assert.equal(await post(v,a.c.id,false),403,action+' CSRF');assert.equal(await post(v,b.c.id),404,action+' foreign');assert.equal(await post({...v,payload:{...payload as any,ownerId:a.c.id}},a.c.id),400,action+' injection');assert.equal(await post(v,a.c.id),409,action+' stale control');
 if(invalidValues[action]){const malformed={...v,payload:invalidValues[action]};assert(!characterCommandSchema.safeParse(malformed).success,action+' malformed payload');assert.equal(await post(malformed,a.c.id),400,action+' malformed payload');}
 }const after=await a.read();assert.deepEqual(after.state,before.state);assert.deepEqual(after.originalInventory,before.originalInventory);console.log(JSON.stringify({adversarialActions:expected.length,deniedRequests:expected.length*4+Object.keys(invalidValues).length,authorityFields:expected.length*11,malformedPayloads:Object.keys(invalidValues).length}));
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
}));
test('twelve original worlds advance together without starvation, double reward or expired-controller progress',async()=>authDatabase(async f=>{
 const actors=[];for(let i=0;i<12;i++){const a=await actor(f,['sword','brawler','gunner','rogue','cyborg','strategist','healer'][i%7]);await a.send('world.travel',{islandId:'dawn'});const b=(await a.read()).battle,m=b.mobs.find((m:any)=>m.spawnId==='beach-corsarios-1');assert(m);m.patrolTarget={x:1509.7901182151293,y:1594.6806719081092};m.patrolClock=8;await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[a.c.id,JSON.stringify(b)]);actors.push(a);}
 const times=[];for(let i=0;i<4;i++){
  await f.pool.query("UPDATE mare_game.character_battles SET tick_at=clock_timestamp()-interval '300 milliseconds'");const start=performance.now();assert.equal(await tickWorldBattles(f.pool),12);times.push(Math.round(performance.now()-start));
 }
 for(const a of actors){const o=await a.read();assert(o.battle.metrics.seconds>=1.2-1e-9,JSON.stringify({seconds:o.battle.metrics.seconds,times}));assert.equal(o.battle.mobs.length,14);assert.equal(o.state.gold,'120');}
 await Promise.all(actors.map(a=>f.service.logout(a.login.token,'all')));const before=(await f.pool.query('SELECT character_id,simulation FROM mare_game.character_battles ORDER BY character_id')).rows;assert.equal(await tickWorldBattles(f.pool),0);assert.deepEqual((await f.pool.query('SELECT character_id,simulation FROM mare_game.character_battles ORDER BY character_id')).rows,before);
 console.log(JSON.stringify({worlds:12,monsters:168,batches:4,maxBatchMs:Math.max(...times),averageBatchMs:Math.round(times.reduce((a,b)=>a+b,0)/times.length)}));
}));

test('navigation upgrade reanchors only known maps and preserves all other rows',async()=>authDatabase(async f=>{
 const {readFile}=await import('node:fs/promises'),a=await actor(f),b=await actor(f),old='76e9e8b995af3a5fcdbd12e34a8d4b280ac276c95e59f3e42e0a81a4825806b5';
 const world=require('../../world-catalog.cjs').load();
 await f.pool.query("UPDATE mare_game.character_world SET rules_hash=$2,x=1450,y=1500,path='[{\"x\":1500,\"y\":1500}]',speed=100,motion_until=started_at+interval '1 second' WHERE character_id=$1",[a.c.id,old]);
 await f.pool.query('UPDATE mare_game.character_world SET rules_hash=$2 WHERE character_id=$1',[b.c.id,'f'.repeat(64)]);
 const tables=(await f.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='mare_game' ORDER BY tablename")).rows.map(r=>r.tablename);
 const snapshot=async()=>{const out:Record<string,any[]>={};for(const t of tables){assert.match(t,/^[a-z_]+$/);const order=t==='character_world'?'t.character_id':'to_jsonb(t)::text';out[t]=(await f.pool.query(`SELECT to_jsonb(t) row FROM mare_game.${t} t ORDER BY ${order}`)).rows.map(r=>r.row);}return out;};
 const expected=await snapshot(),known=expected.character_world!.find(row=>row.character_id===a.c.id);
 Object.assign(known,world.maps.lobby.spawn,{rules_hash:'a24fd0cc9dd735b8be11a4103dc358877599de95a45c8c0036b841c254e5f6c8',path:[],speed:0,motion_until:known.started_at});
 const migrations=['0030_navigation_broadphase.sql','0031_navigation_terminal_edges.sql','0033_navigation_memo.sql','0034_navigation_open_mask.sql','0035_skypiea_catalog.sql','0036_skypiea_map_refresh.sql','0041_progression_hud_balance.sql','0052_world_map_exports.sql','0053_syrup_boundary.sql','0061_skypiea_multi_maps.sql','0062_enies_lobby.sql','0063_late_archipelago.sql'];
 const sql=(await Promise.all(migrations.map(name=>readFile(new URL('../../apps/game-server/migrations/'+name,import.meta.url),'utf8')))).join('\n');
 const swords=await readFile(new URL('../../apps/game-server/migrations/0064_sword_compendium.sql',import.meta.url),'utf8');
 const swordWorld=swords.match(/UPDATE mare_game\.character_world[\s\S]*?;/)?.[0];
 assert(swordWorld,'The arena migration includes its navigation compatibility step');
 const skypiea=await readFile(new URL('../../apps/game-server/migrations/0065_skypiea_celestial_map.sql',import.meta.url),'utf8');
 const arrival=await readFile(new URL('../../apps/game-server/migrations/0066_skypiea_hd_arrival.sql',import.meta.url),'utf8');
 const loguetown=await readFile(new URL('../../apps/game-server/migrations/0067_loguetown_hd_map.sql',import.meta.url),'utf8');
 const arlong=await readFile(new URL('../../apps/game-server/migrations/0068_arlong_park_hd_map.sql',import.meta.url),'utf8');
 const baratie=await readFile(new URL('../../apps/game-server/migrations/0069_baratie_hd_map.sql',import.meta.url),'utf8');
 const syrup=await readFile(new URL('../../apps/game-server/migrations/0070_syrup_hd_map.sql',import.meta.url),'utf8');
 const rare=await readFile(new URL('../../apps/game-server/migrations/0071_rare_island_hd_map.sql',import.meta.url),'utf8');
 const dawn=await readFile(new URL('../../apps/game-server/migrations/0072_dawn_village_hd_map.sql',import.meta.url),'utf8');
 const conchas=await readFile(new URL('../../apps/game-server/migrations/0073_conchas_marine_hd_map.sql',import.meta.url),'utf8');
 const orange=await readFile(new URL('../../apps/game-server/migrations/0074_orange_town_hd_map.sql',import.meta.url),'utf8');
 const alabasta=await readFile(new URL('../../apps/game-server/migrations/0075_alabasta_desert_hd_map.sql',import.meta.url),'utf8');
 const alubarna=await readFile(new URL('../../apps/game-server/migrations/0076_alubarna_city_hd_map.sql',import.meta.url),'utf8');
 const bossArena=await readFile(new URL('../../apps/game-server/migrations/0077_boss_arena_hd_map.sql',import.meta.url),'utf8');
 const marineford=await readFile(new URL('../../apps/game-server/migrations/0078_marineford_hd_map.sql',import.meta.url),'utf8');
 const currentSql=[sql,swordWorld,skypiea,arrival,loguetown,arlong,baratie,syrup,rare,dawn,conchas,orange,alabasta,alubarna,bossArena,marineford].join('\n');
 await f.pool.query(currentSql);assert.deepEqual(await snapshot(),expected);
 await f.pool.query(currentSql);assert.deepEqual(await snapshot(),expected);
 // Replay later world signature updates before using the current runtime.
 for(const file of ['0082_impel_down_hd_map.sql','0094_east_blue_modular_maps.sql','0101_good_valley_map.sql','0125_navigation_origin_escape.sql','0130_chronicles.sql']){
  const source=await readFile(new URL('../../apps/game-server/migrations/'+file,import.meta.url),'utf8');
  const steps=source.match(/UPDATE mare_game\.character_world\s+SET rules_hash\s*=[\s\S]*?;/g);
  assert(steps?.length,file);
  await f.pool.query(steps.join('\n'));
 }
 known.rules_hash=world.rulesHash;
 assert.deepEqual(await snapshot(),expected);
 await a.read();await assert.rejects(b.read(),{code:'world_rules_changed'});
}));
