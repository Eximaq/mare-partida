CREATE TABLE mare_game.journal_updates (
 id text PRIMARY KEY CHECK(id ~ '^[a-z0-9][a-z0-9-]{0,95}$'),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 96),
 summary text NOT NULL CHECK(length(btrim(summary)) BETWEEN 1 AND 4000),
 version text CHECK(length(btrim(version)) BETWEEN 1 AND 64),
 published_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK(isfinite(published_at)),
 imported_from_mail boolean NOT NULL DEFAULT false
);
CREATE INDEX journal_updates_latest ON mare_game.journal_updates (published_at DESC,id DESC);

ALTER TABLE mare_game.social_mail ADD COLUMN journal_update_id text REFERENCES mare_game.journal_updates(id);
ALTER TABLE mare_game.social_mail ADD CHECK(journal_update_id IS NULL OR source='system');
ALTER TABLE mare_game.social_mail DROP CONSTRAINT social_mail_attachments_check;
ALTER TABLE mare_game.social_mail ADD CHECK(
 jsonb_typeof(attachments)='array'
 AND jsonb_array_length(attachments) BETWEEN (CASE WHEN journal_update_id IS NULL THEN 1 ELSE 0 END) AND 24
 AND octet_length(attachments::text)<=32768
);
CREATE INDEX social_mail_journal_read ON mare_game.social_mail (character_id,journal_update_id)
 WHERE journal_update_id IS NOT NULL AND read_at IS NOT NULL;

-- Only a publisher can classify a verified global batch by its technical identifiers.
-- Keep the original receipt and attachments as well as its read/claim/archive dates.
CREATE FUNCTION mare_game.import_journal_update(p_source_id text,p_reward_id text,p_update_id text,p_version text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE
 receipt_ids uuid[];
 original_title text;
 original_summary text;
 first_sent timestamptz;
 migrated integer;
BEGIN
 WITH batch AS (
  SELECT id,title,message,created_at FROM mare_game.social_mail
  WHERE source='system' AND source_id=p_source_id AND reward_id=p_reward_id
  ORDER BY id FOR UPDATE
 )
 SELECT array_agg(id),min(title),min(message),min(created_at)
  INTO receipt_ids,original_title,original_summary,first_sent FROM batch;
 IF first_sent IS NULL THEN
  RAISE EXCEPTION 'No official mail for the supplied source and reward IDs' USING ERRCODE='22023';
 END IF;
 IF EXISTS (SELECT 1 FROM mare_game.social_mail
    WHERE id=ANY(receipt_ids)
      AND (title<>original_title OR message<>original_summary
        OR journal_update_id IS NOT NULL AND journal_update_id<>p_update_id)) THEN
  RAISE EXCEPTION 'Official mail batch has conflicting text or publication ID' USING ERRCODE='22023';
 END IF;

 INSERT INTO mare_game.journal_updates (id,title,summary,version,published_at,imported_from_mail)
  VALUES(p_update_id,original_title,original_summary,p_version,first_sent,true)
  ON CONFLICT (id) DO NOTHING;
 IF NOT EXISTS (SELECT 1 FROM mare_game.journal_updates WHERE id=p_update_id
    AND title=original_title AND summary=original_summary AND (p_version IS NULL OR version=p_version)) THEN
  RAISE EXCEPTION 'Publication ID already contains different content' USING ERRCODE='22023';
 END IF;
 UPDATE mare_game.journal_updates
  SET published_at=LEAST(published_at,first_sent),imported_from_mail=true
  WHERE id=p_update_id AND (NOT imported_from_mail OR published_at>first_sent);

 UPDATE mare_game.social_mail SET journal_update_id=p_update_id
  WHERE id=ANY(receipt_ids) AND journal_update_id IS NULL;
 GET DIAGNOSTICS migrated = ROW_COUNT;
 RETURN migrated;
END $$;

REVOKE ALL ON mare_game.journal_updates FROM PUBLIC;
REVOKE ALL ON FUNCTION mare_game.import_journal_update(text,text,text,text) FROM PUBLIC;
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.journal_updates TO mare_runtime;
 END IF;
END $$;
