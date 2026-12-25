"use client";

import { useEffect, useState } from "react";
import { Calendar, CheckCircle2, Clock, Lock, MapPin, Minus, Plus, Sparkles } from "lucide-react";

export interface MatchItem {
  id: number;
  clubId: number;
  clubName: string;
  clubBadge: string;
  clubColor: string;
  homeTeam: string;
  awayTeam: string;
  tournament: string;
  location: string;
  kickoffAt: string;
  status: string;
  homeScore: number | null;
  awayScore: number | null;
  predictionOpen: boolean;
  isClubMember: boolean;
  prediction: {
    homeScore: number;
    awayScore: number;
    updatedAt: string | null;
  } | null;
  checkedInAt: string | null;
  predictionPoints?: number;
}

interface MatchPredictionCardProps {
  match: MatchItem;
  pointsAttendance: number;
  pointsOutcome: number;
  pointsExact: number;
  onJoinClub: (clubId: number) => Promise<void>;
  onSaved: () => Promise<void>;
}

function formatKickoff(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Almaty",
  }).format(date);
}

function formatCountdown(iso: string, nowMs: number): string | null {
  const diff = new Date(iso).getTime() - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return null;
  const totalMin = Math.floor(diff / 60_000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}д ${hours}ч`;
  if (hours > 0) return `${hours}ч ${mins}м`;
  return `${Math.max(1, mins)} мин`;
}

export function MatchPredictionCard({
  match,
  pointsAttendance,
  pointsOutcome,
  pointsExact,
  onJoinClub,
  onSaved,
}: MatchPredictionCardProps) {
  const [home, setHome] = useState<number>(match.prediction?.homeScore ?? 2);
  const [away, setAway] = useState<number>(match.prediction?.awayScore ?? 1);
  const [saving, setSaving] = useState(false);
  const [joining, setJoining] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!match.predictionOpen) return;
    const t = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [match.predictionOpen]);

  const countdown = match.predictionOpen ? formatCountdown(match.kickoffAt, nowMs) : null;

  async function handleSave() {
    setFeedback(null);
    setSaving(true);
    try {
      const res = await fetch("/api/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: match.id,
          homeScore: home,
          awayScore: away,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Ошибка сохранения" });
        return;
      }
      setFeedback({
        type: "ok",
        text: `Прогноз ${home}:${away} сохранён!`,
      });
      await onSaved();
    } catch {
      setFeedback({ type: "err", text: "Ошибка сети" });
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickJoin() {
    setJoining(true);
    try {
      await onJoinClub(match.clubId);
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#13161d] shadow-xl">
      {/* Header strip */}
      <div className="flex items-center justify-between border-b border-white/8 bg-[#181c26] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: match.clubColor }}
          />
          <span className="font-bold text-zinc-200">{match.clubName}</span>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-400">{match.tournament}</span>
        </div>
        {match.checkedInAt ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            На просмотре
          </span>
        ) : countdown ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/12 px-2 py-0.5 text-[11px] font-bold text-amber-300">
            <Clock className="h-3 w-3" />
            До старта: {countdown}
          </span>
        ) : null}
      </div>

      <div className="p-4 space-y-4">
        {/* Teams & Meta */}
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
            <div className="text-sm font-extrabold leading-tight text-white">
              {match.homeTeam}
            </div>
            <div className="rounded-xl bg-[#0b0d12] px-3 py-1.5 text-xs font-black tracking-wider text-zinc-300 border border-white/10">
              {match.status === "finished" &&
              match.homeScore !== null &&
              match.awayScore !== null
                ? `${match.homeScore} : ${match.awayScore}`
                : "VS"}
            </div>
            <div className="text-sm font-extrabold leading-tight text-white">
              {match.awayTeam}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-zinc-500" />
              {formatKickoff(match.kickoffAt)} (Алматы)
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-zinc-500" />
              {match.location}
            </span>
          </div>
        </div>

        {/* Scoring pills */}
        <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="rounded-xl bg-[#0d1016] px-2 py-1.5 border border-white/5">
            <div className="font-extrabold text-emerald-400">+{pointsAttendance}</div>
            <div className="text-zinc-400">просмотр</div>
          </div>
          <div className="rounded-xl bg-[#0d1016] px-2 py-1.5 border border-white/5">
            <div className="font-extrabold text-amber-400">+{pointsExact}</div>
            <div className="text-zinc-400">точный счёт</div>
          </div>
          <div className="rounded-xl bg-[#0d1016] px-2 py-1.5 border border-white/5">
            <div className="font-extrabold text-sky-400">+{pointsOutcome}</div>
            <div className="text-zinc-400">исход</div>
          </div>
        </div>

        {/* Prediction Section */}
        {!match.isClubMember ? (
          <div className="rounded-2xl border border-white/10 bg-[#0d1016] p-3.5 text-center space-y-2.5">
            <p className="text-xs text-zinc-400">
              Прогноз могут ставить все участники клуба — даже если смотрите матч
              дома.
            </p>
            <button
              type="button"
              disabled={joining}
              onClick={handleQuickJoin}
              className="w-full rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition hover:bg-white/15 active:scale-[0.98]"
            >
              {joining ? "Вступаем..." : `Вступить в ${match.clubName} и сделать прогноз`}
            </button>
          </div>
        ) : match.predictionOpen ? (
          <div className="rounded-2xl border border-white/10 bg-[#0d1016] p-3.5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-zinc-200 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Ваш прогноз на матч
              </span>
              {match.prediction && (
                <span className="text-emerald-400 font-semibold">
                  Принят: {match.prediction.homeScore}:{match.prediction.awayScore}
                </span>
              )}
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              {/* Home stepper */}
              <div className="flex items-center justify-between rounded-xl bg-[#161a24] p-1.5 border border-white/8">
                <button
                  type="button"
                  onClick={() => setHome((v) => Math.max(0, v - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-white active:scale-90"
                  aria-label="Уменьшить голы хозяев"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-xl font-black tabular-nums">{home}</span>
                <button
                  type="button"
                  onClick={() => setHome((v) => Math.min(25, v + 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-white active:scale-90"
                  aria-label="Увеличить голы хозяев"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <span className="text-lg font-black text-zinc-500">:</span>

              {/* Away stepper */}
              <div className="flex items-center justify-between rounded-xl bg-[#161a24] p-1.5 border border-white/8">
                <button
                  type="button"
                  onClick={() => setAway((v) => Math.max(0, v - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-white active:scale-90"
                  aria-label="Уменьшить голы гостей"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-xl font-black tabular-nums">{away}</span>
                <button
                  type="button"
                  onClick={() => setAway((v) => Math.min(25, v + 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-white active:scale-90"
                  aria-label="Увеличить голы гостей"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {feedback && (
              <div
                className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                  feedback.type === "ok"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-red-500/15 text-red-300 border border-red-500/30"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="w-full rounded-xl bg-[#da291c] py-3 text-xs font-bold text-white shadow-md shadow-red-950/40 transition active:scale-[0.98] hover:bg-[#e83426] disabled:opacity-60"
            >
              {saving
                ? "Сохраняем..."
                : match.prediction
                ? "Обновить прогноз"
                : "Сохранить прогноз"}
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#0d1016] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-zinc-400">
                <Lock className="h-4 w-4 text-zinc-500" />
                <span>
                  {match.status === "finished"
                    ? "Матч завершён"
                    : "Приём прогнозов закрыт (матч начался)"}
                </span>
              </div>
              {match.prediction ? (
                <span className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white">
                  Ваш: {match.prediction.homeScore}:{match.prediction.awayScore}
                </span>
              ) : (
                <span className="text-zinc-500">Без прогноза</span>
              )}
            </div>
            {match.status === "finished" && match.prediction && (
              <div
                className={`rounded-xl px-3 py-1.5 font-bold ${
                  (match.predictionPoints ?? 0) >= pointsExact
                    ? "bg-amber-400/15 text-amber-300"
                    : (match.predictionPoints ?? 0) > 0
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-white/5 text-zinc-400"
                }`}
              >
                {(match.predictionPoints ?? 0) >= pointsExact
                  ? `🎯 Точный счёт! Начислено +${match.predictionPoints} б.`
                  : (match.predictionPoints ?? 0) > 0
                  ? `✓ Угадан исход! Начислено +${match.predictionPoints} б.`
                  : "Прогноз не совпал (0 б.)"}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
