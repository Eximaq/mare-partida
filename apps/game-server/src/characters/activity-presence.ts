/** Older migration fixtures may have a lease without background presence. */
export function backgroundLeaseExpiry(alias: 'cc' | 'c') {
  return `CASE WHEN ${alias}.expires_at=(to_jsonb(${alias})->>'background_until')::timestamptz
    THEN ${alias}.expires_at END`;
}

export const activitySeenSql = `CASE WHEN (${backgroundLeaseExpiry('cc')}) IS NOT NULL
  THEN GREATEST(m.last_seen,LEAST(clock_timestamp(),cc.expires_at)) ELSE m.last_seen END`;

/** Only an active ordinary hunt can keep simulating without a browser lease.
 * The enclosing query must still validate the owning play session. */
export function autonomousHuntSql(battle:'b', control:'c'|'cc') {
  return `(${battle}.control_epoch=${control}.epoch
    AND ${battle}.simulation->'auto'='true'::jsonb
    AND ${battle}.simulation->>'area' IS NOT NULL
    AND NOT (${battle}.simulation ?| ARRAY['dungeon','prison','weeklyBossInstanceId','godValleyInstanceId','chroniclesInstanceId','duelInstanceId']))`;
}
