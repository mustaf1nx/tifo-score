import { getCurrentMember, isAdminAuthenticated } from "@/lib/auth";
import { queryOne } from "@/lib/db";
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
  if (!(await getCurrentMember()) && !(await isAdminAuthenticated())) return new Response(null, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get("club"));
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) return new Response(null, { status: 400 });
  const club = await queryOne<{ name: string; calendar_team: number | null }>(
    "SELECT name,calendar_team FROM clubs WHERE id=$1",
    [id],
  );
  const team = club && calendarTeam(club);
  if (!team || !validTeam(team)) return new Response(null, { status: 404 });
  try {
    const r = await fetch(
      "https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/" + team + "/schedule?fixture=true",
      { next: { revalidate: 21600 }, signal: AbortSignal.timeout(10000), redirect: "error" },
    );
    if (!r.ok) throw Error();
    const data = await r.json();
    if (Number(data.team?.id) !== team || !Array.isArray(data.events)) throw Error();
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
    return Response.json(
      {
        team,
        games: [...games.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(0, 5),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
