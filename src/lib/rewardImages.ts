import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { PoolClient } from "pg";

export type Kind = "gift" | "partner";
export class ImageError extends Error {}

export async function imageForm(req: Request, kind: Kind) {
  const max = 10 * 1024 * 1024;
  if (Number(req.headers.get("content-length")) > max + 65536)
    throw new ImageError("Размер файла превышает 10 МБ");
  if (!req.headers.get("content-type")?.startsWith("multipart/form-data"))
    throw new ImageError("Выберите файл");
  const form = await req.formData().catch(() => null);
  if (!form) throw new ImageError("Не удалось прочитать форму");
  const file = form.get("image");
  if (!file) return { form, image: null };
  if (typeof file === "string" || !file.size || file.size > max)
    throw new ImageError("Выберите непустой файл до 10 МБ");
  try {
    const input = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 52000000,
      failOn: "error",
    });
    const meta = await input.metadata();
    if (!["jpeg", "webp", "png"].includes(meta.format) || (meta.pages ?? 1) > 1)
      throw new ImageError("Нужен JPG, PNG или WebP без анимации");
    const size = kind === "partner" ? 512 : 960;
    const output = await input
      .rotate()
      .resize(size, size, {
        fit: kind === "partner" ? "inside" : "cover",
        withoutEnlargement: kind === "partner",
      })
      .webp({ quality: 88 })
      .toBuffer();
    return { form, image: output.toString("base64") };
  } catch (e) {
    if (e instanceof ImageError) throw e;
    throw new ImageError("Не удалось открыть изображение. Выберите JPG, PNG или WebP до 52 Мп.");
  }
}

export async function creationData(req: Request, kind: Kind) {
  if (req.headers.get("content-type")?.includes("application/json"))
    return { body: await req.json().catch(() => ({})), image: null };
  const { form, image } = await imageForm(req, kind);
  try {
    return { body: JSON.parse(String(form.get("item"))), image };
  } catch {
    throw new ImageError("Проверьте данные формы");
  }
}

// One logo per partner name, shared by that partner's offers.
export async function setImage(db: PoolClient, kind: Kind, id: number, image: string | null) {
  const gift = kind === "gift";
  const found = await db.query(
    gift
      ? "SELECT id AS key FROM gifts WHERE id=$1 FOR UPDATE"
      : "SELECT lower(trim(partner_name)) AS key FROM partner_bonuses WHERE id=$1 FOR UPDATE",
    [id],
  );
  if (!found.rowCount) throw new ImageError("Запись больше не существует");
  const column = gift ? "gift_id" : "partner_key";
  const key = found.rows[0].key;
  if (!image) {
    await db.query(`DELETE FROM reward_images WHERE ${column}=$1`, [key]);
    return;
  }
  await db.query(
    `INSERT INTO reward_images (${column},version,webp_base64) VALUES ($1,$2,$3)
 ON CONFLICT (${column}) DO UPDATE SET version=excluded.version,webp_base64=excluded.webp_base64`,
    [key, randomUUID(), image],
  );
}
