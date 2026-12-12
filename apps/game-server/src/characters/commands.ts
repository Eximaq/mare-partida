import {executeChronicles,assertChroniclesAllowed} from './chronicles.js';
import {lockChronicles} from './chronicles-store.js';
import {assertKingdomWarAllowed,executeKingdomWar} from './kingdom-war.js';
import {assertColiseuAllowed,executeColiseu} from './coliseu.js';
import {assertDuelAllowed,executeDuel,mutateDuelCombat} from './duel.js';
import {authorizeWeeklyBoss,lockWeeklyBoss,weeklyRoom} from './weekly-boss-store.js';
import {executeWeeklyBoss} from './weekly-boss.js';
import {assertGodValleyAllowed,executeGodValley,mutateGodValleyCombat} from './god-valley.js';
import {executeSocialContact,type SocialContactCommand} from './social-contacts.js';
import {executeMarket} from './market.js';
import {executeSocialMail} from './mail.js';
import {activateSword} from './sword-collection.js';
import {mutateTrade,cancelBlockedTrade} from './trade.js';
import {isPartyAction,mutateParty,mutatePartyWorld} from './party.js';
import {executeCrew} from './crew.js';
import {chooseProfession,promoteProfession} from './crew-professions.js';
import {executeProfessionDaily} from './profession-daily.js';
import {lockParty} from './party-store.js';
import {ensureLobbyChannel} from './lobby-channels.js';
import {selectDisplayTitle} from './display-titles.js';
import {mutateProfile} from './profile.js';
import {isCosmeticCommand,mutateCosmetics} from './cosmetics.js';
import {registerFruit,mutateFruit} from './fruits.js';
import {promoteHierarchy} from './hierarchy.js';
import {isHakiAction,mutateHaki} from './haki.js';
import {isDungeonAction,mutateDungeon} from './dungeons.js';
import {isPrisonAction,mutatePrison} from './prison.js';
import {claimAchievement,observeServerAchievements,permanentAchievementPower} from './achievements.js';
import {mutateTalents} from './talents.js';
import {isWorldAction,mutateWorld} from './world.js';
import {claimContract} from './contracts.js';
import {readBerryReceipt} from './berry-economy.js';
import {claimDailyLogin} from './daily-login.js';
import {isBattleAction,mutateBattle,readBattle} from './battle.js';
import {buyCobyVisual,isOriginalAction,mutateOriginalInventory} from '../gameplay/inventory.js';
import {mutateInventory,readInventory} from "./inventory.js";
import type { PoolClient } from "pg";
import { attributeKeys, characterCommandResultSchema, type CharacterCommand, type CharacterCommandResult } from "@mare/shared";
import { AuthFault } from "../auth/errors.js";
import { digest } from "../auth/vault.js";
import { readCharacterState } from "./state.js";
import {buyKairosekiProduct} from './kairoseki-shop.js';
import {claimReferral} from './referrals.js';
import { beginJourney } from "./journey.js";
import { mutateHunt } from "./hunt.js";
import { mutateCombat } from "./combat.js";

import {allocateAttributes,configureAttributeBuild,distributeAttributes,readAttributes,resetAttributes} from "./attributes.js";

export function commandRatePolicy(action:string,social:boolean,duelRoom:string|null,godValleyRoom:string|null){
  const duel=!!duelRoom||action==='duel.execute';
  const godValley=!duel&&!social&&!!godValleyRoom&&['world.move','world.stop','battle.auto','battle.target','battle.skill',
    'fruit.cast','fruit.transform','fruit.move','haki.toggle','haki.cast'].includes(action);
  return {limit:duel||godValley?360:60,duel,godValley};
}

// Caller holds the account and character locks after authenticating and checking ownership.
export async function executeCharacterCommand(
  client: PoolClient, characterId: string, sessionId: string, input: CharacterCommand,
): Promise<CharacterCommandResult> {
  const controller = await client.query(
    `SELECT character_id FROM mare_game.character_control WHERE character_id=$1 AND session_id=$2
      AND token_hash=$3 AND epoch=$4 AND expires_at>clock_timestamp()`,
    [characterId, sessionId, digest(input.control.token), input.control.epoch],
  );
  if (!controller.rowCount) throw new AuthFault(409, "control_conflict");
  if(input.action==='weeklyBoss.execute')await authorizeWeeklyBoss(client,characterId,input.payload.op);
  const social = /^(friend|contact|message|mail|trade|market)\./.test(input.action);
  // Authority is checked on every replay. Credentials are deliberately excluded from storage
  // and identity, so a newly authorized controller can reconcile a lost response.
  const intent = input.action === "attributes.allocate" ? attributeKeys.map(k=>input.payload.allocation[k]) :
    input.action === "inventory.buy" || input.action === "inventory.sell" ? [input.payload.itemId,input.payload.quantity] : input.payload;
  const hash = digest(JSON.stringify([input.action, social ? null : input.expectedVersion, intent]));
  const previous = (await client.query<{ request_hash: string; result: unknown }>(
    "SELECT request_hash,result FROM mare_game.character_commands WHERE character_id=$1 AND request_id=$2",
    [characterId, input.requestId],
  )).rows[0];
  if (previous) {
    if (previous.request_hash !== hash) throw new AuthFault(409, "idempotency_conflict");
    return characterCommandResultSchema.parse(previous.result);
  }
  const duelRoom=await assertDuelAllowed(client,characterId,input.action,input.payload);
  await assertKingdomWarAllowed(client,characterId,input.action);
  const godValleyRoom=await assertGodValleyAllowed(client,characterId,input.action);
  await assertColiseuAllowed(client,characterId,input.action);
  const cosmetic=isCosmeticCommand(input);
  const party=social?null:await lockParty(client,characterId);
  const weekly=await lockWeeklyBoss(client,characterId);
  const chronicle=await lockChronicles(client,characterId);assertChroniclesAllowed(chronicle,input.action);
  let state = await readCharacterState(client, characterId);
  if (!social && state.version !== input.expectedVersion) throw new AuthFault(409, "state_version_conflict");
  // Keep immutable receipts for replay; bound request rate, not a player's lifetime.
  // Realtime walking/steering has its own bounded arena budget. Its receipts
  // cannot exhaust ordinary actions after the player returns to exploration.
  const rate=commandRatePolicy(input.action,social,duelRoom,godValleyRoom);
  const budget = (await client.query<{recent:number}>(
    "SELECT count(*)::int AS recent FROM mare_game.character_commands WHERE character_id=$1 AND created_at>clock_timestamp()-interval '60 seconds' AND result->>'action' NOT IN ('battle.reward','war.reward') AND ((result->>'action') ~ '^(friend|contact|message|mail|trade|market)[.]')=$2 AND (result ? 'duel')=$3 AND (COALESCE(result#>>'{godValley,eventId}','')<>'' AND (result->>'action') ~ '^(world|battle|fruit|haki)[.]')=$4",[characterId,social,rate.duel,rate.godValley]
  )).rows[0]!;
  if (budget.recent >= rate.limit) throw new AuthFault(429, "command_rate_limited");
  if(party&&['prison.prepare','prison.enter'].includes(input.action))throw new AuthFault(409,'party_prison_individual');
  if(party&&input.action==='dungeon.enter')throw new AuthFault(409,'party_collective_navigation_required');
  let mail, market, weeklyBoss, godValley, coliseu, dailyLogin, professionDaily, chronicles, duel;
  if(input.action==='duel.execute'){duel=await executeDuel(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(duelRoom&&!duel)duel={matchId:duelRoom};
  if(input.action==='coliseu.execute'){coliseu=await executeColiseu(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(input.action==='godValley.execute'){godValley=await executeGodValley(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  const duelHandled=await mutateDuelCombat(client,characterId,input,state);
  const valleyHandled=duelHandled||await mutateGodValleyCombat(client,characterId,input,state);
  if(rate.godValley&&godValleyRoom&&valleyHandled)godValley={eventId:godValleyRoom};
  if(valleyHandled)state=await readCharacterState(client,characterId);
  if(weekly){
   const room=await weeklyRoom(client,weekly);
   if(room?.mode==='test'&&!['state.sync','weeklyBoss.execute','world.move','world.stop','battle.auto','battle.target','battle.skill','fruit.cast','fruit.transform','fruit.move'].includes(input.action))throw new AuthFault(409,'weekly_boss_test_isolated');
   if(/^(party[.]|prison[.]|dungeon[.])/.test(input.action)||['world.travel','world.return','battle.first','profile.change-class','profile.change-faction'].includes(input.action))throw new AuthFault(409,'weekly_boss_leave_required');
  }
  if(input.action==='war.execute'){await executeKingdomWar(client,characterId,sessionId,input,state);state=await readCharacterState(client,characterId);}
  if(input.action==='chronicles.execute'){chronicles=await executeChronicles(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(input.action==='weeklyBoss.execute'){weeklyBoss=await executeWeeklyBoss(client,characterId,input,state);state=await readCharacterState(client,characterId);}

  if(social){
    if(input.action==='market.execute')market=await executeMarket(client,characterId,input);
    else if(input.action.startsWith('mail.'))mail=await executeSocialMail(client,characterId,input,state);
    else if(input.action.startsWith('trade.'))await mutateTrade(client,characterId,input as Extract<CharacterCommand,{action:`trade.${string}`}>);
    else{
      await executeSocialContact(client,characterId,input as SocialContactCommand);
      if(input.action==='contact.block'&&input.payload.blocked)await cancelBlockedTrade(client,characterId,input.payload.targetId.toLowerCase());
    }
  }
  if(isPartyAction(input.action))await mutateParty(client,characterId,input,state);
  switch(input.action){
    case 'profession.daily.start': case 'profession.daily.step': case 'profession.daily.finish':
      professionDaily=await executeProfessionDaily(client,characterId,input,state);break;
    case 'referral.claim':
      await claimReferral(client,characterId,input.payload.milestone);break;
    case 'kairoseki.buy':
      await buyKairosekiProduct(client,characterId,input.payload.product);break;
    case 'crew.create': case 'crew.rename': case 'crew.flag': case 'crew.join': case 'crew.apply': case 'crew.invite': case 'crew.respond':
    case 'crew.recruitment': case 'crew.role': case 'crew.transfer': case 'crew.kick': case 'crew.leave':
    case 'crew.dissolve': case 'crew.donate': case 'crew.upgrade': case 'crew.appearance': case 'crew.claim-coins': case 'crew.buy-fragment':
      await executeCrew(client,characterId,input,state);break;
    case 'crew.profession':
      await chooseProfession(client,characterId,input.payload.profession);
      await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[characterId]);break;
    case 'crew.profession-promote':
      await promoteProfession(client,characterId,input.requestId,state,input.payload.expectedLevel);break;
  }
  state=await readCharacterState(client,characterId);
  const before=state,powerBefore=social||cosmetic||input.action==='state.sync'?0:await permanentAchievementPower(client,characterId,state);
  if(input.action==='swords.activate'){await activateSword(client,characterId,state,input.requestId,input.payload.swordId);state=await readCharacterState(client,characterId);}
  if(cosmetic){
    await mutateCosmetics(client,characterId,input,state);state=await readCharacterState(client,characterId);
  }
  if(input.action==='lobby.channel'){
   if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
   await ensureLobbyChannel(client,characterId,input.payload.channelId);
   await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[characterId]);state=await readCharacterState(client,characterId);
  }
  if(input.action==='profile.title'){await selectDisplayTitle(client,characterId,input.payload.titleId);state=await readCharacterState(client,characterId);}
  else if(input.action.startsWith('profile.')){await mutateProfile(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(!valleyHandled&&['fruit.cast','fruit.transform','fruit.move'].includes(input.action)){await mutateFruit(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(input.action==='fruit.register'){await registerFruit(client,characterId,input.requestId,state,input.payload.itemId);state=await readCharacterState(client,characterId);}
  if(input.action==='hierarchy.promote'){await promoteHierarchy(client,characterId,input.requestId,state,input.payload.expectedTier);state=await readCharacterState(client,characterId);}
  if(!valleyHandled&&isHakiAction(input.action)){await mutateHaki(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  else if(isDungeonAction(input.action)){await mutateDungeon(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(isPrisonAction(input.action)){await mutatePrison(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(input.action==='achievement.claim'){await claimAchievement(client,characterId,input.requestId,state,input.payload.achievementId);state=await readCharacterState(client,characterId);}
  if(input.action==='talents.commit'||input.action==='talents.reset'){await mutateTalents(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(!valleyHandled&&isBattleAction(input.action)){await mutateBattle(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(input.action==='contract.claim'){await claimContract(client,characterId,input.requestId,state,input.payload.contractId);state=await readCharacterState(client,characterId);}
  if(input.action==='dailyLogin.claim'){dailyLogin=await claimDailyLogin(client,characterId,input.requestId,state,input.control.epoch);state=await readCharacterState(client,characterId);}
  if(['journey.begin','hunt.begin','hunt.claim','combat.begin','combat.attack','combat.claim'].includes(input.action)&&await readBattle(client,characterId))throw new AuthFault(409,'battle_original_active');
  if (input.action === "journey.begin") {
    await beginJourney(client, characterId, input.requestId, state.version);
    state = await readCharacterState(client, characterId);
  }
  if (input.action === "hunt.begin" || input.action === "hunt.claim") {
    await mutateHunt(client, characterId, input.requestId, input.action, state);
    state = await readCharacterState(client, characterId);
  }
  if(input.action==='items.buy-coby'){await buyCobyVisual(client,characterId,state,input.requestId);state=await readCharacterState(client,characterId);}
  if(!duelHandled&&isOriginalAction(input.action)){await mutateOriginalInventory(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  let world;
  if(!valleyHandled&&isWorldAction(input.action)){world=await mutatePartyWorld(client,characterId,input,state)??await mutateWorld(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  let combat;
  if (input.action === "combat.begin" || input.action === "combat.attack" || input.action === "combat.claim") {
    combat = await mutateCombat(client, characterId, input.requestId, input.action, state);
    state = await readCharacterState(client, characterId);
  }
  let attributes;
  if(input.action==='attributes.reset'){attributes=await resetAttributes(client,characterId,input.requestId,state,input.payload.itemId);state=await readCharacterState(client,characterId);}
  if(input.action==='attributes.build'){await configureAttributeBuild(client,characterId,input.payload.profile,input.payload.automatic,input.payload.goldBudget);await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[characterId]);state=await readCharacterState(client,characterId);attributes=await readAttributes(client,characterId,state);}
  if(input.action==='attributes.distribute'){attributes=await distributeAttributes(client,characterId,input.requestId,state,input.payload.profile,input.payload.count);state=await readCharacterState(client,characterId);}
  if(input.action === "attributes.allocate") {
    attributes=await allocateAttributes(client,characterId,input.requestId,state,input.payload.allocation);
    state=await readCharacterState(client,characterId);
  }
  let inventory;
  if(input.action==="inventory.buy"||input.action==="inventory.sell"||input.action==="equipment.equip"||input.action==="equipment.unequip") {inventory=await mutateInventory(client,characterId,input,state);state=await readCharacterState(client,characterId);}
  if(input.action==="combat.claim") inventory=await readInventory(client,characterId);
  // Exploration credit belongs to expedition islands. A neutral battlefield
  // has no hunt area and must not emit an unknown island achievement event.
  if(!duel&&!coliseu&&!valleyHandled&&!godValley&&!weekly&&!chronicle&&input.action!=='chronicles.execute'&&input.action!=='war.execute'&&input.action!=='weeklyBoss.execute'&&!social&&!cosmetic&&input.action!=='state.sync')await observeServerAchievements(client,characterId,before,state,{powerBefore,...(input.action==='world.travel'&&world?.area?{island:input.payload.islandId}:{}),...(input.action==='combat.claim'?{kills:1}:{})});
  let realtime:CharacterCommandResult['realtime'];
  const roomId=duelHandled?duelRoom:godValleyRoom;
  if(valleyHandled&&roomId&&roomId.length<=40&&state.version===input.expectedVersion+1){
    // A receipt may still name the old duel when catch-up already ended it.
    // Only the final active projection can authorize the lightweight client
    // acknowledgement. Extra versions (for example potion debits) need a full
    // snapshot so inventory and other state cannot silently remain stale.
    const membership=duelHandled
      ? `SELECT 1 FROM mare_game.duel_members m JOIN mare_game.duel_matches r ON r.id=m.match_id
          WHERE m.character_id=$1 AND r.id=$2::uuid AND r.ended_at IS NULL AND r.state->>'phase'='active'
          AND (r.state->>'endsAt')::float8>extract(epoch FROM clock_timestamp())*1000`
      : `SELECT 1 FROM mare_game.god_valley_members m JOIN mare_game.god_valley_events r ON r.id=m.event_id
          WHERE m.character_id=$1 AND r.id=$2 AND m.left_at IS NULL AND r.state->>'phase'='active'
          AND (r.state->>'endsAt')::float8>extract(epoch FROM clock_timestamp())*1000`;
    const projection=(await client.query(`SELECT b.simulation->>($3::text)=$2
        AND COALESCE((b.simulation->>'hp')::float8,0)>0
        AND COALESCE((b.simulation->>'respawn')::float8,0)<=0
        AND EXISTS(${membership}) AS active
      FROM mare_game.character_battles b WHERE b.character_id=$1`,
      [characterId,roomId,duelHandled?'duelInstanceId':'godValleyInstanceId'])).rows[0];
    if(projection?.active===true)realtime={mode:duelHandled?'duel':'god-valley',roomId};
  }
  const berryReceipt=await readBerryReceipt(client,characterId,input.requestId);
  const result = characterCommandResultSchema.parse({ requestId: input.requestId, action: input.action, state, ...(berryReceipt?{berryReceipt}:{}), ...(realtime ? {realtime} : {}), ...(chronicles ? {chronicles} : {}), ...(duel ? {duel} : {}), ...(professionDaily ? {professionDaily} : {}), ...(dailyLogin ? {dailyLogin} : {}), ...(coliseu ? {coliseu} : {}), ...(weeklyBoss ? {weeklyBoss} : {}), ...(godValley ? {godValley} : {}), ...(mail ? {mail} : {}), ...(market ? {market} : {}), ...(world ? {world} : {}), ...(combat ? {combat} : {}), ...(attributes ? {attributes} : {}), ...(inventory ? {inventory} : {}) });
  await client.query(
    "INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4::jsonb)",
    [characterId, input.requestId, hash, JSON.stringify(result)],
  );
  return result;
}
