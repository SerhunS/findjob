-- En fazla 5 kullanıcı: uygulama katmanından bağımsız, veritabanında zorlanır.
-- Advisory kilit, eşzamanlı eklemelerin sayımı aynı anda geçmesini engeller.
-- Sınırı değiştirmek için bu fonksiyonu (ve lib/constants.ts MAX_USERS) güncelle.
CREATE OR REPLACE FUNCTION enforce_user_limit() RETURNS trigger AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(7311005);
  IF (SELECT count(*) FROM "user") >= 5 THEN
    RAISE EXCEPTION 'user_limit_reached' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER user_limit_before_insert BEFORE INSERT ON "user" FOR EACH ROW EXECUTE FUNCTION enforce_user_limit();
