"use client";

import { LineupPanel } from "./LineupPanel";
import { venueLink } from "@/lib/venue";
import { Panel } from "@/components/FanUI";
import { matchTheme } from "@/lib/clubTheme";
import { useEffect, useState } from "react";
import { Users, ArrowRight, Lock, MapPin, Minus, Plus, Sparkles } from "lucide-react";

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
  mapUrl?: string | null;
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
  rsvpCount?: number;
  userRsvp?: boolean;
  motmPoll?: {
    id: number;
    candidates: string[];
    isOpen: boolean;
    votingStarted: boolean;
    pointsReward: number;
    myVote: number | null;
    counts: number[] | null;
    totalVotes: number;
  } | null;
}

interface MatchPredictionCardProps {
  visuals: Record<string,string>;
  featured: boolean;
  match: MatchItem;
  pointsAttendance: number;
  pointsOutcome: number;
  pointsExact: number;
  onJoinClub: (clubId: number) => Promise<void>;
  onSaved: () => Promise<void>;
}

function formatKickoff(iso: string, part?: "time" | "date"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("ru-RU", {
    day: part === "time" ? undefined : "numeric",
    month: part === "time" ? undefined : "short",
    hour: part === "date" ? undefined : "2-digit",
    minute: part === "date" ? undefined : "2-digit",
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
  if (days > 0) return `${days} дн.${hours ? ` ${hours} ч` : ""}`;
  if (hours > 0) return `${hours} ч${mins ? ` ${mins} мин` : ""}`;
  return `${Math.max(1, mins)} мин`;
}

export function MatchPredictionCard({
  visuals,
  featured,
  match,
  pointsAttendance,
  pointsOutcome,
  pointsExact,
  onJoinClub,
  onSaved,
}: MatchPredictionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState<{home: number; away: number} | null>(null);
  const home = draft?.home ?? match.prediction?.homeScore ?? 2;
  const away = draft?.away ?? match.prediction?.awayScore ?? 1;
  const changed = home !== match.prediction?.homeScore || away !== match.prediction?.awayScore;

  function editScore(home: number, away: number) {
    setFeedback(null);
    setDraft({home, away});
  }
  const [saving, setSaving] = useState(false);
  const [joining, setJoining] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [rsvpError, setRsvpError] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [rsvpBusy, setRsvpBusy] = useState(false);
  const [motmBusy, setMotmBusy] = useState(false);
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
      try {
        await onSaved();
        setDraft(null);
      } catch {
        // The write succeeded even if refreshing the dashboard failed.
        setFeedback({ type: "ok", text: "Прогноз сохранён. Обновите страницу, чтобы увидеть его." });
      }
    } catch {
      setFeedback({ type: "err", text: "Нет подтверждения. Проверьте соединение и повторите сохранение." });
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

  useEffect(() => {
    if (!match.userRsvp || match.checkedInAt || match.status !== "scheduled") setConfirmCancel(false);
  }, [match.userRsvp, match.checkedInAt, match.status]);

  async function saveRsvp(going: boolean) {
    if (rsvpBusy) return;
    setConfirmCancel(false);
    setRsvpBusy(true);
    setRsvpError(false);
    try {
      const res = await fetch(`/api/matches/${match.id}/rsvp?going=${going}`, { method: "POST" });
      if (res.ok) await onSaved();
      else setRsvpError(true);
    } catch {
      setRsvpError(true);
    } finally {
      setRsvpBusy(false);
    }
  }

  async function handleVoteMotm(playerIndex: number) {
    setMotmBusy(true);
    try {
      const res = await fetch(`/api/matches/${match.id}/motm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerIndex }),
      });
      if (res.ok) await onSaved();
    } finally {
      setMotmBusy(false);
    }
  }

  const finished = match.status === "finished";
  const live = match.status === "live";
  const score = match.homeScore != null && match.awayScore != null
    ? match.homeScore + " : " + match.awayScore : null;
  const kickoff = formatKickoff(match.kickoffAt);
  const going = match.rsvpCount ?? 0;
  const singular = going % 10 === 1 && going % 100 !== 11;
  const [venue, ...address] = (match.location || "Место уточняется").split(/,\s*/);
  const heading = finished ? "Матч завершён" : live ? "В игре" : countdown ? "Через " + countdown : "Приём прогнозов закрыт";
  if (!featured && !expanded) return (
    <button type="button" onClick={() => setExpanded(true)} className="flex w-full items-center gap-3 border-t border-white/10 px-2 py-3 text-left text-sm">
      <span className="flex-1 break-words"><small className="block text-zinc-400">{kickoff} · {match.clubName}</small>
        <strong>{match.homeTeam} — {match.awayTeam}</strong></span>
      <b>{score ?? (live ? "В игре" : finished ? "Итог" : "Открыть")} ›</b>
    </button>
  );
  return (
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#17171a] shadow-xl [overflow-wrap:anywhere]">
      <div className="match-hero" style={matchTheme(visuals,match.id,match.clubId)}>
        <div className="match-community flex items-center gap-3">
          {visuals["club-"+match.clubId] && <img className="club-mark" alt="" src={visuals["club-"+match.clubId]}/>}
          <div>
            <strong className="text-base font-extrabold tracking-tight">{match.clubName}</strong>
            <p className="text-[13px] text-zinc-200 text-balance">{match.tournament.replace(/\s+([#№]\s*\d+)$/u, "\u00a0$1")}</p>
          </div>
        </div>
        <div className="mt-3 text-[13px] font-bold text-orange-300">{heading}</div>
        {live || finished ? (
          <>
            <div className="my-6 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center text-sm font-bold">
              <span>{match.homeTeam}</span>
              <strong className="text-3xl font-black tabular-nums">{score ?? "—"}</strong>
              <span>{match.awayTeam}</span>
            </div>
            <div className="text-center text-xs">{kickoff} · Алматы</div>
          </>
        ) : (
          <div className="mt-4">
            <p className="text-sm">{formatKickoff(match.kickoffAt, "date")} · Алматы</p>
            <strong className="block text-5xl font-black tracking-tight">{formatKickoff(match.kickoffAt, "time")}</strong>
            <h3 className="mt-4 text-lg font-bold">{match.homeTeam}<br/>{match.awayTeam}</h3>
          </div>
        )}
      </div>
      <div className="space-y-3 p-4">
        <LineupPanel key={match.id} match={match} now={nowMs} />
        {!finished && <>
          <div className="flex items-center gap-2 text-sm">
            <MapPin size={20} className="shrink-0 text-orange-500"/>
            <div className="min-w-0 flex-1 break-words"><b className="text-base">{venue}</b>
              {address.length > 0 && <p className="mt-0.5 text-[13px] text-zinc-300">{address.join(", ")}</p>}
            </div>
            {match.location && <a className="shrink-0 py-2 font-bold text-orange-400" target="_blank" rel="noopener noreferrer" href={venueLink(match.location, match.mapUrl)}>2ГИС ↗</a>}
          </div>
          <div className="match-attendance">
            <span className="match-crowd" aria-live="polite">
              <Users size={18} className="text-orange-400" aria-hidden />
              {going ? <><b className="text-lg">{going}</b> {singular ? "идёт" : "идут"}</> : "Идут · 0"}
            </span>
          {match.checkedInAt ? <p className="text-center text-sm text-emerald-300">✓ Посещение отмечено</p>
            : live ? <a href="/profile#qr" className="match-action">Мой QR</a>
            : <button type="button" aria-pressed={!!match.userRsvp} disabled={rsvpBusy} onClick={() => match.userRsvp ? setConfirmCancel(true) : saveRsvp(true)} className="match-action">
              {rsvpBusy ? "Сохраняем…" : match.userRsvp ? "✓ Я приду" : "Я приду"}
              <span className="ml-3 inline-flex items-center gap-1 align-middle text-sm" aria-label={"За посещение +" + pointsAttendance}><span className="coin" aria-hidden/>+{pointsAttendance}</span>
            </button>}
          </div>
          {!match.checkedInAt && pointsAttendance > 0 && (
            <p className="text-center text-xs leading-5 text-zinc-300">
              Покажи QR на входе — получишь монеты после сканирования
            </p>
          )}
          {confirmCancel && match.userRsvp && !live && !match.checkedInAt && (
            <Panel title="Вы точно не придёте?" close={() => setConfirmCancel(false)} className="rsvp-confirm">
              <div>
                <p className="text-base font-bold text-balance">{match.homeTeam} — {match.awayTeam}</p>
                <p className="mt-1 text-sm text-zinc-600">{kickoff} · Алматы</p>
              </div>
              <div className="grid gap-2">
                <button type="button" className="match-action" onClick={() => setConfirmCancel(false)}>
                  Я всё-таки приду
                </button>
                <button type="button" className="rounded-2xl bg-black/5 py-3 font-bold text-red-800"
                  onClick={() => saveRsvp(false)}>
                  Отменить запись
                </button>
              </div>
            </Panel>
          )}
          {rsvpError && <p role="alert">Не удалось обновить запись. Попробуйте ещё раз.</p>}
        </>}

        {/* MOTM Voting */}
        {match.motmPoll && !match.motmPoll.votingStarted && (
          <div className="flex items-center gap-2 rounded-2xl border border-amber-400/20 bg-[#0d1016] px-3.5 py-2.5 text-xs text-zinc-300">
            <Lock className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              Голосование за игрока матча откроется после финального свистка
            </span>
          </div>
        )}
        {match.motmPoll?.votingStarted && (
          <div className="rounded-2xl border border-amber-400/20 bg-[#0d1016] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-amber-300">
                Игрок матча
              </span>
              <span className="text-[11px] text-zinc-400">
                {match.motmPoll.myVote !== null
                  ? `Голосов: ${match.motmPoll.totalVotes}`
                  : match.motmPoll.pointsReward > 0
                  ? `+${match.motmPoll.pointsReward} б. за голос`
                  : "Голосование"}
              </span>
            </div>

            <div className="space-y-1.5">
              {match.motmPoll.candidates.map((player, idx) => {
                const isMyVote = match.motmPoll!.myVote === idx;
                const count = match.motmPoll!.counts ? match.motmPoll!.counts[idx] ?? 0 : 0;
                const pct =
                  match.motmPoll!.counts && match.motmPoll!.totalVotes > 0
                    ? Math.round((count / match.motmPoll!.totalVotes) * 100)
                    : null;
                const canVote = match.motmPoll!.isOpen && match.motmPoll!.myVote === null;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!canVote || motmBusy}
                    onClick={() => handleVoteMotm(idx)}
                    className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition ${
                      isMyVote
                        ? "border-amber-400 bg-amber-400/15 text-amber-200 font-bold"
                        : "border-white/8 bg-[#13161d] text-zinc-200 hover:border-white/20"
                    }`}
                  >
                    {pct !== null && (
                      <div
                        className="pointer-events-none absolute inset-y-0 left-0 bg-amber-400/12"
                        style={{ width: `${pct}%` }}
                      />
                    )}
                    <div className="relative flex items-center justify-between gap-2">
                      <span>{player}</span>
                      {pct !== null && (
                        <span className="font-mono text-[11px] font-bold">
                          {pct}% ({count})
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Prediction Section */}
        {!match.isClubMember && match.predictionOpen ? (
          <div className="border-t border-white/10 pt-4">
            <strong>Прогноз на матч</strong>
            <p className="mt-1 mb-3 text-[13px] text-zinc-300">Вступите в {match.clubName}, чтобы сделать прогноз. Участвовать можно и из дома.</p>
            <button
              type="button"
              disabled={joining}
              onClick={handleQuickJoin}
              className="join-action flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f4f0e8] p-3 text-sm font-extrabold text-black disabled:opacity-70"
            >
              {joining ? "Вступаем…" : "Вступить в клуб"} <ArrowRight size={17} aria-hidden />
            </button>
          </div>
        ) : match.predictionOpen ? (
          <details>
          <summary className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-white/10 py-3 text-sm font-bold">
            {match.prediction ? "✓ Ваш прогноз " + match.prediction.homeScore + " : " + match.prediction.awayScore : "Сделать прогноз"}
            <span className="coin" aria-hidden/>+{pointsExact}
          </summary>
          <p className="my-2 text-center text-xs text-zinc-300">Точный счёт +{pointsExact} · Исход +{pointsOutcome}</p>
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
                  disabled={saving}
                  onClick={() => editScore(Math.max(0, home - 1), away)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-white active:scale-90"
                  aria-label="Уменьшить голы хозяев"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-xl font-black tabular-nums">{home}</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => editScore(Math.min(25, home + 1), away)}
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
                  disabled={saving}
                  onClick={() => editScore(home, Math.max(0, away - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-white active:scale-90"
                  aria-label="Уменьшить голы гостей"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-xl font-black tabular-nums">{away}</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => editScore(home, Math.min(25, away + 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-white active:scale-90"
                  aria-label="Увеличить голы гостей"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {changed && !feedback && !saving && (
              <p className="text-center text-xs text-amber-300" role="status">
                {draft ? "Изменения не сохранены" : "Выберите счёт и нажмите «Сохранить прогноз»"}
              </p>
            )}
            {feedback && (
              <div
                role="status" className={`rounded-xl px-3 py-2 text-xs font-semibold ${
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
              disabled={saving || !changed}
              onClick={handleSave}
              className="w-full rounded-xl bg-[#ff601f] py-3 text-sm font-bold text-black transition active:scale-[0.98] hover:bg-orange-400 disabled:opacity-60"
            >
              {saving
                ? "Сохраняем..."
                : !changed ? "✓ Прогноз сохранён"
                : match.prediction
                ? "Обновить прогноз"
                : "Сохранить прогноз"}
            </button>
          </div>
          </details>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#0d1016] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-zinc-400">
                <Lock className="h-4 w-4 text-zinc-500" />
                <span>
                  {match.status === "finished"
                    ? "Матч завершён"
                    : "Прогнозы закрыты"}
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
                  ? `Точный счёт · +${match.predictionPoints} мон.`
                  : (match.predictionPoints ?? 0) > 0
                  ? `✓ Угадан исход · +${match.predictionPoints} мон.`
                  : "Прогноз не совпал (0 б.)"}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
