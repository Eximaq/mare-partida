import {z} from 'zod';

export const professionDailyActions=['profession.daily.start','profession.daily.step','profession.daily.finish'] as const;
const slot=z.number().int().min(0).max(2);
const item=z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
// Exact game-specific membership and valid state transitions are verified by the
// deterministic rules engine against the server's stored profession and seed.
export const professionDailyActionSchema=z.discriminatedUnion('type',[
 z.strictObject({type:z.literal('place'),slot,item}),
 z.strictObject({type:z.literal('order'),unit:slot,order:z.enum(['advance','protect','retreat'])}),
 z.strictObject({type:z.literal('ingredient'),item}),
 z.strictObject({type:z.literal('remove'),item}),
 z.strictObject({type:z.literal('cook'),heat:z.number().int().min(0).max(100)}),
 z.strictObject({type:z.literal('fit'),slot,piece:item,rotation:z.number().int().min(0).max(3)}),
 z.strictObject({type:z.literal('sail'),cell:z.number().int().min(0).max(34)}),
 z.strictObject({type:z.enum(['seal','execute','serve','undo','confirm'])}),
]);
export const professionDailyFinishSchema=z.strictObject({
 attemptId:z.uuid(),actions:z.array(professionDailyActionSchema).min(1).max(256).optional(),
});
export const professionDailyStepSchema=z.strictObject({
 attemptId:z.uuid(),sequence:z.number().int().min(0).max(255),action:professionDailyActionSchema,
});
export const professionDailyOutcomeSchema=z.enum(['playing','complete','failed','abandoned','expired']);
const millis=z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const professionDailySnapshotSchema=z.strictObject({
 available:z.boolean(),dayKey:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),serverNow:millis,nextResetAt:millis,
 rewardXp:z.literal(50),completed:z.boolean(),awardedXp:z.number().int().min(0).max(50),
 score:z.number().int().min(0).max(100).default(0),
 earnedXp:z.number().int().min(0).max(50).default(0),capped:z.boolean().default(false),
 outcome:professionDailyOutcomeSchema.nullable().default(null),
 attempt:z.strictObject({
  id:z.uuid(),seed:z.number().int().min(0).max(0xffffffff),startedAt:millis,
  version:z.union([z.literal(1),z.literal(2)]),
  actions:z.array(professionDailyActionSchema).max(256).default([]),
  revision:z.number().int().min(0).max(256).default(0),
 }).refine(value=>value.actions.length===value.revision,{message:'A revisão deve refletir as decisões registradas.'}).nullable(),
});
export type ProfessionDailyAction=z.infer<typeof professionDailyActionSchema>;
export type ProfessionDailySnapshot=z.infer<typeof professionDailySnapshotSchema>;
