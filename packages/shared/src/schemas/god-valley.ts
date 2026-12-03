import {z} from 'zod';

/** Client intent only. Faction, roster, clock, currency and rewards belong to the server. */
export const godValleyPayloadSchema=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('register')}),
 z.strictObject({op:z.literal('unregister')}),
 z.strictObject({op:z.literal('leave')}),
 z.strictObject({op:z.literal('buy'),branch:z.enum(['armament','observation'])}),
]);
export const godValleyReceiptSchema=z.strictObject({eventId:z.string().max(40).optional(),coins:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional()});
export type GodValleyPayload=z.infer<typeof godValleyPayloadSchema>;
