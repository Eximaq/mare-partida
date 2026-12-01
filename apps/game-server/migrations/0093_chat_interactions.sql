ALTER TABLE mare_game.crew_chat_messages ADD COLUMN interaction jsonb;
CREATE INDEX crew_chat_interaction_mentions ON mare_game.crew_chat_messages USING gin ((interaction->'mentions')) WHERE interaction IS NOT NULL;
CREATE INDEX crew_chat_interaction_replies ON mare_game.crew_chat_messages ((interaction->'replyTo'->>'authorId')) WHERE interaction IS NOT NULL;
CREATE TABLE mare_game.crew_chat_reads (
  message_id bigint NOT NULL REFERENCES mare_game.crew_chat_messages(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
  PRIMARY KEY (message_id, character_id)
);
REVOKE ALL ON mare_game.crew_chat_reads FROM PUBLIC;
ALTER TABLE mare_game.social_private_messages
  ADD COLUMN reply_to_id bigint REFERENCES mare_game.social_private_messages(id) ON DELETE SET NULL,
  ADD COLUMN mention_target boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mare_runtime') THEN
    GRANT SELECT, INSERT (message_id, character_id) ON mare_game.crew_chat_reads TO mare_runtime;
    GRANT INSERT (reply_to_id, mention_target) ON mare_game.social_private_messages TO mare_runtime;
    GRANT SELECT, INSERT (crew_id, sender_id, request_id, body, interaction) ON mare_game.crew_chat_messages TO mare_runtime;
  END IF;
END $$;
