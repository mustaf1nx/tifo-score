import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { generateAccessToken, getCurrentMember, setMemberSessionCookie } from "@/lib/auth";

/**
 * Issues a new personal link. The old link and all other logged-in devices stop working.
 */
export async function POST() {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется вход" }, { status: 401 });
  }
  const token = generateAccessToken();
  getDb().prepare(`UPDATE users SET access_token = ? WHERE id = ?`).run(token, member.id);
  await setMemberSessionCookie(token);
  return NextResponse.json({ ok: true, personalLinkPath: `/m/${token}` });
}
