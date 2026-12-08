import {z} from 'zod';

export const duelRulesSchema=z.strictObject({allowPotions:z.boolean(),allowAkuma:z.boolean()});
export const duelPayloadSchema=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('invite'),targetId:z.uuid(),rules:duelRulesSchema}),
 z.strictObject({op:z.literal('respond'),inviteId:z.uuid(),accept:z.boolean()}),
 z.strictObject({op:z.literal('cancel'),inviteId:z.uuid()}),
 z.strictObject({op:z.literal('leave')}),
 z.strictObject({op:z.literal('attack'),targetId:z.uuid()})
]);
export const duelReceiptSchema=z.strictObject({inviteId:z.uuid().optional(),matchId:z.uuid().optional()});
export type DuelRules=z.infer<typeof duelRulesSchema>;
export type DuelPayload=z.infer<typeof duelPayloadSchema>;
