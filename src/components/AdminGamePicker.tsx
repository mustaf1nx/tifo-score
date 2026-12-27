"use client";
import { useEffect, useState } from "react";
import { CalendarDays, ChevronDown, ChevronRight } from "lucide-react";
import { teams, type Game } from "@/lib/calendar";

const day = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Almaty",
});
const time = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Almaty",
});
type Calendar = { games: Game[]; team: number; leagueOnly: boolean; cachedAt: string | null };
export function AdminGamePicker({
  clubId,
  team,
  onPick,
  existing,
}: {
  clubId: number;
  team: number;
  onPick: (game: Game) => void;
  existing: { club_id: number; home_team: string; away_team: string; kickoff_at: string }[];
}) {
  const [open, toggle] = useState(false);
  const [calendar, set] = useState<Calendar | null>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!open || !team) return;
    const controller = new AbortController();
    set(undefined);
    fetch("/api/calendar?club=" + clubId, { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (data.team !== team || !Array.isArray(data.games)) throw Error();
        if (!controller.signal.aborted) set(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) set(null);
      });
    return () => controller.abort();
  }, [open, team, clubId, attempt]);
  if (!team)
    return (
      <p className="text-xs text-zinc-300">
        Для выбора игры укажите команду в разделе «Клубы · Аватары и фоны».
      </p>
    );
  return (
    <div className="overflow-hidden rounded-2xl border border-orange-400/30 bg-orange-500/5">
      <button
        type="button"
        className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 p-3 text-left"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <CalendarDays size={22} className="text-orange-400" />
        <span className="min-w-0">
          <strong className="block text-sm text-orange-300">Выбрать из календаря</strong>
          <small className="block text-xs text-zinc-300">{teams[team]} · Время Алматы</small>
        </span>
        <ChevronDown size={18} className={open ? "rotate-180" : ""} />
      </button>
      {open && (
        <div className="divide-y divide-white/10 border-t border-white/10 bg-black/20 text-sm">
          {calendar === undefined ? (
            <p role="status" className="p-3">
              Загружаем матчи…
            </p>
          ) : calendar === null ? (
            <div role="alert" className="p-3">
              Календарь недоступен. Заполните поля вручную или{" "}
              <button
                type="button"
                className="text-orange-300 underline"
                onClick={() => retry((n) => n + 1)}
              >
                повторите загрузку
              </button>
              .
            </div>
          ) : (
            <>
              {calendar.cachedAt && (
                <p className="p-3 text-xs text-amber-200">
                  Расписание от {day.format(new Date(calendar.cachedAt))}. Проверьте время перед
                  созданием.
                </p>
              )}
              {calendar.leagueOnly && (
                <p className="p-3 text-xs text-zinc-300">Только матчи чемпионата</p>
              )}
              {!calendar.games.length && (
                <p className="p-3">Новых игр пока нет. Можно ввести матч вручную.</p>
              )}
              {calendar.games.map((g) => {
                const date = new Date(g.timed ? g.date : g.date.slice(0, 10) + "T12:00:00Z");
                const added =
                  g.timed &&
                  existing.some(
                    (m) =>
                      m.club_id === clubId &&
                      Date.parse(m.kickoff_at) === date.getTime() &&
                      m.home_team === g.home &&
                      m.away_team === g.away,
                  );
                return (
                  <button
                    key={g.id}
                    disabled={added}
                    type="button"
                    onClick={() => {
                      onPick(g);
                      toggle(false);
                    }}
                    className="grid w-full grid-cols-[4rem_1fr_auto] items-center gap-2 px-2 py-3 text-left hover:bg-white/5 disabled:opacity-60"
                  >
                    <span className="text-center text-xs">
                      {day.format(date)}
                      <b className="block text-sm text-orange-400">
                        {g.timed ? time.format(date) : "—"}
                      </b>
                    </span>
                    <span className="min-w-0 border-l border-white/10 pl-3">
                      <strong className="block">{g.home}</strong>
                      <strong className="block">{g.away}</strong>
                      <span className="text-xs text-zinc-300">
                        {g.league}
                        {added ? " · Уже добавлен" : !g.timed ? " · Время уточняется" : ""}
                      </span>
                    </span>
                    {!added && <ChevronRight size={16} />}
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
