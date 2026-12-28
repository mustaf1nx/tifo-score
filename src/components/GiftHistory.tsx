"use client";
import { useEffect, useState } from "react";
import { ChevronDown, Download, RefreshCw } from "lucide-react";
import { Coins } from "./FanUI";
import { giftDate, giftStatuses, historySize, type GiftReport } from "@/lib/giftHistory";
import type { AdminGift } from "./AdminStage2Panels";

export default function GiftHistory({ gift }: { gift: AdminGift }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="col-span-full min-w-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between gap-2 py-2 text-sm font-bold text-orange-400 w-full"
      >
        История подарка
        <ChevronDown size={17} className={open ? "rotate-180" : ""} />
      </button>
      {open && <Report gift={gift} />}
    </div>
  );
}
function Report({ gift }: { gift: AdminGift }) {
  const [data, setData] = useState<GiftReport>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const url =
    "/api/admin/gifts/" + gift.id + "/history?" + new URLSearchParams({ q: query.trim(), status });
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    const timer = setTimeout(
      async () => {
        try {
          const res = await fetch(url + "&page=" + page, {
            cache: "no-store",
            signal: controller.signal,
          });
          if (!res.ok) throw Error();
          const report: GiftReport = await res.json();
          if (!controller.signal.aborted) {
            setData(report);
            if (page > 0 && report.matched <= page * historySize) setPage(0);
          }
        } catch {
          if (!controller.signal.aborted) setError("Не удалось загрузить историю. Обновите список.");
        } finally {
          if (!controller.signal.aborted) setBusy(false);
        }
      },
      query ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [gift, url, page, refresh, query]);
  const filters = [
    ["", "Все", data?.total],
    ["requested", "Ожидают", data?.requested],
    ["issued", "Выдано", data?.issued],
    ["cancelled", "Отменено", data?.cancelled],
  ] as const;
  return (
    <section
      className="mt-1 rounded-2xl bg-black/30 p-3 text-sm space-y-3"
      aria-label="История подарка"
      aria-busy={busy}
    >
      <div className="flex flex-wrap items-center gap-2">
        <b className="mr-auto">Остаток · {data ? (data.stock ?? "Без лимита") : "…"}</b>
        <button
          aria-label="Обновить историю"
          onClick={() => setRefresh((n) => n + 1)}
          className="rounded-xl bg-white/10 p-2.5"
        >
          <RefreshCw size={16} />
        </button>
        <a
          href={url + "&format=xlsx"}
          download
          className="inline-flex items-center gap-1 rounded-xl px-3 py-2.5 bg-emerald-500/15 font-bold text-emerald-300"
        >
          <Download size={16} />
          Excel
        </a>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p>Загружаем историю…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {filters.map(([key, label, n]) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === status}
                onClick={() => {
                  setPage(0);
                  setStatus(key);
                }}
                className={
                  "flex justify-between items-center flex-wrap gap-1 rounded-xl px-2.5 py-2 text-xs " +
                  (key === status ? "bg-[#f4f0e8] text-black" : "bg-white/5 text-zinc-300")
                }
              >
                {label}
                <b className="text-base">{n}</b>
              </button>
            ))}
          </div>
          {data.total > 0 && (
            <input
              type="search"
              placeholder="Имя или номер карты"
              aria-label="Имя или номер карты"
              value={query}
              maxLength={100}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              className="w-full rounded-xl bg-white/5 border border-white/10 p-2.5 text-base"
            />
          )}
          <p className="text-xs text-zinc-400">
            Время Алматы · В Excel {data.matched} из {data.total}
          </p>
          {!busy && data.entries.length === 0 && (
            <p>{data.total ? "Ничего не найдено" : "Заявок пока нет"}</p>
          )}
          <div className={"divide-y divide-white/10 " + (busy ? "opacity-60" : "")}>
            {data.entries.map((e) => (
              <article key={e.id} className="space-y-1 py-3 text-xs text-zinc-300">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <strong className="text-sm text-white break-words min-w-0">{e.name}</strong>
                  <b
                    className={
                      e.status === "issued"
                        ? "text-emerald-300"
                        : e.status === "cancelled"
                          ? "text-red-300"
                          : "text-amber-300"
                    }
                  >
                    {giftStatuses[e.status]}
                  </b>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span>
                    {e.card ?? "Без карты"} · №{e.id}
                  </span>
                  {e.coins === null ? <span>Без списания</span> : <Coins amount={e.coins} />}
                </div>
                <p>Заявка · {giftDate(e.ordered)}</p>
                {e.status === "issued" && <p>Выдано · {giftDate(e.issued)}</p>}
                {e.status === "cancelled" && <p>Отмена · {giftDate(e.cancelled)}</p>}
                {e.refund !== null && (
                  <p className="text-emerald-300">
                    Возвращено {e.refund} Tifo Coins
                    {!e.cancelled && e.refunded ? " · " + giftDate(e.refunded) : ""}
                  </p>
                )}
                {e.actor && <p className="break-words text-zinc-400">Сотрудник · @{e.actor}</p>}
              </article>
            ))}
          </div>
          {data.matched > historySize && (
            <div className="flex items-center justify-between">
              <button
                disabled={busy || !page}
                onClick={() => setPage(page - 1)}
                className="rounded-xl p-2 bg-white/10 disabled:opacity-40"
              >
                Назад
              </button>
              {page + 1} / {Math.ceil(data.matched / historySize)}
              <button
                disabled={busy || (page + 1) * historySize >= data.matched}
                onClick={() => setPage(page + 1)}
                className="rounded-xl p-2 bg-white/10 disabled:opacity-40"
              >
                Далее
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
