-- A background grant expires with the exact control lease that issued it.
ALTER TABLE mare_game.character_control
  ADD COLUMN background_until timestamptz;
