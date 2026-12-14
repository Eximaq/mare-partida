import {chroniclesPayloadSchema,chroniclesReceiptSchema} from './chronicles.js';
import {weeklyBossPayloadSchema,weeklyBossReceiptSchema} from './weekly-boss.js';
import {godValleyPayloadSchema,godValleyReceiptSchema} from './god-valley.js';
import {appearanceSchema,preferencePatchSchema} from './profile.js';
import {cosmeticActions,cosmeticIdSchema,cosmeticSlotSchema} from './cosmetics.js';
import {hakiActions,hakiNodeSchema,hakiContinuousSchema} from './haki.js';
import {dungeonActions,dungeonIdSchema} from './dungeons.js';
import {prisonActions,prisonFloorSchema} from './prison.js';
import {achievementIdSchema} from './achievements.js';
import {talentBuildSchema} from './talents.js';
import {worldPointSchema,worldActions,worldSnapshotSchema} from './world.js';
import {contractClaimIdSchema} from './contracts.js';
import {battleActions,battleTargetSchema} from './battle.js';
import {inventoryTradeSchema,inventorySnapshotSchema,equipmentItemSchema,equipmentSlotSchema} from "./inventory.js";
import { z } from "zod";
import {marketPayloadSchema,marketReceiptSchema} from "./market.js";
import {ORIGINAL_INVENTORY_CAPACITY,akumaRankSchema,originalActionSchema,instanceIdSchema,originalSlotSchema,forgeOperationSchema} from './original-inventory.js';
import { renewControlSchema,characterIdentitySchema,characterCreateSchema } from "./auth.js";
import { characterStateSchema,progressionAmountSchema } from "./character-state.js";
import { combatSnapshotSchema } from "./combat.js";

import {attributeAllocationSchema,attributeSnapshotSchema,attributeBuildProfileSchema,attributeGoldBudgetSchema} from "./attributes.js";

import {coliseuPayloadSchema,coliseuReceiptSchema} from './coliseu.js';
import {duelPayloadSchema,duelReceiptSchema} from './duel.js';
import {dailyLoginSnapshotSchema} from './daily-login.js';
import {professionDailyActions,professionDailyStepSchema,professionDailyFinishSchema,professionDailySnapshotSchema} from './profession-daily.js';
const commandEnvelope = {
  requestId: z.uuid(),
  expectedVersion: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  control: renewControlSchema,
};
import {partyActions,partyRoles,partyTargetPolicies} from './party.js';
import {crewActions,crewAppearancePayload,crewCreatePayload,crewFacilities,crewFlagPayload,crewProfessions,crewRecruitmentPayload,crewRenamePayload} from './crew.js';
const inviteTarget = z.union([z.strictObject({targetId:z.uuid()}),z.strictObject({name:z.string().trim().min(1).max(40)})]);
const socialActions = ['friend.request','friend.respond','friend.cancel','friend.remove','contact.block','message.send','message.read',
 'mail.read','mail.claim','mail.claim-all','mail.archive','mail.archive-claimed',
 'trade.invite','trade.respond','trade.offer','trade.lock','trade.confirm','trade.cancel'] as const;
const offerVersion = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const messageIdSchema = z.string().regex(/^[1-9][0-9]{0,18}$/).refine(id=>BigInt(id)<=9223372036854775807n);
const warPayload=z.strictObject({
  op:z.enum(['presence','register','roster','ally-offer','ally-accept','ally-break','attack','garrison','confirm','withdraw','cancel','support-accept','ready']),
  territory:z.enum(['dawn','shells','orange','syrup','rare-animals','conomi','kumate','sixis','loguetown']).optional(),
  target:z.string().min(1).max(64).regex(/^[a-z0-9-]+$/).optional(),
  members:z.array(z.uuid()).min(1).max(12).optional(),
  support:z.boolean().optional()
}).superRefine((p,ctx)=>{
  const expected: Record<string,string>={roster:'members',attack:'members,territory',garrison:'members,territory',withdraw:'members,territory',
    confirm:'territory',cancel:'territory','ally-offer':'target','ally-accept':'target','support-accept':'members,target',ready:'target'};
  const keys=Object.keys(p).filter(k=>k!=='op'&&k!=='support').sort().join();
  if(keys!==(expected[p.op]??'')||p.support!==undefined&&!['attack','garrison'].includes(p.op))
    ctx.addIssue({code:'custom',message:'Invalid kingdom war order'});
});
export const characterCommandSchema = z.discriminatedUnion("action", [
 z.strictObject({...commandEnvelope,action:z.literal('profile.rename'),payload:z.strictObject({name:characterCreateSchema.shape.name})}),
 z.strictObject({...commandEnvelope,action:z.literal('chronicles.execute'),payload:chroniclesPayloadSchema}),
 z.strictObject({...commandEnvelope,action:z.literal('duel.execute'),payload:duelPayloadSchema}),
 z.strictObject({...commandEnvelope,action:z.literal('profession.daily.start'),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('profession.daily.step'),payload:professionDailyStepSchema}),
 z.strictObject({...commandEnvelope,action:z.literal('profession.daily.finish'),payload:professionDailyFinishSchema}),
 z.strictObject({...commandEnvelope,action:z.literal('dailyLogin.claim'),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('coliseu.execute'),payload:coliseuPayloadSchema}),
 z.strictObject({...commandEnvelope,action:z.literal('referral.claim'),payload:z.strictObject({milestone:z.literal([5,10,20])})}),
 z.strictObject({...commandEnvelope,action:z.literal('kairoseki.buy'),payload:z.strictObject({product:z.enum(['xp-1h','drop-1h','vip-7d','vip-30d','change-class','change-faction','reset-talents','reset-attributes'])})}),
 z.strictObject({...commandEnvelope,action:z.literal('attributes.reset'),payload:z.strictObject({itemId:instanceIdSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('swords.activate'),payload:z.strictObject({swordId:z.string().regex(/^[a-z0-9-]{1,50}$/)})}),
 z.strictObject({...commandEnvelope,action:z.literal('war.execute'),payload:warPayload}),
 z.strictObject({...commandEnvelope,action:z.literal('weeklyBoss.execute'),payload:weeklyBossPayloadSchema}),
 z.strictObject({...commandEnvelope,action:z.literal('godValley.execute'),payload:godValleyPayloadSchema}),
 z.strictObject({...commandEnvelope,action:z.enum(['friend.request','friend.remove']),payload:z.strictObject({targetId:z.uuid()})}),
 z.strictObject({...commandEnvelope,action:z.literal('friend.respond'),payload:z.strictObject({requestId:z.uuid(),accept:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('friend.cancel'),payload:z.strictObject({requestId:z.uuid()})}),
 z.strictObject({...commandEnvelope,action:z.literal('contact.block'),payload:z.strictObject({targetId:z.uuid(),blocked:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('message.send'),payload:z.strictObject({targetId:z.uuid(),body:z.string().trim().min(1).max(500),replyTo:messageIdSchema.optional(),mentionTarget:z.boolean().optional()})}),
 z.strictObject({...commandEnvelope,action:z.literal('message.read'),payload:z.strictObject({targetId:z.uuid(),throughId:messageIdSchema})}),
 z.strictObject({...commandEnvelope,action:z.enum(['mail.read','mail.claim','mail.archive']),payload:z.strictObject({mailId:z.uuid()})}),
 z.strictObject({...commandEnvelope,action:z.enum(['mail.claim-all','mail.archive-claimed']),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('trade.invite'),payload:inviteTarget}),
 z.strictObject({...commandEnvelope,action:z.literal('trade.respond'),payload:z.strictObject({tradeId:z.uuid(),accept:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('trade.offer'),payload:z.strictObject({tradeId:z.uuid(),expectedOfferVersion:offerVersion,itemId:instanceIdSchema,quantity:z.number().int().min(0).max(99999)})}),
 z.strictObject({...commandEnvelope,action:z.literal('trade.lock'),payload:z.strictObject({tradeId:z.uuid(),expectedOfferVersion:offerVersion,locked:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('trade.confirm'),payload:z.strictObject({tradeId:z.uuid(),expectedOfferVersion:offerVersion})}),
 z.strictObject({...commandEnvelope,action:z.literal('trade.cancel'),payload:z.strictObject({tradeId:z.uuid()})}),
 z.strictObject({...commandEnvelope,action:z.literal('market.execute'),payload:marketPayloadSchema}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.create'),payload:crewCreatePayload}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.rename'),payload:crewRenamePayload}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.flag'),payload:crewFlagPayload}),
 z.strictObject({...commandEnvelope,action:z.enum(['crew.join','crew.apply']),payload:z.strictObject({crewId:z.uuid()})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.invite'),payload:inviteTarget}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.respond'),payload:z.strictObject({requestId:z.uuid(),accept:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.recruitment'),payload:crewRecruitmentPayload}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.role'),payload:z.strictObject({memberId:z.uuid(),role:z.enum(['officer','member'])})}),
 z.strictObject({...commandEnvelope,action:z.enum(['crew.transfer','crew.kick']),payload:z.strictObject({memberId:z.uuid()})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.leave'),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.dissolve'),payload:z.strictObject({confirmed:z.literal(true)})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.donate'),payload:z.strictObject({amount:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER)})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.upgrade'),payload:z.strictObject({facility:z.enum(crewFacilities),expectedLevel:z.number().int().min(1).max(5)})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.appearance'),payload:crewAppearancePayload}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.claim-coins'),payload:z.strictObject({missionId:z.uuid()})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.buy-fragment'),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.profession'),payload:z.strictObject({profession:z.enum(crewProfessions)})}),
 z.strictObject({...commandEnvelope,action:z.literal('crew.profession-promote'),payload:z.strictObject({expectedLevel:z.number().int().min(1).max(9)})}),
 z.strictObject({...commandEnvelope,action:z.enum(['party.create','party.leave','party.rejoin']),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('party.invite'),payload:inviteTarget}),
 z.strictObject({...commandEnvelope,action:z.literal('party.respond'),payload:z.strictObject({inviteId:z.uuid(),accept:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.enum(['party.kick','party.promote']),payload:z.strictObject({memberId:z.uuid()})}),
 z.strictObject({...commandEnvelope,action:z.literal('party.prepare'),payload:z.strictObject({kind:z.enum(['hunt','dungeon']),destination:z.string().regex(/^[a-z0-9-]{1,40}$/)})}),
 z.strictObject({...commandEnvelope,action:z.literal('party.ready'),payload:z.strictObject({nonce:z.uuid(),ready:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('party.start'),payload:z.strictObject({nonce:z.uuid()})}),
 z.strictObject({...commandEnvelope,action:z.literal('party.configure'),payload:z.strictObject({targetPolicy:z.enum(partyTargetPolicies).optional(),lootMemberId:z.uuid().nullable().optional()}).refine(p=>Object.keys(p).length>0)}),
 z.strictObject({...commandEnvelope,action:z.literal('party.member'),payload:z.strictObject({memberId:z.uuid(),role:z.enum(partyRoles)})}),
 z.strictObject({...commandEnvelope,action:z.literal('party.preferences'),payload:z.strictObject({autoFollow:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('cosmetics.claim-demo'),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('cosmetics.equip'),payload:z.strictObject({cosmeticId:cosmeticIdSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('cosmetics.unequip'),payload:z.strictObject({slot:cosmeticSlotSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('profile.appearance'),payload:z.strictObject({appearance:appearanceSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('lobby.channel'),payload:z.strictObject({channelId:z.number().int().min(1).max(4096)})}),
 z.strictObject({...commandEnvelope,action:z.literal('profile.title'),payload:z.strictObject({titleId:z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/)})}),
 z.strictObject({...commandEnvelope,action:z.literal('profile.preferences'),payload:preferencePatchSchema}),
 z.strictObject({...commandEnvelope,action:z.literal('profile.change-class'),payload:z.strictObject({itemId:instanceIdSchema,classId:characterIdentitySchema.shape.classId})}),
 z.strictObject({...commandEnvelope,action:z.literal('profile.change-faction'),payload:z.strictObject({itemId:instanceIdSchema,factionId:characterIdentitySchema.shape.factionId})}),
 z.strictObject({...commandEnvelope,action:z.literal('fruit.cast'),payload:z.strictObject({key:z.enum(['1','2','3']),point:worldPointSchema.optional()})}),
 z.strictObject({...commandEnvelope,action:z.literal('fruit.transform'),payload:z.strictObject({enabled:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('fruit.move'),payload:worldPointSchema}),
 z.strictObject({...commandEnvelope,action:z.literal("fruit.register"),payload:z.strictObject({itemId:instanceIdSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal("hierarchy.promote"),payload:z.strictObject({expectedTier:z.number().int().min(1).max(7)})}),
 z.strictObject({...commandEnvelope,action:z.literal('haki.unlock'),payload:z.strictObject({itemId:instanceIdSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('haki.invest'),payload:z.strictObject({nodeId:hakiNodeSchema,expectedSeq:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)})}),
 z.strictObject({...commandEnvelope,action:z.literal('haki.configure'),payload:z.strictObject({branch:hakiContinuousSchema,enabled:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('haki.toggle'),payload:z.strictObject({branch:hakiContinuousSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('haki.cast'),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.enum(['dungeon.enter','dungeon.claim']),payload:z.strictObject({dungeonId:dungeonIdSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('dungeon.craft'),payload:z.strictObject({expectedSeq:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),rank:akumaRankSchema.optional()})}),
 z.strictObject({...commandEnvelope,action:z.literal('dungeon.acknowledge'),payload:z.strictObject({itemId:instanceIdSchema})}),z.strictObject({...commandEnvelope,action:z.enum(prisonActions),payload:z.strictObject({floor:prisonFloorSchema})}),z.strictObject({...commandEnvelope,action:z.literal('achievement.claim'),payload:z.strictObject({achievementId:achievementIdSchema})}),z.strictObject({...commandEnvelope,action:z.literal('talents.commit'),payload:z.strictObject({build:talentBuildSchema})}),z.strictObject({...commandEnvelope,action:z.literal('talents.reset'),payload:z.strictObject({itemId:instanceIdSchema})}),z.strictObject({
  requestId: z.uuid(),
  action: z.enum(["state.sync", "journey.begin", "hunt.begin", "hunt.claim", "combat.begin", "combat.attack", "combat.claim"]),
  expectedVersion: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  control: renewControlSchema,
  payload: z.strictObject({}),
}), z.strictObject({...commandEnvelope,action:z.literal("attributes.allocate"),payload:z.strictObject({allocation:attributeAllocationSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.split'),payload:z.strictObject({itemId:instanceIdSchema,quantity:z.number().int().min(1).max(99998)})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.merge'),payload:z.strictObject({itemId:instanceIdSchema,targetId:instanceIdSchema.optional()})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.sell-batch'),payload:z.strictObject({items:z.array(z.strictObject({itemId:instanceIdSchema,quantity:z.number().int().min(1).max(99999),unitPrice:z.number().int().min(0).max(1000000000)})).min(1).max(ORIGINAL_INVENTORY_CAPACITY)})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.lock-batch'),payload:z.strictObject({itemIds:z.array(instanceIdSchema).min(1).max(ORIGINAL_INVENTORY_CAPACITY),locked:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal("attributes.build"),payload:z.strictObject({profile:attributeBuildProfileSchema,automatic:z.boolean(),goldBudget:attributeGoldBudgetSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal("attributes.distribute"),payload:z.strictObject({profile:attributeBuildProfileSchema,count:z.number().int().min(1).max(1000000)})}),
 z.strictObject({...commandEnvelope,action:z.enum(["inventory.buy","inventory.sell"]),payload:inventoryTradeSchema}),
 z.strictObject({...commandEnvelope,action:z.literal("equipment.equip"),payload:z.strictObject({itemId:equipmentItemSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal("equipment.unequip"),payload:z.strictObject({slot:equipmentSlotSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.initialize'),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.buy-coby'),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.buy-transfer-medal'),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('potions.buy'),payload:z.strictObject({kind:z.enum(['health','mana']).optional(),quantity:z.number().int().min(1).max(9999).optional()})}),
 z.strictObject({...commandEnvelope,action:z.literal('potions.use'),payload:z.strictObject({kind:z.enum(['health','mana']).optional()})}),
 z.strictObject({...commandEnvelope,action:z.enum(['items.equip','items.sell']),payload:z.strictObject({itemId:instanceIdSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.store'),payload:z.union([
  z.strictObject({itemId:instanceIdSchema}),
  z.strictObject({itemIds:z.array(instanceIdSchema).min(1).max(ORIGINAL_INVENTORY_CAPACITY).refine(ids=>new Set(ids).size===ids.length)}),
 ])}),
 z.strictObject({...commandEnvelope,action:z.literal('items.withdraw'),payload:z.strictObject({itemId:instanceIdSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.unequip'),payload:z.strictObject({slot:originalSlotSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('items.lock'),payload:z.strictObject({itemId:instanceIdSchema,locked:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('forge.execute'),payload:z.strictObject({operation:forgeOperationSchema})}),
 z.strictObject({...commandEnvelope,action:z.enum(['world.initialize','world.return']),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('world.stop'),payload:z.strictObject({targetId:z.uuid().nullable().optional()})}),
 z.strictObject({...commandEnvelope,action:z.literal('world.move'),payload:worldPointSchema.extend({targetId:z.uuid().nullable().optional()})}),
 z.strictObject({...commandEnvelope,action:z.literal('world.travel'),payload:z.strictObject({islandId:z.string().regex(/^[a-z0-9-]{1,40}$/)})}),
 z.strictObject({...commandEnvelope,action:z.enum(['battle.start','battle.first']),payload:z.strictObject({})}),
 z.strictObject({...commandEnvelope,action:z.literal('battle.auto'),payload:z.strictObject({enabled:z.boolean()})}),
 z.strictObject({...commandEnvelope,action:z.literal('battle.target'),payload:z.strictObject({targetId:battleTargetSchema})}),
 z.strictObject({...commandEnvelope,action:z.literal('battle.skill'),payload:z.strictObject({index:z.number().int().min(0).max(1)})}),
 z.strictObject({...commandEnvelope,action:z.enum(['items.open-box','items.use-xp-boost','items.use-drop-boost']),payload:z.strictObject({itemId:instanceIdSchema,quantity:z.number().int().min(1).max(ORIGINAL_INVENTORY_CAPACITY).optional()})}),
 z.strictObject({...commandEnvelope,action:z.literal('contract.claim'),payload:z.strictObject({contractId:contractClaimIdSchema})}),
]);
export const characterCommandResultSchema = z.strictObject({
  requestId: z.uuid(),
  action: z.enum(["chronicles.execute","duel.execute",...professionDailyActions,"dailyLogin.claim", "coliseu.execute", "profile.title", "lobby.channel", "kairoseki.buy", "referral.claim", "items.buy-coby", "weeklyBoss.execute", "godValley.execute", "war.execute", "war.reward", "swords.activate", "state.sync", "journey.begin", "hunt.begin", "hunt.claim", "combat.begin", "combat.attack", "combat.claim", "attributes.allocate", "attributes.build", "attributes.distribute", "attributes.reset", "inventory.buy", "inventory.sell", "equipment.equip", "equipment.unequip",...originalActionSchema.options,...partyActions,...crewActions,...socialActions,...cosmeticActions,'market.execute',...worldActions,...battleActions,...prisonActions,...dungeonActions,...hakiActions,'battle.reward','contract.claim','talents.commit','talents.reset','achievement.claim','hierarchy.promote','fruit.register','fruit.cast','fruit.transform','fruit.move','profile.appearance','profile.preferences','profile.identity','profile.rename','profile.change-class','profile.change-faction']),
  // Optional for historical receipts; these are gross flows, not wallet deltas.
  berryReceipt:z.strictObject({minted:progressionAmountSchema,burned:progressionAmountSchema}).optional(),
  duel:duelReceiptSchema.optional(),
  // Server acknowledgement of one active arena input. Older immutable receipts
  // omit it and continue through full reconciliation.
  realtime:z.strictObject({mode:z.enum(['duel','god-valley']),roomId:z.string().min(1).max(40)}).optional(),
  professionDaily:professionDailySnapshotSchema.optional(),
  dailyLogin:dailyLoginSnapshotSchema.optional(),
  coliseu:coliseuReceiptSchema.optional(),
  weeklyBoss:weeklyBossReceiptSchema.optional(),
  chronicles:chroniclesReceiptSchema.optional(),
  godValley:godValleyReceiptSchema.optional(),
  world:worldSnapshotSchema.optional(),
  attributes: attributeSnapshotSchema.optional(),
  inventory: inventorySnapshotSchema.optional(),
  mail: z.strictObject({claimed:z.array(z.uuid()),pending:z.array(z.uuid()),reason:z.literal('inventory_full').optional()}).optional(),
  market: marketReceiptSchema.optional(),
  state: characterStateSchema,
  // Optional so immutable receipts from earlier protocol increments remain valid.
  combat: combatSnapshotSchema.optional(),
});
export type CharacterCommand = z.infer<typeof characterCommandSchema>;
export type CharacterCommandResult = z.infer<typeof characterCommandResultSchema>;
