BEGIN;
CREATE OR REPLACE FUNCTION mare_game.launch_claim_financial(hero uuid,letter uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog
AS $$
DECLARE grant_row mare_game.launch_rights;
BEGIN
 UPDATE mare_game.launch_rights r SET claimed_at=statement_timestamp()
 FROM mare_game.characters c, mare_game.social_mail m
 WHERE c.id=hero AND m.id=letter AND m.character_id=c.id
   AND m.source='system' AND m.reward_id='launch-2026'
   AND r.account_id=c.account_id AND r.mail_id=m.id AND r.claimed_at IS NULL
   AND ((r.code='paid' AND r.kind='credit') OR (r.code='luffy' AND r.kind='skin'))
 RETURNING r.* INTO grant_row;
 IF NOT FOUND THEN RETURN false; END IF;
 IF grant_row.code='paid' THEN
   INSERT INTO mare_game.account_kairoseki AS w(account_id,balance)
   VALUES (grant_row.account_id,grant_row.qty)
   ON CONFLICT(account_id) DO UPDATE SET balance=w.balance+excluded.balance;
 ELSE
   PERFORM mare_game.staff_change_vip(grant_row.account_id,30);
   INSERT INTO mare_game.account_pet_entitlement_sources(account_id,source_key,product_id,origin,evidence,created_by)
   VALUES (grant_row.account_id,'supporter-luffy:'||grant_row.evidence,'vip-30d','verified_history','Pacote de apoiador conciliado','launch-2026')
   ON CONFLICT DO NOTHING;
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION mare_game.launch_claim_financial(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mare_game.launch_claim_financial(uuid,uuid) TO mare_runtime;
COMMIT;
