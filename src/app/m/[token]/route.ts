import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { createMemberSession, UserRecord } from "@/lib/auth";
import { getClientIp } from "@/lib/rateLimit";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const cleanToken = (token || "").trim();

  // Keep redirects on the public HTTPS origin behind Railway's reverse proxy.
  const redirect = (location: "/" | "/profile" | "/?error=invalid_link") =>
    new NextResponse(null, {
      status: 307,
      headers: { Location: location, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });

  if (!cleanToken || cleanToken.length < 16) {
    return redirect("/?error=invalid_link");
  }

  const user = await queryOne<UserRecord>(
    `SELECT * FROM users WHERE access_token = $1`,
    [cleanToken]
  );

  if (!user) {
    return redirect("/?error=invalid_link");
  }

  await createMemberSession(user.id, {
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent") ?? "",
  });

  const target = user.card_issued_at ? "/profile" : "/";
  return redirect(target);
}
