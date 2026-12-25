import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentMember } from "@/lib/auth";

export async function PATCH(request: Request) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется вход" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const fullName = String(body.fullName ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 80);

  if (fullName.length < 2 || !/[a-zа-яё]/i.test(fullName)) {
    return NextResponse.json(
      { error: "Укажите корректные имя и фамилию (от 2 символов)" },
      { status: 400 }
    );
  }

  await query(`UPDATE users SET full_name = $1 WHERE id = $2`, [fullName, member.id]);
  return NextResponse.json({ ok: true, fullName });
}
