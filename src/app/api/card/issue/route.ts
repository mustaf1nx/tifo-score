import { NextResponse } from "next/server";
import { getCurrentMember } from "@/lib/auth";
import { issueMemberCard } from "@/lib/scoring";

export async function POST() {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  try {
    const updated = issueMemberCard(member.id) as {
      id: number;
      card_number: number;
      card_code: string;
      qr_token: string;
      card_issued_at: string;
    };

    return NextResponse.json({
      cardNumber: updated.card_number,
      cardCode: updated.card_code,
      qrToken: updated.qr_token,
      cardIssuedAt: updated.card_issued_at,
    });
  } catch (err) {
    console.error("Issue card error:", err);
    return NextResponse.json(
      { error: "Не удалось выпустить карту" },
      { status: 500 }
    );
  }
}
