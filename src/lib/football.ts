export type Player = {
  id: number;
  name: string;
  number: number | null;
  grid: string | null;
  rating: string | null;
  played?: boolean;
};
export type Side = {
  formation: string;
  starters: Player[];
  bench: Player[];
};
export type Lineups = { teams: Side[]; final: boolean; complete?: boolean };
export type FixtureKey = { home: string; away: string; competition: string; kickoff: string };
export function lookup(m: FixtureKey) {
  const dt = new Date(m.kickoff);
  const year = dt.getUTCFullYear() - (dt.getUTCMonth() < 6 ? 1 : 0);
  const title = m.competition.toLowerCase();
  const league = /апл|premier league|премьер[- ]лига/.test(title)
    ? 39
    : /ла[ -]?лига|la[ -]?liga|примера/.test(title)
      ? 140
      : 0;
  if (!league) return null;
  return { league, year, day: dt.toISOString().slice(0, 10), archive: year >= 2022 && year <= 2024 };
}
