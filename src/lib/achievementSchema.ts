import { achievementDefaults, computeAchievements } from "./achievements";

// Part of the existing atomic schema initialization. The partial unique index
// covers zero-rate and voided grants too, so neither can be paid again.
const definitions = computeAchievements({
  attendanceCount: 0,
  streak: 0,
  predictionsCount: 0,
  exactScoreCount: 0,
  perfectQuizCount: 0,
  referralsConverted: 0,
  vipActive: false,
});
const labels = definitions
  .map((a) => "WHEN '" + a.id + "' THEN '" + a.title.replaceAll("'", "''") + "'")
  .join("\n");
export const achievementSchema = `
ALTER TABLE point_ledger ADD COLUMN IF NOT EXISTS achievement_id TEXT;
ALTER TABLE point_ledger ADD COLUMN IF NOT EXISTS notified_at TIMESTAMPTZ;
-- Existing ordinary credits have already been reflected in the visible balance.
INSERT INTO settings(key,value)
 SELECT 'coin_notice_cutoff', COALESCE(MAX(id),0)::text FROM point_ledger
 ON CONFLICT DO NOTHING;
CREATE UNIQUE INDEX IF NOT EXISTS ledger_one_achievement
 ON point_ledger(user_id,achievement_id) WHERE achievement_id IS NOT NULL;
INSERT INTO settings(key,value) VALUES ('achievement_rewards','${JSON.stringify(achievementDefaults)}') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION tifo_grant(uid integer, badge text) RETURNS void LANGUAGE plpgsql AS $grant$
BEGIN
  IF uid IS NULL THEN RETURN; END IF;
  INSERT INTO point_ledger(user_id,type,achievement_id,points,note)
  SELECT uid,'achievement',badge,(value::jsonb->>badge)::int,
    CASE badge ${labels} END
  FROM settings WHERE key='achievement_rewards'
  ON CONFLICT (user_id,achievement_id) WHERE achievement_id IS NOT NULL DO NOTHING;
END $grant$;

CREATE OR REPLACE FUNCTION tifo_attendance_badges(uid integer) RETURNS void LANGUAGE plpgsql AS $att$
DECLARE visits int;
BEGIN
  SELECT count(*) INTO visits FROM checkins WHERE user_id=uid AND cancelled_at IS NULL;
  IF visits>=1 THEN PERFORM tifo_grant(uid,'first_visit'); END IF;
  IF visits>=5 THEN PERFORM tifo_grant(uid,'legend'); END IF;
  -- Same three most recent eligible screenings as getUserViewingStreak.
  IF visits>=3 AND (SELECT count(*) FROM (
    SELECT c.id FROM matches m LEFT JOIN checkins c
      ON c.match_id=m.id AND c.user_id=uid AND c.cancelled_at IS NULL
    WHERE m.is_club_viewing AND (m.kickoff_at<=now() OR c.id IS NOT NULL)
    ORDER BY m.kickoff_at DESC,m.id DESC LIMIT 3
  ) recent WHERE id IS NOT NULL)=3 THEN
    PERFORM tifo_grant(uid,'iron_fan');
  END IF;
END $att$;

CREATE OR REPLACE FUNCTION tifo_achievement_event() RETURNS trigger LANGUAGE plpgsql AS $event$
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'checkins' THEN
      PERFORM pg_advisory_xact_lock(7011,NEW.user_id);
      PERFORM tifo_attendance_badges(NEW.user_id);
    WHEN 'predictions' THEN
      PERFORM pg_advisory_xact_lock(7012,NEW.user_id);
      IF EXISTS (SELECT 1 FROM predictions WHERE user_id=NEW.user_id OFFSET 2) THEN
        PERFORM tifo_grant(NEW.user_id,'oracle');
      END IF;
    WHEN 'point_ledger' THEN PERFORM tifo_grant(NEW.user_id,'sniper');
    WHEN 'quiz_submissions' THEN PERFORM tifo_grant(NEW.user_id,'quiz_master');
    WHEN 'users' THEN
      IF NEW.vip_status='active' AND (NEW.vip_expires_at IS NULL OR NEW.vip_expires_at>=now()) THEN
        PERFORM tifo_grant(NEW.id,'vip_member');
      END IF;
      IF NEW.referral_rewarded THEN PERFORM tifo_grant(NEW.referred_by_user_id,'ambassador'); END IF;
  END CASE;
  RETURN NEW;
END $event$;

DO $install$
BEGIN
  INSERT INTO settings(key,value) VALUES ('achievement_grants_v1','1') ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN; END IF;

  CREATE TRIGGER tifo_visit AFTER INSERT ON checkins FOR EACH ROW
    WHEN (NEW.cancelled_at IS NULL) EXECUTE FUNCTION tifo_achievement_event();
  CREATE TRIGGER tifo_prediction AFTER INSERT ON predictions FOR EACH ROW EXECUTE FUNCTION tifo_achievement_event();
  CREATE TRIGGER tifo_exact AFTER INSERT ON point_ledger FOR EACH ROW
    WHEN (NEW.type='prediction_exact' AND NEW.voided_at IS NULL) EXECUTE FUNCTION tifo_achievement_event();
  CREATE TRIGGER tifo_quiz AFTER INSERT ON quiz_submissions FOR EACH ROW
    WHEN (NEW.total_questions>0 AND NEW.correct_count=NEW.total_questions) EXECUTE FUNCTION tifo_achievement_event();
  CREATE TRIGGER tifo_membership AFTER INSERT OR UPDATE OF vip_status,vip_expires_at,referral_rewarded ON users
    FOR EACH ROW EXECUTE FUNCTION tifo_achievement_event();

  PERFORM tifo_attendance_badges(user_id) FROM (SELECT DISTINCT user_id FROM checkins WHERE cancelled_at IS NULL) v;
  PERFORM tifo_grant(user_id,'oracle') FROM predictions GROUP BY user_id HAVING count(*)>=3;
  PERFORM tifo_grant(user_id,'sniper') FROM point_ledger WHERE type='prediction_exact' AND voided_at IS NULL GROUP BY user_id;
  PERFORM tifo_grant(user_id,'quiz_master') FROM quiz_submissions WHERE total_questions>0 AND correct_count=total_questions GROUP BY user_id;
  PERFORM tifo_grant(referred_by_user_id,'ambassador') FROM users WHERE referral_rewarded GROUP BY referred_by_user_id;
  PERFORM tifo_grant(id,'vip_member') FROM users WHERE vip_status='active' AND (vip_expires_at IS NULL OR vip_expires_at>=now());
END $install$;
`;
