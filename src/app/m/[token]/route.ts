import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { setMemberSessionCookie, UserRecord } from "@/lib/auth";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const cleanToken = (token || "").trim();

  const url = new URL(request.url);
  const origin = url.origin;

  if (!cleanToken || cleanToken.length < 16) {
    return NextResponse.redirect(`${origin}/?error=invalid_link`);
  }

  const user = await queryOne<UserRecord>(
    `SELECT * FROM users WHERE access_token = $1`,
    [cleanToken]
  );

  if (!user) {
    return NextResponse.redirect(`${origin}/?error=invalid_link`);
  }

  await setMemberSessionCookie(user.access_token);
  const target = user.card_issued_at ? "/profile" : "/";
  return NextResponse.redirect(`${origin}${target}`);
}
