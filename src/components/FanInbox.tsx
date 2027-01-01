"use client";
import { Bell, Trophy, ChevronRight, Check, Gift } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import "./prize.css";
import { Panel } from "./FanUI";

type Notice = {
  id: number;
  event_label: string;
  prize: string;
  instructions: string;
  created_at: string;
  read_at: string | null;
};
const date = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Almaty",
});

export function FanInbox() {
  const [items, setItems] = useState<Notice[] | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const version = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++version.current;
    try {
      const res = await fetch("/api/inbox", { cache: "no-store" });
      if (!res.ok) throw Error();
      const messages = await res.json();
      if (current === version.current) {
        const revision = res.headers.get("X-Member-Revision");
        if (revision) window.dispatchEvent(new CustomEvent("tifo:revision", { detail: revision }));
        setItems(messages);
        setError("");
      }
    } catch {
      if (current === version.current) setError("Не удалось обновить уведомления.");
    }
  }, []);
  useEffect(() => {
    const update = () => {
      if (!document.hidden) void refresh();
    };
    update();
    const timer = setInterval(update, 20000);
    document.addEventListener("visibilitychange", update);
    return () => {
      version.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);
  async function mark(id: number) {
    try {
      const res = await fetch("/api/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.status === 404) {
        setError("");
        await refresh();
        return;
      }
      if (!res.ok) throw Error();
      version.current++;
      setItems(
        (old) =>
          old?.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)) ?? null,
      );
      setError("");
    } catch {
      setError("Не удалось отметить сообщение. Попробуйте ещё раз.");
    }
  }
  const unread = items?.filter((n) => !n.read_at) ?? [];
  function show() {
    setOpen(true);
    void refresh();
  }
  return (
    <>
      <button
        type="button"
        aria-label={"Уведомления · " + unread.length}
        aria-haspopup="dialog"
        onClick={show}
        className="relative ml-auto mr-2 grid size-9 place-items-center rounded-full bg-white/10"
      >
        <Bell size={18} />
        {unread.length > 0 && (
          <span className="absolute -top-1 -right-1 rounded-full bg-[#ff601f] px-1.5 text-xs font-black text-black">
            {unread.length}
          </span>
        )}
      </button>
      {unread.length > 0 && (
        <button
          type="button"
          role="button"
          onClick={show}
          className="order-last mt-1 flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-400 px-3 py-2 text-left text-black"
        >
          <Trophy size={22} className="shrink-0" />
          <span role="status" className="min-w-0 flex-1">
            <b className="block text-sm">Ты выиграл приз!</b>
            <span className="block truncate text-xs">{unread[0].prize}</span>
          </span>
          <ChevronRight size={18} />
        </button>
      )}
      {open && (
        <Panel className={items?.length ? "win-inbox" : ""} title="Уведомления" close={() => setOpen(false)}>
          {error && (
            <button className="text-sm font-bold" onClick={refresh}>
              {error} Обновить
            </button>
          )}
          {!items && !error && <p>Загрузка…</p>}
          {items?.length === 0 && (
            <div className="rounded-2xl bg-white p-4 text-center">
              <Bell className="mx-auto mb-3 text-orange-500" />
              <b>Пока нет уведомлений</b>
              <p className="mt-1 text-sm">Здесь появятся сообщения о выигрышах на клубных просмотрах.</p>
            </div>
          )}
          {items?.map((n) => (
            <article key={n.id} className="win-ticket" data-new={!n.read_at}>
              {!n.read_at && (
                <div className="win-scene" aria-hidden="true">
                  {Array.from({ length: 32 }, (_, i) => (
                    <i key={i} style={{
                      left: (i % 2 ? 98 : 2) + (i % 2 ? -1 : 1) * ((i * 17) % 31) + "%",
                      top: 8 + ((i * 37) % 83) + "%",
                      rotate: (i * 79) % 180 + "deg",
                      animationDelay: (i % 7) * 45 + "ms",
                    }}/>
                  ))}
                  <div className="win-cup"/>
                </div>
              )}
              <div className="win-main">
                {!n.read_at ? <strong>Ты выиграл!</strong> : <small><Trophy size={16}/>Твой выигрыш</small>}
                <h3>{n.prize}</h3>
                <p>{n.event_label}</p>
                <time dateTime={n.created_at}>{date.format(new Date(n.created_at))}</time>
              </div>
              <div className="win-stub">
                <b><Gift size={18}/>Как забрать приз</b>
                <p>{n.instructions || "Покажи карту болельщика организатору просмотра, чтобы забрать приз."}</p>
                {!n.read_at && (
                  <button type="button" aria-label="Отметить прочитанным" onClick={() => mark(n.id)}>
                    <Check size={19}/>Понятно, спасибо!
                  </button>
                )}
              </div>
            </article>
          ))}
        </Panel>
      )}
    </>
  );
}
