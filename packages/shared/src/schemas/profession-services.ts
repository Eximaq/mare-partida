import {z} from 'zod';
export const serviceProfession=z.enum(['doctor','cook','carpenter','navigator','command']);
export const mealAttribute=z.enum(['strength','vitality','dexterity','intelligence','spirit']);
const kind=z.enum(['health','mana']),quantity=z.number().int().min(1).max(9999),tier=z.number().int().min(1).max(3);
const total=z.number().int().positive(),power=z.union([z.literal(3),z.literal(5),z.literal(8)]);
export const tierOrder=z.array(tier).min(1).max(3).refine(a=>new Set(a).size===a.length);
const item=z.string().min(1).max(160),order=z.uuid();
export const servicePayload=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('change'),itemId:item,profession:serviceProfession}),
 z.strictObject({op:z.literal('priority'),kind,order:tierOrder}),
 z.strictObject({op:z.literal('brew'),kind,tier:z.union([z.literal(2),z.literal(3)]),quantity}),
 z.strictObject({op:z.literal('buyPotion'),kind,tier,quantity,total}),
 z.strictObject({op:z.literal('prepare'),attribute:mealAttribute,quantity}),
 z.strictObject({op:z.literal('buyMeal'),attribute:mealAttribute,power,quantity,total}),
 z.strictObject({op:z.literal('eat'),attribute:mealAttribute,power,replace:z.uuid().nullable()}),
 z.strictObject({op:z.literal('request'),owner:z.uuid()}),
 z.strictObject({op:z.literal('authorize'),order,weapon:item}),
 z.strictObject({op:z.literal('offer'),order,kind:z.enum(['slot','attack'])}),
 z.strictObject({op:z.literal('accept'),order}),
 z.strictObject({op:z.literal('cancel'),order}),
 z.strictObject({op:z.literal('insert'),weapon:item,pearl:item}),
 z.strictObject({op:z.literal('close'),weapon:item,adjustment:z.uuid()})
]);
