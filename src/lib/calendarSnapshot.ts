import { runInTransaction } from "./db";
import { fetchSchedule } from "./schedule";
import { leagueSchedule } from "./leagueSchedule";
import type { Game } from "./calendar";

export async function calendarSnapshot(team: number) {
  type Snapshot = { leagueOnly?: boolean; updated: string; games: Game[] };
  const key = "ics-v1:" + team;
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
  const source = saved;
  if (!source || Date.now() - Date.parse(source.updated) > 7 * 86400000)
    return null;
  const games = source.games
    .filter((g) => Date.parse(g.date) > Date.now())
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .slice(0, 5);
  return { source, games };
}
