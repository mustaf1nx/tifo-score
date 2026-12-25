import { NextResponse } from "next/server";
import { getCurrentMember, maskName } from "@/lib/auth";
import { getLeaderboard } from "@/lib/scoring";

export async function GET(request: Request) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const clubIdParam = searchParams.get("clubId");
  const clubId = clubIdParam ? Number(clubIdParam) : undefined;

  const rows = getLeaderboard(
    clubId && Number.isInteger(clubId) && clubId > 0 ? clubId : undefined
  ).map((r) =>
    // Privacy: other fans only see "Имя Ф." and no card number
    r.userId === member.id
      ? r
      : { ...r, fullName: maskName(r.fullName), cardCode: null }
  );

  return NextResponse.json({
    currentUserId: member.id,
    clubId: clubId ?? null,
    rows,
  });
}
