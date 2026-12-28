import { validTeam } from "@/lib/calendar";
import { NextResponse } from "next/server";
import { query, queryOne, runInTransaction } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const clubId = Number(id);
  const body = await request.json().catch(() => ({}));

  const existing = await queryOne<{ id: number }>(`SELECT id FROM clubs WHERE id = $1`, [
    clubId,
  ]);
  if (!existing) {
    return NextResponse.json({ error: "Сообщество не найдено" }, { status: 404 });
  }

  if (body?.calendarTeam !== undefined) {
    if (!validTeam(body.calendarTeam)) return NextResponse.json({error:"Выберите команду"},{status:400});
    await query("UPDATE clubs SET calendar_team=$1 WHERE id=$2",[body.calendarTeam,clubId]);
    return NextResponse.json({ok:true});
  }

  const name = String(body.name ?? "").trim().slice(0, 100);
  const subtitle = String(body.subtitle ?? "").trim().slice(0, 180);
  const description = String(body.description ?? "").trim().slice(0, 400);
  const accentColor = /^#[0-9a-f]{6}$/i.test(String(body.accentColor ?? ""))
    ? String(body.accentColor)
    : undefined;
  const badgeText = String(body.badgeText ?? "").trim().toUpperCase().slice(0, 5);

  if (name.length >= 2) {
    await query(
      `UPDATE clubs
       SET name = $1,
           subtitle = $2,
           description = $3,
           accent_color = COALESCE($4, accent_color),
           badge_text = CASE WHEN $5 != '' THEN $5 ELSE badge_text END
       WHERE id = $6`,
      [name, subtitle, description, accentColor ?? null, badgeText, clubId]
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }
  const { id } = await context.params;
  return runInTransaction(async client => {
    await client.query("SELECT id FROM clubs WHERE id=$1 FOR UPDATE",[Number(id)]);
    const history = await client.query("SELECT 1 FROM matches WHERE club_id=$1 UNION ALL SELECT 1 FROM club_memberships WHERE club_id=$1 LIMIT 1",[Number(id)]);
    if (history.rowCount) return NextResponse.json({error:"Нельзя удалить сообщество с участниками или матчами."},{status:409});
    // A deleted club's quizzes must not become active platform-wide quizzes.
    await client.query("UPDATE quizzes SET is_active=false WHERE club_id=$1",[Number(id)]);
    await client.query("DELETE FROM clubs WHERE id=$1",[Number(id)]);
    return NextResponse.json({ok:true});
  });
}
