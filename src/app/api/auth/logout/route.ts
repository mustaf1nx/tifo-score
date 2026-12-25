import { NextResponse } from "next/server";
import {
  getCurrentMember,
  revokeAllMemberSessions,
  revokeCurrentMemberSession,
} from "@/lib/auth";

export async function POST(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("all") === "1") {
    const member = await getCurrentMember();
    if (member) {
      await revokeAllMemberSessions(member.id, false);
    } else {
      await revokeCurrentMemberSession();
    }
    return NextResponse.json({ ok: true, allDevices: true });
  }

  await revokeCurrentMemberSession();
  return NextResponse.json({ ok: true });
}
