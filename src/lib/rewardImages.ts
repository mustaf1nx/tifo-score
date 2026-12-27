import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { PoolClient } from "pg";

export type Kind = "gift" | "partner";
import { queryAll } from "./db";
export type ImageKind = Kind | "club" | "club-bg" | "match-bg";

export async function clubVisuals(matches: { id: number }[], clubId?:number) {
  const rows = await queryAll<{ name: string; version: string }>(
    "SELECT kind || '-' || coalesce(club_id,match_id) AS name, version FROM club_visuals WHERE (club_id IS NOT NULL AND ($2::int IS NULL OR club_id=$2)) OR match_id=ANY($1::int[])",
    [matches.map((m) => m.id),clubId??null],
  );
  return Object.fromEntries(rows.map((r) => [r.name, "/api/reward-images/" + r.version]));
}
export class ImageError extends Error {}

export async function imageForm(req: Request, kind: ImageKind) {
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
    const background = kind === "club-bg" || kind === "match-bg";
    const logo = kind === "partner" || kind === "club";
    const size = background ? 1152 : kind === "club" ? 256 : logo ? 512 : 960;
    const output = await input
      .rotate()
      .resize(size, background ? 648 : size, {
        fit: logo ? "inside" : "cover",
        withoutEnlargement: logo,
      })
      .webp({ quality: background ? 80 : 88 })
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
export async function setImage(db: PoolClient, kind: ImageKind, id: number, image: string | null) {
  if (kind === "club" || kind === "club-bg" || kind === "match-bg") {
    const match = kind === "match-bg";
    const column = match ? "match_id" : "club_id";
    const record = await db.query(
      match
        ? "SELECT id FROM matches WHERE id=$1 FOR UPDATE"
        : "SELECT id FROM clubs WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (!record.rowCount) throw new ImageError("Запись больше не существует");
    await db.query(`DELETE FROM club_visuals WHERE kind=$1 AND ${column}=$2`, [kind, id]);
    if (image)
      await db.query(
        `INSERT INTO club_visuals (kind,${column},version,webp_base64) VALUES ($1,$2,$3,$4)`,
        [kind, id, randomUUID(), image],
      );
    return;
  }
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
