import { queryOne, runInTransaction } from "./db";
import { lookup, type FixtureKey, type Lineups, type Player } from "./football";

type Team = { id: number; name: string };
type Fixture = {
  fixture: { id: number; date: string; status: { short: string } };
  teams: { home: Team; away: Team };
};
type Member = { player: Omit<Player, "rating"> };
type Detail = Fixture & {
  events?: { type: string; team: Team; player: { id: number }; assist?: { id: number | null } }[];
  lineups: { team: Team; formation: string; startXI: Member[]; substitutes: Member[] }[];
  players: {
    team: Team;
    players: {
      player: { id: number };
      statistics: { games: { minutes: number | null; rating: string | null } }[];
    }[];
  }[];
};
const aliases: Record<string, string> = {
  мю: "Manchester United",
  "ман юнайтед": "Manchester United",
  "манчестер юнайтед": "Manchester United",
  эвертон: "Everton",
  ливерпуль: "Liverpool",
  "манчестер сити": "Manchester City",
  арсенал: "Arsenal",
  челси: "Chelsea",
  "ноттингем форест": "Nottingham Forest",
  тоттенхэм: "Tottenham",
  тоттенхем: "Tottenham",
  ньюкасл: "Newcastle",
  "астон вилла": "Aston Villa",
  фулхэм: "Fulham",
  вулверхэмптон: "Wolves",
  брентфорд: "Brentford",
  борнмут: "Bournemouth",
  брайтон: "Brighton",
  "вест хэм": "West Ham",
  "кристал пэлас": "Crystal Palace",
  ковентри: "Coventry",
  сандерленд: "Sunderland",
  "халл сити": "Hull City",
  ипсвич: "Ipswich",
  саутгемптон: "Southampton",
  лестер: "Leicester",
  лидс: "Leeds",
  бернли: "Burnley",
  "шеффилд юнайтед": "Sheffield Utd",
  лутон: "Luton",
  "реал мадрид": "Real Madrid",
  реал: "Real Madrid",
  барселона: "Barcelona",
  барса: "Barcelona",
  "атлетико мадрид": "Atletico Madrid",
  севилья: "Sevilla",
  вильярреал: "Villarreal",
  бетис: "Real Betis",
  "реал бетис": "Real Betis",
  валенсия: "Valencia",
  "атлетик бильбао": "Athletic Club",
  жирона: "Girona",
  осасуна: "Osasuna",
  "реал сосьедад": "Real Sociedad",
  сельта: "Celta Vigo",
  хетафе: "Getafe",
  мальорка: "Mallorca",
  "райо вальекано": "Rayo Vallecano",
  альмерия: "Almeria",
  алмерия: "Almeria",
  эспаньол: "Espanyol",
  алавес: "Alaves",
  "лас пальмас": "Las Palmas",
  леганес: "Leganes",
  вальядолид: "Valladolid",
  кадис: "Cadiz",
  гранада: "Granada",
  эльче: "Elche",
};
export function team(s: string) {
  const key = s.trim().toLowerCase().replace(/[- ]+/g, " ");
  return (Object.hasOwn(aliases, key) ? aliases[key] : key)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

import type { PoolClient } from "pg";
type Entry = { id: number; date: string; home: string; away: string; league: number };
type Cache<T> = { payload: T | null; fresh: boolean };
async function cached<R, T>(
  key: string,
  url: string,
  convert: (rows: R[]) => T | null,
  ttl: (data: T) => number | null,
  allowFetch = true,
  refreshAfter?: Date,
  missingRetry = 15,
): Promise<T | null> {
  return runInTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(41922,hashtext($1))", [key]);
    const saved = (
      await client.query<Cache<T>>(
        "SELECT payload,(fetched_at IS NOT NULL OR cache_key NOT LIKE 'lineups:%') AND (retry_at IS NULL OR retry_at>NOW()) AND ($2::timestamptz IS NULL OR fetched_at >= $2 OR payload->>\'final\' = \'true\') AS fresh FROM football_cache WHERE cache_key=$1",
        [key, refreshAfter ?? null],
      )
    ).rows[0];
    if (saved?.fresh || !allowFetch) return saved?.payload ?? null;
    const apiKey = await footballKey(client);
    if (!apiKey) return saved?.payload ?? null;
    let payload: T | null = null;
    let retry: number | null = key.startsWith("results:") ? missingRetry : 15;
    try {
      const res = await fetch("https://v3.football.api-sports.io/fixtures?" + url, {
        headers: { "x-apisports-key": apiKey },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(11000),
      });
      if (res.ok) {
        const data = await res.json();
        if (!Object.keys(data.errors ?? {}).length && Array.isArray(data.response)) {
          payload = convert(data.response);
          retry = payload ? ttl(payload) : missingRetry;
        } else if (data.errors?.plan) retry = 1440;
      }
    } catch {
      /* Keep the last usable result during a provider outage. */
    }
    const result = payload ?? saved?.payload ?? null;
    await client.query(
      `INSERT INTO football_cache(cache_key,payload,fetched_at,retry_at)
    VALUES ($1,$2,clock_timestamp(),CASE WHEN $3::int IS NOT NULL THEN NOW()+$3::int * interval '1 minute' END)
    ON CONFLICT(cache_key) DO UPDATE SET payload=EXCLUDED.payload,fetched_at=EXCLUDED.fetched_at,retry_at=EXCLUDED.retry_at`,
      [key, result === null ? null : JSON.stringify(result), retry],
    );
    return result;
  });
}
async function footballKey(client: PoolClient) {
  return (
    process.env.API_FOOTBALL_KEY?.trim() ||
    (await client.query("SELECT api_key FROM football_credentials WHERE singleton")).rows[0]?.api_key
  );
}
export async function getLineups(m: FixtureKey, refreshAfter?: Date): Promise<Lineups | null> {
  const info = lookup(m);
  if (!info) return null;
  const { league, year, day, archive } = info;
  const elapsed = (Date.now() - new Date(m.kickoff).getTime()) / 60000;
  const retryIn = (times: number[]) =>
    Math.max(1, Math.ceil((times.find((t) => t > elapsed) ?? elapsed + 60) - elapsed));
  const recent =
    Math.abs(Date.parse(day) - Date.parse(new Date().toISOString().slice(0, 10))) <= 86400000;
  const fixtures = await cached<Fixture & { league: { id: number } }, Entry[]>(
    archive ? "season:" + league + ":" + year : "day:" + day,
    archive ? "league=" + league + "&season=" + year : "date=" + day,
    (rows) =>
      rows
        .filter((r) => [39, 140].includes(r.league.id))
        .map((r) => ({
          id: r.fixture.id,
          date: r.fixture.date,
          home: r.teams.home.name,
          away: r.teams.away.name,
          league: r.league.id,
        })),
    () => null,
    archive || recent,
  );
  const candidates = fixtures?.filter(
    (f) =>
      f.league === league &&
      team(f.home) === team(m.home) &&
      team(f.away) === team(m.away) &&
      Math.abs(Date.parse(m.kickoff) - Date.parse(f.date)) <= 12 * 3600000,
  );
  if (candidates?.length !== 1) return null;
  const id = candidates[0].id;
  const result = await cached<Detail, Lineups>(
    "lineups:" + id,
    "id=" + id,
    (rows) => {
      const f = rows[0];
      if (!f || f.fixture.id !== id) return null;
      const teams = [];
      let complete = true;
      for (const side of [f.teams.home, f.teams.away]) {
        const lineup = f.lineups?.find((t) => t.team.id === side.id);
        if (lineup?.startXI?.length !== 11) return null;
        const stats = f.players?.find((t) => t.team.id === side.id)?.players;
        const subs = new Set(
          (f.events ?? [])
            .filter((e) => e.type === "subst" && e.team.id === side.id)
            .flatMap((e) => [e.player?.id, e.assist?.id])
            .filter((id) => id != null),
        );
        const starters = new Set(lineup.startXI.map(({ player }) => player.id));
        if (
          !subs.size &&
          !lineup.startXI.every(({ player }) =>
            stats?.some(
              (s) => s.player.id === player.id && (s.statistics?.[0]?.games?.minutes ?? 0) > 0,
            ),
          )
        )
          complete = false;
        const player = ({ player: p }: Member): Player => {
          const games = stats?.find((s) => s.player.id === p.id)?.statistics?.[0]?.games;
          const played = starters.has(p.id) || subs.has(p.id) || (games?.minutes ?? 0) > 0;
          const rating = played ? games?.rating : null;
          return {
            id: p.id,
            played,
            name: p.name,
            number: p.number,
            grid: p.grid,
            rating: rating && Number.isFinite(Number(rating)) ? String(rating) : null,
          };
        };
        teams.push({
          formation: lineup.formation,
          starters: lineup.startXI.map(player),
          bench: (lineup.substitutes ?? []).map(player),
        });
      }
      return { teams, complete, final: ["FT", "AET", "PEN"].includes(f.fixture.status.short) };
    },
    (data) =>
      data.final && data.complete ? null : retryIn([-5, 1, 100, 105, 110, 115, 120, 130, 145, 160, 180]),
    true,
    refreshAfter,
    retryIn([-60, -40, -30, -20, -10, 1, 15, 45, 90, 100, 105, 110, 115, 120, 140, 180]),
  );
  return result;
}

type ResultFixture = Fixture & {
  league: { id: number };
  goals: { home: number | null; away: number | null };
};

function uniqueFixture(m: FixtureKey, rows: ResultFixture[]) {
  const league = lookup(m)?.league;
  const candidates = rows.filter(r =>
    (!league || r.league.id === league) &&
    team(r.teams.home.name) === team(m.home) &&
    team(r.teams.away.name) === team(m.away) &&
    Math.abs(Date.parse(r.fixture.date) - new Date(m.kickoff).getTime()) <= 3 * 3600000
  );
  return candidates.length === 1 ? candidates[0] : null;
}

export function finalScore(m: FixtureKey, rows: ResultFixture[]) {
  const found = uniqueFixture(m, rows);
  if (!found) return null;
  const { fixture, goals } = found;
  if (!["FT", "AET", "PEN"].includes(fixture.status.short)) return null;
  // API-Football reports shootout kicks separately from match goals.
  const home = goals?.home, away = goals?.away;
  if (!Number.isSafeInteger(home) || !Number.isSafeInteger(away) ||
      home == null || away == null || home < 0 || away < 0 || home > 25 || away > 25) return null;
  return { home, away };
}

// Minutes since kickoff include half-time. Only the provider can confirm the final.
export function resultInterval(minutes: number) {
  if (minutes < 120) return 2;
  if (minutes < 140) return 5;
  if (minutes < 165) return 2;
  if (minutes < 240) return 15;
  return 360;
}

export async function getFinalScore(m: FixtureKey) {
  const kickoff = new Date(m.kickoff);
  const day = kickoff.toISOString().slice(0, 10);
  const minutes = (Date.now() - kickoff.getTime()) / 60000;
  if (minutes < 105) return null;
  const interval = resultInterval(minutes);
  // Share the feed across clubs without a delayed game slowing down another final.
  const rows = await resultRows(m, day, "results:" + interval, interval);
  return rows && finalScore(m, rows);
}

async function resultRows(m: FixtureKey, day: string, prefix: string, interval: number) {
  const ttl = () => interval;
  const retry = Math.min(15, interval);
  const rows = await cached<ResultFixture, ResultFixture[]>(
    prefix + ":" + day,
    "date=" + day,
    fixtures => fixtures.filter(r => r?.fixture?.status && r?.league && r.teams?.home?.name && r.teams?.away?.name)
      .map(({ fixture, teams, league, goals }) => ({
        fixture: { id: fixture.id, date: fixture.date, status: { short: fixture.status.short } },
        teams, league: { id: league.id }, goals,
      })),
    ttl, true, undefined, retry,
  );
  if (rows?.length) return rows;

  // The provider may restrict historical date queries. Reuse the fixture ID
  // recorded by lineup sync, then validate the returned teams, league and time again.
  const info = lookup(m);
  if (!info) return rows;
  const index = await queryOne<{ payload: Entry[] | null }>(
    "SELECT payload FROM football_cache WHERE cache_key=$1", ["day:" + day],
  );
  const matches = index?.payload?.filter(f =>
    f.league === info.league && team(f.home) === team(m.home) && team(f.away) === team(m.away) &&
    Math.abs(Date.parse(f.date) - new Date(m.kickoff).getTime()) <= 3 * 3600000,
  );
  if (matches?.length !== 1 || !Number.isSafeInteger(matches[0].id)) return rows;
  const id = matches[0].id;
  return cached<ResultFixture, ResultFixture[]>(
    prefix + ":fixture:" + id, "id=" + id,
    list => list.length === 1 && list[0].fixture.id === id
      ? list.map(({ fixture, league, teams, goals }) => ({ fixture, league, teams, goals }))
      : null,
    ttl, true, undefined, retry,
  );
}

// Owner-initiated read-only check. Its cache never feeds actual settlement.
export async function checkFixture(m: FixtureKey, previous: boolean) {
  const day = new Date(m.kickoff).toISOString().slice(0, 10);
  const rows = await resultRows(m, day, "preview", 10);
  if (!rows) {
    const blocked = await queryOne("SELECT 1 FROM football_cache WHERE cache_key=$1 AND retry_at-fetched_at > interval '23 hours'", ["preview:" + day]);
    return blocked ? "Тариф API-Football ограничивает запрос по этой дате" : "Нет данных API-Football. Проверьте ключ и лимит запросов.";
  }
  const found = uniqueFixture(m, rows);
  if (!found) return "Нет однозначного совпадения. Проверьте команды, дату и турнир.";
  const score = finalScore(m, rows);
  if (previous && !score) return "Итог не подтверждён";
  return score ? "Итог API-Football " + score.home + ":" + score.away : "Матч найден в API-Football";
}
