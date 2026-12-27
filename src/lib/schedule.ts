import feeds from "./calendarFeeds.json";
import mapping from "./leagueTeams.json";
import { teams, type Game } from "./calendar";

const leagues: Record<string, string> = {
  "en.1": "АПЛ",
  "es.1": "Ла Лига",
  "de.1": "Бундеслига",
  "fr.1": "Лига 1",
  "it.1": "Серия А",
};
const cups: Record<string, string> = {
  FA: "Кубок Англии",
  LC: "Кубок лиги",
  Copa: "Кубок Испании",
  CL: "Лига чемпионов",
  EL: "Лига Европы",
  ECL: "Лига конференций",
  "FA-CS": "Суперкубок Англии",
};
const aliases: Record<string, string> = {
  "europa fc": "СЕ Европа",
  "ce europa": "СЕ Европа",
  "lask linz": "ЛАСК",
  malaga: "Малага",
  "real betis": "Бетис",
  "sevilla fc": "Севилья",
  "brighton hove albion": "Брайтон",
  "manchester united": "Манчестер Юнайтед",
  "real madrid": "Реал Мадрид",
};
function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
const labels = new Map(Object.entries(feeds).map(([id, slug]) => [normalize(slug), teams[Number(id)]]));
for (const league of Object.values(mapping))
  for (const [name, id] of Object.entries(league)) labels.set(normalize(name), teams[id]);
function translate(name: string) {
  const key = normalize(name);
  return aliases[key] ?? labels.get(key) ?? labels.get(key.replace(/ fc$/, "")) ?? name;
}
export function parseSchedule(text: string, team: number, now = Date.now()) {
  const lines = text.replace(/\r?\n[ \t]/g, "").replaceAll("\r", "");
  const own = lines.match(/^X-WR-CALNAME:(.+)$/m)?.[1]?.trim();
  const league = Object.entries(mapping).find(([, ids]) =>
    Object.values(ids).some((id) => id === team),
  )?.[0];
  if (!own || !league) throw Error("Missing team");
  const games = new Map<string, Game>();
  for (const block of lines.split("BEGIN:VEVENT\n").slice(1)) {
    const fields = new Map(
      block
        .split("END:VEVENT")[0]
        .split("\n")
        .map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1)]),
    );
    const stamp = fields.get("DTSTART") ?? "";
    if (fields.get("STATUS") === "CANCELLED" || !/^\d{8}T\d{6}Z$/.test(stamp)) continue;
    const date = stamp.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, "$1-$2-$3T$4:$5:$6Z");
    if (!(Date.parse(date) > now)) continue;
    const summary = fields.get("SUMMARY")?.trim() ?? "";
    const tag = summary.match(/\[([^\]]+)\]$/)?.[1];
    const pair = summary.replace(/\s*\[[^\]]+\]$/, "").split(" - ");
    if (pair.length !== 2) continue;
    const names = pair.map((n) => (n.trim() === own ? teams[team] : translate(n.trim())));
    if (!names.includes(teams[team])) continue;
    const competition =
      tag === "SuperCup" && league === "es.1"
        ? "Суперкубок Испании"
        : tag
          ? (cups[tag] ?? tag)
          : leagues[league];
    // An initial date in the Spanish schedule may precede an official kickoff announcement.
    const modified = fields.get("LAST-MODIFIED")?.slice(0, 8);
    const provisional =
      league === "es.1" &&
      !tag &&
      (!modified ||
        Date.parse(date) - Date.parse(modified.replace(/^(....)(..)(..)$/, "$1-$2-$3")) > 90 * 86400000);
    const timed = !provisional && fields.get("STATUS") === "CONFIRMED";
    const game = {
      id: team + "-" + stamp,
      date,
      timed,
      home: names[0],
      away: names[1],
      league: competition,
    };
    games.set(stamp, game);
  }
  if (!games.size) throw Error("No upcoming fixtures");
  return { updated: new Date(now).toISOString(), games: [...games.values()] };
}
export async function fetchSchedule(team: number) {
  const slug = feeds[String(team) as keyof typeof feeds];
  if (!slug) throw Error("Missing feed");
  const response = await fetch("https://ics.fixtur.es/v2/" + slug + ".ics", {
    cache: "no-store",
    signal: AbortSignal.timeout(7500),
    redirect: "error",
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  return parseSchedule(await response.text(), team);
}
