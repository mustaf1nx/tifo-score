"use client";

import { useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import type { Guest } from "@/app/api/admin/matches/[id]/guests/route";

const time = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Almaty",
  hour: "2-digit",
  minute: "2-digit",
});

export function MatchGuests({ match }: { match: { id: number } }) {
  const [open, setOpen] = useState(false);
  const [guests, setGuests] = useState<Guest[] | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const url = "/api/admin/matches/" + match.id + "/guests";
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let busy = false;
    async function load() {
      if (busy) return;
      busy = true;
      try {
        const res = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw Error();
        const rows = await res.json();
        if (!controller.signal.aborted) {
          setGuests(rows);
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError(true);
          setGuests(null);
        }
      } finally {
        busy = false;
      }
    }
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const timer = setInterval(refresh, 20000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [match, open, revision, url]);
  const booked = guests?.filter((g) => g.rsvp).length ?? 0;
  const arrived = guests?.filter((g) => g.arrival).length ?? 0;
  const waiting = guests?.filter((g) => !g.arrival).length ?? 0;
  return (
    <details
      className="match-guests rounded-2xl border border-white/10 bg-black/20"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer p-3 text-sm font-bold text-orange-400">Список гостей</summary>
      {open && (
        <div className="px-3 pb-3 text-sm text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className="inline-flex items-center gap-2 py-2 text-xs text-zinc-200"
              onClick={() => setRevision((v) => v + 1)}
            >
              <RefreshCw size={14} />
              Обновить
            </button>
            {!!guests?.length && (
              <a
                href={url + "?format=xlsx"}
                download
                className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-3 py-2 text-xs font-bold text-black"
              >
                <Download size={15} />
                Скачать Excel
              </a>
            )}
          </div>
          {error ? (
            <p role="alert">Не удалось загрузить гостей. Нажмите «Обновить».</p>
          ) : !guests ? (
            <p>Загружаем…</p>
          ) : !guests.length ? (
            <p>Пока нет заявок и отметок</p>
          ) : (
            <>
              <p className="my-3 text-xs text-zinc-300">
                «Я приду» · {booked}　Ждём · {waiting}　Пришли · {arrived}
              </p>
              <div className="max-h-80 overflow-auto">
                {guests.map((g) => (
                  <div
                    key={g.id}
                    className="guest-row flex items-center justify-between gap-2 border-t border-white/10 py-3"
                  >
                    <div className="min-w-0 break-words">
                      <b>{g.name}</b>
                      <div className="text-xs text-zinc-400">
                        {g.card || "Без карты"} · {g.rsvp ? "Я приду" : "Без заявки"}
                      </div>
                    </div>
                    <span
                      className={
                        "shrink-0 rounded-xl px-2 py-1 text-xs font-bold " +
                        (g.arrival
                          ? "bg-emerald-400/10 text-emerald-300"
                          : "bg-orange-400/10 text-orange-300")
                      }
                    >
                      {g.arrival ? "Пришёл · " + time.format(new Date(g.arrival)) : "Собирается"}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </details>
  );
}
