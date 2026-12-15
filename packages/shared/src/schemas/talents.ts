import {z} from 'zod';
const nodeId=z.string().regex(/^(?:(sword|brawler|gunner|rogue|cyborg|strategist|healer)-[0-2]-[0-4]|gunner-2-5)$/);
const passiveId=z.string().regex(/^[a-zA-Z]{1,32}$/).nullable();
export const talentBuildSchema=z.strictObject({nodes:z.record(nodeId,z.number().int().min(0).max(10)).refine(v=>Object.keys(v).length<=16),keystone:passiveId,ultimate:passiveId});
export const talentSnapshotSchema=z.strictObject({rulesetId:z.literal('original-talents-v1'),revision:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),earned:z.number().int().min(0).max(2147483719),spent:z.number().int().min(0).max(154),available:z.number().int().min(0).max(2147483719),build:talentBuildSchema});
export type TalentBuild=z.infer<typeof talentBuildSchema>;

// Public visual data has no damage, build, cost, token or cooldown authority.
const visualTime=z.number().finite().min(0).max(8640000000000000);
const visualPoint=z.strictObject({x:z.number().finite().min(0).max(100000),y:z.number().finite().min(0).max(100000)});
const visualEvent=z.strictObject({seq:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
 kind:z.enum(['meteor','lightning','ice','emp','guardianAngel','immortal','energyShield']),
 x:visualPoint.shape.x,y:visualPoint.shape.y,at:visualTime,durationMs:z.literal(500)});
const visualField=z.discriminatedUnion('kind',[
 z.strictObject({id:z.string().regex(/^gravity:[1-9][0-9]{0,15}$/),kind:z.literal('gravity'),x:visualPoint.shape.x,y:visualPoint.shape.y,startedAt:visualTime,until:visualTime}),
 z.strictObject({id:z.string().regex(/^burnLine:[1-9][0-9]{0,15}$/),kind:z.literal('burnLine'),from:visualPoint,to:visualPoint,startedAt:visualTime,until:visualTime}),
]).refine(f=>f.until>f.startedAt&&f.until-f.startedAt<=(f.kind==='gravity'?2000:4000));
export const talentVisualSchema=z.strictObject({version:z.literal(1),at:visualTime,events:z.array(visualEvent).max(16),fields:z.array(visualField).max(16)});
export type TalentVisual=z.infer<typeof talentVisualSchema>;
