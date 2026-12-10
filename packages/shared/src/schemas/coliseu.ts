import {z} from 'zod';

export const coliseuSeasonIdSchema=z.string().regex(/^coliseu-[1-9][0-9]{0,6}$/);
export const coliseuPayloadSchema=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('challenge'),hallId:z.uuid(),opponentId:z.uuid()}),
 z.strictObject({op:z.literal('claim'),seasonId:coliseuSeasonIdSchema}),
]);
export const coliseuReceiptSchema=z.strictObject({matchId:z.uuid().optional(),seasonId:coliseuSeasonIdSchema.optional()});
