import {canManage} from "@/lib/clubAccess";
import { getCurrentMember } from "@/lib/auth";
import { calendarSnapshot } from "@/lib/calendarSnapshot";

import { queryOne } from "@/lib/db";
import { calendarTeam, validTeam } from "@/lib/calendar";

export async function GET(req: Request) {
  if (!(await getCurrentMember()) && !(await canManage("club",Number(new URL(req.url).searchParams.get("club")))))
    return new Response(null, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get("club"));
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) return new Response(null, { status: 400 });
  const club = await queryOne<{ name: string; calendar_team: number | null }>(
    "SELECT name,calendar_team FROM clubs WHERE id=$1",
    [id],
  );
  const team = club && calendarTeam(club);
  if (!team || !validTeam(team)) return new Response(null, { status: 404 });
  const snapshot = await calendarSnapshot(team);
  if (!snapshot) return new Response(null, { status: 503 });
  const { source, games } = snapshot;
  return Response.json(
    {
      team,
      games,
      leagueOnly: !!source.leagueOnly,
      cachedAt: Date.now() - Date.parse(source.updated) > 21600000 ? source.updated : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
