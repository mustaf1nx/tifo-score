import { getCurrentMember, isAdminAuthenticated } from "@/lib/auth";
import seed from "@/lib/calendarSeed.json";
import { runInTransaction, queryOne } from "@/lib/db";
import { teams, calendarTeam, validTeam, type Game } from "@/lib/calendar";
const leagues: Record<string, string> = {
  "eng.1": "АПЛ",
  "eng.fa": "Кубок Англии",
  "eng.league_cup": "Кубок лиги",
  "esp.1": "Ла Лига",
  "esp.copa_del_rey": "Кубок Испании",
  "esp.super_cup": "Суперкубок Испании",
  "uefa.champions": "Лига чемпионов",
  "uefa.europa": "Лига Европы",
  "uefa.europa.conf": "Лига конференций",
  "ita.1": "Серия А",
  "ger.1": "Бундеслига",
  "fra.1": "Лига 1",
};
type Competitor = { homeAway: string; team: { id: string; displayName: string } };
type Event = {
  id: string;
  date: string;
  league?: { slug: string; name: string };
  competitions?: {
    timeValid?: boolean;
    status?: { type?: { state: string; name: string } };
    competitors?: Competitor[];
  }[];
};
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
  type Snapshot = { updated: string; games: Game[] };
  const key = "schedule:" + team;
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
      const r = await fetch(
        "https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/" +
          team +
          "/schedule?fixture=true",
        {
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(6500),
          redirect: "error",
        },
      );
      if (!r.ok) throw Error("HTTP " + r.status);
      const data = await r.json();
      if ((data.team?.id && Number(data.team.id) !== team) || !Array.isArray(data.events))
        throw Error("Unexpected schedule");
      const games = new Map<string, Game>();
      for (const e of data.events as Event[]) {
        const c = e.competitions?.[0],
          status = c?.status?.type;
        if (
          !e.id ||
          !(Date.parse(e.date) > Date.now()) ||
          status?.state !== "pre" ||
          /CANCEL|POSTPON|SUSPEND/.test(status.name)
        )
          continue;
        const home = c?.competitors?.find((x) => x.homeAway === "home")?.team,
          away = c?.competitors?.find((x) => x.homeAway === "away")?.team;
        if (!home || !away || ![Number(home.id), Number(away.id)].includes(team)) continue;
        games.set(e.id, {
          id: e.id,
          date: e.date,
          timed: c?.timeValid === true,
          home: teams[Number(home.id)] || home.displayName,
          away: teams[Number(away.id)] || away.displayName,
          league: leagues[e.league?.slug ?? ""] || e.league?.name || "",
        });
      }

      if (!games.size && data.events.length) throw Error("No upcoming fixtures");
      snapshot = { updated: new Date().toISOString(), games: [...games.values()] };
      ttl = 360;
    } catch (err) {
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
    saved ??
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
      cachedAt: !saved || Date.now() - Date.parse(source.updated) > 21600000 ? source.updated : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
