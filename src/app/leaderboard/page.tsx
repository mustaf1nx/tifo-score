"use client";

import { useEffect, useState } from "react";
import { Crown, Medal, Trophy, Users } from "lucide-react";
import { useMe } from "@/lib/useMe";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";

interface LeaderboardEntry {
  rank: number;
  userId: number;
  fullName: string;
  cardCode: string | null;
  points: number;
  attendanceCount: number;
  clubs: Array<{ id: number; name: string; badgeText: string; accentColor: string }>;
  isVipIntent: boolean;
}

export default function LeaderboardPage() {
  const { data, loading, refresh } = useMe();
  const [scope, setScope] = useState<"club" | "all">("club");
  const [selectedClubId, setSelectedClubId] = useState<number | null>(null);
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [fetching, setFetching] = useState(false);

  useEffect(() => {
    if (!data) return;
    const joined = data.clubs.find((c) => c.joined);
    if (selectedClubId === null) {
      setSelectedClubId(joined?.id ?? data.clubs[0]?.id ?? null);
    }
  }, [data, selectedClubId]);

  useEffect(() => {
    if (!data) return;
    let active = true;
    setFetching(true);
    const query =
      scope === "club" && selectedClubId ? `?clubId=${selectedClubId}` : "";
    fetch(`/api/leaderboard${query}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json) {
          setRows(json.rows ?? []);
        }
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [data, scope, selectedClubId]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0a0b0e] flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#da291c]" />
      </div>
    );
  }

  if (!data) {
    return <AuthGate step="auth" onSuccess={refresh} />;
  }

  if (!data.user.cardIssuedAt) {
    return (
      <AuthGate
        step="issue_card"
        userFullName={data.user.fullName}
        onSuccess={refresh}
      />
    );
  }

  const myRow = rows.find((r) => r.userId === data.user.id);

  return (
    <AppShell balance={data.balance} cardCode={data.user.cardCode}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              Рейтинг болельщиков
            </h1>
            <p className="text-xs text-zinc-400">
              Баллы за просмотры матчей и точные прогнозы
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-400">
            <Trophy className="h-5 w-5" />
          </div>
        </div>

        {/* Scope Tabs (TZ: "Среди одного своего сообщества; среди всех остальных сообществ") */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#13161d] p-1 border border-white/8">
          <button
            type="button"
            onClick={() => setScope("club")}
            className={`rounded-xl py-2.5 text-xs font-bold transition ${
              scope === "club"
                ? "bg-[#da291c] text-white shadow"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Моё сообщество
          </button>
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`rounded-xl py-2.5 text-xs font-bold transition ${
              scope === "all"
                ? "bg-[#da291c] text-white shadow"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Все сообщества
          </button>
        </div>

        {/* Club selector when in club scope */}
        {scope === "club" && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {data.clubs.map((c) => {
              const active = selectedClubId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClubId(c.id)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                    active
                      ? "border-white/25 bg-white/12 text-white"
                      : "border-white/8 bg-[#13161d] text-zinc-400"
                  }`}
                >
                  {c.name}
                  {c.joined ? " · Вы здесь" : ""}
                </button>
              );
            })}
          </div>
        )}

        {/* My current rank banner */}
        {myRow && (
          <div className="flex items-center justify-between rounded-2xl border border-[#da291c]/40 bg-[#da291c]/12 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#da291c] text-sm font-black text-white">
                #{myRow.rank}
              </div>
              <div>
                <div className="text-xs font-bold text-white">
                  Ваша позиция · {myRow.fullName}
                </div>
                <div className="text-[11px] text-zinc-300">
                  Просмотров: {myRow.attendanceCount}
                </div>
              </div>
            </div>
            <div className="text-base font-black text-amber-300">
              {myRow.points} б.
            </div>
          </div>
        )}

        {/* Leaderboard List */}
        <div className="rounded-3xl border border-white/10 bg-[#13161d] overflow-hidden">
          {fetching ? (
            <div className="py-12 text-center text-xs text-zinc-400">
              Загружаем рейтинг...
            </div>
          ) : rows.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <Users className="mx-auto h-8 w-8 text-zinc-600" />
              <div className="text-sm font-bold text-zinc-300">
                В этом сообществе пока нет участников
              </div>
              <div className="text-xs text-zinc-500">
                Вступите в клуб на главной странице, чтобы стать первым!
              </div>
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {rows.map((row) => {
                const isMe = row.userId === data.user.id;
                const podiumColor =
                  row.rank === 1
                    ? "text-amber-400 bg-amber-400/15 border-amber-400/30"
                    : row.rank === 2
                    ? "text-zinc-200 bg-zinc-400/15 border-zinc-400/30"
                    : row.rank === 3
                    ? "text-orange-300 bg-orange-500/15 border-orange-500/30"
                    : "text-zinc-400 bg-white/5 border-white/5";

                return (
                  <div
                    key={row.userId}
                    className={`flex items-center justify-between gap-3 px-4 py-3 ${
                      isMe ? "bg-[#da291c]/10" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-xs font-black ${podiumColor}`}
                      >
                        {row.rank <= 3 ? (
                          <Medal className="h-4 w-4" />
                        ) : (
                          row.rank
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-white">
                            {row.fullName}
                          </span>
                          {isMe && (
                            <span className="rounded bg-[#da291c] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Вы
                            </span>
                          )}
                          {row.isVipIntent && (
                            <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                          {row.cardCode && <span>{row.cardCode}</span>}
                          <span>·</span>
                          <span>Просмотров: {row.attendanceCount}</span>
                          {scope === "all" &&
                            row.clubs.map((cl) => (
                              <span
                                key={cl.id}
                                className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white/90"
                                style={{ backgroundColor: `${cl.accentColor}44` }}
                              >
                                {cl.badgeText}
                              </span>
                            ))}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="text-base font-black tabular-nums text-white">
                        {row.points}
                      </div>
                      <div className="text-[10px] text-zinc-500">баллов</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
