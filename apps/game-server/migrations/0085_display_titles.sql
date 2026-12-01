CREATE TABLE IF NOT EXISTS mare_game.character_display_titles (
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 title_id text NOT NULL CHECK(title_id ~ '^[a-z][a-z0-9_-]{0,63}$')
);
CREATE TABLE IF NOT EXISTS mare_game.character_special_titles (
 character_id uuid REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 title_id text CHECK(title_id ~ '^[a-z][a-z0-9_-]{0,63}$'),
 label text NOT NULL CHECK(length(label) BETWEEN 1 AND 64),
 PRIMARY KEY(character_id,title_id)
);
REVOKE ALL ON mare_game.character_display_titles, mare_game.character_special_titles FROM PUBLIC;
INSERT INTO mare_game.character_special_titles(character_id,title_id,label)
 SELECT DISTINCT character_id,'beta-golden-age','Membro da Era de Ouro'
 FROM mare_game.social_mail WHERE claimed_at IS NOT NULL AND reward_id='beta-donation'
 ON CONFLICT DO NOTHING;
