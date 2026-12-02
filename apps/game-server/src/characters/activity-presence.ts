/** Older migration fixtures may have a lease without background presence. */
export function backgroundLeaseExpiry(alias: 'cc' | 'c') {
  return `CASE WHEN ${alias}.expires_at=(to_jsonb(${alias})->>'background_until')::timestamptz
    THEN ${alias}.expires_at END`;
}

export const activitySeenSql = `CASE WHEN (${backgroundLeaseExpiry('cc')}) IS NOT NULL
  THEN GREATEST(m.last_seen,LEAST(clock_timestamp(),cc.expires_at)) ELSE m.last_seen END`;
