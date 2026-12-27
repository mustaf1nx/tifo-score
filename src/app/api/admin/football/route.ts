import { isAdminAuthenticated } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) return new Response(null, { status: 403 });
  if (process.env.API_FOOTBALL_KEY?.trim()) return new Response(null, { status: 409 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const body = await request.json().catch(() => null);
  if (typeof body?.key !== "string" || !/^[a-zA-Z0-9_-]{20,100}$/.test(body.key))
    return new Response(null, { status: 400 });
  const saved = await query(
    "INSERT INTO football_credentials(api_key) VALUES ($1) ON CONFLICT DO NOTHING",
    [body.key],
  );
  return new Response(null, { status: saved.rowCount ? 201 : 409 });
}
