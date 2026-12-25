import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { getCurrentMember } from "@/lib/auth";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const { id } = await context.params;
  const clubId = Number(id);
  if (!Number.isInteger(clubId) || clubId <= 0) {
    return NextResponse.json({ error: "Некорректный ID сообщества" }, { status: 400 });
  }

  const club = await queryOne<{ id: number }>(`SELECT id FROM clubs WHERE id = $1`, [
    clubId,
  ]);
  if (!club) {
    return NextResponse.json({ error: "Сообщество не найдено" }, { status: 404 });
  }

  const existing = await queryOne<{ id: number }>(
    `SELECT id FROM club_memberships WHERE user_id = $1 AND club_id = $2`,
    [member.id, clubId]
  );

  if (existing) {
    await query(`DELETE FROM club_memberships WHERE id = $1`, [existing.id]);
    return NextResponse.json({ clubId, joined: false });
  } else {
    await query(
      `INSERT INTO club_memberships (user_id, club_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [member.id, clubId]
    );
    return NextResponse.json({ clubId, joined: true });
  }
}
