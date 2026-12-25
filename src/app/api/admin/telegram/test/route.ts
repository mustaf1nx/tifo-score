import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { sendTelegramAlert } from "@/lib/telegram";

export async function POST() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Только для владельца" }, { status: 403 });
  }
  const result = await sendTelegramAlert(
    "✅ <b>Tifo Score</b>: тестовое уведомление подключено успешно!"
  );
  if (!result.sent) {
    return NextResponse.json(
      { ok: false, error: result.reason || "Не удалось отправить сообщение" },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true });
}
