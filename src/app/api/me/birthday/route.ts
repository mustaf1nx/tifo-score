import { NextResponse } from "next/server";
import { query, runInTransaction } from "@/lib/db";
import { formatBirthDateIso, getCurrentMember } from "@/lib/auth";
import { getBirthdayWindowInfo, getScoringSettings } from "@/lib/scoring";

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const action = String(body.action ?? "save_date");

  if (action === "claim") {
    const birthDate = formatBirthDateIso(member.birth_date);
    if (!birthDate) {
      return NextResponse.json(
        { error: "Сначала укажите дату рождения в профиле" },
        { status: 400 }
      );
    }

    const info = getBirthdayWindowInfo(birthDate);
    if (!info.isBirthdayWindow) {
      return NextResponse.json(
        { error: "Подарок на день рождения можно забрать за 3 дня до или после даты рождения" },
        { status: 400 }
      );
    }

    const settings = await getScoringSettings();
    try {
      const res = await runInTransaction(async (client) => {
        const existing = await client.query(
          `SELECT id FROM birthday_claims WHERE user_id = $1 AND year = $2`,
          [member.id, info.currentYear]
        );
        if (existing.rows[0]) {
          throw new Error("ALREADY_CLAIMED");
        }

        await client.query(
          `INSERT INTO birthday_claims (user_id, year, points_awarded) VALUES ($1, $2, $3)`,
          [member.id, info.currentYear, settings.points_birthday]
        );

        await client.query(
          `INSERT INTO point_ledger (user_id, type, points, multiplier, note, created_by)
           VALUES ($1, 'birthday', $2, 1, $3, 'system')`,
          [
            member.id,
            settings.points_birthday,
            `Поздравление с днём рождения (${info.currentYear}) 🎂`,
          ]
        );

        return { ok: true, pointsAwarded: settings.points_birthday };
      });
      return NextResponse.json(res);
    } catch (err) {
      if (err instanceof Error && err.message === "ALREADY_CLAIMED") {
        return NextResponse.json(
          { error: "Вы уже получили подарок на день рождения в этом году" },
          { status: 409 }
        );
      }
      throw err;
    }
  }

  // Save birth date
  const birthDateRaw = String(body.birthDate ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateRaw)) {
    return NextResponse.json(
      { error: "Укажите дату рождения в формате ГГГГ-ММ-ДД" },
      { status: 400 }
    );
  }
  const year = Number(birthDateRaw.slice(0, 4));
  if (year < 1920 || year > new Date().getFullYear() - 5) {
    return NextResponse.json({ error: "Проверьте год рождения" }, { status: 400 });
  }

  await query(`UPDATE users SET birth_date = $1::date WHERE id = $2`, [
    birthDateRaw,
    member.id,
  ]);
  return NextResponse.json({ ok: true, birthDate: birthDateRaw });
}
