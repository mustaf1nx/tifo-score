"use client";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import type { AdminGift } from "./AdminStage2Panels";

type Mode = "edit" | "restock" | "setLimit";
export default function GiftEditor({
  gift,
  onReload,
}: {
  gift: AdminGift;
  onReload: () => Promise<void>;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [initial, setInitial] = useState(gift);
  const [quantity, setQuantity] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  function open(next: Mode | null) {
    setInitial(gift);
    setMode(next);
    setQuantity("");
    setError("");
    setMessage("");
    setStale(false);
  }
  const stock = gift.stock_qty;
  const adding = mode === "restock";
  const field =
    "mt-1 block w-full rounded-xl bg-black/30 px-3 py-2 text-base text-white border border-white/15";
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !mode || stale) return;
    const f = new FormData(e.currentTarget);
    const changes =
      mode === "edit"
        ? {
            title: f.get("title"),
            emoji: f.get("emoji"),
            description: f.get("description"),
            pointsRequired: Number(f.get("price")),
            requiresVip: f.has("vip"),
          }
        : { quantity: Number(quantity) };
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/gifts/" + gift.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: mode, version: initial.edit_version, ...changes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Не удалось сохранить");
        if (res.status === 409) {
          setStale(true);
          await onReload();
        }
        return;
      }
      setMode(null);
      setMessage(
        mode === "edit"
          ? "Изменения сохранены"
          : (adding ? "Добавлено " + quantity + " · " : "") + "Остаток " + data.stock,
      );
      await onReload();
    } catch {
      setError("Обновите страницу и проверьте, сохранились ли изменения.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="col-span-full min-w-0">
      {!mode ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => open("edit")}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-3 text-sm font-bold"
          >
            <Pencil size={15} />
            Изменить
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => open(stock === null ? "setLimit" : "restock")}
            className="flex items-center justify-center gap-1 rounded-xl bg-orange-500/15 px-3 py-3 text-sm font-bold text-orange-400"
          >
            <Plus size={16} />
            {stock === null ? "Задать остаток" : "Пополнить"}
          </button>
        </div>
      ) : (
        <form onSubmit={save} className="space-y-3 rounded-2xl bg-black/30 p-3 text-sm">
          <h4 className="font-extrabold">
            {mode === "edit" ? "Изменить подарок" : adding ? "Пополнить остаток" : "Установить лимит"}
          </h4>
          {mode === "edit" ? (
            <>
              <label className="block">
                Название
                <input
                  className={field}
                  required
                  name="title"
                  defaultValue={initial.title}
                  maxLength={120}
                />
              </label>
              <label className="block">
                Описание
                <textarea
                  className={field}
                  name="description"
                  defaultValue={initial.description}
                  rows={3}
                  maxLength={300}
                />
              </label>
              <div className="grid grid-cols-[1fr_72px] gap-2">
                <label>
                  Цена в Tifo Coins
                  <input
                    className={field}
                    type="number"
                    name="price"
                    min={0}
                    max={2147483647}
                    step={1}
                    inputMode="numeric"
                    defaultValue={initial.points_required}
                    required
                  />
                </label>
                <label>
                  Эмодзи
                  <input
                    className={field}
                    name="emoji"
                    maxLength={16}
                    defaultValue={initial.image_emoji}
                  />
                </label>
              </div>
              <label className="flex gap-2 items-center">
                <input type="checkbox" name="vip" defaultChecked={initial.requires_vip} />
                Только для VIP
              </label>
              <p className="text-xs text-zinc-400">Новая цена действует только для новых заявок.</p>
            </>
          ) : (
            <>
              {adding ? (
                <p>
                  В наличии <b>{stock}</b>
                </p>
              ) : (
                <p>Сейчас количество не ограничено. Укажите, сколько подарков доступно для обмена.</p>
              )}
              <label className="block">
                {adding ? "Сколько добавить" : "Количество"}
                <input
                  required
                  type="number"
                  inputMode="numeric"
                  min={adding ? 1 : 0}
                  step={1}
                  max={2147483647 - (stock ?? 0)}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder={adding ? "Например, 10" : "0"}
                  className={field}
                />
              </label>
              {adding && Number.isInteger(Number(quantity)) && Number(quantity) > 0 && (
                <p className="font-bold text-orange-400" aria-live="polite">
                  Будет · {(stock ?? 0) + Number(quantity)}
                </p>
              )}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy || stale}
              type="submit"
              className="grow rounded-xl bg-[#ff6020] p-3 font-extrabold text-black disabled:opacity-50"
            >
              {busy ? "Сохраняем…" : adding ? "Добавить" : "Сохранить"}
            </button>
            <button
              disabled={busy}
              type="button"
              onClick={() => open(null)}
              className="rounded-xl bg-white/10 p-3 font-bold"
            >
              Отмена
            </button>
          </div>
        </form>
      )}
      {message && (
        <p role="status" className="mt-2 text-sm text-emerald-300">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
