import { queryAll } from "./db";
import { clubVisuals } from "./rewardImages";
import { getScoringSettings, isPredictionOpen } from "./scoring";
import type { AdminRecord } from "./auth";

export async function clubOverview(admin: AdminRecord) {
  const id = admin.club_id;
  if (admin.role !== "club" || !id) return new Response(null, { status: 403 });
  const [clubs, games, people, recentCheckins, quizzes, settings] = await Promise.all([
    queryAll(
      `SELECT c.*, (SELECT count(*)::int FROM club_memberships WHERE club_id=c.id) member_count FROM clubs c WHERE c.id=$1`,
      [id],
    ),
    queryAll<{ id: number; status: string; kickoff_at: Date; predictions_locked: boolean }>(
      `
 SELECT m.*,c.name AS club_name,c.badge_text AS club_badge,
 (SELECT count(*)::int FROM checkins WHERE match_id=m.id AND cancelled_at IS NULL) checkin_count,
 (SELECT count(*)::int FROM predictions WHERE match_id=m.id) prediction_count,
 (SELECT count(*)::int FROM match_rsvps WHERE match_id=m.id) rsvp_count,
 (SELECT json_build_object('id',p.id,'candidates',p.candidates_json,'automatic',p.from_lineup,
 'ready',p.lineup_ready,'isOpen',p.is_open,'pointsReward',p.points_reward,
 'votesCount',(SELECT count(*) FROM motm_votes WHERE poll_id=p.id)) FROM motm_polls p WHERE match_id=m.id) motm_poll
 FROM matches m JOIN clubs c ON c.id=m.club_id WHERE m.club_id=$1 ORDER BY m.kickoff_at DESC,m.id DESC`,
      [id],
    ),
    queryAll<{
      id: number;
      full_name: string;
      card_code: string;

      attendance: number;
      predictions: unknown[];
    }>(
      `
 SELECT u.id,u.full_name,u.card_code,
 (SELECT count(*)::int FROM checkins ch JOIN matches m ON m.id=ch.match_id WHERE m.club_id=$1 AND ch.user_id=u.id AND ch.cancelled_at IS NULL) attendance,
 (SELECT json_agg(json_build_object('match_id',p.match_id,'home_score',p.home_score,'away_score',p.away_score,'updated_at',p.updated_at))
 FROM predictions p JOIN matches m ON m.id=p.match_id WHERE m.club_id=$1 AND p.user_id=u.id) predictions
 FROM club_memberships cm JOIN users u ON u.id=cm.user_id WHERE cm.club_id=$1 ORDER BY u.full_name`,
      [id],
    ),
    queryAll(
      `SELECT ch.id,ch.user_id,ch.match_id,ch.scanned_at,ch.cancelled_at,ch.cancel_reason,
 u.full_name,u.card_code,m.home_team,m.away_team,(SELECT points FROM point_ledger WHERE checkin_id=ch.id LIMIT 1) points_awarded
 FROM checkins ch JOIN matches m ON m.id=ch.match_id JOIN users u ON u.id=ch.user_id
 JOIN club_memberships cm ON cm.user_id=u.id AND cm.club_id=m.club_id
 WHERE m.club_id=$1 ORDER BY ch.id DESC LIMIT 50`,
      [id],
    ),
    queryAll(
      `SELECT q.*, (SELECT count(*)::int FROM quiz_submissions WHERE quiz_id=q.id) submissions_count,
 COALESCE((SELECT json_agg(qq ORDER BY sort_order,id) FROM quiz_questions qq WHERE quiz_id=q.id),'[]') questions
 FROM quizzes q WHERE q.club_id=$1 ORDER BY q.id DESC`,
      [id],
    ),
    getScoringSettings(),
  ]);
  if (!clubs.length) return new Response(null, { status: 403 });
  return Response.json(
    {
      authenticated: true,
      currentAdmin: {
        id: admin.id,
        role: admin.role,
        displayName: admin.display_name,
        username: admin.username,
      },
      clubs,
      visuals: await clubVisuals(games, id),
      matches: games.map((m) => ({ ...m, prediction_open: isPredictionOpen(m) })),
      users: people.map((u) => ({
        id: u.id,
        fullName: u.full_name,
        cardCode: u.card_code,
        phoneDisplay: "",
        attendanceCount: u.attendance,
        predictions: u.predictions ?? [],
      })),
      recentCheckins,
      quizzes,
      stats: { totalUsers: people.length, pendingGiftsCount: 0, pendingPaymentsCount: 0 },
      settings: {
        points_exact_score: settings.points_exact_score,
        points_outcome: settings.points_outcome,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
