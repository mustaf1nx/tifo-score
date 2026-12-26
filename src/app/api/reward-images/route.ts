import { queryAll } from "@/lib/db";
import { isAdminAuthenticated, getCurrentMember } from "@/lib/auth";

export async function GET() {
  const admin = await isAdminAuthenticated();
  if (!admin && !(await getCurrentMember())) return Response.json({}, { status: 401 });
  const rows = await queryAll<{ name: string; version: string | null }>(
    `
 SELECT 'gift-' || g.id AS name, i.version FROM gifts g LEFT JOIN reward_images i ON g.id=i.gift_id WHERE g.is_active OR $1
 UNION ALL
 SELECT 'partner-' || b.id, i.version FROM partner_bonuses b LEFT JOIN reward_images i ON lower(trim(b.partner_name))=i.partner_key WHERE b.is_active OR $1`,
    [admin],
  );
  return Response.json(
    Object.fromEntries(rows.map((r) => [r.name, r.version ? "/api/reward-images/" + r.version : ""])),
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
