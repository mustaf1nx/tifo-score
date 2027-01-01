import { memberRevision } from "@/lib/memberRevision";
import { getCurrentMember } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export async function GET() {
  const user = await getCurrentMember();
  if (!user) return new Response(null, { status: 401 });
  const inbox = await queryOne<{ revision: string; notices: unknown[] }>(
    `SELECT ${memberRevision} AS revision, (SELECT json_agg(n ORDER BY n.id DESC) FROM (
       SELECT id,event_label,prize,instructions,created_at,read_at FROM match_draws WHERE user_id=$1 AND cancelled_at IS NULL AND (reveal_at IS NULL OR reveal_at<=NOW())
     ) n) AS notices`,
    [user.id],
  );
  return Response.json(inbox?.notices ?? [], {
    headers: { "Cache-Control": "private, no-store", "X-Member-Revision": inbox?.revision ?? "" },
  });
}

export async function PATCH(request: Request) {
  const user = await getCurrentMember();
  if (!user) return new Response(null, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!Number.isSafeInteger(body?.id) || body.id < 1 || body.id > 2147483647)
    return new Response(null, { status: 400 });
  const saved = await query(
    "UPDATE match_draws SET read_at=COALESCE(read_at,NOW()) WHERE id=$1 AND user_id=$2 AND cancelled_at IS NULL AND (reveal_at IS NULL OR reveal_at<=NOW())",
    [body.id, user.id],
  );
  return new Response(null, { status: saved.rowCount ? 204 : 404 });
}
