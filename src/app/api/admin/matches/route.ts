import { invalidMapLink, validMapLink } from "@/lib/venue";
import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function POST(request: Request) {
  const admin=await getCurrentAdmin();
  if (admin?.role!=="owner" && (admin?.role!=="club"||!admin.club_id)) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const mapUrl = String(body.mapUrl ?? "").trim();
  if (mapUrl && !validMapLink(mapUrl)) {
    return NextResponse.json({ error: invalidMapLink }, { status: 400 });
  }
  const clubId = Number(body.clubId);
  if(admin.role==="club" && clubId!==admin.club_id)return NextResponse.json({error:"Нет доступа"},{status:403});
  const homeTeam = String(body.homeTeam ?? "").trim();
  const awayTeam = String(body.awayTeam ?? "").trim();
  const tournament = String(body.tournament ?? "Матч клуба").trim();
  const location = String(body.location ?? "").trim().slice(0, 140);
  if (!location) {
    return NextResponse.json({ error: "Укажите место просмотра" }, { status: 400 });
  }
  const kickoffAt = String(body.kickoffAt ?? "").trim();
  const isClubViewing = body.isClubViewing !== false;

  if (!Number.isInteger(clubId) || !homeTeam || !awayTeam || !kickoffAt) {
    return NextResponse.json(
      { error: "Заполните клуб, команды и дату начала матча" },
      { status: 400 }
    );
  }

  const created = await queryOne<{ id: number }>(
    `INSERT INTO matches (club_id, home_team, away_team, tournament, location, kickoff_at, is_club_viewing, map_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [clubId, homeTeam, awayTeam, tournament, location, kickoffAt, isClubViewing, mapUrl || null]
  );

  return NextResponse.json({ ok: true, matchId: created!.id }, { status: 201 });
}
