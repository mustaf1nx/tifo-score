import { NextResponse } from "next/server";
import { getScoringSettings } from "@/lib/scoring";
import { supportLink } from "@/lib/support";

export async function GET() {
  const settings = await getScoringSettings();
  return NextResponse.json(supportLink(settings.support_telegram));
}
