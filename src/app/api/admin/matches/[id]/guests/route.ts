import {getCurrentAdmin} from "@/lib/auth";
import {canManage} from "@/lib/clubAccess";

import { queryAll, queryOne } from "@/lib/db";
import type { SheetData } from "write-excel-file";

export type Guest = {
  id: number;
  name: string;
  card: string | null;
  rsvp: string | null;
  arrival: string | null;
};

const date = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Almaty",
  dateStyle: "short",
  timeStyle: "short",
});
const timestamp = (v: string | null) => (v ? date.format(new Date(v)) : "");

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin=await getCurrentAdmin();
  if (!admin || !(await canManage("match",Number((await params).id),admin))) return new Response(null, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647)
    return new Response(null, { status: 400 });
  const match = await queryOne<{
    home_team: string;
    away_team: string;
    kickoff_at: string;
    club: string;
    location: string;
  }>(
    `SELECT m.home_team,m.away_team,m.kickoff_at,m.location,c.name AS club
     FROM matches m JOIN clubs c ON c.id=m.club_id WHERE m.id=$1`,
    [id],
  );
  if (!match) return new Response(null, { status: 404 });

  // One active check-in and one RSVP at most per guest and match.
  const guests = await queryAll<Guest>(
    `SELECT u.id, u.full_name AS name, u.card_code AS card, r.created_at AS rsvp, ch.scanned_at AS arrival
     FROM (SELECT user_id, created_at FROM match_rsvps WHERE match_id=$1) r
     FULL JOIN (SELECT user_id, scanned_at FROM checkins WHERE match_id=$1 AND cancelled_at IS NULL) ch USING (user_id)
     JOIN users u ON u.id=COALESCE(r.user_id,ch.user_id)
     WHERE $2::int IS NULL OR EXISTS(SELECT 1 FROM club_memberships WHERE club_id=$2 AND user_id=u.id)
     ORDER BY ch.scanned_at DESC NULLS LAST, u.full_name, u.id`,
    [id,admin.club_id],
  );
  const headers = { "Cache-Control": "private, no-store" };
  if (new URL(request.url).searchParams.get("format") !== "xlsx")
    return Response.json(guests, { headers });

  const { default: writeXlsx } = await import("write-excel-file/node");
  const title = [
    match.club,
    match.home_team + " — " + match.away_team,
    timestamp(match.kickoff_at),
    match.location,
  ]
    .filter(Boolean)
    .join(" · ");
  const rows: SheetData = [
    [
      {
        value: title,
        type: String,
        span: 6,
        fontWeight: "bold",
        backgroundColor: "#17171A",
        color: "#FFFFFF",
        height: 32,
        wrap: true,
      },
    ],
    ["Болельщик", "Карта", "Я приду", "Статус", "Заявка (Алматы)", "Вход (Алматы)"].map((value) => ({
      value,
      fontWeight: "bold",
      backgroundColor: "#FF691F",
      height: 22,
    })),
    ...guests.map((g) => [
      { type: String, value: g.name },
      { type: String, value: g.card ?? "" },
      { value: g.rsvp ? "Да" : "Нет" },
      { value: g.arrival ? "Пришёл" : "Собирается", color: g.arrival ? "#08714C" : "#A34400" },
      { value: timestamp(g.rsvp) },
      { value: timestamp(g.arrival) },
    ]),
  ];
  const buffer = await writeXlsx(rows, {
    buffer: true,
    sheet: "Гости",
    stickyRowsCount: 2,
    columns: [36, 16, 14, 20, 24, 24].map((width) => ({ width })),
  });
  return new Response(new Uint8Array(buffer), {
    headers: {
      ...headers,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="tifo-guests-' + id + '.xlsx"',
    },
  });
}
