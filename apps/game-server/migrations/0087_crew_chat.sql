CREATE TABLE mare_game.crew_chat_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 crew_id uuid NOT NULL REFERENCES mare_game.crews(id) ON DELETE CASCADE,
 sender_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 request_id uuid NOT NULL,
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 140),
 sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(sender_id,request_id)
);
CREATE INDEX crew_chat_recent ON mare_game.crew_chat_messages(crew_id,id DESC);
CREATE INDEX crew_chat_sender_recent ON mare_game.crew_chat_messages(sender_id,sent_at DESC);
REVOKE ALL ON mare_game.crew_chat_messages FROM PUBLIC;
