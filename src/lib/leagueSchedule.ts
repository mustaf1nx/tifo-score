import mapping from "./leagueTeams.json";
import { teams, type Game } from "./calendar";
const regions: Record<string, [string, string]> = {
  "en.1": ["АПЛ", "Europe/London"],
  "es.1": ["Ла Лига", "Europe/Madrid"],
  "de.1": ["Бундеслига", "Europe/Berlin"],
  "it.1": ["Серия А", "Europe/Rome"],
  "fr.1": ["Лига 1", "Europe/Paris"],
};
type Match = { team1: string; team2: string; date: string; time?: string; score?: unknown };
export async function leagueSchedule(team: number) {
  const item = Object.entries(mapping).find(([, ids]) => Object.values(ids).some((id) => id === team));
  if (!item) throw Error();
  const code = item[0],
    names: Record<string, number> = item[1];
  const [league, timeZone] = regions[code];
  const now = new Date(),
    year = now.getUTCFullYear() - (now.getUTCMonth() < 6 ? 1 : 0);
  const season = year + "-" + String(year + 1).slice(-2);
  const res = await fetch(
    "https://raw.githubusercontent.com/openfootball/football.json/master/" +
      season +
      "/" +
      code +
      ".json",
    { next: { revalidate: 21600 }, redirect: "error", signal: AbortSignal.timeout(5500) },
  );
  if (!res.ok) throw Error();
  const data = await res.json();
  const games: Game[] = [];
  const tz = new Intl.DateTimeFormat("en-GB", { timeZone, timeZoneName: "longOffset" });
  for (const m of data.matches as Match[]) {
    const h = names[m.team1],
      a = names[m.team2];
    if (!h || !a || (h !== team && a !== team) || m.score || !/^\d{4}-\d\d-\d\d$/.test(m.date)) continue;
    const timed = /^\d\d:\d\d$/.test(m.time ?? "");
    const local = m.date + "T" + (timed ? m.time : "12:00");
    const offset =
      tz
        .formatToParts(new Date(local + "Z"))
        .find((x) => x.type === "timeZoneName")
        ?.value.replace("GMT", "") || "Z";
    const stamp = Date.parse(local + offset);
    if (stamp > Date.now())
      games.push({
        id: code + "-" + h + "-" + a,
        date: new Date(stamp).toISOString(),
        timed,
        home: teams[h],
        away: teams[a],
        league,
      });
  }
  if (!games.length) throw Error();
  return { updated: now.toISOString(), games, leagueOnly: true };
}
