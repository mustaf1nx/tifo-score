import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "club"}-${Date.now().toString(36).slice(-4)}`;
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().slice(0, 100);
  const subtitle = String(body.subtitle ?? "").trim().slice(0, 180);
  const description = String(body.description ?? "").trim().slice(0, 400);
  const accentColor = /^#[0-9a-f]{6}$/i.test(String(body.accentColor ?? ""))
    ? String(body.accentColor)
    : "#DA291C";
  const badgeText =
    String(body.badgeText ?? "")
      .trim()
      .toUpperCase()
      .slice(0, 5) || name.slice(0, 3).toUpperCase() || "FC";

  if (name.length < 2) {
    return NextResponse.json({ error: "Укажите название сообщества" }, { status: 400 });
  }

  const created = await queryOne<{ id: number }>(
    `INSERT INTO clubs (slug, name, subtitle, description, accent_color, badge_text, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM clubs))
     RETURNING id`,
    [slugify(name), name, subtitle, description, accentColor, badgeText]
  );

  return NextResponse.json({ ok: true, id: created!.id }, { status: 201 });
}
