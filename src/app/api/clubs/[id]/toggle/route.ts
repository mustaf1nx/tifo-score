import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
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

  const db = getDb();
  const club = db.prepare(`SELECT id FROM clubs WHERE id = ?`).get(clubId);
  if (!club) {
    return NextResponse.json({ error: "Сообщество не найдено" }, { status: 404 });
  }

  const existing = db
    .prepare(`SELECT id FROM club_memberships WHERE user_id = ? AND club_id = ?`)
    .get(member.id, clubId) as { id: number } | undefined;

  if (existing) {
    db.prepare(`DELETE FROM club_memberships WHERE id = ?`).run(existing.id);
    return NextResponse.json({ clubId, joined: false });
  } else {
    db.prepare(
      `INSERT INTO club_memberships (user_id, club_id) VALUES (?, ?)`
    ).run(member.id, clubId);
    return NextResponse.json({ clubId, joined: true });
  }
}
