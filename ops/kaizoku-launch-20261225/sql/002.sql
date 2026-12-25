BEGIN;
SET LOCAL lock_timeout='1s';
CREATE OR REPLACE FUNCTION mare_game.launch_mail() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record; mid uuid; uid uuid; subj text;
BEGIN
 SELECT account_id INTO STRICT uid FROM mare_game.characters WHERE id=NEW.character_id;
 FOR r IN SELECT * FROM mare_game.launch_rights WHERE account_id=uid AND mail_id IS NULL AND claimed_at IS NULL ORDER BY code FOR UPDATE LOOP
  subj=CASE WHEN r.code='straw-hat-v3' THEN 'Reconhecimento pela sua jornada'
     WHEN r.code='luffy' THEN 'Recompensas de Recarga'
     WHEN r.kind='credit' THEN 'Restituição de Kairoseki'
     WHEN r.code='coby' THEN 'Visuais da sua jornada'
     WHEN r.code IN ('beta','beta-seculo-perdido','beta-golden-age') THEN 'Obrigado por participar do Beta!'
     ELSE 'Lembranças de Drum' END;
  INSERT INTO mare_game.social_mail(character_id,source,source_id,reward_id,title,message,attachments)
  VALUES(NEW.character_id,'system','oficial-25-'||r.code,'launch-2026',subj,
    CASE WHEN r.code='luffy' THEN 'Visual Luffy, 10 boosts de XP, 10 de drop, Chouchou e 30 dias de VIP. O período começa no resgate.'
    ELSE (CASE WHEN r.qty>1 THEN r.qty::text||' × ' ELSE '' END)||r.label||' · Recompensa da sua conta. Sem prazo para resgate.' END,
    jsonb_build_array(jsonb_build_object('launch',r.code))) RETURNING id INTO mid;
  UPDATE mare_game.launch_rights SET mail_id=mid WHERE account_id=uid AND code=r.code;
 END LOOP;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER launch_mail AFTER INSERT ON mare_game.character_profile FOR EACH ROW EXECUTE FUNCTION mare_game.launch_mail();
COMMIT;
