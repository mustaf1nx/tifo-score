import { NextResponse } from "next/server";
import { deleteUnusedAccounts } from "@/lib/protectedUsers";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));

  const ids = Array.isArray(body.userIds) ? body.userIds.map(Number).filter(Number.isInteger) : null;
  return NextResponse.json({ok:true, ...await deleteUnusedAccounts(ids,true)});
}
