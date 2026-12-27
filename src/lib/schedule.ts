import { teams, type Game } from "./calendar";
export const leagues: Record<string, string> = {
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

export async function fetchSchedule(team: number) {
  const r = await fetch(
    "https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/" + team + "/schedule?fixture=true",
    {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6500),
      credentials: "omit",
      referrerPolicy: "no-referrer",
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
  return { updated: new Date().toISOString(), games: [...games.values()] };
}
