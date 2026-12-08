import {z} from 'zod';

const dateKey=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timestamp=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const dailyLoginSnapshotSchema=z.strictObject({
  rulesetId:z.literal('weekly-login-v1'),
  serverNow:timestamp,
  day:z.number().int().min(1).max(7),
  dayKey:dateKey,
  weekStart:dateKey,
  nextResetAt:timestamp,
  weekEndsAt:timestamp,
  playedSeconds:z.number().int().min(0).max(10800),
  requiredSeconds:z.literal(10800),
  claimedDays:z.array(z.number().int().min(1).max(7)).max(7),
  canClaim:z.boolean(),
});
export type DailyLoginSnapshot=z.infer<typeof dailyLoginSnapshotSchema>;
