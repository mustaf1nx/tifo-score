import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentMember, revokeAllMemberSessions } from "@/lib/auth";
import {
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "@/lib/password";

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется вход" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const currentPassword = String(body.currentPassword ?? "");
  const newPassword = String(body.newPassword ?? "");

  // If the account already has a password, require verifying the current one
  if (member.password_hash) {
    if (!currentPassword) {
      return NextResponse.json(
        { error: "Введите текущий пароль" },
        { status: 400 }
      );
    }
    const valid = await verifyPassword(currentPassword, member.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "Текущий пароль указан неверно" },
        { status: 403 }
      );
    }
  }

  const pwError = validatePasswordStrength(newPassword, member.phone_normalized);
  if (pwError) {
    return NextResponse.json({ error: pwError }, { status: 400 });
  }

  const newHash = await hashPassword(newPassword);
  await query(
    `UPDATE users SET password_hash = $1, password_updated_at = NOW() WHERE id = $2`,
    [newHash, member.id]
  );

  // Revoke all other logged-in devices for safety
  await revokeAllMemberSessions(member.id, true);

  return NextResponse.json({ ok: true });
}
