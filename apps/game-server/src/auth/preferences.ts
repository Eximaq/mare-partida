import { z } from "zod";

const position = z.strictObject({
  x: z.number().min(-16384).max(16384),
  y: z.number().min(-16384).max(16384),
});
const positions = z.record(z.string().regex(/^(desktop|portrait|landscape)\/(block|panel)\/[^\u0000-\u001f\u007f]{1,96}$/u), position)
  .refine(value => Object.keys(value).length <= 192 && Buffer.byteLength(JSON.stringify(value)) <= 24576);

const preferences = z.strictObject({
  muted: z.boolean(),
  volume: z.number().min(0).max(1),
  effectsMuted: z.boolean(),
  effectsVolume: z.number().min(0).max(1),
  quality: z.enum(["high", "low"]),
  fps: z.enum(["0", "30", "60", "120"]),
  density: z.enum(["standard", "compact"]),
  motion: z.enum(["normal", "reduced"]),
  largerText: z.boolean(),
  hudMinimized: z.boolean(),
  chatExpanded: z.boolean().nullable(),
  tutorialStatus: z.enum(["", "complete", "dismissed"]),
  hudPositions: positions,
  skipWelcome: z.boolean(),
}).partial();

export const updateAccountPreferencesSchema = z.strictObject({
  accountId: z.uuid(),
  patch: preferences,
  initial: preferences.optional(),
}).refine(input => Object.keys(input.patch).length > 0 ||
  (input.initial !== undefined && Object.keys(input.initial).length > 0));

export type AccountPreferences = z.infer<typeof preferences>;
export type UpdateAccountPreferences = z.infer<typeof updateAccountPreferencesSchema>;
