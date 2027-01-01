import { isAdminAuthenticated } from "@/lib/auth";
import { query, queryAll } from "@/lib/db";

import { checkFixture } from "@/lib/footballServer";
import type { FixtureKey } from "@/lib/football";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) return new Response(null, { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const body = await request.json().catch(() => null);
  if (body?.action === "check") {
    const last = (globalThis as typeof globalThis & { lastResultScan?: number }).lastResultScan;
    const matches = await queryAll<FixtureKey & { previous: boolean }>(
      `SELECT home_team AS home, away_team AS away, tournament AS competition,
        kickoff_at AS kickoff, status='finished' AS previous FROM matches WHERE id IN (
        (SELECT id FROM matches WHERE status='finished' AND scored_at IS NOT NULL ORDER BY kickoff_at DESC LIMIT 1)
        UNION ALL
        (SELECT id FROM matches WHERE status<>'finished' AND kickoff_at>now()-interval '4 hours' ORDER BY kickoff_at LIMIT 1)
      ) ORDER BY kickoff_at DESC`,
    );
    const lines = [last && Date.now() - last < 180000
      ? "Планировщик работает" : "Нет недавней отметки планировщика"];
    for (const m of matches) lines.push(m.home + " — " + m.away + " · " + await checkFixture(m, m.previous));
    return Response.json({ lines });
  }
  if (process.env.API_FOOTBALL_KEY?.trim()) return new Response(null, { status: 409 });
  if (typeof body?.key !== "string" || !/^[a-zA-Z0-9_-]{20,100}$/.test(body.key))
    return new Response(null, { status: 400 });
  const saved = await query(
    "INSERT INTO football_credentials(api_key) VALUES ($1) ON CONFLICT DO NOTHING",
    [body.key],
  );
  return new Response(null, { status: saved.rowCount ? 201 : 409 });
}
