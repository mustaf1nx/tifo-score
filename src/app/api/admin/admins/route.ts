import { NextResponse } from "next/server";
import { queryAll, queryOne } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";
import { hashPassword, validatePasswordStrength } from "@/lib/password";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Только для владельца" }, { status: 403 });
  }
  const admins = await queryAll<{
    id: number;
    username: string;
    display_name: string;
    role: string;
    is_active: boolean;
    created_at: string | Date;
    last_login_at: string | Date | null;
  }>(
    `SELECT id, username, display_name, role, club_id, is_active, created_at, last_login_at
     FROM admin_users
     ORDER BY CASE WHEN role = 'owner' THEN 0 ELSE 1 END, id ASC`
  );
  return NextResponse.json({
    admins: admins.map((a) => ({
      ...a,
      created_at: new Date(a.created_at).toISOString(),
      last_login_at: a.last_login_at ? new Date(a.last_login_at).toISOString() : null,
    })),
  });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Только для владельца" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const username = String(body.username ?? "").trim().toLowerCase();
  const displayName = String(body.displayName ?? username).trim().slice(0, 60);
  const password = String(body.password ?? "");
  if (!["club","owner","scanner","partner"].includes(body.role)) {
    return NextResponse.json({error:"Выберите роль"},{status:400});
  }
  const role = body.role === "club" ? "club" :
    body.role === "owner"
      ? "owner"
      : body.role === "partner"
      ? "partner"
      : "scanner";

  const clubId = role === "club" ? Number(body.clubId) : null;
  if (role === "club" && (!clubId || !Number.isSafeInteger(clubId) || clubId < 1 || clubId > 2147483647 ||
    !(await queryOne("SELECT id FROM clubs WHERE id=$1",[clubId])))) {
    return NextResponse.json({error:"Выберите сообщество"},{status:400});
  }
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return NextResponse.json(
      { error: "Логин должен быть от 3 до 32 символов (латиница, цифры, ., _, -)" },
      { status: 400 }
    );
  }

  const pwError = validatePasswordStrength(password);
  if (pwError) {
    return NextResponse.json({ error: pwError }, { status: 400 });
  }

  const existing = await queryOne(`SELECT id FROM admin_users WHERE username = $1`, [
    username,
  ]);
  if (existing) {
    return NextResponse.json(
      { error: "Сотрудник с таким логином уже существует" },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(password);
  const created = await queryOne<{ id: number }>(
    `INSERT INTO admin_users (username, display_name, password_hash, role, is_active, club_id)
     VALUES ($1, $2, $3, $4, TRUE, $5)
     ON CONFLICT (username) DO NOTHING RETURNING id`,
    [username, displayName, passwordHash, role, clubId]
  );

  if(!created)return NextResponse.json({error:"Логин уже занят"},{status:409});
  return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
}
