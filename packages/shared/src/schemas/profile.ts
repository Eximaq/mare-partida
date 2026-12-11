import {z} from 'zod';
export const appearanceSchema=z.strictObject({version:z.literal(1),gender:z.enum(['masculino','feminino']),hairStyle:z.enum(['original','none','hair-cropped','hair-spiky','hair-swept','hair-bob','hair-wavy','hair-braided','hair-ponytail','hair-curly','hair-long','hair-undercut','hair-topknot','hair-afro','female-bob','female-ponytail','female-wavy','female-braid']),hairColor:z.enum(['black','brown','blonde','auburn','silver','blue','violet','pink','green','white']),eyeStyle:z.enum(['original','face-calm','face-resolute','face-almond','face-focused']),eyeColor:z.enum(['blue','brown','green','gray','amber','violet']),skinStyle:z.literal('natural'),skinColor:z.enum(['porcelain','light','warm','olive','copper','brown','dark','ebony'])});
export const huntLootPreferencesSchema=z.strictObject({
 action:z.enum(['off','dismantle','sell']),
 minPotential:z.number().int().min(0).max(100),
 rarities:z.array(z.enum(['common','uncommon','rare','epic','legendary','supreme'])).max(6).refine(values=>new Set(values).size===values.length),
});
export const profileBannerSchema=z.enum(['ocean','ember','forest']);
export type ProfileBanner=z.infer<typeof profileBannerSchema>;
export const preferencesSchema=z.strictObject({hideItems:z.boolean(),hideHeadgear:z.boolean(),healThreshold:z.number().finite().min(.25).max(.9),autoHealthPotion:z.boolean().optional(),autoManaPotion:z.boolean().optional(),healthPotionPercent:z.number().int().min(1).max(100).optional(),manaPotionPercent:z.number().int().min(1).max(100).optional(),huntLoot:huntLootPreferencesSchema.optional(),profileBanner:profileBannerSchema.optional()});
export const preferencePatchSchema=preferencesSchema.partial().refine(v=>Object.keys(v).length>0);
export type Appearance= z.infer<typeof appearanceSchema>;
