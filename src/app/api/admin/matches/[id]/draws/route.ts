import {canManage} from "@/lib/clubAccess";
import { randomInt } from "node:crypto";
import { getCurrentAdmin, maskName } from "@/lib/auth";
import { queryAll, queryOne, runInTransaction } from "@/lib/db";

type Context = { params: Promise<{ id: string }> };
const eligible = `FROM checkins c JOIN users u ON u.id=c.user_id
  JOIN predictions p ON p.match_id=c.match_id AND p.user_id=c.user_id
  WHERE c.match_id=$1 AND c.cancelled_at IS NULL AND NOT u.is_test`;
const membersOnly = " AND EXISTS(SELECT 1 FROM club_memberships cm JOIN matches m ON m.club_id=cm.club_id WHERE m.id=$1 AND cm.user_id=u.id)";
const result = `SELECT d.id,d.prize,d.instructions,d.entrants,d.created_at,d.read_at,d.cancelled_at,
  u.full_name AS name,u.card_code AS card FROM match_draws d LEFT JOIN users u ON u.id=d.user_id`;
const fail = (error: string, status: number) => Response.json({ error }, { status });
const validId = (id: number) => Number.isInteger(id) && id > 0 && id <= 2147483647;

export async function GET(_request: Request, { params }: Context) {
  const actor=await getCurrentAdmin();
  if (!actor || !(await canManage("match",Number((await params).id),actor))) return fail("Нет доступа", 403);
  const id = Number((await params).id);
  if (!validId(id)) return fail("Некорректный матч", 400);
  const [count, draws] = await Promise.all([
    queryOne<{ n: number }>(`SELECT COUNT(*)::int AS n ${eligible}${actor.role==="club"?membersOnly:""}`, [id]),
    queryAll(result + " WHERE d.match_id=$1" + (actor.role==="club"?membersOnly:"") + " ORDER BY d.id DESC", [id]),
  ]);
  return Response.json(
    { count: count?.n ?? 0, draws },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function PATCH(request: Request, { params }: Context) {
  const admin = await getCurrentAdmin();
  if (!admin || !await canManage("match",Number((await params).id),admin)) return fail("Нет доступа", 403);
  const id = Number((await params).id);
  const body = await request.json().catch(() => null);
  if (!validId(id) || !validId(body?.drawId) || body.action !== "cancel")
    return fail("Проверьте матч и розыгрыш", 400);

  return runInTransaction(async (client) => {
    await client.query("SELECT id FROM matches WHERE id=$1 FOR UPDATE", [id]);
    const saved = await client.query(
      `UPDATE match_draws SET cancelled_at=clock_timestamp(), cancelled_by=$3
       WHERE match_id=$1 AND id=$2 AND cancelled_at IS NULL RETURNING id, cancelled_at`,
      [id, body.drawId, admin.id],
    );
    if (!saved.rowCount) return fail("Результат уже отменён или не найден.", 409);
    return Response.json(saved.rows[0]);
  });
}

export async function POST(request: Request, { params }: Context) {
  const actor=await getCurrentAdmin();
  if (!actor || !(await canManage("match",Number((await params).id),actor))) return fail("Нет доступа", 403);
  const id = Number((await params).id);
  const body = await request.json().catch(() => null);
  const prize = typeof body?.prize === "string" ? body.prize.trim() : "";
  const instructions = typeof body?.instructions === "string" ? body.instructions.trim() : "";
  if (
    !validId(id) ||
    !prize ||
    prize.length > 100 ||
    instructions.length > 300 ||
    !Number.isSafeInteger(body?.lastId) ||
    !validId(body?.count)
  )
    return fail("Проверьте приз и список участников", 400);

  return runInTransaction(async (client) => {
    // Serialize draws for one match. Only the latest confirmed history can advance.
    const match = (
      await client.query(
        `SELECT m.home_team,m.away_team,c.name FROM matches m
    JOIN clubs c ON c.id=m.club_id WHERE m.id=$1 FOR UPDATE OF m`,
        [id],
      )
    ).rows[0];
    if (!match) return fail("Матч не найден", 404);
    const last = (
      await client.query("SELECT id FROM match_draws WHERE match_id=$1 ORDER BY id DESC LIMIT 1", [id])
    ).rows[0];
    if ((last?.id ?? 0) !== body.lastId) return fail("Розыгрыш уже состоялся. Проверьте историю.", 409);
    // Active check-ins and predictions are each unique per user and match.
    const people = (
      await client.query(
        "SELECT c.user_id,u.full_name " + eligible + (actor.role==="club"?membersOnly:"") + " ORDER BY c.user_id FOR SHARE OF c,u,p",
        [id],
      )
    ).rows;
    if (!people.length || body.count !== people.length)
      return fail("Число участников изменилось. Проверьте список и подтвердите заново.", 409);
    const winnerIndex = randomInt(people.length);
    const winner = people[winnerIndex].user_id;
    const onScreen = body.onScreen === true;
    const label = match.name + " · " + match.home_team + " — " + match.away_team;
    const draw = (
      await client.query(
        `INSERT INTO match_draws(match_id,event_label,user_id,prize,instructions,entrants,reveal_at)
    VALUES ($1,$2,$3,$4,$5,$6,CASE WHEN $7 THEN clock_timestamp()+interval '10 seconds' END) RETURNING id`,
        [id, label, winner, prize, instructions, people.length, onScreen],
      )
    ).rows[0];
    const row = (await client.query(result + " WHERE d.id=$1", [draw.id])).rows[0];
    if (!onScreen) return Response.json(row, { status: 201 });
    // The reel uses the exact locked check-ins from this draw.
    const names = people.map((p) => maskName(p.full_name));
    const labels = names.map((name, i) =>
      names.indexOf(name) === names.lastIndexOf(name) ? name : name + " · №" + (i + 1),
    );
    return Response.json({ ...row, reel: { names: labels, winnerIndex } }, { status: 201 });
  });
}
