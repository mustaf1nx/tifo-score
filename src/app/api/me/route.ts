import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { formatPhoneDisplay, getCurrentMember } from "@/lib/auth";
import {
  getScoringSettings,
  getUserBalance,
  getUserViewingStreak,
  isPredictionOpen,
} from "@/lib/scoring";

export async function GET() {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const db = getDb();
  const settings = getScoringSettings();
  const balance = getUserBalance(member.id);
  const streak = getUserViewingStreak(member.id);

  const clubs = db
    .prepare(`
      SELECT
        c.id,
        c.slug,
        c.name,
        c.subtitle,
        c.description,
        c.accent_color,
        c.badge_text,
        (SELECT COUNT(*) FROM club_memberships cm2 WHERE cm2.club_id = c.id) AS member_count,
        EXISTS(
          SELECT 1 FROM club_memberships cm
          WHERE cm.club_id = c.id AND cm.user_id = ?
        ) AS joined
      FROM clubs c
      ORDER BY c.sort_order ASC, c.id ASC
    `)
    .all(member.id) as Array<{
    id: number;
    slug: string;
    name: string;
    subtitle: string;
    description: string;
    accent_color: string;
    badge_text: string;
    member_count: number;
    joined: number;
  }>;

  const joinedClubIds = new Set(clubs.filter((c) => c.joined).map((c) => c.id));

  const rawMatches = db
    .prepare(`
      SELECT
        m.*,
        c.name AS club_name,
        c.badge_text AS club_badge,
        c.accent_color AS club_color,
        p.home_score AS pred_home,
        p.away_score AS pred_away,
        p.updated_at AS pred_updated_at,
        (
          SELECT ch.scanned_at FROM checkins ch
          WHERE ch.match_id = m.id AND ch.user_id = ? AND ch.cancelled_at IS NULL
          LIMIT 1
        ) AS checked_in_at
      FROM matches m
      JOIN clubs c ON c.id = m.club_id
      LEFT JOIN predictions p ON p.match_id = m.id AND p.user_id = ?
      ORDER BY m.kickoff_at ASC, m.id ASC
    `)
    .all(member.id, member.id) as Array<{
    id: number;
    club_id: number;
    home_team: string;
    away_team: string;
    tournament: string;
    location: string;
    kickoff_at: string;
    status: string;
    predictions_locked: number;
    is_club_viewing: number;
    home_score: number | null;
    away_score: number | null;
    club_name: string;
    club_badge: string;
    club_color: string;
    pred_home: number | null;
    pred_away: number | null;
    pred_updated_at: string | null;
    checked_in_at: string | null;
  }>;

  const matches = rawMatches.map((m) => ({
    id: m.id,
    clubId: m.club_id,
    clubName: m.club_name,
    clubBadge: m.club_badge,
    clubColor: m.club_color,
    homeTeam: m.home_team,
    awayTeam: m.away_team,
    tournament: m.tournament,
    location: m.location,
    kickoffAt: m.kickoff_at,
    status: m.status,
    isClubViewing: Boolean(m.is_club_viewing),
    homeScore: m.home_score,
    awayScore: m.away_score,
    predictionOpen: isPredictionOpen(m),
    isClubMember: joinedClubIds.has(m.club_id),
    prediction:
      m.pred_home !== null && m.pred_away !== null
        ? {
            homeScore: m.pred_home,
            awayScore: m.pred_away,
            updatedAt: m.pred_updated_at,
          }
        : null,
    checkedInAt: m.checked_in_at,
  }));

  const ledger = db
    .prepare(`
      SELECT id, type, points, multiplier, note, created_at, voided_at, void_reason
      FROM point_ledger
      WHERE user_id = ?
      ORDER BY id DESC
      LIMIT 50
    `)
    .all(member.id) as Array<{
    id: number;
    type: string;
    points: number;
    multiplier: number;
    note: string;
    created_at: string;
    voided_at: string | null;
    void_reason: string | null;
  }>;

  const vipIntent = db
    .prepare(`SELECT price_kzt, comment, created_at FROM vip_intents WHERE user_id = ?`)
    .get(member.id) as
    | { price_kzt: number; comment: string; created_at: string }
    | undefined;

  return NextResponse.json({
    authenticated: true,
    user: {
      id: member.id,
      fullName: member.full_name,
      phoneDisplay: formatPhoneDisplay(member.phone_normalized),
      cardNumber: member.card_number,
      cardCode: member.card_code,
      qrToken: member.qr_token,
      cardIssuedAt: member.card_issued_at,
      personalLinkPath: `/m/${member.access_token}`,
      createdAt: member.created_at,
    },
    balance,
    streak,
    clubs: clubs.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      subtitle: c.subtitle,
      description: c.description,
      accentColor: c.accent_color,
      badgeText: c.badge_text,
      memberCount: c.member_count,
      joined: Boolean(c.joined),
    })),
    matches,
    ledger,
    vipIntent: vipIntent
      ? {
          interested: true,
          priceKzt: vipIntent.price_kzt,
          comment: vipIntent.comment,
          createdAt: vipIntent.created_at,
        }
      : { interested: false },
    settings,
  });
}
