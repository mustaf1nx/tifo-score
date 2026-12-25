import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  generateAccessToken,
  normalizePhone,
  setMemberSessionCookie,
  UserRecord,
} from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const mode = body.mode === "login" ? "login" : "register";
    const fullName = String(body.fullName ?? "").trim().replace(/\s+/g, " ");
    const phoneRaw = String(body.phone ?? "").trim();
    const phoneNormalized = normalizePhone(phoneRaw);

    if (phoneNormalized.length < 10 || phoneNormalized.length > 15) {
      return NextResponse.json(
        { error: "Введите корректный номер телефона (например, +7 707 123 45 67)" },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare(`SELECT * FROM users WHERE phone_normalized = ?`)
      .get(phoneNormalized) as UserRecord | undefined;

    if (mode === "login") {
      if (!existing) {
        return NextResponse.json(
          { error: "Участник с таким номером не найден. Зарегистрируйтесь за 15 секунд." },
          { status: 404 }
        );
      }
      if (fullName.length > 0) {
        const inputFirst = fullName.toLowerCase().split(" ")[0];
        if (!existing.full_name.toLowerCase().includes(inputFirst)) {
          return NextResponse.json(
            { error: "ФИО не совпадает с указанным при регистрации. Или откройте кабинет по личной ссылке." },
            { status: 403 }
          );
        }
      }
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
    if (fullName.length < 2) {
      return NextResponse.json(
        { error: "Введите ваши ФИО (минимум 2 символа)" },
        { status: 400 }
      );
    }

    if (existing) {
      return NextResponse.json(
        {
          error: "Этот номер телефона уже зарегистрирован. Перейдите во вкладку «Войти» или откройте вашу личную ссылку.",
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

    const userId = Number(info.lastInsertRowid);
    await setMemberSessionCookie(accessToken);

    return NextResponse.json(
      {
        user: {
          id: userId,
          fullName,
          cardIssued: false,
        },
      },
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
