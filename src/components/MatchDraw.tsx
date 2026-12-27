"use client";

import { useCallback, useEffect, useState } from "react";
import { useDrawScreen } from "./useDrawScreen";
import type { Presentation } from "@/lib/drawScreen";
import { Gift, RefreshCw, Trophy, MonitorPlay } from "lucide-react";

type Draw = {
  id: number;
  prize: string;
  instructions: string;
  name: string | null;
  card: string | null;
  entrants: number;
  created_at: string;
  read_at: string | null;
  cancelled_at: string | null;
};
type History = { draws: Draw[]; count: number };
const time = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Almaty",
});

export function MatchDraw({
  match,
  expanded = false,
}: {
  expanded?: boolean;
  match: { id: number; home_team: string; away_team: string; checkin_count: number; prediction_count: number };
}) {
  const screen = useDrawScreen((shown) => {
    if (screen.connected && shown?.match === intro.match && shown.prize === intro.prize &&
        shown.count === intro.count && shown.lastId === intro.lastId) void draw(true);
    else screen.updateIntro(intro);
  });
  const [lastShow, setLastShow] = useState<Presentation | null>(null);
  const [open, setOpen] = useState(expanded);
  const [history, setHistory] = useState<History | null>(null);
  const [prize, setPrize] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [won, setWon] = useState<number | null>(null);
  const url = "/api/admin/matches/" + match.id + "/draws";
  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw Error();
      setHistory(await res.json());
    } catch {
      setHistory(null);
      setError("Не удалось загрузить данные. Нажмите «Обновить».");
    } finally {
      setBusy(false);
    }
  }, [url]);
  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh, match.checkin_count, match.prediction_count]);
  const intro: Presentation = {
    match: match.home_team + " — " + match.away_team,
    prize: prize.trim(),
    count: history?.count,
    lastId: history?.draws[0]?.id ?? 0,
    busy,
    error,
    repeat: history?.draws.some(d => !d.cancelled_at && d.prize.toLowerCase() === prize.trim().toLowerCase()),
  };
  const updateIntro = screen.updateIntro;
  useEffect(() => {
    updateIntro(intro);
  }, [updateIntro, intro.match, intro.prize, intro.count, intro.lastId, intro.busy, intro.error, intro.repeat]);
  async function cancelDraw(d: Draw) {
    if (busy || screen.playing || d.cancelled_at) return;
    if (!window.confirm([
      "Отменить результат розыгрыша «" + d.prize + "»?",
      [d.name ?? "Аккаунт удалён", d.card].filter(Boolean).join(" · "),
      "Уведомление о выигрыше исчезнет у победителя. Результат останется в истории. Новый розыгрыш запускается отдельно.",
    ].join("\n\n"))) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", drawId: d.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        await refresh();
        setError(data.error || "Проверьте историю розыгрышей.");
        return;
      }
      if (d.id === won) {
        if (lastShow) screen.send({ ...intro, prize: d.prize });
        setWon(null);
        setLastShow(null);
      }
      setHistory(old => old && ({ ...old, draws: old.draws.map(item =>
        item.id === d.id ? { ...item, cancelled_at: data.cancelled_at } : item) }));
    } catch {
      setError("Нет подтверждения отмены. Обновите историю розыгрышей.");
    } finally {
      setBusy(false);
    }
  }
  async function draw(confirmedOnScreen = false) {
    if (screen.playing || busy || !history?.count || !prize.trim()) return;
    const previous = history.draws[0];
    if (
      !confirmedOnScreen && !window.confirm(
        [
          match.home_team + " — " + match.away_team,
          "Приз: " + prize.trim(),
          "Участников: " + history.count,
          history.draws.some((d) => !d.cancelled_at && d.prize.toLowerCase() === prize.trim().toLowerCase())
            ? "Такой приз уже разыгрывали. Будет выбран ещё один победитель."
            : "",
          screen.connected
            ? "Запустить розыгрыш на большом экране? Победитель получит уведомление на сайте."
            : "Выбрать победителя и сразу отправить ему уведомление на сайте?",
        ]
          .filter(Boolean)
          .join("\n\n"),
      )
    )
      return;
    setBusy(true);
    setError("");
    setWon(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prize,
          instructions,
          lastId: previous?.id ?? 0,
          count: history.count,
          onScreen: screen.connected,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        await refresh();
        setError(data.error || "Проверьте историю розыгрышей");
        return;
      }
      if (data.reel) {
        const show = { ...intro, reel: data.reel };
        setLastShow(show);
        screen.send(show);
      } else setLastShow(null);
      setWon(data.id);
      setHistory({ ...history, draws: [data, ...history.draws] });
      setPrize("");
      setInstructions("");
    } catch {
      setHistory(null);
      setError("Нет подтверждения. Нажмите «Обновить» и проверьте историю перед новым розыгрышем.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="match-draw rounded-2xl border border-amber-400/25 bg-amber-400/5"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer p-3 text-sm font-bold text-amber-300">Розыгрыш призов</summary>
      {open && (
        <div className="space-y-3 px-3 pb-3 text-sm text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>Участников · {history?.count ?? "…"}</b>
            <button
              type="button"
              disabled={busy}
              onClick={refresh}
              className="flex items-center gap-1 py-2 text-xs"
            >
              <RefreshCw size={14} />
              Обновить
            </button>
          </div>
          <p className="text-xs leading-relaxed text-zinc-300">
            Нужны отметка по QR и сохранённый прогноз на этот же матч. Подходит любой счёт, угадывать не обязательно. Тестовые аккаунты исключены.
          </p>
          <label className="block font-semibold">
            Приз
            <input
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 p-3 text-sm text-white"
              value={prize}
              maxLength={100}
              placeholder="Например, шарф клуба"
              disabled={busy}
              onChange={(e) => setPrize(e.target.value)}
            />
          </label>
          <label className="block font-semibold">
            Как забрать приз
            <textarea
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 p-3 text-sm text-white"
              rows={2}
              maxLength={300}
              disabled={busy}
              placeholder="Покажи карту организатору просмотра"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </label>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <MonitorPlay size={18} className="text-orange-400" />
              Большой экран
            </div>
            <p className="text-xs text-zinc-300">
              Перенесите окно на телевизор и разверните его. Запустить розыгрыш можно здесь или на самом экране.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || screen.playing}
                onClick={() => screen.launch(intro)}
                className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-black disabled:opacity-50"
              >
                {screen.connected ? "Показать заставку" : "Открыть экран"}
              </button>
              <button
                type="button"
                disabled={busy || screen.playing}
                onClick={screen.practice}
                className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold disabled:opacity-50"
              >
                Репетиция
              </button>
              {lastShow && history?.draws.some(d => d.id === won && !d.cancelled_at) && (
                <button
                  type="button"
                  disabled={busy || screen.playing}
                  onClick={() => screen.launch(lastShow)}
                  className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold disabled:opacity-50"
                >
                  Повторить показ
                </button>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              Репетиция с вымышленными именами. Повтор показа не меняет победителя.
            </p>
            {screen.blocked && <p role="alert">Разрешите всплывающие окна для этого сайта.</p>}
            {screen.connected && (
              <p role="status" className="text-xs text-emerald-300">
                {screen.playing ? "Идёт показ…" : "Экран подключён"}
              </p>
            )}
          </div>
          {error && (
            <p role="alert" className="text-red-300">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={busy || screen.playing || !history?.count || !prize.trim()}
            onClick={() => draw()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff601f] p-3 font-bold text-black disabled:opacity-50"
          >
            <Gift size={18} />
            {busy ? "Подождите…" : screen.connected ? "Начать розыгрыш на экране" : "Выбрать победителя"}
          </button>
          {history?.count === 0 && (
            <p className="text-xs text-amber-200">Пока никто не выполнил оба условия.</p>
          )}
          {!!history?.draws.length && <b className="block">История розыгрышей</b>}
          <div aria-live="polite" className="space-y-2">
            {history?.draws.map((d) => (
              <div key={d.id} className="draw-result rounded-xl bg-black/30 p-3 break-words">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <Trophy size={18} className="shrink-0" />
                  <span className="min-w-0">{d.prize}</span>
                </div>
                <p className="mt-1 font-bold">
                  {d.name ?? "Аккаунт удалён"} {d.card && "· " + d.card}
                </p>
                <p className="text-xs text-zinc-300">
                  {time.format(new Date(d.created_at))} · Участников: {d.entrants}
                </p>
                {!d.cancelled_at && d.name && (
                  <p className="mt-1 text-xs text-emerald-300">
                    {d.read_at
                      ? "Прочитано"
                      : d.id === won
                        ? lastShow && screen.playing
                          ? "Идёт показ"
                          : "Уведомление отправлено"
                        : "В уведомлениях победителя"}
                  </p>
                )}
                {d.cancelled_at ? (
                  <p className="mt-2 text-xs font-bold text-rose-300">
                    Отменено · {time.format(new Date(d.cancelled_at))} · Уведомление убрано
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={busy || screen.playing}
                    onClick={() => cancelDraw(d)}
                    className="mt-3 rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-xs font-bold text-rose-200 disabled:opacity-50"
                  >
                    Отменить результат
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </details>
  );
}
