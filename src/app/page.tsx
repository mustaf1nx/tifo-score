"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  ChevronRight,
  Crown,
  Flame,
  Users,
} from "lucide-react";
import { useMe } from "@/lib/useMe";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { MatchPredictionCard } from "@/components/MatchPredictionCard";

function HomeContent() {
  const searchParams = useSearchParams();
  const linkError =
    searchParams.get("error") === "invalid_link"
      ? "Ссылка устарела или участник был удалён. Зарегистрируйтесь заново."
      : null;

  const { data, loading, refresh } = useMe();
  const [togglingClubId, setTogglingClubId] = useState<number | null>(null);
  const [matchTab, setMatchTab] = useState<"upcoming" | "finished" | null>(null);

  const signedIn = !!data;
  useEffect(() => {
    if (!signedIn) return;
    const update = () => {
      if (!document.hidden) void refresh().catch(() => {});
    };
    const timer = window.setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [signedIn, refresh]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0a0b0e] flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#da291c]" />
      </div>
    );
  }

  // Strict registration gate from TZ: cannot enter platform before registering
  if (!data) {
    return (
      <AuthGate
        step="auth"
        initialError={linkError}
        onSuccess={refresh}
      />
    );
  }

  // One-tap card creation right after registration
  if (!data.user.cardIssuedAt) {
    return (
      <AuthGate
        step="issue_card"
        userFullName={data.user.fullName}
        onSuccess={refresh}
      />
    );
  }

  async function handleToggleClub(clubId: number) {
    const club = data?.clubs.find((c) => c.id === clubId);
    if (
      club?.joined &&
      !window.confirm(
        `Выйти из сообщества «${club.name}»? Вы пропадёте из его рейтинга и не сможете делать прогнозы на его матчи.`
      )
    ) {
      return;
    }
    setTogglingClubId(clubId);
    try {
      await fetch(`/api/clubs/${clubId}/toggle`, { method: "POST" });
      await refresh();
    } finally {
      setTogglingClubId(null);
    }
  }

  return (
    <AppShell balance={data.balance} cardCode={data.user.cardCode}>
      <div className="space-y-5">
        {/* Matches & Predictions */}
        {data.matches.length > 0 && (() => {
          const upcoming = data.matches.filter((m) => m.status !== "finished").sort((a,b) => Number(b.status === "live") - Number(a.status === "live"));
          const finished = data.matches.filter((m) => m.status === "finished").reverse();
          const today = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Almaty" });
          const latest = finished[0];
          const showResult = latest && today(new Date(latest.kickoffAt)) === today(new Date())
            && !upcoming.some(m => m.status === "live" || today(new Date(m.kickoffAt)) === today(new Date()));
          const tab = !finished.length ? "upcoming" : !upcoming.length ? "finished"
            : matchTab ?? (showResult ? "finished" : "upcoming");
          const shown = tab === "upcoming" ? upcoming : finished;
          return (
            <section className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="ts-title">
                  Матчи
                </h2>
                {finished.length > 0 && upcoming.length > 0 ? (
                  <div className="inline-flex rounded-xl bg-[#19191c] p-0.5 border border-white/10 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setMatchTab("upcoming")}
                      className={`rounded-full px-3 py-2 ${
                        tab === "upcoming"
                          ? "bg-[#f4f0e8] text-black"
                          : "text-zinc-400"
                      }`}
                    >
                      Ближайшие
                    </button>
                    <button
                      type="button"
                      onClick={() => setMatchTab("finished")}
                      className={`rounded-full px-3 py-2 ${
                        tab === "finished"
                          ? "bg-[#f4f0e8] text-black"
                          : "text-zinc-400"
                      }`}
                    >
                      Результаты
                    </button>
                  </div>
                ) : (
                  null
                )}
              </div>

              <div className="space-y-3">
                {shown.map((m, index) => (
                  <div key={m.id}>
                  <MatchPredictionCard
                    visuals={data.visuals}
                    featured={index === 0}
                    match={m}
                    pointsAttendance={data.settings.points_attendance}
                    pointsOutcome={data.settings.points_outcome}
                    pointsExact={data.settings.points_exact_score}
                    onJoinClub={handleToggleClub}
                    onSaved={refresh}
                  />
                  {index === 0 && data.settings.streak_enabled && (
                    <section className="mt-4 rounded-3xl bg-[#19191c] p-4 text-sm">
                      <div className="flex items-center gap-2 font-bold">
                        <Flame size={18} color="#ff611f" /> Серия посещений
                        <span className="ml-auto">{data.streak}</span>
                      </div>
                      <div className="my-2 flex gap-1" aria-hidden>
                        {[1,2,3,4,5].map(n => <i key={n} className={n <= data.streak ? "h-1.5 flex-1 rounded bg-orange-500" : "h-1.5 flex-1 rounded bg-white/15"} />)}
                      </div>
                      <p className="text-xs text-zinc-300">3 подряд ×{data.settings.streak_3_multiplier} · 5 подряд ×{data.settings.streak_5_multiplier}</p>
                    </section>
                  )}
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {/* Communities Section (Primary requirement from TZ Page 2) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold tracking-tight text-white">
              Клубы
            </h2>
            <span className="text-xs text-zinc-400">
              Выберите свой клуб
            </span>
          </div>

          <div className="space-y-2.5">
            {data.clubs.map((club) => {
              const busy = togglingClubId === club.id;
              return (
                <div
                  key={club.id}
                  className="rounded-2xl border border-white/10 bg-[#13161d] p-4 transition hover:border-white/15"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-xs font-black tracking-tight text-white shadow-inner"
                        style={{
                          background: `linear-gradient(135deg, ${club.accentColor}, #141720)`,
                        }}
                      >
                        {data.visuals["club-"+club.id] ? <img className="club-mark" alt="" src={data.visuals["club-"+club.id]}/> : club.badgeText}
                      </div>
                      <div className="min-w-0">
                        <div className="[overflow-wrap:anywhere] text-sm font-extrabold text-white">
                          {club.name}
                        </div>
                        <div className="line-clamp-1 text-xs text-zinc-400 mt-0.5">
                          {club.subtitle}
                        </div>
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-zinc-500">
                          <Users className="h-3 w-3" />
                          <span>Участников: {club.memberCount}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleClub(club.id)}
                      className={`shrink-0 rounded-xl px-2 py-2.5 text-xs font-bold transition active:scale-95 disabled:opacity-60 ${
                        club.joined
                          ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : "bg-[#ff601f] text-black shadow-md shadow-red-950/40 hover:bg-[#e83426]"
                      }`}
                    >
                      {busy ? (
                        "..."
                      ) : club.joined ? (
                        <span className="inline-flex items-center gap-1">
                          <Check className="h-3.5 w-3.5" />В клубе
                        </span>
                      ) : (
                        "Вступить"
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* VIP CTA Card */}
        <Link
          href="/vip"
          className="block overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-br from-amber-500/15 via-[#181510] to-[#13161d] p-4 transition active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300">
                <Crown className="h-3.5 w-3.5" />
                Tifo VIP · {data.settings.vip_price_kzt.toLocaleString("ru-RU")} ₸/мес
              </div>
              <div className="text-sm font-extrabold text-white">
                {data.vipIntent.interested
                  ? "Вы в списке раннего доступа VIP ✓"
                  : "Хочу в VIP — бонусы партнёров и подарки"}
              </div>
              <div className="text-xs text-zinc-400">
                Узнайте о привилегиях подписки и подарках клуба
              </div>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-black font-bold">
              <ChevronRight className="h-5 w-5" />
            </div>
          </div>
        </Link>
      </div>
    </AppShell>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#0a0b0e] flex items-center justify-center">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#da291c]" />
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
