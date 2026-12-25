"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Crown,
  Flame,
  History,
  Link2,
  LogOut,
  Share2,
  ShieldAlert,
} from "lucide-react";
import { useMe } from "@/lib/useMe";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { QrCodeCanvas } from "@/components/QrCodeCanvas";

const TYPE_LABELS: Record<string, string> = {
  attendance: "Просмотр матча",
  prediction_exact: "Точный счёт",
  prediction_outcome: "Угаданный исход",
  manual_adjustment: "Корректировка",
};

function formatDateTime(raw: string): string {
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T") + "Z";
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Almaty",
  }).format(d);
}

export default function ProfilePage() {
  const { data, loading, refresh } = useMe();
  const [copied, setCopied] = useState(false);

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

  const personalLink =
    typeof window !== "undefined"
      ? `${window.location.origin}${data.user.personalLinkPath}`
      : data.user.personalLinkPath;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(personalLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
      window.prompt("Скопируйте вашу личную ссылку:", personalLink);
    }
  }

  async function handleShareLink() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Моя карта Tifo Score",
          text: "Моя личная ссылка для входа в кабинет Tifo Score",
          url: personalLink,
        });
        return;
      } catch {
        // user cancelled
      }
    }
    await handleCopyLink();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await refresh();
  }

  async function handleRotateLink() {
    if (
      !window.confirm(
        "Создать новую личную ссылку? Старая ссылка перестанет работать, а другие устройства будут выведены из кабинета."
      )
    ) {
      return;
    }
    const res = await fetch("/api/me/rotate-link", { method: "POST" });
    if (res.ok) {
      await refresh();
      window.alert("Готово! Скопируйте и сохраните новую ссылку.");
    }
  }

  const joinedClubs = data.clubs.filter((c) => c.joined);

  return (
    <AppShell balance={data.balance} cardCode={data.user.cardCode}>
      <div className="space-y-5">
        {/* Member Pass Card (Wallet-inspired) */}
        <div className="overflow-hidden rounded-[28px] border border-white/15 bg-gradient-to-b from-[#da291c] via-[#7e120a] to-[#13161d] p-5 shadow-2xl shadow-red-950/50">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-white/75">
                TIFO SCORE · КАРТА УЧАСТНИКА
              </div>
              <div className="mt-0.5 text-lg font-black tracking-tight text-white">
                {data.user.cardCode}
              </div>
            </div>
            <div className="rounded-2xl bg-black/35 px-3.5 py-2 text-right backdrop-blur-sm border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-white/70">
                Баланс
              </div>
              <div className="text-lg font-black leading-none text-amber-300 mt-0.5">
                {data.balance} б.
              </div>
            </div>
          </div>

          {/* QR Container */}
          <div className="my-5 flex flex-col items-center rounded-3xl bg-white p-4 text-center shadow-inner">
            {data.user.qrToken && (
              <QrCodeCanvas value={data.user.qrToken} size={210} />
            )}
            <div className="mt-2.5 text-xs font-extrabold tracking-wide text-zinc-900">
              {data.user.cardCode}
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-500">
              Покажите этот QR администратору на входе в бар
            </div>
          </div>

          {/* Owner & Stats Footer */}
          <div className="space-y-2.5">
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-white/60">
                  Участник
                </div>
                <div className="text-base font-extrabold text-white">
                  {data.user.fullName}
                </div>
                <div className="text-xs text-white/75">
                  {data.user.phoneDisplay}
                </div>
              </div>

              <div className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white">
                <Flame className="h-4 w-4 text-amber-400" />
                <span>Серия: {data.streak}</span>
              </div>
            </div>

            {joinedClubs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {joinedClubs.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-lg bg-black/35 px-2.5 py-1 text-[11px] font-semibold text-white/90 border border-white/10"
                  >
                    {c.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* VIP Button */}
        <Link
          href="/vip"
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3.5 text-sm font-extrabold text-black shadow-lg shadow-amber-950/30 transition active:scale-[0.98]"
        >
          <Crown className="h-4 w-4" />
          <span>
            {data.vipIntent.interested
              ? "Вы записаны в VIP · Подробнее"
              : `Хочу в VIP (${data.settings.vip_price_kzt.toLocaleString("ru-RU")} ₸/мес)`}
          </span>
        </Link>

        {/* Personal Magic Link Card (Checklist #2) */}
        <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Link2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Личная ссылка на ваш кабинет
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                Откройте эту ссылку на другом телефоне — и сразу попадёте в свой
                кабинет с картой и баллами. Не делитесь ей с посторонними.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#0b0d12] px-3 py-2.5 text-[11px] font-mono text-zinc-300 truncate select-all">
            {personalLink}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition active:scale-95 hover:bg-white/15"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span className="text-emerald-300">Скопировано</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Скопировать</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleShareLink}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition active:scale-95 hover:bg-white/15"
            >
              <Share2 className="h-4 w-4" />
              <span>Сохранить / Поделиться</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleRotateLink}
            className="w-full text-center text-[11px] font-semibold text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline"
          >
            Ссылка попала к чужим? Создать новую
          </button>
        </div>

        {/* Points Ledger History */}
        <section className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
              <History className="h-4 w-4 text-zinc-400" />
              История начислений
            </h3>
            <span className="text-xs font-bold text-amber-400">
              Итого: {data.balance} б.
            </span>
          </div>

          {data.ledger.length === 0 ? (
            <div className="rounded-2xl bg-[#0d1016] px-4 py-6 text-center text-xs text-zinc-500">
              Пока нет начислений. Приходите на просмотр матча и оставьте прогноз,
              чтобы получить первые баллы!
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {data.ledger.map((item) => {
                const voided = Boolean(item.voided_at);
                return (
                  <div
                    key={item.id}
                    className={`flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1 ${
                      voided ? "opacity-55" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold ${
                          voided ? "line-through text-zinc-400" : "text-white"
                        }`}
                      >
                        {TYPE_LABELS[item.type] || item.type}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">
                        {item.note}
                      </div>
                      {voided && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-red-400">
                          <ShieldAlert className="h-3 w-3" />
                          Отменено: {item.void_reason || "администратором"}
                        </div>
                      )}
                      <div className="mt-1 text-[10px] text-zinc-500">
                        {formatDateTime(item.created_at)}
                      </div>
                    </div>
                    <div
                      className={`shrink-0 text-sm font-black tabular-nums ${
                        voided
                          ? "line-through text-zinc-500"
                          : item.points >= 0
                          ? "text-emerald-400"
                          : "text-red-400"
                      }`}
                    >
                      {item.points > 0 ? `+${item.points}` : item.points}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Logout */}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#13161d] py-3 text-xs font-semibold text-zinc-400 transition hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span>Выйти из кабинета на этом устройстве</span>
        </button>
      </div>
    </AppShell>
  );
}
