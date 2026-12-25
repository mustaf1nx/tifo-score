import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import {
  createMemberSession,
  generateAccessToken,
  generateReferralCode,
  normalizePhone,
  UserRecord,
} from "@/lib/auth";
import {
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "@/lib/password";
import { getClientIp, hitLimit, peekLimit, resetLimit } from "@/lib/rateLimit";

const LOGIN_FAIL_MAX = 5;
const LOGIN_FAIL_WINDOW = 15 * 60 * 1000;
const REGISTER_MAX_PER_IP = 80;
const REGISTER_WINDOW = 10 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const mode = body.mode === "login" ? "login" : "register";
    const fullName = String(body.fullName ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 80);
    const phoneRaw = String(body.phone ?? "").trim().slice(0, 30);
    const password = String(body.password ?? "");
    const consent = Boolean(body.consent);
    const phoneNormalized = normalizePhone(phoneRaw);
    const ip = getClientIp(request);
    const userAgent = request.headers.get("user-agent") ?? "";

    if (phoneNormalized.length < 10 || phoneNormalized.length > 15) {
      return NextResponse.json(
        { error: "Введите корректный номер телефона (например, +7 707 123 45 67)" },
        { status: 400 }
      );
    }

    if (mode === "login") {
      const failKey = `login-fail:${phoneNormalized}`;
      const state = peekLimit(failKey, LOGIN_FAIL_MAX);
      if (!state.allowed) {
        return NextResponse.json(
          {
            error: `Слишком много неудачных попыток. Попробуйте через ${Math.ceil(
              state.retryAfterSec / 60
            )} мин. или запросите сброс пароля у администратора.`,
          },
          { status: 429 }
        );
      }

      if (!password) {
        return NextResponse.json({ error: "Введите пароль" }, { status: 400 });
      }

      const existing = await queryOne<UserRecord>(
        `SELECT * FROM users WHERE phone_normalized = $1`,
        [phoneNormalized]
      );

      // Legacy user registered before passwords were introduced
      if (existing && !existing.password_hash) {
        return NextResponse.json(
          {
            error:
              "Аккаунт был создан до введения паролей. Попросите администратора прислать ссылку для установки пароля.",
            code: "PASSWORD_NOT_SET",
          },
          { status: 403 }
        );
      }

      const ok = await verifyPassword(password, existing?.password_hash);
      if (!existing || !ok) {
        hitLimit(failKey, LOGIN_FAIL_MAX, LOGIN_FAIL_WINDOW);
        return NextResponse.json(
          { error: "Неверный номер телефона или пароль" },
          { status: 401 }
        );
      }

      resetLimit(failKey);
      await createMemberSession(existing.id, { ip, userAgent });

      return NextResponse.json({
        user: {
          id: existing.id,
          fullName: existing.full_name,
          cardIssued: Boolean(existing.card_issued_at),
        },
      });
    }

    // Register mode
    const ipLimit = hitLimit(`register:${ip}`, REGISTER_MAX_PER_IP, REGISTER_WINDOW);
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

    const pwError = validatePasswordStrength(password, phoneNormalized);
    if (pwError) {
      return NextResponse.json({ error: pwError }, { status: 400 });
    }

    if (!consent) {
      return NextResponse.json(
        { error: "Подтвердите согласие на обработку персональных данных" },
        { status: 400 }
      );
    }

    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM users WHERE phone_normalized = $1`,
      [phoneNormalized]
    );
    if (existing) {
      return NextResponse.json(
        {
          error:
            "Этот номер уже зарегистрирован. Перейдите во вкладку «Войти» и введите ваш пароль.",
          code: "PHONE_EXISTS",
        },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const accessToken = generateAccessToken();
    const referralCode = generateReferralCode();
    const refInput = String(body.refCode ?? "").trim().toUpperCase().slice(0, 16);
    let referredByUserId: number | null = null;
    if (refInput) {
      const refUser = await queryOne<{ id: number }>(
        `SELECT id FROM users WHERE UPPER(referral_code) = $1`,
        [refInput]
      );
      if (refUser) referredByUserId = refUser.id;
    }

    const lowerName = fullName.toLowerCase();
    const isTest = lowerName.includes("тест") || lowerName.includes("test");

    const created = await queryOne<{ id: number }>(
      `INSERT INTO users (full_name, phone_raw, phone_normalized, access_token, referral_code, referred_by_user_id, password_hash, consent_accepted_at, password_updated_at, is_test)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW(), $8)
       RETURNING id`,
      [fullName, phoneRaw, phoneNormalized, accessToken, referralCode, referredByUserId, passwordHash, isTest]
    );

    await createMemberSession(created!.id, { ip, userAgent });

    return NextResponse.json(
      { user: { id: created!.id, fullName, cardIssued: false } },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register/Login error:", err);
    return NextResponse.json(
      { error: "Ошибка авторизации. Попробуйте ещё раз." },
      { status: 500 }
    );
  }
}
