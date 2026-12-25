import { NextResponse } from "next/server";
import { getAdminPin, setAdminSessionCookie } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const pin = String(body.pin ?? "").trim();

  if (!pin || pin !== getAdminPin()) {
    return NextResponse.json(
      { error: "Неверный PIN-код администратора" },
      { status: 401 }
    );
  }

  await setAdminSessionCookie();
  return NextResponse.json({ ok: true });
}
