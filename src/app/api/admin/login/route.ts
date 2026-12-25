import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { AdminRole, createAdminSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { getClientIp, hitLimit, peekLimit, resetLimit } from "@/lib/rateLimit";

const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const key = `admin-fail:${ip}`;
  const state = peekLimit(key, MAX_FAILS);
  if (!state.allowed) {
    return NextResponse.json(
      {
        error: `Слишком много неверных попыток. Вход заблокирован на ${Math.ceil(
          state.retryAfterSec / 60
        )} мин.`,
      },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const username = String(body.username ?? "admin").trim().toLowerCase();
  const password = String(body.password ?? body.pin ?? "");

  if (!username || !password) {
    return NextResponse.json(
      { error: "Введите логин и пароль администратора" },
      { status: 400 }
    );
  }

  const admin = await queryOne<{
    id: number;
    username: string;
    display_name: string;
    password_hash: string;
    role: AdminRole;
    is_active: boolean;
  }>(
    `SELECT id, username, display_name, password_hash, role, is_active
     FROM admin_users
     WHERE username = $1`,
    [username]
  );

  const valid =
    admin && admin.is_active && (await verifyPassword(password, admin.password_hash));

  if (!valid) {
    const r = hitLimit(key, MAX_FAILS, WINDOW_MS);
    return NextResponse.json(
      {
        error:
          r.remaining > 0
            ? `Неверный логин или пароль. Осталось попыток: ${r.remaining}`
            : "Неверный логин или пароль. Вход временно заблокирован.",
      },
      { status: 401 }
    );
  }

  resetLimit(key);
  await createAdminSession(admin.id, {
    ip,
    userAgent: request.headers.get("user-agent") ?? "",
  });

  return NextResponse.json({
    ok: true,
    admin: {
      id: admin.id,
      username: admin.username,
      displayName: admin.display_name,
      role: admin.role,
    },
  });
}
