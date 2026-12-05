-- Kullanıcı sınırı 5'ten 10'a çıkarıldı (5 Aralık). lib/constants.ts MAX_USERS ile aynı tutulmalı.
CREATE OR REPLACE FUNCTION enforce_user_limit() RETURNS trigger AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(7311005);
  IF (SELECT count(*) FROM "user") >= 10 THEN
    RAISE EXCEPTION 'user_limit_reached' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
