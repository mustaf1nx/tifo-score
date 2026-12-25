import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import {
  computeEffectiveVipStatus,
  getCurrentAdmin,
  maskName,
  normalizePhone,
  UserRecord,
} from "@/lib/auth";

/**
 * Partner QR scanner endpoint.
 * Verifies VIP membership without exposing phone numbers or full personal data,
 * and records discount redemption so screenshots cannot be abused.
 */
export async function POST(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || (admin.role !== "partner" && admin.role !== "owner")) {
    return NextResponse.json(
      { error: "Доступ только для партнёра или администратора" },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const rawCode = String(body.code ?? "").trim();
  const recordRedemption = body.record === true;
  const bonusNote = String(body.bonusNote ?? "Скидка VIP-партнёра").trim().slice(0, 140);

  if (!rawCode) {
    return NextResponse.json({ error: "Пустой код" }, { status: 400 });
  }

  const upper = rawCode.toUpperCase();
  const numericCandidate = Number(rawCode.replace(/^TS-?/i, ""));
  const phoneCandidate = normalizePhone(rawCode);

  let user = await queryOne<UserRecord>(
    `SELECT * FROM users WHERE qr_token = $1 OR UPPER(card_code) = $2`,
    [rawCode, upper]
  );
  if (!user && Number.isInteger(numericCandidate) && numericCandidate > 0 && rawCode.length <= 8) {
    user = await queryOne<UserRecord>(`SELECT * FROM users WHERE card_number = $1`, [
      numericCandidate,
    ]);
  }
  if (!user && phoneCandidate.length >= 10) {
    user = await queryOne<UserRecord>(`SELECT * FROM users WHERE phone_normalized = $1`, [
      phoneCandidate,
    ]);
  }

  if (!user) {
    return NextResponse.json(
      { error: `Карта «${rawCode}» не найдена` },
      { status: 404 }
    );
  }

  const vipStatus = computeEffectiveVipStatus(user);
  const vipActive = vipStatus === "active";

  const todayCountRow = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM partner_redemptions
     WHERE user_id = $1 AND partner_admin_id = $2
       AND redeemed_at >= NOW() - INTERVAL '24 hours'`,
    [user.id, admin.id]
  );

  let recorded = false;
  if (recordRedemption && vipActive) {
    await query(
      `INSERT INTO partner_redemptions (partner_admin_id, partner_username, user_id, bonus_note)
       VALUES ($1, $2, $3, $4)`,
      [admin.id, admin.username, user.id, bonusNote]
    );
    recorded = true;
  }

  return NextResponse.json({
    ok: true,
    vipActive,
    vipStatus,
    vipExpiresAt: user.vip_expires_at ? new Date(user.vip_expires_at).toISOString() : null,
    member: {
      fullName: admin.role === "owner" ? user.full_name : maskName(user.full_name),
      cardCode: user.card_code,
    },
    usedTodayCount: (todayCountRow?.cnt ?? 0) + (recorded ? 1 : 0),
    recorded,
  });
}
