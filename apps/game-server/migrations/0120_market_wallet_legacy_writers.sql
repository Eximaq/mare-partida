-- Preserve ordinary wallet writers unless outstanding Berry escrow needs headroom.
CREATE OR REPLACE FUNCTION mare_game.market_wallet_headroom() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE reserved numeric;
BEGIN
 SELECT w.reserved INTO reserved FROM mare_game.market_currency_wallet(NEW.character_id,'berry') w;
 IF reserved>0 AND NEW.gold>9007199254740991-reserved THEN
  RAISE EXCEPTION 'market_wallet_limit' USING ERRCODE='23514',CONSTRAINT='market_wallet_limit';
 END IF;
 RETURN NEW;
END $$;
