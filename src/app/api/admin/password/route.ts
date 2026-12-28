import { getCurrentAdmin } from "@/lib/auth";
import { queryOne, runInTransaction } from "@/lib/db";
import {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
} from "@/lib/password";
import { hitLimit } from "@/lib/rateLimit";

export async function POST(request: Request) {
  const me = await getCurrentAdmin();
  if (!me) return new Response(null, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const body = await request.json().catch(() => null);
  const current = body?.currentPassword;
  const next = body?.newPassword;
  if (
    typeof current !== "string" ||
    current.length > 128 ||
    typeof next !== "string" ||
    validatePasswordStrength(next) ||
    current === next
  )
    return new Response(null, { status: 400 });
  if (!hitLimit("change-admin-password:" + me.id, 5, 15 * 60 * 1000).allowed)
    return new Response(null, { status: 429 });
  const account = await queryOne<{ password_hash: string }>(
    "SELECT password_hash FROM admin_users WHERE id=$1 AND is_active",
    [me.id],
  );
  if (!account || !(await verifyPassword(current, account.password_hash)))
    return new Response(null, { status: 403 });
  const hash = await hashPassword(next);
  return runInTransaction(async (client) => {
    const updated = await client.query(
      "UPDATE admin_users SET password_hash=$1 WHERE id=$2 AND password_hash=$3 AND is_active",
      [hash, me.id, account.password_hash],
    );
    if (!updated.rowCount) return new Response(null, { status: 409 });
    await client.query(
      "UPDATE admin_sessions SET revoked_at=NOW() WHERE admin_user_id=$1 AND revoked_at IS NULL",
      [me.id],
    );
    return Response.json({ ok: true });
  });
}
