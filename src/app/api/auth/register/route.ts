import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  generateAccessToken,
  nameMatches,
  normalizePhone,
  setMemberSessionCookie,
  UserRecord,
} from "@/lib/auth";
import { getClientIp, hitLimit, peekLimit, resetLimit } from "@/lib/rateLimit";

const LOGIN_FAIL_MAX = 5;
const LOGIN_FAIL_WINDOW = 15 * 60 * 1000;
// Many fans share one bar Wi-Fi IP, so the registration limit is generous.
const REGISTER_MAX_PER_IP = 80;
const REGISTER_WINDOW = 10 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const mode = body.mode === "login" ? "login" : "register";
    const fullName = String(body.fullName ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
    const phoneRaw = String(body.phone ?? "").trim().slice(0, 30);
    const phoneNormalized = normalizePhone(phoneRaw);

    if (phoneNormalized.length < 10 || phoneNormalized.length > 15) {
      return NextResponse.json(
        { error: "Введите корректный номер телефона (например, +7 707 123 45 67)" },
        { status: 400 }
      );
    }

    const db = getDb();

    if (mode === "login") {
      const failKey = `login-fail:${phoneNormalized}`;
      const state = peekLimit(failKey, LOGIN_FAIL_MAX);
      if (!state.allowed) {
        return NextResponse.json(
          {
            error: `Слишком много неудачных попыток. Попробуйте через ${Math.ceil(
              state.retryAfterSec / 60
            )} мин. или откройте кабинет по личной ссылке.`,
          },
          { status: 429 }
        );
      }

      if (fullName.length < 2) {
        return NextResponse.json(
          { error: "Для входа укажите имя или фамилию, как при регистрации" },
          { status: 400 }
        );
      }

      const existing = db
        .prepare(`SELECT * FROM users WHERE phone_normalized = ?`)
        .get(phoneNormalized) as UserRecord | undefined;

      // Same generic answer for "no such phone" and "wrong name" to prevent enumeration
      if (!existing || !nameMatches(existing.full_name, fullName)) {
        hitLimit(failKey, LOGIN_FAIL_MAX, LOGIN_FAIL_WINDOW);
        return NextResponse.json(
          {
            error:
              "Не нашли участника с таким телефоном и именем. Проверьте данные или зарегистрируйтесь.",
          },
          { status: 403 }
        );
      }

      resetLimit(failKey);
      await setMemberSessionCookie(existing.access_token);
      return NextResponse.json({
        user: {
          id: existing.id,
          fullName: existing.full_name,
          cardIssued: Boolean(existing.card_issued_at),
        },
      });
    }

    // Register mode
    const ipLimit = hitLimit(
      `register:${getClientIp(request)}`,
      REGISTER_MAX_PER_IP,
      REGISTER_WINDOW
    );
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Слишком много регистраций с этой сети. Попробуйте через несколько минут." },
        { status: 429 }
      );
    }

    if (fullName.length < 2 || !/[a-zа-яё]/i.test(fullName)) {
      return NextResponse.json(
        { error: "Введите ваши имя и фамилию" },
        { status: 400 }
      );
    }

    const existing = db
      .prepare(`SELECT id FROM users WHERE phone_normalized = ?`)
      .get(phoneNormalized);

    if (existing) {
      return NextResponse.json(
        {
          error:
            "Этот номер уже зарегистрирован. Перейдите во вкладку «Уже зарегистрирован» или откройте вашу личную ссылку.",
          code: "PHONE_EXISTS",
        },
        { status: 409 }
      );
    }

    const accessToken = generateAccessToken();
    const lowerName = fullName.toLowerCase();
    const isTest = lowerName.includes("тест") || lowerName.includes("test") ? 1 : 0;

    const info = db
      .prepare(`
        INSERT INTO users (full_name, phone_raw, phone_normalized, access_token, is_test)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(fullName, phoneRaw, phoneNormalized, accessToken, isTest);

    await setMemberSessionCookie(accessToken);

    return NextResponse.json(
      { user: { id: Number(info.lastInsertRowid), fullName, cardIssued: false } },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Ошибка регистрации. Попробуйте ещё раз." },
      { status: 500 }
    );
  }
}
