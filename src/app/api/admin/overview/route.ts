import {clubOverview} from "@/lib/clubOverview";
import { clubVisuals } from "@/lib/rewardImages";
import { NextResponse } from "next/server";
import { queryAll } from "@/lib/db";
import {
  computeEffectiveVipStatus,
  formatBirthDateIso,
  formatPhoneDisplay,
  getCurrentAdmin,
  VipStatus,
} from "@/lib/auth";
import { getBirthdayWindowInfo, getScoringSettings, isPredictionOpen } from "@/lib/scoring";

export async function GET() {
  const currentAdmin = await getCurrentAdmin();
  if (!currentAdmin) {
    return NextResponse.json({ error: "Доступ только для администратора" }, { status: 401 });
  }

  if(currentAdmin.role==="club")return clubOverview(currentAdmin);

  // Restricted partner view: only partner redemption logs (no phones, no revenue, no user management)
  if (currentAdmin.role === "partner") {
    const partnerLogs = await queryAll<{
      id: number;
      bonus_note: string;
      redeemed_at: string | Date;
      full_name: string;
      card_code: string | null;
    }>(
      `SELECT pr.id, pr.bonus_note, pr.redeemed_at, u.full_name, u.card_code
       FROM partner_redemptions pr
       JOIN users u ON u.id = pr.user_id
       WHERE pr.partner_admin_id = $1
       ORDER BY pr.id DESC LIMIT 50`,
      [currentAdmin.id]
    );
    return NextResponse.json({
      authenticated: true,
      currentAdmin: {
        id: currentAdmin.id,
        username: currentAdmin.username,
        displayName: currentAdmin.display_name,
        role: currentAdmin.role,
      },
      stats: {
        totalUsers: 0,
        cardsIssued: 0,
        activeCheckins: partnerLogs.length,
        totalPredictions: 0,
        vipIntentCount: 0,
        activeVipCount: 0,
        pendingGiftsCount: 0,
        pendingPaymentsCount: 0,
        totalRevenueKzt: 0,
      },
      clubs: [],
      matches: [],
      users: [],
      recentCheckins: [],
      recentLedger: [],
      vipLeads: [],
      gifts: [],
      giftRedemptions: [],
      partnerBonuses: [],
      partnerRedemptions: partnerLogs.map((l) => ({
        id: l.id,
        partnerUsername: currentAdmin.username,
        fullName: l.full_name.split(" ")[0],
        cardCode: l.card_code,
        bonusNote: l.bonus_note,
        redeemedAt: new Date(l.redeemed_at).toISOString(),
      })),
      quizzes: [],
      upcomingBirthdays: [],
      vipPayments: [],
      adminUsers: [],
      analytics: { retentionRate: 0, returningFans: 0, totalAttendees: 0, totalRsvps: 0 },
      settings: await getScoringSettings(),
    });
  }

  // Restricted scanner view: no phones, no revenue, no payments, no admin list, no deletions
  if (currentAdmin.role === "scanner") {
    const [matchesRaw, recentCheckins] = await Promise.all([
      queryAll<{
        id: number;
        club_id: number;
        home_team: string;
        away_team: string;
        tournament: string;
        location: string;
        kickoff_at: string | Date;
        status: string;
        predictions_locked: boolean;
        is_club_viewing: boolean;
        home_score: number | null;
        away_score: number | null;
        scored_at: string | Date | null;
        club_name: string;
        club_badge: string;
        checkin_count: number;
        prediction_count: number;
      }>(
        `SELECT m.*, c.name AS club_name, c.badge_text AS club_badge,
           (SELECT COUNT(*)::int FROM checkins ch WHERE ch.match_id = m.id AND ch.cancelled_at IS NULL) AS checkin_count,
           (SELECT COUNT(*)::int FROM predictions p WHERE p.match_id = m.id) AS prediction_count
         FROM matches m JOIN clubs c ON c.id = m.club_id
         ORDER BY m.kickoff_at DESC, m.id DESC`
      ),
      queryAll<{
        id: number;
        user_id: number;
        match_id: number;
        scanned_at: string | Date;
        cancelled_at: string | Date | null;
        cancel_reason: string | null;
        full_name: string;
        card_code: string | null;
        home_team: string;
        away_team: string;
        points_awarded: number | null;
      }>(
        `SELECT ch.id, ch.user_id, ch.match_id, ch.scanned_at, ch.cancelled_at, ch.cancel_reason,
           u.full_name, u.card_code, m.home_team, m.away_team,
           (SELECT l.points FROM point_ledger l WHERE l.checkin_id = ch.id LIMIT 1) AS points_awarded
         FROM checkins ch
         JOIN users u ON u.id = ch.user_id
         JOIN matches m ON m.id = ch.match_id
         ORDER BY ch.id DESC LIMIT 50`
      ),
    ]);

    return NextResponse.json({
      authenticated: true,
      currentAdmin: {
        id: currentAdmin.id,
        username: currentAdmin.username,
        displayName: currentAdmin.display_name,
        role: currentAdmin.role,
      },
      stats: {
        totalUsers: 0,
        cardsIssued: 0,
        activeCheckins: recentCheckins.filter((c) => !c.cancelled_at).length,
        totalPredictions: 0,
        vipIntentCount: 0,
        activeVipCount: 0,
        pendingGiftsCount: 0,
        pendingPaymentsCount: 0,
        totalRevenueKzt: 0,
      },
      clubs: [],
      visuals: await clubVisuals(matchesRaw),
      matches: matchesRaw.map((m) => ({
        ...m,
        kickoff_at: new Date(m.kickoff_at).toISOString(),
        scored_at: m.scored_at ? new Date(m.scored_at).toISOString() : null,
        prediction_open: isPredictionOpen(m),
      })),
      users: [],
      recentCheckins: recentCheckins.map((c) => ({
        ...c,
        scanned_at: new Date(c.scanned_at).toISOString(),
        cancelled_at: c.cancelled_at ? new Date(c.cancelled_at).toISOString() : null,
      })),
      recentLedger: [],
      vipLeads: [],
      gifts: [],
      giftRedemptions: [],
      partnerBonuses: [],
      quizzes: [],
      upcomingBirthdays: [],
      vipPayments: [],
      adminUsers: [],
      settings: await getScoringSettings(),
    });
  }

  if(currentAdmin.role!=="owner")return new Response(null,{status:403});
  const settings = await getScoringSettings();

  const [
    clubs,
    matchesRaw,
    usersRaw,
    memberships,
    predictions,
    recentCheckins,
    recentLedger,
    vipLeadsRaw,
    gifts,
    giftRedemptions,
    partnerBonuses,
    quizzesRaw,
    quizQuestions,
    vipPaymentsRaw,
    adminUsersRaw,
    motmPollsRaw,
    partnerRedemptionsRaw,
  ] = await Promise.all([
    queryAll<{
      id: number;
      slug: string;
      name: string;
      subtitle: string;
      description: string;
      badge_text: string;
      accent_color: string;
      member_count: number;
    }>(
      `SELECT c.id, c.slug, c.name, c.subtitle, c.description, c.calendar_team, c.badge_text, c.accent_color,
         (SELECT COUNT(*)::int FROM club_memberships cm WHERE cm.club_id = c.id) AS member_count
       FROM clubs c ORDER BY c.sort_order ASC, c.id ASC`
    ),
    queryAll<{
      id: number;
      club_id: number;
      home_team: string;
      away_team: string;
      tournament: string;
      location: string;
      kickoff_at: string | Date;
      status: string;
      predictions_locked: boolean;
      is_club_viewing: boolean;
      home_score: number | null;
      away_score: number | null;
      scored_at: string | Date | null;
      club_name: string;
      club_badge: string;
      checkin_count: number;
      prediction_count: number;
      rsvp_count: number;
    }>(
      `SELECT
         m.*,
         c.name AS club_name,
         c.badge_text AS club_badge,
         (SELECT COUNT(*)::int FROM checkins ch WHERE ch.match_id = m.id AND ch.cancelled_at IS NULL) AS checkin_count,
         (SELECT COUNT(*)::int FROM predictions p WHERE p.match_id = m.id) AS prediction_count,
         (SELECT COUNT(*)::int FROM match_rsvps r WHERE r.match_id = m.id) AS rsvp_count
       FROM matches m
       JOIN clubs c ON c.id = m.club_id
       ORDER BY m.kickoff_at DESC, m.id DESC`
    ),
    queryAll<{
      id: number;
      full_name: string;
      phone_raw: string;
      phone_normalized: string;
      card_number: number | null;
      card_code: string | null;
      qr_token: string | null;
      access_token: string;
      card_issued_at: string | Date | null;
      birth_date: string | Date | null;
      vip_status: VipStatus;
      vip_expires_at: string | Date | null;
      vip_paused_remaining_days: number;
      is_test: boolean;
      created_at: string | Date;
      balance: number;
      attendance_count: number;
      is_vip_intent: boolean;
    }>(
      `SELECT
         u.id,
         u.full_name,
         u.phone_raw,
         u.phone_normalized,
         u.card_number,
         u.card_code,
         u.qr_token,
         u.access_token,
         u.card_issued_at,
         u.birth_date,
         u.vip_status,
         u.vip_expires_at,
         u.vip_paused_remaining_days,
         u.is_test,
         u.created_at,
         COALESCE(SUM(CASE WHEN l.voided_at IS NULL THEN l.points ELSE 0 END), 0)::double precision AS balance,
         (SELECT COUNT(*)::int FROM checkins ch WHERE ch.user_id = u.id AND ch.cancelled_at IS NULL) AS attendance_count,
         EXISTS(SELECT 1 FROM vip_intents v WHERE v.user_id = u.id) AS is_vip_intent
       FROM users u
       LEFT JOIN point_ledger l ON l.user_id = u.id
       GROUP BY u.id
       ORDER BY u.id DESC`
    ),
    queryAll<{ user_id: number; id: number; name: string; badge_text: string }>(
      `SELECT cm.user_id, c.id, c.name, c.badge_text
       FROM club_memberships cm
       JOIN clubs c ON c.id = cm.club_id`
    ),
    queryAll<{ user_id: number; match_id: number; home_score: number; away_score: number; updated_at: Date }>(
      `SELECT user_id, match_id, home_score, away_score, updated_at FROM predictions ORDER BY updated_at DESC`
    ),
    queryAll<{
      id: number;
      user_id: number;
      match_id: number;
      scanned_at: string | Date;
      cancelled_at: string | Date | null;
      cancel_reason: string | null;
      full_name: string;
      card_code: string | null;
      home_team: string;
      away_team: string;
      points_awarded: number | null;
    }>(
      `SELECT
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
         (SELECT l.points FROM point_ledger l WHERE l.checkin_id = ch.id LIMIT 1) AS points_awarded
       FROM checkins ch
       JOIN users u ON u.id = ch.user_id
       JOIN matches m ON m.id = ch.match_id
       ORDER BY ch.id DESC
       LIMIT 100`
    ),
    queryAll<{
      id: number;
      user_id: number;
      match_id: number | null;
      type: string;
      points: number;
      multiplier: number;
      note: string;
      created_at: string | Date;
      voided_at: string | Date | null;
      void_reason: string | null;
      full_name: string;
      card_code: string | null;
    }>(
      `SELECT
         l.id, l.user_id, l.match_id, l.type, l.points, l.multiplier,
         l.note, l.created_at, l.voided_at, l.void_reason,
         u.full_name, u.card_code
       FROM point_ledger l
       JOIN users u ON u.id = l.user_id
       ORDER BY l.id DESC
       LIMIT 150`
    ),
    queryAll<{
      id: number;
      user_id: number;
      price_kzt: number;
      comment: string;
      created_at: string | Date;
      full_name: string;
      phone_normalized: string;
      card_code: string | null;
    }>(
      `SELECT v.id, v.user_id, v.price_kzt, v.comment, v.created_at,
              u.full_name, u.phone_normalized, u.card_code
       FROM vip_intents v
       JOIN users u ON u.id = v.user_id
       ORDER BY v.id DESC`
    ),
    queryAll<{
      id: number;
      title: string;
      description: string;
      points_required: number;
      image_emoji: string;
      requires_vip: boolean;
      sort_order: number;
      is_active: boolean;
    }>(`SELECT * FROM gifts ORDER BY points_required ASC, sort_order ASC, id ASC`),
    queryAll<{
      id: number;
      user_id: number;
      gift_id: number;
      status: string;
      requested_at: string | Date;
      issued_at: string | Date | null;
      note: string;
      full_name: string;
      phone_normalized: string;
      card_code: string | null;
      gift_title: string;
      gift_emoji: string;
      points_required: number;
    }>(
      `SELECT
         r.id, r.user_id, r.gift_id, r.status, r.requested_at, r.issued_at, r.note,
         u.full_name, u.phone_normalized, u.card_code,
         g.title AS gift_title, g.image_emoji AS gift_emoji, COALESCE(r.charged_coins,g.points_required) AS points_required
       FROM gift_redemptions r
       JOIN users u ON u.id = r.user_id
       JOIN gifts g ON g.id = r.gift_id
       ORDER BY CASE WHEN r.status = 'requested' THEN 0 ELSE 1 END, r.id DESC
       LIMIT 100`
    ),
    queryAll<{
      id: number;
      partner_name: string;
      category: string;
      title: string;
      description: string;
      promo_code: string;
      location: string;
      requires_vip: boolean;
      is_active: boolean;
      sort_order: number;
    }>(`SELECT * FROM partner_bonuses ORDER BY sort_order ASC, id DESC`),
    queryAll<{
      id: number;
      club_id: number | null;
      title: string;
      description: string;
      kind: string;
      points_reward: number;
      is_active: boolean;
      created_at: string | Date;
      submissions_count: number;
    }>(
      `SELECT q.*,
         (SELECT COUNT(*)::int FROM quiz_submissions s WHERE s.quiz_id = q.id) AS submissions_count
       FROM quizzes q
       ORDER BY q.id DESC`
    ),
    queryAll<{
      id: number;
      quiz_id: number;
      question_text: string;
      options_json: string[];
      correct_option_index: number | null;
      sort_order: number;
    }>(`SELECT * FROM quiz_questions ORDER BY sort_order ASC, id ASC`),
    queryAll<{
      id: number;
      user_id: number;
      amount_kzt: number;
      months: number;
      method: string;
      status: string;
      reference_note: string;
      created_at: string | Date;
      reviewed_at: string | Date | null;
      full_name: string;
      phone_normalized: string;
      card_code: string | null;
    }>(
      `SELECT p.*, u.full_name, u.phone_normalized, u.card_code
       FROM vip_payments p
       JOIN users u ON u.id = p.user_id
       ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.id DESC
       LIMIT 100`
    ),
    queryAll<{
      id: number;
      username: string;
      display_name: string;
      role: string;
      is_active: boolean;
      created_at: string | Date;
      last_login_at: string | Date | null;
    }>(
      `SELECT id, username, display_name, role, club_id, is_active, created_at, last_login_at
       FROM admin_users
       ORDER BY CASE WHEN role = 'owner' THEN 0 ELSE 1 END, id ASC`
    ),
    queryAll<{
      id: number;
      match_id: number;
      candidates_json: string[];
      is_open: boolean;
      points_reward: number;
      votes_count: number;
      from_lineup:boolean;
      lineup_ready:boolean;
    }>(
      `SELECT p.*, (SELECT COUNT(*)::int FROM motm_votes v WHERE v.poll_id = p.id) AS votes_count
       FROM motm_polls p`
    ),
    queryAll<{
      id: number;
      partner_username: string;
      bonus_note: string;
      redeemed_at: string | Date;
      full_name: string;
      card_code: string | null;
    }>(
      `SELECT pr.id, pr.partner_username, pr.bonus_note, pr.redeemed_at, u.full_name, u.card_code
       FROM partner_redemptions pr
       JOIN users u ON u.id = pr.user_id
       ORDER BY pr.id DESC LIMIT 60`
    ),
  ]);

  const clubMap = new Map<number, Array<{ id: number; name: string; badge_text: string }>>();
  for (const m of memberships) {
    const list = clubMap.get(m.user_id) ?? [];
    list.push({ id: m.id, name: m.name, badge_text: m.badge_text });
    clubMap.set(m.user_id, list);
  }

  const predMap = new Map<
    number,
    Array<Omit<(typeof predictions)[number], "user_id">>
  >();
  for (const p of predictions) {
    const list = predMap.get(p.user_id) ?? [];
    list.push({ match_id: p.match_id, home_score: p.home_score, away_score: p.away_score, updated_at: p.updated_at });
    predMap.set(p.user_id, list);
  }

  const questionsMap = new Map<number, typeof quizQuestions>();
  for (const q of quizQuestions) {
    const list = questionsMap.get(q.quiz_id) ?? [];
    list.push(q);
    questionsMap.set(q.quiz_id, list);
  }

  const users = usersRaw.map((u) => {
    const birthDate = formatBirthDateIso(u.birth_date);
    const bInfo = getBirthdayWindowInfo(birthDate);
    return {
      id: u.id,
      fullName: u.full_name,
      phoneDisplay: formatPhoneDisplay(u.phone_normalized),
      cardNumber: u.card_number,
      cardCode: u.card_code,
      qrToken: u.qr_token,
      personalLinkPath: `/m/${u.access_token}`,
      cardIssuedAt: u.card_issued_at ? new Date(u.card_issued_at).toISOString() : null,
      birthDate,
      daysUntilBirthday: bInfo.daysUntil,
      isBirthdayWindow: bInfo.isBirthdayWindow,
      vipStatus: computeEffectiveVipStatus(u),
      vipExpiresAt: u.vip_expires_at ? new Date(u.vip_expires_at).toISOString() : null,
      vipPausedRemainingDays: u.vip_paused_remaining_days ?? 0,
      isTest: Boolean(u.is_test),
      createdAt: new Date(u.created_at).toISOString(),
      balance: Math.round((Number(u.balance) || 0) * 100) / 100,
      attendanceCount: Number(u.attendance_count) || 0,
      isVipIntent: Boolean(u.is_vip_intent),
      clubs: clubMap.get(u.id) ?? [],
      predictions: predMap.get(u.id) ?? [],
    };
  });

  const upcomingBirthdays = users
    .filter((u) => u.birthDate && u.daysUntilBirthday !== null && u.daysUntilBirthday <= 30)
    .sort((a, b) => (a.daysUntilBirthday ?? 999) - (b.daysUntilBirthday ?? 999))
    .map((u) => ({
      userId: u.id,
      fullName: u.fullName,
      phoneDisplay: u.phoneDisplay,
      cardCode: u.cardCode,
      birthDate: u.birthDate,
      daysUntil: u.daysUntilBirthday,
      isVipActive: u.vipStatus === "active",
    }));

  const motmByMatch = new Map(motmPollsRaw.map((p) => [p.match_id, p]));
  const matches = matchesRaw.map((m) => {
    const mp = motmByMatch.get(m.id);
    return {
      ...m,
      kickoff_at: new Date(m.kickoff_at).toISOString(),
      scored_at: m.scored_at ? new Date(m.scored_at).toISOString() : null,
      prediction_open: isPredictionOpen(m),
      motm_poll: mp
        ? {
            id: mp.id,
            candidates: mp.candidates_json,
            automatic:mp.from_lineup,ready:mp.lineup_ready,
            isOpen: mp.is_open,
            pointsReward: mp.points_reward,
            votesCount: mp.votes_count,
          }
        : null,
    };
  });

  const totalAttendees = users.filter((u) => u.attendanceCount >= 1).length;
  const returningFans = users.filter((u) => u.attendanceCount >= 2).length;
  const retentionRate =
    totalAttendees > 0 ? Math.round((returningFans / totalAttendees) * 100) : 0;
  const totalRsvps = matches.reduce((s, m) => s + (m.rsvp_count ?? 0), 0);

  const stats = {
    totalUsers: users.length,
    cardsIssued: users.filter((u) => Boolean(u.cardIssuedAt)).length,
    activeCheckins: recentCheckins.filter((c) => !c.cancelled_at).length,
    totalPredictions: predictions.length,
    vipIntentCount: vipLeadsRaw.length,
    activeVipCount: users.filter((u) => u.vipStatus === "active").length,
    pendingGiftsCount: giftRedemptions.filter((r) => r.status === "requested").length,
    pendingPaymentsCount: vipPaymentsRaw.filter((p) => p.status === "pending").length,
    totalRevenueKzt: vipPaymentsRaw
      .filter((p) => p.status === "approved")
      .reduce((acc, p) => acc + Number(p.amount_kzt || 0), 0),
  };

  return NextResponse.json({
    authenticated: true,
    currentAdmin: {
      id: currentAdmin.id,
      username: currentAdmin.username,
      displayName: currentAdmin.display_name,
      role: currentAdmin.role,
    },
    adminUsers: adminUsersRaw.map((a) => ({
      ...a,
      created_at: new Date(a.created_at).toISOString(),
      last_login_at: a.last_login_at ? new Date(a.last_login_at).toISOString() : null,
    })),
    stats,
    clubs,
    visuals: await clubVisuals(matches),
    matches,
    users,
    recentCheckins: recentCheckins.map((c) => ({
      ...c,
      scanned_at: new Date(c.scanned_at).toISOString(),
      cancelled_at: c.cancelled_at ? new Date(c.cancelled_at).toISOString() : null,
    })),
    recentLedger: recentLedger.map((l) => ({
      ...l,
      created_at: new Date(l.created_at).toISOString(),
      voided_at: l.voided_at ? new Date(l.voided_at).toISOString() : null,
    })),
    vipLeads: vipLeadsRaw.map((v) => ({
      id: v.id,
      userId: v.user_id,
      fullName: v.full_name,
      phoneDisplay: formatPhoneDisplay(v.phone_normalized),
      cardCode: v.card_code,
      priceKzt: v.price_kzt,
      comment: v.comment,
      createdAt: new Date(v.created_at).toISOString(),
    })),
    gifts,
    giftRedemptions: giftRedemptions.map((r) => ({
      ...r,
      phoneDisplay: formatPhoneDisplay(r.phone_normalized),
      requested_at: new Date(r.requested_at).toISOString(),
      issued_at: r.issued_at ? new Date(r.issued_at).toISOString() : null,
    })),
    partnerBonuses,
    quizzes: quizzesRaw.map((q) => ({
      ...q,
      created_at: new Date(q.created_at).toISOString(),
      questions: questionsMap.get(q.id) ?? [],
    })),
    upcomingBirthdays,
    partnerRedemptions: partnerRedemptionsRaw.map((l) => ({
      id: l.id,
      partnerUsername: l.partner_username,
      fullName: l.full_name,
      cardCode: l.card_code,
      bonusNote: l.bonus_note,
      redeemedAt: new Date(l.redeemed_at).toISOString(),
    })),
    analytics: {
      retentionRate,
      returningFans,
      totalAttendees,
      totalRsvps,
    },
    vipPayments: vipPaymentsRaw.map((p) => ({
      id: p.id,
      userId: p.user_id,
      fullName: p.full_name,
      phoneDisplay: formatPhoneDisplay(p.phone_normalized),
      cardCode: p.card_code,
      amountKzt: p.amount_kzt,
      months: p.months,
      method: p.method,
      status: p.status,
      referenceNote: p.reference_note,
      createdAt: new Date(p.created_at).toISOString(),
      reviewedAt: p.reviewed_at ? new Date(p.reviewed_at).toISOString() : null,
    })),
    settings,
  });
}
