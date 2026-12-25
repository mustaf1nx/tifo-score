import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { formatPhoneDisplay, isAdminAuthenticated } from "@/lib/auth";

function csvEscape(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  // Prevent CSV/formula injection in Excel / Google Sheets (e.g. name "=HYPERLINK(...)")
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
  const db = getDb();

  let matchId = matchIdParam ? Number(matchIdParam) : null;
  if (!matchId || !Number.isInteger(matchId)) {
    const firstMatch = db
      .prepare(`SELECT id FROM matches ORDER BY id ASC LIMIT 1`)
      .get() as { id: number } | undefined;
    matchId = firstMatch?.id ?? null;
  }

  const rows = db
    .prepare(`
      SELECT
        u.id,
        u.card_code,
        u.full_name,
        u.phone_normalized,
        u.created_at,
        (
          SELECT GROUP_CONCAT(c.name, ' / ')
          FROM club_memberships cm
          JOIN clubs c ON c.id = cm.club_id
          WHERE cm.user_id = u.id
        ) AS clubs_list,
        (
          SELECT ch.scanned_at
          FROM checkins ch
          WHERE ch.user_id = u.id AND ch.match_id = ? AND ch.cancelled_at IS NULL
          LIMIT 1
        ) AS match_scanned_at,
        (
          SELECT p.home_score || ':' || p.away_score
          FROM predictions p
          WHERE p.user_id = u.id AND p.match_id = ?
          LIMIT 1
        ) AS match_prediction,
        (
          SELECT COALESCE(SUM(l.points), 0)
          FROM point_ledger l
          WHERE l.user_id = u.id AND l.match_id = ? AND l.type = 'attendance' AND l.voided_at IS NULL
        ) AS attendance_points,
        (
          SELECT COALESCE(SUM(l.points), 0)
          FROM point_ledger l
          WHERE l.user_id = u.id AND l.match_id = ? AND l.type IN ('prediction_outcome', 'prediction_exact') AND l.voided_at IS NULL
        ) AS prediction_points,
        (
          SELECT COALESCE(SUM(l.points), 0)
          FROM point_ledger l
          WHERE l.user_id = u.id AND l.voided_at IS NULL
        ) AS total_balance,
        EXISTS(SELECT 1 FROM vip_intents v WHERE v.user_id = u.id) AS vip_intent
      FROM users u
      ORDER BY total_balance DESC, u.card_number ASC, u.id ASC
    `)
    .all(matchId ?? -1, matchId ?? -1, matchId ?? -1, matchId ?? -1) as Array<{
    id: number;
    card_code: string | null;
    full_name: string;
    phone_normalized: string;
    created_at: string;
    clubs_list: string | null;
    match_scanned_at: string | null;
    match_prediction: string | null;
    attendance_points: number;
    prediction_points: number;
    total_balance: number;
    vip_intent: number;
  }>;

  const headers = [
    "№ карты",
    "ФИО",
    "Телефон",
    "Сообщества",
    "Пришёл на просмотр",
    "Время скана (UTC)",
    "Прогноз на матч",
    "Баллы за посещение",
    "Баллы за прогноз",
    "Итого баллов (баланс)",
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
        r.match_scanned_at ? "Да" : "Нет",
        r.match_scanned_at || "",
        r.match_prediction || "",
        r.attendance_points,
        r.prediction_points,
        r.total_balance,
        r.vip_intent ? "Да" : "Нет",
        r.created_at,
      ]
        .map(csvEscape)
        .join(";")
    );
  }

  // UTF-8 BOM + semicolon separator opens seamlessly in Excel (RU locale) and Google Sheets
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
