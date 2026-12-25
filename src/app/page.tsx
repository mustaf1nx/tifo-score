"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  ChevronRight,
  Crown,
  QrCode,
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
  const [matchTab, setMatchTab] = useState<"upcoming" | "finished">("upcoming");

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
        {/* Quick Card Banner */}
        <Link
          href="/profile"
          className="flex items-center justify-between rounded-2xl border border-white/10 bg-gradient-to-r from-[#da291c]/20 via-[#161922] to-[#161922] p-3.5 transition active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#da291c] text-white shadow-md shadow-red-950/50">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">
                Моя карта {data.user.cardCode}
              </div>
              <div className="text-[11px] text-zinc-400">
                Показать QR на входе · {data.balance} баллов
              </div>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-zinc-400" />
        </Link>

        {/* Communities Section (Primary requirement from TZ Page 2) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold tracking-tight text-white">
              Сообщества клубов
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
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xs font-black tracking-tight text-white shadow-inner"
                        style={{
                          background: `linear-gradient(135deg, ${club.accentColor}, #141720)`,
                        }}
                      >
                        {club.badgeText}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-extrabold text-white">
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
                      className={`shrink-0 rounded-xl px-4 py-2.5 text-xs font-bold transition active:scale-95 disabled:opacity-60 ${
                        club.joined
                          ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : "bg-[#da291c] text-white shadow-md shadow-red-950/40 hover:bg-[#e83426]"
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

        {/* Matches & Predictions */}
        {data.matches.length > 0 && (() => {
          const upcoming = data.matches.filter((m) => m.status !== "finished");
          const finished = data.matches.filter((m) => m.status === "finished");
          const shown =
            matchTab === "upcoming"
              ? upcoming.length > 0
                ? upcoming
                : finished
              : finished;
          return (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold tracking-tight text-white">
                  Матчи и прогнозы
                </h2>
                {finished.length > 0 && upcoming.length > 0 ? (
                  <div className="inline-flex rounded-xl bg-[#13161d] p-0.5 border border-white/10 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setMatchTab("upcoming")}
                      className={`rounded-lg px-2.5 py-1 ${
                        matchTab === "upcoming"
                          ? "bg-[#da291c] text-white"
                          : "text-zinc-400"
                      }`}
                    >
                      Ближайшие ({upcoming.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMatchTab("finished")}
                      className={`rounded-lg px-2.5 py-1 ${
                        matchTab === "finished"
                          ? "bg-[#da291c] text-white"
                          : "text-zinc-400"
                      }`}
                    >
                      Прошедшие ({finished.length})
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-zinc-400">До стартового свистка</span>
                )}
              </div>

              <div className="space-y-3">
                {shown.map((m) => (
                  <MatchPredictionCard
                    key={m.id}
                    match={m}
                    pointsAttendance={data.settings.points_attendance}
                    pointsOutcome={data.settings.points_outcome}
                    pointsExact={data.settings.points_exact_score}
                    onJoinClub={handleToggleClub}
                    onSaved={refresh}
                  />
                ))}
              </div>
            </section>
          );
        })()}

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
