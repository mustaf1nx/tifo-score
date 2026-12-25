import { NextResponse } from "next/server";
import { getAdminPin, safeEqual, setAdminSessionCookie } from "@/lib/auth";
import { getClientIp, hitLimit, peekLimit, resetLimit } from "@/lib/rateLimit";

const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  const key = `admin-fail:${getClientIp(request)}`;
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

  const adminPin = getAdminPin();
  if (!adminPin) {
    return NextResponse.json(
      { error: "Вход администратора не настроен (ADMIN_PIN)" },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const pin = String(body.pin ?? "").trim();

  if (!pin || !safeEqual(pin, adminPin)) {
    const r = hitLimit(key, MAX_FAILS, WINDOW_MS);
    return NextResponse.json(
      {
        error:
          r.remaining > 0
            ? `Неверный PIN-код. Осталось попыток: ${r.remaining}`
            : "Неверный PIN-код. Вход временно заблокирован.",
      },
      { status: 401 }
    );
  }

  resetLimit(key);
  await setAdminSessionCookie();
  return NextResponse.json({ ok: true });
}
