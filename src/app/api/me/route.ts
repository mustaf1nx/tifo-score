import { memberRevision } from "@/lib/memberRevision";
import { calendarTeam } from "@/lib/calendar";
import { clubVisuals } from "@/lib/rewardImages";
import { NextResponse } from "next/server";
import { query, queryAll, queryOne } from "@/lib/db";
import {
  computeEffectiveVipStatus,
  formatBirthDateIso,
  formatPhoneDisplay,
  generateReferralCode,
  getCurrentMember,
} from "@/lib/auth";
import {
  getBirthdayWindowInfo,
  getScoringSettings,

  getUserViewingStreak,
  isPredictionOpen,
} from "@/lib/scoring";
import { computeAchievements } from "@/lib/achievements";

export async function GET() {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const [settings, wallet, streak] = await Promise.all([
    getScoringSettings(),
    // One snapshot prevents a new credit from arriving between the SUM and the animation queue.
    queryOne<{revision:string; total:number; notices:import("@/lib/useMe").CoinNotice[]}>(
      `SELECT ${memberRevision} AS revision, COALESCE(sum(points),0)::double precision AS total,
        COALESCE(json_agg(json_build_object('id',id,'type',type,'points',points,'badge',achievement_id)
          ORDER BY created_at, (type='achievement'), id)
          FILTER (WHERE notified_at IS NULL AND (type='achievement' OR
            (points>0 AND id>(SELECT value::int FROM settings WHERE key='coin_notice_cutoff')))), '[]') AS notices
       FROM point_ledger WHERE user_id=$1 AND voided_at IS NULL`,[member.id]),
    getUserViewingStreak(member.id),
  ]);

  const clubs = await queryAll<{
    id: number;
    slug: string;
    name: string;
    subtitle: string;
    description: string;
    accent_color: string;
    calendar_team: number | null;
    badge_text: string;
    member_count: number;
    joined: boolean;
  }>(
    `SELECT
       c.id,
       c.slug,
       c.name,
       c.subtitle,
       c.description,
       c.accent_color,
       c.calendar_team, c.badge_text,
       (SELECT COUNT(*)::int FROM club_memberships cm2 WHERE cm2.club_id = c.id) AS member_count,
       EXISTS(
         SELECT 1 FROM club_memberships cm
         WHERE cm.club_id = c.id AND cm.user_id = $1
       ) AS joined
     FROM clubs c
     ORDER BY c.sort_order ASC, c.id ASC`,
    [member.id]
  );

  const joinedClubIds = new Set(clubs.filter((c) => c.joined).map((c) => c.id));

  const rawMatches = await queryAll<{
    id: number;
    club_id: number;
    home_team: string;
    away_team: string;
    tournament: string;
    location: string;
    map_url: string | null;
    kickoff_at: string | Date;
    status: string;
    predictions_locked: boolean;
    is_club_viewing: boolean;
    home_score: number | null;
    away_score: number | null;
    club_name: string;
    club_badge: string;
    club_color: string;
    pred_home: number | null;
    pred_away: number | null;
    pred_updated_at: string | Date | null;
    checked_in_at: string | Date | null;
    prediction_points: number;
    rsvp_count: number;
    user_rsvp: boolean;
  }>(
    `SELECT
       m.*,
       c.name AS club_name,
       c.badge_text AS club_badge,
       c.accent_color AS club_color,
       p.home_score AS pred_home,
       p.away_score AS pred_away,
       p.updated_at AS pred_updated_at,
       (
         SELECT ch.scanned_at FROM checkins ch
         WHERE ch.match_id = m.id AND ch.user_id = $1 AND ch.cancelled_at IS NULL
         LIMIT 1
       ) AS checked_in_at,
       (
         SELECT COALESCE(SUM(l.points), 0)::double precision FROM point_ledger l
         WHERE l.match_id = m.id AND l.user_id = $1
           AND l.type IN ('prediction_outcome', 'prediction_exact')
           AND l.voided_at IS NULL
       ) AS prediction_points,
       (SELECT COUNT(*)::int FROM match_rsvps r WHERE r.match_id = m.id) AS rsvp_count,
       EXISTS(SELECT 1 FROM match_rsvps r WHERE r.match_id = m.id AND r.user_id = $1) AS user_rsvp
     FROM matches m
     JOIN clubs c ON c.id = m.club_id
     LEFT JOIN predictions p ON p.match_id = m.id AND p.user_id = $1
     ORDER BY m.kickoff_at ASC, m.id ASC`,
    [member.id]
  );

  const motmPolls = await queryAll<{
    id: number;
    match_id: number;
    candidates_json: string[];
    lineup_ready:boolean;
    is_open: boolean;
    points_reward: number;
  }>(`SELECT * FROM motm_polls`);

  const motmVotes = await queryAll<{
    poll_id: number;
    user_id: number;
    player_index: number;
  }>(`SELECT poll_id, user_id, player_index FROM motm_votes`);

  const motmMap = new Map(motmPolls.map((p) => [p.match_id, p]));

  const matches = rawMatches.map((m) => {
    const poll = motmMap.get(m.id);
    let motmPoll: {
      id: number;
      candidates: string[];
      isOpen: boolean;
      votingStarted: boolean;
      pointsReward: number;
      myVote: number | null;
      counts: number[] | null;
      totalVotes: number;
    } | null = null;

    if (poll) {
      const pVotes = motmVotes.filter((v) => v.poll_id === poll.id);
      const myVoteRow = pVotes.find((v) => v.user_id === member.id);
      const counts = Array(poll.candidates_json.length).fill(0);
      for (const v of pVotes) {
        if (v.player_index >= 0 && v.player_index < counts.length) counts[v.player_index]++;
      }
      const votingStarted = m.status === "finished" && poll.lineup_ready;
      motmPoll = {
        id: poll.id,
        candidates: poll.candidates_json,
        isOpen: poll.is_open && votingStarted,
        votingStarted,
        pointsReward: poll.points_reward,
        myVote: myVoteRow ? myVoteRow.player_index : null,
        counts: votingStarted && (myVoteRow || !poll.is_open) ? counts : null,
        totalVotes: pVotes.length,
      };
    }

    return {
      id: m.id,
      clubId: m.club_id,
      clubName: m.club_name,
      clubBadge: m.club_badge,
      clubColor: m.club_color,
      homeTeam: m.home_team,
      awayTeam: m.away_team,
      tournament: m.tournament,
      location: m.location,
      mapUrl: m.map_url,
      kickoffAt: new Date(m.kickoff_at).toISOString(),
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
              updatedAt: m.pred_updated_at ? new Date(m.pred_updated_at).toISOString() : null,
            }
          : null,
      checkedInAt: m.checked_in_at ? new Date(m.checked_in_at).toISOString() : null,
      predictionPoints: Number(m.prediction_points) || 0,
      rsvpCount: Number(m.rsvp_count) || 0,
      userRsvp: Boolean(m.user_rsvp),
      motmPoll,
    };
  });

  const ledger = await queryAll<{
    id: number;
    type: string;
    points: number;
    multiplier: number;
    note: string;
    created_at: string | Date;
    voided_at: string | Date | null;
    void_reason: string | null;
  }>(
    `SELECT id, type, points, multiplier, note, created_at, voided_at, void_reason
     FROM point_ledger
     WHERE user_id = $1
     ORDER BY id DESC
     LIMIT 50`,
    [member.id]
  );

  const vipIntent = await queryOne<{
    price_kzt: number;
    comment: string;
    created_at: string | Date;
  }>(`SELECT price_kzt, comment, created_at FROM vip_intents WHERE user_id = $1`, [
    member.id,
  ]);

  const pendingVipPayment = await queryOne<{
    id: number;
    amount_kzt: number;
    months: number;
    method: string;
    created_at: string | Date;
  }>(
    `SELECT id, amount_kzt, months, method, created_at
     FROM vip_payments
     WHERE user_id = $1 AND status = 'pending'
     ORDER BY id DESC LIMIT 1`,
    [member.id]
  );

  const birthDate = formatBirthDateIso(member.birth_date);
  const birthdayInfo = getBirthdayWindowInfo(birthDate);
  const bdayClaim = await queryOne<{ id: number }>(
    `SELECT id FROM birthday_claims WHERE user_id = $1 AND year = $2`,
    [member.id, birthdayInfo.currentYear]
  );

  const effectiveVipStatus = computeEffectiveVipStatus(member);

  // Ensure legacy user also has a referral code
  let referralCode = member.referral_code;
  if (!referralCode) {
    referralCode = generateReferralCode();
    await query(`UPDATE users SET referral_code = $1 WHERE id = $2`, [
      referralCode,
      member.id,
    ]);
  }

  const [achStatsRow, refStatsRow, grants] = await Promise.all([
    queryOne<{
      attendance_count: number;
      predictions_count: number;
      exact_score_count: number;
      perfect_quiz_count: number;
    }>(
      `SELECT
         (SELECT COUNT(*)::int FROM checkins WHERE user_id = $1 AND cancelled_at IS NULL) AS attendance_count,
         (SELECT COUNT(*)::int FROM predictions WHERE user_id = $1) AS predictions_count,
         (SELECT COUNT(*)::int FROM point_ledger WHERE user_id = $1 AND type = 'prediction_exact' AND voided_at IS NULL) AS exact_score_count,
         (SELECT COUNT(*)::int FROM quiz_submissions WHERE user_id = $1 AND total_questions > 0 AND correct_count = total_questions) AS perfect_quiz_count`,
      [member.id]
    ),
    queryOne<{ invited_count: number; converted_count: number }>(
      `SELECT
         COUNT(*)::int AS invited_count,
         COUNT(*) FILTER (WHERE referral_rewarded = TRUE)::int AS converted_count
       FROM users WHERE referred_by_user_id = $1`,
      [member.id]
    ),
    queryAll<{id:number;achievement_id:string;points:number;pending:boolean;voided:boolean}>(
      "SELECT id,achievement_id,points,notified_at IS NULL AND voided_at IS NULL AS pending,voided_at IS NOT NULL AS voided FROM point_ledger WHERE user_id=$1 AND achievement_id IS NOT NULL",[member.id]),
  ]);

  const achievements = computeAchievements({
    attendanceCount: achStatsRow?.attendance_count ?? 0,
    streak,
    predictionsCount: achStatsRow?.predictions_count ?? 0,
    exactScoreCount: achStatsRow?.exact_score_count ?? 0,
    perfectQuizCount: achStatsRow?.perfect_quiz_count ?? 0,
    referralsConverted: refStatsRow?.converted_count ?? 0,
    vipActive: effectiveVipStatus === "active",
  }).map(a=>{
    const grant=grants.find(g=>g.achievement_id===a.id);
    return {...a,reward:grant ? (grant.voided?0:grant.points) : settings.achievement_rewards[a.id],
      grantId:grant?.id,pendingNotice:grant?.pending};
  });

  return NextResponse.json({
    authenticated: true,
    revision: wallet?.revision,
    user: {
      id: member.id,
      fullName: member.full_name,
      phoneDisplay: formatPhoneDisplay(member.phone_normalized),
      cardNumber: member.card_number,
      cardCode: member.card_code,
      qrToken: member.qr_token,
      cardIssuedAt: member.card_issued_at
        ? new Date(member.card_issued_at).toISOString()
        : null,
      birthDate,
      vipStatus: effectiveVipStatus,
      vipExpiresAt: member.vip_expires_at
        ? new Date(member.vip_expires_at).toISOString()
        : null,
      vipPausedRemainingDays: member.vip_paused_remaining_days ?? 0,
      personalLinkPath: `/m/${member.access_token}`,
      referralCode,
      hasPassword: Boolean(member.password_hash),
      createdAt: new Date(member.created_at).toISOString(),
    },
    referrals: {
      code: referralCode,
      invitedCount: refStatsRow?.invited_count ?? 0,
      convertedCount: refStatsRow?.converted_count ?? 0,
      rewardPerFriend: settings.points_referral,
    },
    achievements,
    birthday: {
      birthDate,
      isBirthdayWindow: birthdayInfo.isBirthdayWindow,
      isExactBirthday: birthdayInfo.isExactBirthday,
      daysUntil: birthdayInfo.daysUntil,
      claimedThisYear: Boolean(bdayClaim),
      bonusPoints: settings.points_birthday,
    },
    balance: Math.round((wallet?.total ?? 0)*100)/100,
    coinNotices: wallet?.notices ?? [],
    streak,
    clubs: clubs.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      subtitle: c.subtitle,
      description: c.description,
      accentColor: c.accent_color,
      calendarTeam: calendarTeam(c),
      badgeText: c.badge_text,
      memberCount: Number(c.member_count) || 0,
      joined: Boolean(c.joined),
    })),
    visuals: await clubVisuals(matches),
    matches,
    ledger: ledger.map((l) => ({
      ...l,
      created_at: new Date(l.created_at).toISOString(),
      voided_at: l.voided_at ? new Date(l.voided_at).toISOString() : null,
    })),
    vipIntent: vipIntent
      ? {
          interested: true,
          priceKzt: vipIntent.price_kzt,
          comment: vipIntent.comment,
          createdAt: new Date(vipIntent.created_at).toISOString(),
        }
      : { interested: false },
    pendingVipPayment: pendingVipPayment
      ? {
          id: pendingVipPayment.id,
          amountKzt: pendingVipPayment.amount_kzt,
          months: pendingVipPayment.months,
          method: pendingVipPayment.method,
          createdAt: new Date(pendingVipPayment.created_at).toISOString(),
        }
      : null,
    settings,
  });
}
