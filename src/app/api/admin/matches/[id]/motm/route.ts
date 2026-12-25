import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Только для владельца" }, { status: 403 });
  }

  const { id } = await context.params;
  const matchId = Number(id);
  const body = await request.json().catch(() => ({}));

  const candidates = Array.isArray(body.candidates)
    ? body.candidates.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 12)
    : [];
  const isOpen = body.isOpen !== false;
  const pointsReward = Math.max(0, Number(body.pointsReward ?? 2));

  if (candidates.length < 2) {
    return NextResponse.json(
      { error: "Укажите минимум 2 игрока через запятую" },
      { status: 400 }
    );
  }

  await query(
    `INSERT INTO motm_polls (match_id, candidates_json, is_open, points_reward)
     VALUES ($1, $2::jsonb, $3, $4)
     ON CONFLICT (match_id) DO UPDATE SET
       candidates_json = EXCLUDED.candidates_json,
       is_open = EXCLUDED.is_open,
       points_reward = EXCLUDED.points_reward`,
    [matchId, JSON.stringify(candidates), isOpen, pointsReward]
  );

  return NextResponse.json({ ok: true });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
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
