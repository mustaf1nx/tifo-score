import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await queryOne("SELECT 1 AS ok");
    return NextResponse.json({
      ok: true,
      db: "postgres",
      time: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Healthcheck DB error:", err);
    return NextResponse.json({ ok: false, db: "error" }, { status: 503 });
  }
}
