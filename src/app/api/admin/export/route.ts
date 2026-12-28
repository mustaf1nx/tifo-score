import { NextResponse } from "next/server";
import { queryAll, queryOne } from "@/lib/db";
import { computeEffectiveVipStatus, formatPhoneDisplay, isAdminAuthenticated, VipStatus } from "@/lib/auth";

function csvEscape(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes(";")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const matchIdParam = searchParams.get("matchId");

  let matchId = matchIdParam ? Number(matchIdParam) : null;
  if (!matchId || !Number.isInteger(matchId)) {
    const firstMatch = await queryOne<{ id: number }>(
      `SELECT id FROM matches ORDER BY id ASC LIMIT 1`
    );
    matchId = firstMatch?.id ?? -1;
  }

  const rows = await queryAll<{
    id: number;
    card_code: string | null;
    full_name: string;
    phone_normalized: string;
    vip_status: VipStatus;
    vip_expires_at: string | Date | null;
    created_at: string | Date;
    clubs_list: string | null;
    match_scanned_at: string | Date | null;
    match_prediction: string | null;
    attendance_points: number;
    prediction_points: number;
    total_balance: number;
    vip_intent: boolean;
  }>(
    `SELECT
       u.id,
       u.card_code,
       u.full_name,
       u.phone_normalized,
       u.vip_status,
       u.vip_expires_at,
       u.created_at,
       (
         SELECT STRING_AGG(c.name, ' / ' ORDER BY c.sort_order)
         FROM club_memberships cm
         JOIN clubs c ON c.id = cm.club_id
         WHERE cm.user_id = u.id
       ) AS clubs_list,
       (
         SELECT ch.scanned_at
         FROM checkins ch
         WHERE ch.user_id = u.id AND ch.match_id = $1 AND ch.cancelled_at IS NULL
         LIMIT 1
       ) AS match_scanned_at,
       (
         SELECT p.home_score::text || ':' || p.away_score::text
         FROM predictions p
         WHERE p.user_id = u.id AND p.match_id = $1
         LIMIT 1
       ) AS match_prediction,
       (
         SELECT COALESCE(SUM(l.points), 0)::double precision
         FROM point_ledger l
         WHERE l.user_id = u.id AND l.match_id = $1 AND l.type = 'attendance' AND l.voided_at IS NULL
       ) AS attendance_points,
       (
         SELECT COALESCE(SUM(l.points), 0)::double precision
         FROM point_ledger l
         WHERE l.user_id = u.id AND l.match_id = $1 AND l.type IN ('prediction_outcome', 'prediction_exact') AND l.voided_at IS NULL
       ) AS prediction_points,
       (
         SELECT COALESCE(SUM(l.points), 0)::double precision
         FROM point_ledger l
         WHERE l.user_id = u.id AND l.voided_at IS NULL
       ) AS total_balance,
       EXISTS(SELECT 1 FROM vip_intents v WHERE v.user_id = u.id) AS vip_intent
     FROM users u
     ORDER BY total_balance DESC, u.card_number ASC NULLS LAST, u.id ASC`,
    [matchId]
  );

  const headers = [
    "№ карты",
    "ФИО",
    "Телефон",
    "Сообщества",
    "Статус VIP",
    "Пришёл на просмотр",
    "Время скана (UTC)",
    "Прогноз на матч",
    "Tifo Coins за посещение",
    "Tifo Coins за прогноз",
    "Итого Tifo Coins (баланс)",
    "Хочет в VIP (4990 ₸)",
    "Дата регистрации (UTC)",
  ];

  const lines = [headers.map(csvEscape).join(";")];
  for (const r of rows) {
    lines.push(
      [
        r.card_code || "Без карты",
        r.full_name,
        formatPhoneDisplay(r.phone_normalized),
        r.clubs_list || "—",
        computeEffectiveVipStatus(r),
        r.match_scanned_at ? "Да" : "Нет",
        r.match_scanned_at ? new Date(r.match_scanned_at).toISOString() : "",
        r.match_prediction || "",
        r.attendance_points,
        r.prediction_points,
        r.total_balance,
        r.vip_intent ? "Да" : "Нет",
        new Date(r.created_at).toISOString(),
      ]
        .map(csvEscape)
        .join(";")
    );
  }

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const filename = `tifo-score-results-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
