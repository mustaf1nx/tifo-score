import { getCurrentMember } from "@/lib/auth";
import { queryOne } from "@/lib/db";

// Acknowledge an existing award only. The browser cannot grant points.
export async function POST(req: Request) {
  const member = await getCurrentMember();
  if (!member) return new Response(null, { status: 401 });
  const id = (await req.json().catch(() => null))?.id;
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647)
    return new Response(null, { status: 400 });
  const row = await queryOne<{ points: number }>(
    "UPDATE point_ledger SET notified_at=now() WHERE id=$1 AND user_id=$2 AND (type='achievement' OR points>0) AND notified_at IS NULL AND voided_at IS NULL RETURNING points",
    [id, member.id],
  );
  return Response.json({ points: row?.points ?? null });
}
