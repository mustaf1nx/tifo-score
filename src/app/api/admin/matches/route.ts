import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const clubId = Number(body.clubId);
  const homeTeam = String(body.homeTeam ?? "").trim();
  const awayTeam = String(body.awayTeam ?? "").trim();
  const tournament = String(body.tournament ?? "Матч клуба").trim();
  const location = String(body.location ?? "Просмотр в баре (Алматы)").trim();
  const kickoffAt = String(body.kickoffAt ?? "").trim();
  const isClubViewing = body.isClubViewing === false ? 0 : 1;

  if (!Number.isInteger(clubId) || !homeTeam || !awayTeam || !kickoffAt) {
    return NextResponse.json(
      { error: "Заполните клуб, команды и дату начала матча" },
      { status: 400 }
    );
  }

  const db = getDb();
  const info = db
    .prepare(`
      INSERT INTO matches (club_id, home_team, away_team, tournament, location, kickoff_at, is_club_viewing)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(clubId, homeTeam, awayTeam, tournament, location, kickoffAt, isClubViewing);

  return NextResponse.json({ ok: true, matchId: Number(info.lastInsertRowid) }, { status: 201 });
}
