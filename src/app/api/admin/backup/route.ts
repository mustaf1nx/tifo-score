import { NextResponse } from "next/server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { getDb } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Consistent hot backup of the SQLite database (VACUUM INTO). */
export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const tmpPath = path.join(
    os.tmpdir(),
    `tifo-backup-${crypto.randomBytes(6).toString("hex")}.db`
  );

  try {
    getDb().exec(`VACUUM INTO '${tmpPath.replace(/'/g, "''")}'`);
    const data = fs.readFileSync(tmpPath);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.sqlite3",
        "Content-Disposition": `attachment; filename="tifo-score-backup-${stamp}.db"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Backup error:", err);
    return NextResponse.json({ error: "Не удалось создать бэкап" }, { status: 500 });
  } finally {
    fs.rm(tmpPath, { force: true }, () => {});
  }
}
