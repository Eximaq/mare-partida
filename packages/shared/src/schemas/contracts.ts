import {z} from 'zod';
export const contractIds=['crab','bandit','boss','dawn-patrol','dawn-clear','conchas-patrol','conchas-clear','orange-patrol','orange-clear','rare-patrol'] as const;
export const contractIdSchema=z.enum(contractIds);
const missionClaimId=z.string().regex(/^(?:(?:daily|weekly)-mission-(?:impel|dungeon|upgrade|dismantle|pearls|repair|party)|weekly-mission-(?:admiral|swords))$/);
const missions=z.array(z.strictObject({
 id:missionClaimId,title:z.string(),desc:z.string(),icon:z.enum(['boss','progress','ready','patrol']),
 minLevel:z.number().int().positive(),target:z.number().int().positive(),xp:z.number().int().min(50).max(250),
 current:z.number().int().nonnegative(),claimed:z.boolean(),
})).max(9).optional();
export const contractClaimIdSchema=z.union([contractIdSchema,z.enum(['daily-reward','weekly-reward']),missionClaimId]);
export const contractsSnapshotSchema=z.strictObject({
 rulesetId:z.literal('original-contracts-v1'),
 progress:z.record(contractIdSchema,z.number().int().min(0).max(40)),
 claimed:z.array(contractIdSchema).max(10),
 daily:z.strictObject({
  revision:z.literal(2).optional(),missions,cycle:z.number().int(),endsAt:z.number().int(),claimed:z.boolean(),
  objectives:z.array(z.strictObject({
   id:z.enum(['daily-combat','daily-berry','daily-prison','daily-reinforcement']),
   title:z.string(),desc:z.string(),target:z.number().int().positive(),current:z.number().int().nonnegative(),
   minMonster:z.number().int().positive().optional(),area:z.string().optional(),type:z.string().optional(),floor:z.number().int().optional(),
  })).min(2).max(3),
 }).optional(),
 weekly:z.strictObject({missions,cycle:z.number().int(),endsAt:z.number().int(),claimed:z.boolean(),objectives:z.array(z.strictObject({id:z.enum(['weekly-combat','weekly-berry']),title:z.string(),desc:z.string(),target:z.number().int().positive(),current:z.number().int().nonnegative()})).length(2)}).optional(),
 xpBoostUntil:z.number().int().nonnegative().optional(),
 xpBoostPercent:z.union([z.literal(50),z.literal(100)]).optional(),
});
