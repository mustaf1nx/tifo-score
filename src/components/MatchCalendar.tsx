"use client";
import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { Panel } from "./FanUI";
import type { ClubItem } from "@/lib/useMe";
import type { MatchItem } from "./MatchPredictionCard";
import { teams, type Game } from "@/lib/calendar";

const zone = "Asia/Almaty";
const day = new Intl.DateTimeFormat("ru-RU", { timeZone: zone, day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("ru-RU", { timeZone: zone, hour: "2-digit", minute: "2-digit" });
export function MatchCalendar({
  clubs,
  matches,
  featured,
}: {
  clubs: ClubItem[];
  matches: MatchItem[];
  featured?: number;
}) {
  const [open, setOpen] = useState(false);
  const [selected, select] = useState<number>();
  const joined = clubs.filter((c) => c.joined);
  const choices = joined.length ? joined : clubs;
  const club =
    choices.find((c) => c.id === selected) ?? choices.find((c) => c.id === featured) ?? choices[0];
  if (!club) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-3 text-sm font-bold"
      >
        <CalendarDays size={17} className="text-orange-400" />
        Календарь
      </button>
      {open && (
        <Panel className="trophy-panel" title="Календарь" close={() => setOpen(false)}>
          {choices.length > 1 && (
            <select
              className="w-full rounded-xl bg-zinc-800 p-3 font-bold"
              aria-label="Сообщество"
              value={club.id}
              onChange={(e) => select(Number(e.target.value))}
            >
              {choices.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <Schedule key={club.id + "-" + club.calendarTeam} club={club} matches={matches} />
        </Panel>
      )}
    </>
  );
}
export function Schedule({ club, matches, preview = false }: {
  club: ClubItem; matches: MatchItem[]; preview?: boolean;
}) {
  const [games, set] = useState<Game[] | null>();
  const [leagueOnly, setLeagueOnly] = useState(false);
  const [cached, setCached] = useState<string | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!club.calendarTeam) return;
    const controller = new AbortController();
    set(undefined);
    fetch("/api/calendar?club=" + club.id, { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const result = await r.json();
        if (result.team !== club.calendarTeam) throw Error();
        if (!controller.signal.aborted) {
          setLeagueOnly(result.leagueOnly);
          setCached(result.cachedAt);
          set(result.games);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) set(null);
      });
    return () => controller.abort();
  }, [club.id, club.calendarTeam, attempt]);
  const next = games?.[0]?.date;
  useEffect(() => {
    if (!preview || !club.calendarTeam) return;
    const delay = next ? Math.min(3600000, Math.max(1000, Date.parse(next) - Date.now())) : 300000;
    const timer = window.setTimeout(() => retry(n => n + 1), delay);
    return () => clearTimeout(timer);
  }, [preview, club.calendarTeam, next, attempt]);
  const local = matches
    .filter(
      (m) =>
        m.clubId === club.id &&
        Date.parse(m.kickoffAt) > Date.now() &&
        m.status !== "finished" &&
        m.status !== "live",
    )
    .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
    .slice(0, 5)
    .map((m) => ({
      id: String(m.id),
      date: m.kickoffAt,
      home: m.homeTeam,
      away: m.awayTeam,
      league: m.tournament,
      timed: true,
    }));
  const external = !!club.calendarTeam;
  const list = external && games?.length ? games : local;
  return (
    <div>
      <h3 className="text-xl font-extrabold">{teams[club.calendarTeam] || club.name}</h3>
      <p className="mt-1 text-xs text-zinc-300">{preview ? "Следующий матч" : "Ближайшие матчи"} · Время Алматы</p>
      {external && games === undefined ? (
        <p className="py-6">Загружаем календарь…</p>
      ) : (
        <>
          {external && !games?.length && (
            <p className="my-3 text-sm text-orange-300">
              {games === null ? "Нет связи с календарём." : "Новых игр пока нет."}{" "}
              {games === null && (
                <button className="underline" onClick={() => retry((n) => n + 1)}>
                  Повторить
                </button>
              )}
            </p>
          )}
          {(!external || !games?.length) && (
            <p className="pt-3 text-sm">
              {list.length ? "Матчи сообщества" : "Просмотры пока не назначены"}
            </p>
          )}
          <ol className="mt-3 divide-y divide-white/10">
            {(preview ? list.slice(0, 1) : list).map((g) => (
              <li key={g.id} className="flex items-center gap-3 py-3">
                <time dateTime={g.date} className="w-[4.5rem] shrink-0 text-center text-xs text-zinc-300">
                  {day.format(new Date(g.timed ? g.date : g.date.slice(0, 10) + "T12:00:00Z"))}
                  <strong className="mt-1 block text-base font-black tabular-nums text-orange-400">
                    {g.timed ? time.format(new Date(g.date)) : "—"}
                  </strong>
                </time>
                <div className="min-w-0 border-l border-white/15 pl-3 text-sm font-bold">
                  <div>
                    <div>{g.home}</div>
                    <div>{g.away}</div>
                  </div>
                  <div className="mt-1 text-xs font-normal text-zinc-400">
                    {g.league}
                    {!g.timed && " · Время уточняется"}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {external && !!games?.length && (
            <p className="mt-2 text-xs text-zinc-400">
              {leagueOnly ? "OpenFootball · Только чемпионат" : "Fixtur.es"}
              {cached ? " · Сохранено " + day.format(new Date(cached)) : ""} · Просмотры в баре объявляем
              отдельно
            </p>
          )}
        </>
      )}
    </div>
  );
}
