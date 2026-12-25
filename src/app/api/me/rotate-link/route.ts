import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  generateAccessToken,
  getCurrentMember,
  revokeAllMemberSessions,
} from "@/lib/auth";

export async function POST() {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется вход" }, { status: 401 });
  }
  const token = generateAccessToken();
  await query(`UPDATE users SET access_token = $1 WHERE id = $2`, [token, member.id]);
  await revokeAllMemberSessions(member.id, true);
  return NextResponse.json({ ok: true, personalLinkPath: `/m/${token}` });
}
