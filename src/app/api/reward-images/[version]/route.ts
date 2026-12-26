import { queryOne } from "@/lib/db";
export async function GET(_req: Request, context: { params: Promise<{ version: string }> }) {
  const { version } = await context.params;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(version))
    return new Response(null, { status: 404 });
  const row = await queryOne<{ webp_base64: string }>(
    "SELECT webp_base64 FROM reward_images WHERE version=$1 UNION ALL SELECT webp_base64 FROM club_visuals WHERE version=$1",
    [version],
  );
  if (!row) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(row.webp_base64, "base64")), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
