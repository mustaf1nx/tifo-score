import { runInTransaction } from "./db";
import { lookup, type FixtureKey, type Lineups, type Player } from "./football";

type Team = { id: number; name: string };
type Fixture = {
  fixture: { id: number; date: string; status: { short: string } };
  teams: { home: Team; away: Team };
};
type Member = { player: Omit<Player, "rating"> };
type Detail = Fixture & {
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
function team(s: string) {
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
): Promise<T | null> {
  return runInTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(41922,hashtext($1))", [key]);
    const saved = (
      await client.query<Cache<T>>(
        "SELECT payload,retry_at IS NULL OR retry_at>NOW() AS fresh FROM football_cache WHERE cache_key=$1",
        [key],
      )
    ).rows[0];
    if (saved?.fresh || !allowFetch) return saved?.payload ?? null;
    const apiKey = await footballKey(client);
    if (!apiKey) return saved?.payload ?? null;
    let payload: T | null = null;
    let retry: number | null = 15;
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
          retry = payload ? ttl(payload) : 15;
        } else if (data.errors?.plan) retry = 1440;
      }
    } catch {
      /* Keep the last usable result during a provider outage. */
    }
    const result = payload ?? saved?.payload ?? null;
    await client.query(
      `INSERT INTO football_cache(cache_key,payload,retry_at)
    VALUES ($1,$2,CASE WHEN $3::int IS NOT NULL THEN NOW()+$3::int * interval '1 minute' END)
    ON CONFLICT(cache_key) DO UPDATE SET payload=EXCLUDED.payload,retry_at=EXCLUDED.retry_at`,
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
export async function getLineups(m: FixtureKey): Promise<Lineups | null> {
  const info = lookup(m);
  if (!info) return null;
  const { league, year, day, archive } = info;
  const delta = Date.parse(m.kickoff) - Date.now();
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
  return cached<Detail, Lineups>(
    "lineups:" + id,
    "id=" + id,
    (rows) => {
      const f = rows[0];
      if (!f || f.fixture.id !== id) return null;
      const teams = [];
      for (const side of [f.teams.home, f.teams.away]) {
        const lineup = f.lineups?.find((t) => t.team.id === side.id);
        if (lineup?.startXI?.length !== 11) return null;
        const stats = f.players?.find((t) => t.team.id === side.id)?.players;
        const player = ({ player: p }: Member): Player => {
          const games = stats?.find((s) => s.player.id === p.id)?.statistics?.[0]?.games;
          const rating = games?.minutes === null ? null : games?.rating;
          return {
            id: p.id,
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
      return { teams, final: ["FT", "AET", "PEN"].includes(f.fixture.status.short) };
    },
    (data) => (data.final ? null : Math.max(15, Math.ceil(delta / 60000) + 115)),
  );
}
