import {z} from 'zod';
export const chroniclesGuardianSchema=z.enum(['benn-beckman','bon-clay','enel','franky','brook','eustass-kid','marco']);
export const chroniclesPayloadSchema=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('prepare'),guardianId:chroniclesGuardianSchema}),
 z.strictObject({op:z.literal('ready'),nonce:z.uuid(),ready:z.boolean()}),
 z.strictObject({op:z.literal('start'),nonce:z.uuid()}),
 z.strictObject({op:z.literal('leave')}),
 z.strictObject({op:z.literal('return')}),
]);
// The receipt contains the caller's current projection; never another member's loot or inventory.
export const chroniclesReceiptSchema=z.object({
 catalog:z.array(z.record(z.string(),z.unknown())),
 encounter:z.record(z.string(),z.unknown()).nullable(),
 peers:z.array(z.record(z.string(),z.unknown())),
 serverNow:z.string(),
});
export type ChroniclesPayload=z.infer<typeof chroniclesPayloadSchema>;
