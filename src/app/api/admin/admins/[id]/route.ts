import { NextResponse } from "next/server";
import { query, queryOne, runInTransaction } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const me = await getCurrentAdmin();
  if (!me || me.role !== "owner") {
    return NextResponse.json({ error: "Только для владельца" }, { status: 403 });
  }
  const { id } = await context.params;
  const targetId = Number(id);
  const body = await request.json().catch(() => ({}));

  if (targetId === me.id && body.isActive === false) {
    return NextResponse.json(
      { error: "Нельзя отключить собственный аккаунт" },
      { status: 400 }
    );
  }

  if(typeof body.isActive !== "boolean" || !Number.isSafeInteger(targetId) || targetId<1) {
    return NextResponse.json({error:"Проверьте аккаунт и действие"},{status:400});
  }
  return runInTransaction(async client=>{
    const result=await client.query("UPDATE admin_users SET is_active=$1 WHERE id=$2",[body.isActive,targetId]);
    if(!result.rowCount)return NextResponse.json({error:"Аккаунт не найден"},{status:404});
    if(!body.isActive){
      await client.query("UPDATE admin_sessions SET revoked_at=NOW() WHERE admin_user_id=$1 AND revoked_at IS NULL",[targetId]);
    }
    return NextResponse.json({ok:true});
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const me = await getCurrentAdmin();
  if (!me || me.role !== "owner") {
    return NextResponse.json({ error: "Только для владельца" }, { status: 403 });
  }
  const { id } = await context.params;
  const targetId = Number(id);
  if (targetId === me.id) {
    return NextResponse.json(
      { error: "Нельзя удалить собственный аккаунт" },
      { status: 400 }
    );
  }

  const target = await queryOne<{ role: string }>(
    `SELECT role FROM admin_users WHERE id = $1`,
    [targetId]
  );
  if (!target) {
    return NextResponse.json({ error: "Аккаунт не найден" }, { status: 404 });
  }
  await query(`DELETE FROM admin_users WHERE id = $1`, [targetId]);
  return NextResponse.json({ ok: true });
}
