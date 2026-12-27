import {getCurrentAdmin} from "@/lib/auth";
import {canManage} from "@/lib/clubAccess";
import { NextResponse } from "next/server";
import { query, runInTransaction } from "@/lib/db";
import { syncMvp } from "@/lib/mvpSync";


export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin=await getCurrentAdmin();
  if (!admin || !(await canManage("match",Number((await context.params).id),admin))) {
    return NextResponse.json({ error: "Только для владельца" }, { status: 403 });
  }

  const { id } = await context.params;
  const matchId = Number(id);
  const body = await request.json().catch(() => ({}));

  if (!Number.isSafeInteger(matchId) || matchId < 1)
    return NextResponse.json({ error: "Матч не найден" }, { status: 400 });
  if (body?.sync === true) return NextResponse.json({ message: await syncMvp(matchId, true) });
  const candidates: string[] = Array.isArray(body.candidates)
    ? [...new Set<string>(body.candidates.map((x: unknown) => String(x).trim()).filter(Boolean))]
    : [];
  const isOpen = body.isOpen !== false;
  const pointsReward = admin.role==="club" ? 2 : Math.max(0, Number(body.pointsReward ?? 2));

  if (candidates.length > 30 || candidates.some((c) => c.length > 120))
    return NextResponse.json({ error: "До 30 игроков, каждое имя до 120 символов" }, { status: 400 });
  if (candidates.length < 2) {
    return NextResponse.json({ error: "Укажите минимум 2 игрока через запятую" }, { status: 400 });
  }

  return runInTransaction(async (client) => {
    await client.query("SELECT id FROM matches WHERE id=$1 FOR UPDATE", [matchId]);
    const old = (await client.query("SELECT id FROM motm_polls WHERE match_id=$1 FOR UPDATE", [matchId]))
      .rows[0];
    if (
      old &&
      (await client.query("SELECT 1 FROM motm_votes WHERE poll_id=$1 LIMIT 1", [old.id])).rowCount
    )
      return NextResponse.json({ error: "Уже есть голоса. Список менять нельзя." }, { status: 409 });
    await client.query(
      `INSERT INTO motm_polls(match_id,candidates_json,is_open,points_reward)
      VALUES($1,$2::jsonb,$3,$4) ON CONFLICT(match_id) DO UPDATE SET candidates_json=excluded.candidates_json,
      is_open=excluded.is_open,from_lineup=false,lineup_ready=true`,
      [matchId, JSON.stringify(candidates), isOpen, pointsReward],
    );
    return NextResponse.json({ ok: true });
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await canManage("match",Number((await context.params).id)))) {
    return NextResponse.json({ error: "Только для владельца" }, { status: 403 });
  }
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  await query(`UPDATE motm_polls SET is_open = $1 WHERE match_id = $2`, [
    Boolean(body.isOpen),
    Number(id),
  ]);
  return NextResponse.json({ ok: true });
}
