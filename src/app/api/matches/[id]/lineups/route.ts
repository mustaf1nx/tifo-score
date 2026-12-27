import { getCurrentMember, isAdminAuthenticated } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { getLineups } from "@/lib/footballServer";
import type { FixtureKey } from "@/lib/football";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentMember()) && !(await isAdminAuthenticated()))
    return new Response(null, { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) return new Response(null, { status: 400 });
  const match = await queryOne<FixtureKey & {status:string}>(
    `SELECT status,home_team AS home,away_team AS away,tournament AS competition,kickoff_at AS kickoff FROM matches WHERE id=$1 AND kickoff_at<=NOW()+interval '75 minutes'`,
    [id],
  );
  if (!match) return new Response(null, { status: 404 });
  const lineup = await getLineups(match);
  if (lineup && (match.status !== "finished" || !lineup.final)) {
    for (const team of lineup.teams) {
      for (const player of [...team.starters, ...team.bench]) player.rating = null;
    }
  }
  return Response.json(lineup, { headers: { "Cache-Control": "private, no-store" } });
}
