import {z} from 'zod';
const nodeId=z.string().regex(/^(?:(sword|brawler|gunner|rogue|cyborg|strategist|healer)-[0-2]-s?[0-4]|gunner-2-5)$/);
const passiveId=z.string().regex(/^[a-zA-Z]{1,32}$/).nullable();
export const talentBuildSchema=z.strictObject({nodes:z.record(nodeId,z.number().int().min(0).max(10)).refine(v=>Object.keys(v).length<=31),keystone:passiveId,ultimate:passiveId});
export const talentSnapshotSchema=z.strictObject({rulesetId:z.literal('original-talents-v1'),revision:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),earned:z.number().int().min(0).max(2147483719),spent:z.number().int().min(0).max(314),available:z.number().int().min(0).max(2147483719),build:talentBuildSchema,
 pvp:talentBuildSchema.optional(),refundable:z.number().int().nonnegative().safe().optional()});
export type TalentBuild=z.infer<typeof talentBuildSchema>;
