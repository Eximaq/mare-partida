import { createRequire } from "node:module";
import type { PoolClient } from "pg";
import { AuthFault } from "../auth/errors.js";

const require = createRequire(import.meta.url);
const valley = require("../../../../god-valley-war-rules.cjs");
const kingdoms = require("../../../../kingdom-war.js");
export const extraEventKinds = ["god-valley", "kingdom-war"] as const;
export type ExtraEventKind = typeof extraEventKinds[number];

function scheduled(kind: ExtraEventKind, now: number) {
  return kind === "god-valley" ? valley.calendar(now) : kingdoms.calendar(now);
}

export async function readEventWindow(client: PoolClient, kind: ExtraEventKind, now: number) {
  const stored = await client.query(
    "SELECT timing FROM mare_game.extra_event_windows WHERE kind=$1 AND opens_at<=$2 AND ends_at>$2",
    [kind,new Date(now)]);
  return stored.rows[0]?.timing ?? scheduled(kind,now);
}

/** Called by the DEV-only staff command in its audit transaction. */
export async function activateExtraEvent(client: PoolClient, kind: ExtraEventKind, requestId: string, at?: Date) {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,733871))", [kind]);
  const now = (at ?? (await client.query("SELECT clock_timestamp() now")).rows[0].now as Date).getTime();
  const normal = scheduled(kind,now);
  const day = valley.calendar(now).dateKey;
  let timing, ends;
  if (kind === "god-valley") {
    const startsAt = now + valley.policy.registrationMinutes*60_000;
    ends = startsAt + valley.policy.durationMinutes*60_000;
    if ((now>=normal.registrationOpensAt && now<normal.endsAt) ||
        (now<normal.registrationOpensAt && ends>normal.registrationOpensAt))
      throw new AuthFault(409,"event_window_unavailable");
    timing = {...normal,id:`god-valley:extra:${day}`,registrationOpensAt:now,startsAt,endsAt:ends,phase:"registration"};
  } else {
    const start = now+kingdoms.rules.preparation;
    const cutoff = start+kingdoms.rules.attackWindow;
    ends = cutoff+kingdoms.rules.extension;
    if (now<normal.finish || ends>normal.nextPrepare || normal.id===day)
      throw new AuthFault(409,"event_window_unavailable");
    timing = {...normal,id:day,prepare:now,start,cutoff,finish:ends,expires:normal.nextPrepare};
  }
  const saved = await client.query(
    `INSERT INTO mare_game.extra_event_windows(kind,edition_day,request_id,opens_at,ends_at,timing)
     SELECT $1,$2,$3,$4,$5,$6 WHERE NOT EXISTS
       (SELECT 1 FROM mare_game.extra_event_windows WHERE kind=$1 AND ends_at>$4)
     ON CONFLICT DO NOTHING RETURNING request_id`,
    [kind,day,requestId,new Date(now),new Date(ends),JSON.stringify(timing)]);
  if (!saved.rowCount) throw new AuthFault(409,"event_window_unavailable");
  return timing;
}
