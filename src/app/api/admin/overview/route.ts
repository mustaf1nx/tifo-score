import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { formatPhoneDisplay, isAdminAuthenticated } from "@/lib/auth";
import { getScoringSettings, isPredictionOpen } from "@/lib/scoring";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Доступ только для администратора" }, { status: 401 });
  }

  const db = getDb();
  const settings = getScoringSettings();

  const clubs = db
    .prepare(`SELECT id, slug, name, badge_text, accent_color FROM clubs ORDER BY sort_order ASC`)
    .all();

  const matchesRaw = db
    .prepare(`
      SELECT
        m.*,
        c.name AS club_name,
        c.badge_text AS club_badge,
        (SELECT COUNT(*) FROM checkins ch WHERE ch.match_id = m.id AND ch.cancelled_at IS NULL) AS checkin_count,
        (SELECT COUNT(*) FROM predictions p WHERE p.match_id = m.id) AS prediction_count
      FROM matches m
      JOIN clubs c ON c.id = m.club_id
      ORDER BY m.kickoff_at DESC, m.id DESC
    `)
    .all() as Array<{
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
    scored_at: string | null;
    club_name: string;
    club_badge: string;
    checkin_count: number;
    prediction_count: number;
  }>;

  const matches = matchesRaw.map((m) => ({
    ...m,
    prediction_open: isPredictionOpen(m),
  }));

  const usersRaw = db
    .prepare(`
      SELECT
        u.id,
        u.full_name,
        u.phone_raw,
        u.phone_normalized,
        u.card_number,
        u.card_code,
        u.qr_token,
        u.access_token,
        u.card_issued_at,
        u.is_test,
        u.created_at,
        COALESCE(SUM(CASE WHEN l.voided_at IS NULL THEN l.points ELSE 0 END), 0) AS balance,
        (SELECT COUNT(*) FROM checkins ch WHERE ch.user_id = u.id AND ch.cancelled_at IS NULL) AS attendance_count,
        EXISTS(SELECT 1 FROM vip_intents v WHERE v.user_id = u.id) AS is_vip_intent
      FROM users u
      LEFT JOIN point_ledger l ON l.user_id = u.id
      GROUP BY u.id
      ORDER BY u.id DESC
    `)
    .all() as Array<{
    id: number;
    full_name: string;
    phone_raw: string;
    phone_normalized: string;
    card_number: number | null;
    card_code: string | null;
    qr_token: string | null;
    access_token: string;
    card_issued_at: string | null;
    is_test: number;
    created_at: string;
    balance: number;
    attendance_count: number;
    is_vip_intent: number;
  }>;

  const memberships = db
    .prepare(`
      SELECT cm.user_id, c.id, c.name, c.badge_text
      FROM club_memberships cm
      JOIN clubs c ON c.id = cm.club_id
    `)
    .all() as Array<{ user_id: number; id: number; name: string; badge_text: string }>;

  const clubMap = new Map<number, Array<{ id: number; name: string; badge_text: string }>>();
  for (const m of memberships) {
    const list = clubMap.get(m.user_id) ?? [];
    list.push({ id: m.id, name: m.name, badge_text: m.badge_text });
    clubMap.set(m.user_id, list);
  }

  const predictions = db
    .prepare(`SELECT user_id, match_id, home_score, away_score FROM predictions`)
    .all() as Array<{
    user_id: number;
    match_id: number;
    home_score: number;
    away_score: number;
  }>;
  const predMap = new Map<
    number,
    Array<{ match_id: number; home_score: number; away_score: number }>
  >();
  for (const p of predictions) {
    const list = predMap.get(p.user_id) ?? [];
    list.push({
      match_id: p.match_id,
      home_score: p.home_score,
      away_score: p.away_score,
    });
    predMap.set(p.user_id, list);
  }

  const users = usersRaw.map((u) => ({
    id: u.id,
    fullName: u.full_name,
    phoneDisplay: formatPhoneDisplay(u.phone_normalized),
    cardNumber: u.card_number,
    cardCode: u.card_code,
    qrToken: u.qr_token,
    personalLinkPath: `/m/${u.access_token}`,
    cardIssuedAt: u.card_issued_at,
    isTest: Boolean(u.is_test),
    createdAt: u.created_at,
    balance: Math.round((u.balance ?? 0) * 100) / 100,
    attendanceCount: u.attendance_count,
    isVipIntent: Boolean(u.is_vip_intent),
    clubs: clubMap.get(u.id) ?? [],
    predictions: predMap.get(u.id) ?? [],
  }));

  const recentCheckins = db
    .prepare(`
      SELECT
        ch.id,
        ch.user_id,
        ch.match_id,
        ch.scanned_at,
        ch.cancelled_at,
        ch.cancel_reason,
        u.full_name,
        u.card_code,
        m.home_team,
        m.away_team,
        (
          SELECT l.points FROM point_ledger l
          WHERE l.checkin_id = ch.id
          LIMIT 1
        ) AS points_awarded
      FROM checkins ch
      JOIN users u ON u.id = ch.user_id
      JOIN matches m ON m.id = ch.match_id
      ORDER BY ch.id DESC
      LIMIT 100
    `)
    .all();

  const recentLedger = db
    .prepare(`
      SELECT
        l.id,
        l.user_id,
        l.match_id,
        l.type,
        l.points,
        l.multiplier,
        l.note,
        l.created_at,
        l.voided_at,
        l.void_reason,
        u.full_name,
        u.card_code
      FROM point_ledger l
      JOIN users u ON u.id = l.user_id
      ORDER BY l.id DESC
      LIMIT 150
    `)
    .all();

  const vipLeads = db
    .prepare(`
      SELECT
        v.id,
        v.user_id,
        v.price_kzt,
        v.comment,
        v.created_at,
        u.full_name,
        u.phone_normalized,
        u.card_code
      FROM vip_intents v
      JOIN users u ON u.id = v.user_id
      ORDER BY v.id DESC
    `)
    .all() as Array<{
    id: number;
    user_id: number;
    price_kzt: number;
    comment: string;
    created_at: string;
    full_name: string;
    phone_normalized: string;
    card_code: string | null;
  }>;

  const stats = {
    totalUsers: users.length,
    cardsIssued: users.filter((u) => Boolean(u.cardIssuedAt)).length,
    activeCheckins: recentCheckins.filter(
      (c) => !(c as { cancelled_at: string | null }).cancelled_at
    ).length,
    totalPredictions: predictions.length,
    vipIntentCount: vipLeads.length,
  };

  return NextResponse.json({
    authenticated: true,
    stats,
    clubs,
    matches,
    users,
    recentCheckins,
    recentLedger,
    vipLeads: vipLeads.map((v) => ({
      id: v.id,
      userId: v.user_id,
      fullName: v.full_name,
      phoneDisplay: formatPhoneDisplay(v.phone_normalized),
      cardCode: v.card_code,
      priceKzt: v.price_kzt,
      comment: v.comment,
      createdAt: v.created_at,
    })),
    settings,
  });
}
