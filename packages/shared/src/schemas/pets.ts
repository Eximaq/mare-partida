import {z} from 'zod';

export const petIdSchema=z.enum(['den_den_mushi','chouchou','gonbe','hattori','suu','karoo','kung_fu_dugong','salome','komachiyo','onimaru']);
export const petFragmentSpeciesSchema=z.enum(['gonbe','karoo','kung_fu_dugong','salome','komachiyo','onimaru']);
export const petFragmentMaterialSchema=z.enum(['pet_fragment_gonbe','pet_fragment_karoo','pet_fragment_kung_fu_dugong','pet_fragment_salome','pet_fragment_komachiyo','pet_fragment_onimaru']);
export const petFragmentDefinitions={gonbe:276,karoo:277,kung_fu_dugong:278,salome:279,komachiyo:280,onimaru:281} as const;
const progress=z.strictObject({current:z.number().finite().min(0),required:z.number().finite().min(0),met:z.boolean()});
export const petRequirementsSchema=z.strictObject({
 level:progress,power:progress,
 complementary:z.strictObject({completed:z.number().int().min(0).max(2),required:z.literal(2),metCount:z.number().int().min(0).max(3).optional(),objectives:z.array(progress.extend({id:z.enum(['attribute','bounty','crew']),label:z.string().max(100)})).length(3)}),
});
export const petSnapshotSchema=z.strictObject({
 equippedId:petIdSchema.nullable(),passiveActive:z.boolean(),mode:z.enum(['pve','pvp']),inCombat:z.boolean(),
 entries:z.array(z.strictObject({id:petIdSchema,unlocked:z.boolean(),eligible:z.boolean(),source:z.enum(['objectives','vip_purchase','fragments','admin']).nullable(),requirements:petRequirementsSchema.optional(),fragments:z.strictObject({total:z.number().int().min(0),usable:z.number().int().min(0),required:z.literal(20)}).optional()})).length(10),
});
export type PetId=z.infer<typeof petIdSchema>;
export type PetSnapshot=z.infer<typeof petSnapshotSchema>;
