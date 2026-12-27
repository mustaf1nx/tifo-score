"use client";
import { useState } from "react";
import { Shirt, ChevronRight } from "lucide-react";
import { Panel } from "./FanUI";
import { lookup, type Lineups, type Player } from "@/lib/football";
import type { MatchItem } from "./MatchPredictionCard";

function Rating({ player }: { player: Player }) {
  const r = player.rating;
  return r ? (
    <b
      className="rounded px-1 text-[11px] tabular-nums text-black"
      style={{ background: Number(r) >= 7.5 ? "#66efac" : Number(r) >= 6.5 ? "#ffe480" : "#ff956b" }}
    >
      {r}
    </b>
  ) : null;
}
function row(p: Player) {
  return Number(p.grid?.split(":")[0]);
}
function List({ players }: { players: Player[] }) {
  return players.map((p) => (
    <div key={p.id} className="flex items-center gap-2 py-1 text-sm">
      <span className="w-6 text-zinc-400">{p.number}</span>
      <span className="flex-1">{p.name}</span>
      <Rating player={p} />
    </div>
  ));
}
export function LineupPanel({ match, now }: { match: MatchItem; now: number }) {
  const [open, setOpen] = useState(false);
  const [side, choose] = useState(0);
  const [data, setData] = useState<Lineups | null | undefined>();
  if (
    Date.parse(match.kickoffAt) > now + 75 * 60000 ||
    !lookup({
      home: match.homeTeam,
      away: match.awayTeam,
      kickoff: match.kickoffAt,
      competition: match.tournament,
    })
  )
    return null;
  async function show() {
    setOpen(true);
    setData(undefined);
    try {
      const res = await fetch("/api/matches/" + match.id + "/lineups", { cache: "no-store" });
      setData(res.ok ? await res.json() : null);
    } catch {
      setData(null);
    }
  }
  const team = data?.teams[side];
  const rows = [...new Set(team?.starters.map(row))].sort((a, b) => b - a);
  return (
    <>
      <button
        type="button"
        onClick={show}
        className="flex w-full items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold"
      >
        <Shirt className="text-orange-400" size={19} />
        Составы и оценки
        <ChevronRight className="ml-auto" size={18} />
      </button>
      {open && (
        <Panel title="Составы" className="trophy-panel" close={() => setOpen(false)}>
          {team ? (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-white/10 p-1">
                {[match.homeTeam, match.awayTeam].map((name, i) => (
                  <button
                    type="button"
                    key={i}
                    aria-pressed={i === side}
                    onClick={() => choose(i)}
                    className={
                      "rounded-xl p-2 text-xs font-bold " +
                      (side === i ? "bg-[#f6f2eb] text-black" : "text-white")
                    }
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="flex justify-between py-3 text-sm">
                Стартовый состав<b>{team.formation}</b>
              </div>
              {rows.every(Boolean) ? (
                <div
                  className="relative overflow-hidden rounded-2xl border border-white/20 py-1"
                  style={{ background: "repeating-linear-gradient(#10392e 0 10%,#133f33 10% 20%)" }}
                >
                  <svg
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full"
                    viewBox="0 0 300 400"
                    preserveAspectRatio="none"
                    stroke="#ffffff40"
                    fill="none"
                  >
                    <path d="M0 200H300 M70 0V55H230V0 M110 0V19H190V0 M70 400V345H230V400 M110 400V381H190V400" />
                    <circle cx="150" cy="200" r="42" />
                  </svg>
                  {rows.map((n) => (
                    <div key={n} className="relative flex justify-around py-2">
                      {team.starters
                        .filter((p) => row(p) === n)
                        .sort((a, b) => Number(a.grid?.split(":")[1]) - Number(b.grid?.split(":")[1]))
                        .map((p) => (
                          <div
                            key={p.id}
                            title={p.name}
                            className="flex min-w-0 flex-1 flex-col items-center gap-0.5"
                          >
                            <span
                              className="grid h-8 w-9 place-items-center pt-1 text-xs font-black text-white"
                              style={{
                                clipPath:
                                  "polygon(0 18%,30% 0,50% 10%,70% 0,100% 18%,90% 45%,79% 40%,79% 100%,21% 100%,21% 40%,10% 45%)",
                                background: n === 1 ? "#a76a06" : side ? "#285cc5" : "#d83037",
                              }}
                            >
                              {p.number}
                            </span>
                            <span className="max-w-full truncate rounded bg-black/50 px-1 text-[11px] font-semibold">
                              {p.name.replace(/^([A-Z]\. )+/, "")}
                            </span>
                            <Rating player={p} />
                          </div>
                        ))}
                    </div>
                  ))}
                </div>
              ) : (
                <List players={team.starters} />
              )}
              <p className="py-3 text-center text-xs text-zinc-300">
                API-Football ·{" "}
                {team.starters.some((p) => p.rating)
                  ? data?.final
                    ? "Итоговые оценки"
                    : "Предварительные оценки"
                  : "Оценок пока нет"}
              </p>
              {!!team.bench.length && (
                <details>
                  <summary className="cursor-pointer py-2 font-bold">Запасные</summary>
                  <List players={team.bench} />
                </details>
              )}
            </>
          ) : (
            <p className="py-5 text-sm">
              {data === undefined ? "Загружаем составы…" : "Составы этого матча пока недоступны."}
            </p>
          )}
        </Panel>
      )}
    </>
  );
}
