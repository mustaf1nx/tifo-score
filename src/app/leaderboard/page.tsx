"use client";

import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { Coins } from "@/components/FanUI";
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
  const [fetching, setFetching] = useState(true);
  const [failed, setFailed] = useState(false);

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
    setFailed(false);
    const query = scope === "club" && selectedClubId ? `?clubId=${selectedClubId}` : "";
    fetch(`/api/leaderboard${query}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json) throw new Error("Leaderboard request failed");
        if (active) {
          setRows(json.rows ?? []);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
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
    return <AuthGate step="issue_card" userFullName={data.user.fullName} onSuccess={refresh} />;
  }

  const myRow = rows.find((r) => r.userId === data.user.id);

  return (
    <AppShell balance={data.balance} cardCode={data.user.cardCode}>
      <h1 className="ts-title">Рейтинг</h1>
      <div className="ts-tabs">
        <button aria-pressed={scope === "club"} onClick={() => setScope("club")}>
          Мой клуб
        </button>
        <button aria-pressed={scope === "all"} onClick={() => setScope("all")}>
          Все клубы
        </button>
      </div>
      {scope === "club" && data.clubs.length > 0 && (
        <select
          aria-label="Клуб"
          className="ts-select"
          value={selectedClubId ?? ""}
          onChange={(e) => setSelectedClubId(Number(e.target.value))}
        >
          {data.clubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      {failed ? (
        <p role="alert">Не удалось загрузить рейтинг. Обновите страницу.</p>
      ) : fetching ? (
        <p className="ts-muted">Загружаем рейтинг…</p>
      ) : (
        <>
          {myRow && (
            <div className="ts-place">
              <div>
                <small>Ваше место</small>
                <strong>№ {myRow.rank}</strong>
              </div>
              <div className="text-right">
                <Coins amount={myRow.points} />
                <small>Просмотров · {myRow.attendanceCount}</small>
              </div>
            </div>
          )}
          {!rows.length && <p className="ts-muted">В этом клубе пока нет участников</p>}
          <ol className="ts-list">
            {rows.map((r) => (
              <li key={r.userId} className="ts-row" data-me={r.userId === data.user.id}>
                <span className="ts-position">{r.rank === 1 ? <Trophy size={20} /> : r.rank}</span>
                <span className="grow">
                  <b>{r.fullName}</b>
                  {r.userId === data.user.id && <em>Вы</em>}
                  <small>
                    {scope === "all" && r.clubs.length
                      ? r.clubs.map((c) => c.name).join(", ")
                      : "Просмотров · " + r.attendanceCount}
                  </small>
                </span>
                <Coins amount={r.points} />
              </li>
            ))}
          </ol>
        </>
      )}
    </AppShell>
  );
}
