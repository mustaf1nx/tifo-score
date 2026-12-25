import { NextResponse } from "next/server";
import { query, runInTransaction } from "@/lib/db";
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

  const candidates: string[] = Array.isArray(body.candidates)
    ? [
        ...new Set<string>(
          body.candidates.map((x: unknown) => String(x).trim()).filter(Boolean)
        ),
      ].slice(0, 12)
    : [];
  const isOpen = body.isOpen !== false;
  const pointsReward = Math.max(0, Number(body.pointsReward ?? 2));

  if (candidates.length < 2) {
    return NextResponse.json(
      { error: "Укажите минимум 2 игрока через запятую" },
      { status: 400 }
    );
  }

  await runInTransaction(async (client) => {
    const prevRes = await client.query<{ id: number; candidates_json: string[] }>(
      `SELECT id, candidates_json FROM motm_polls WHERE match_id = $1 FOR UPDATE`,
      [matchId]
    );
    const prev = prevRes.rows[0];

    await client.query(
      `INSERT INTO motm_polls (match_id, candidates_json, is_open, points_reward)
       VALUES ($1, $2::jsonb, $3, $4)
       ON CONFLICT (match_id) DO UPDATE SET
         candidates_json = EXCLUDED.candidates_json,
         is_open = EXCLUDED.is_open,
         points_reward = EXCLUDED.points_reward`,
      [matchId, JSON.stringify(candidates), isOpen, pointsReward]
    );
    if (!prev) return;

    // Votes are stored by position, so keep each one on the same player.
    // Votes for removed players are dropped with their points: those members can vote again.
    const votesRes = await client.query<{
      id: number;
      user_id: number;
      player_index: number;
    }>(`SELECT id, user_id, player_index FROM motm_votes WHERE poll_id = $1`, [prev.id]);
    for (const vote of votesRes.rows) {
      const newIndex = candidates.indexOf(prev.candidates_json[vote.player_index]);
      if (newIndex === vote.player_index) continue;
      if (newIndex >= 0) {
        await client.query(`UPDATE motm_votes SET player_index = $1 WHERE id = $2`, [
          newIndex,
          vote.id,
        ]);
        continue;
      }
      await client.query(`DELETE FROM motm_votes WHERE id = $1`, [vote.id]);
      await client.query(
        `UPDATE point_ledger
         SET voided_at = NOW(), voided_by = 'admin', void_reason = 'Игрок убран из голосования'
         WHERE user_id = $1 AND match_id = $2 AND type = 'motm' AND voided_at IS NULL`,
        [vote.user_id, matchId]
      );
    }
  });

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
