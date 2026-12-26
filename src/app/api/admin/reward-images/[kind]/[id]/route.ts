import { isAdminAuthenticated } from "@/lib/auth";
import { runInTransaction } from "@/lib/db";
import { imageForm, ImageError, setImage } from "@/lib/rewardImages";

async function update(req: Request, ctx: { params: Promise<{ kind: string; id: string }> }) {
  if (!(await isAdminAuthenticated()))
    return Response.json({ error: "Только для владельца" }, { status: 403 });
  const { kind, id } = await ctx.params;
  if (
    (kind !== "gift" &&
      kind !== "partner" &&
      kind !== "club" &&
      kind !== "club-bg" &&
      kind !== "match-bg") ||
    !/^\d{1,9}$/.test(id)
  )
    return Response.json({ error: "Проверьте запись" }, { status: 400 });
  try {
    const image = req.method === "DELETE" ? null : (await imageForm(req, kind)).image;
    if (!image && req.method !== "DELETE") throw new ImageError("Выберите изображение");
    await runInTransaction((db) => setImage(db, kind, Number(id), image));
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ImageError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
export { update as PUT, update as DELETE };
