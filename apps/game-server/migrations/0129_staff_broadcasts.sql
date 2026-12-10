CREATE TABLE mare_game.staff_broadcasts (
 id uuid PRIMARY KEY, author_id uuid NOT NULL REFERENCES mare_game.characters(id),
 kind text NOT NULL CHECK(kind IN ('alert','patch')),
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 140),
 sent_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX staff_broadcasts_recent ON mare_game.staff_broadcasts(kind,sent_at DESC,id DESC);
CREATE TABLE mare_game.staff_patch_reads (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 broadcast_id uuid NOT NULL REFERENCES mare_game.staff_broadcasts(id),
 read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,broadcast_id)
);
CREATE FUNCTION mare_game.publish_staff_broadcast(actor uuid, request uuid, mode text, content text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE permitted boolean; prior mare_game.staff_broadcasts;
BEGIN
 IF to_regclass('mare_game.account_staff_roles') IS NULL THEN RETURN 'denied'; END IF;
 SELECT EXISTS(SELECT 1 FROM mare_game.account_staff_roles r JOIN mare_game.characters c ON r.account_id=c.account_id
   WHERE c.id=actor AND r.rank IN ('ADM','DEV')) INTO permitted;
 IF NOT permitted THEN RETURN 'denied'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('mare.staff.broadcast',0));
 SELECT * INTO prior FROM mare_game.staff_broadcasts WHERE id=request;
 IF FOUND THEN
  IF (prior.author_id,prior.kind,prior.body) IS NOT DISTINCT FROM (actor,mode,content) THEN RETURN 'ok'; END IF;
  RETURN 'conflict';
 END IF;
 IF EXISTS(SELECT 1 FROM mare_game.staff_broadcasts WHERE kind=mode AND sent_at>clock_timestamp()-interval '5 seconds') THEN RETURN 'slow'; END IF;
 INSERT INTO mare_game.staff_broadcasts(id,author_id,kind,body) VALUES(request,actor,mode,content);
 IF mode='patch' THEN
   INSERT INTO mare_game.journal_updates(id,title,summary) VALUES('patch-'||request::text,'Atualização do jogo',content);
 END IF;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION mare_game.publish_staff_broadcast(uuid,uuid,text,text) FROM PUBLIC;
REVOKE ALL ON mare_game.staff_broadcasts,mare_game.staff_patch_reads FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT EXECUTE ON FUNCTION mare_game.publish_staff_broadcast(uuid,uuid,text,text) TO mare_runtime;
  GRANT SELECT ON mare_game.staff_broadcasts,mare_game.staff_patch_reads TO mare_runtime;
  GRANT INSERT(character_id,broadcast_id) ON mare_game.staff_patch_reads TO mare_runtime;
 END IF;
END $$;
