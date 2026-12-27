import { NextResponse } from "next/server";
import { queryAll } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Full JSON snapshot backup of all PostgreSQL tables. */
export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  try {
    const tables = [
      "settings",
      "clubs",
      "users",
      "club_memberships",
      "matches",
      "football_cache",
      "predictions",
      "checkins",
      "match_draws",
      "point_ledger",
      "vip_intents",
      "gifts",
      "gift_redemptions",
      "partner_bonuses",
      "reward_images",
      "club_visuals",
      "quizzes",
      "quiz_questions",
      "quiz_submissions",
      "birthday_claims",
    ] as const;

    const snapshot: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      database: "postgresql",
      tables: {},
    };

    const tableData: Record<string, unknown[]> = {};
    for (const t of tables) {
      tableData[t] = await queryAll(`SELECT * FROM ${t}`);
    }
    snapshot.tables = tableData;

    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="tifo-score-backup-${stamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Backup error:", err);
    return NextResponse.json({ error: "Не удалось создать бэкап" }, { status: 500 });
  }
}
