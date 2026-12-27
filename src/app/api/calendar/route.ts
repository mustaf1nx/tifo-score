import { getCurrentMember, isAdminAuthenticated } from "@/lib/auth";
import { leagueSchedule } from "@/lib/leagueSchedule";
import seed from "@/lib/calendarSeed.json";
import { runInTransaction, queryOne } from "@/lib/db";
import { teams, calendarTeam, validTeam, type Game } from "@/lib/calendar";
import { leagues, fetchSchedule } from "@/lib/schedule";
export async function GET(req: Request) {
  if (!(await getCurrentMember()) && !(await isAdminAuthenticated()))
    return new Response(null, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get("club"));
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) return new Response(null, { status: 400 });
  const club = await queryOne<{ name: string; calendar_team: number | null }>(
    "SELECT name,calendar_team FROM clubs WHERE id=$1",
    [id],
  );
  const team = club && calendarTeam(club);
  if (!team || !validTeam(team)) return new Response(null, { status: 404 });
  type Snapshot = { leagueOnly?: boolean; updated: string; games: Game[] };
  const key = "fixtures-v2:" + team;
  const saved = await runInTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(41922,hashtext($1))", [key]);
    const row = (
      await client.query<{ payload: Snapshot | null; fresh: boolean }>(
        "SELECT payload,retry_at>NOW() AS fresh FROM football_cache WHERE cache_key=$1",
        [key],
      )
    ).rows[0];
    if (row?.fresh) return row.payload;
    let snapshot: Snapshot | null = row?.payload ?? null;
    let ttl = 15;
    try {
      snapshot = await fetchSchedule(team);
      ttl = 360;
    } catch (err) {
      try {
        const league = await leagueSchedule(team);
        if (!snapshot || snapshot.leagueOnly || Date.now() - Date.parse(snapshot.updated) > 7 * 86400000)
          snapshot = league;
        ttl = 360;
      } catch {
        /* Retain the previous successful response when both feeds are down. */
      }
      console.warn(
        "Calendar unavailable",
        team,
        err instanceof Error ? err.message.slice(0, 60) : "unknown",
      );
    }
    await client.query(
      "INSERT INTO football_cache(cache_key,payload,retry_at) VALUES ($1,$2,now()+$3::int * interval '1 minute') ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,retry_at=excluded.retry_at",
      [key, snapshot ? JSON.stringify(snapshot) : null, ttl],
    );
    return snapshot;
  });
  const initial = seed[String(team) as keyof typeof seed];
  const source =
    (saved?.leagueOnly && initial && Date.now() - Date.parse(initial.updated) < 7 * 86400000
      ? null
      : saved) ??
    (initial && {
      updated: initial.updated,
      games: initial.games.map((g) => ({
        ...g,
        home: teams[Number(g.home)] ?? g.h,
        away: teams[Number(g.away)] ?? g.a,
        league: leagues[g.league] ?? g.league,
      })),
    });
  if (!source || Date.now() - Date.parse(source.updated) > 7 * 86400000)
    return new Response(null, { status: 503 });
  const games = source.games
    .filter((g) => Date.parse(g.date) > Date.now())
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .slice(0, 5);
  return Response.json(
    {
      team,
      games,
      leagueOnly: !!saved?.leagueOnly && source === saved,
      cachedAt:
        source !== saved || Date.now() - Date.parse(source.updated) > 21600000 ? source.updated : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
