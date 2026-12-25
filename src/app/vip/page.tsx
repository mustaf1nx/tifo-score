"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Cake,
  CheckCircle2,
  Crown,
  Gift,
  PauseCircle,
  PlayCircle,
  Sparkles,
  Tag,
} from "lucide-react";
import { useMe } from "@/lib/useMe";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";

const VIP_PERKS = [
  {
    icon: Tag,
    title: "Бонусы и скидки от партнёров",
    desc: "Скидки в барах-партнёрах, кофейнях и магазинах футбольной атрибутики.",
  },
  {
    icon: Gift,
    title: "Лестница подарков за баллы",
    desc: "Получайте мерч, бесплатные напитки, клубные шарфы и футболки за активность.",
  },
  {
    icon: Cake,
    title: "Подарок на день рождения",
    desc: "Дополнительные баллы и поздравление от клуба в ваш день рождения.",
  },
  {
    icon: Sparkles,
    title: "Приоритет на просмотрах и квизах",
    desc: "Ранний доступ к брони столов на большие матчи и закрытые розыгрыши.",
  },
];

function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Almaty",
  }).format(new Date(iso));
}

export default function VipPage() {
  const { data, loading, refresh } = useMe();
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [savedNow, setSavedNow] = useState(false);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0a0b0e] flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-amber-400" />
      </div>
    );
  }
  if (!data) return <AuthGate step="auth" onSuccess={refresh} />;
  if (!data.user.cardIssuedAt) {
    return (
      <AuthGate
        step="issue_card"
        userFullName={data.user.fullName}
        onSuccess={refresh}
      />
    );
  }

  const priceFormatted = data.settings.vip_price_kzt.toLocaleString("ru-RU");
  const alreadyInterested = data.vipIntent.interested || savedNow;
  const vipStatus = data.user.vipStatus;

  async function handleSubmitVip(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/vip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "intent", comment }),
      });
      if (res.ok) {
        setSavedNow(true);
        await refresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePauseResume(action: "pause" | "resume") {
    setSubmitting(true);
    try {
      const res = await fetch("/api/vip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        await refresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell balance={data.balance} cardCode={data.user.cardCode}>
      <div className="space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Назад к сообществам
        </Link>

        {/* VIP Status / Hero */}
        <div className="relative overflow-hidden rounded-[28px] border border-amber-400/35 bg-gradient-to-br from-amber-500/20 via-[#1a150b] to-[#13161d] p-6 shadow-2xl space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300">
            <Crown className="h-3.5 w-3.5" />
            {vipStatus === "active"
              ? "VIP АКТИВЕН"
              : vipStatus === "paused"
              ? "VIP НА ПАУЗЕ"
              : "TIFO SCORE VIP"}
          </div>

          <h1 className="text-2xl font-black tracking-tight text-white">
            {vipStatus === "active"
              ? "У вас активна VIP-подписка"
              : vipStatus === "paused"
              ? "Ваша подписка на паузе"
              : "Клубная подписка с бонусами и подарками"}
          </h1>

          {vipStatus === "active" && (
            <div className="space-y-3">
              <p className="text-xs text-emerald-300 font-semibold">
                Действует до {formatDate(data.user.vipExpiresAt)}. Все бонусы
                партнёров и лестница подарков открыты!
              </p>
              <div className="flex gap-2">
                <Link
                  href="/rewards"
                  className="flex-1 rounded-xl bg-amber-400 py-2.5 text-center text-xs font-extrabold text-black"
                >
                  Открыть бонусы и подарки
                </Link>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handlePauseResume("pause")}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white"
                >
                  <PauseCircle className="h-4 w-4" />
                  Пауза
                </button>
              </div>
            </div>
          )}

          {vipStatus === "paused" && (
            <div className="space-y-3">
              <p className="text-xs text-amber-200">
                Заморожено дней: <b>{data.user.vipPausedRemainingDays}</b>. Нажмите
                «Возобновить», чтобы снова открыть бонусы партнёров и подарки.
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handlePauseResume("resume")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-xs font-black text-black"
              >
                <PlayCircle className="h-4 w-4" />
                Возобновить VIP-подписку
              </button>
            </div>
          )}

          {(vipStatus === "none" || vipStatus === "expired") && (
            <>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-black text-amber-400">
                  {priceFormatted} ₸
                </span>
                <span className="text-sm text-zinc-400">/ месяц</span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-300">
                Без VIP вы участвуете в просмотрах, квизах, прогнозах и рейтинге — а
                подписка открывает бонусы от партнёров и получение подарков с
                лестницы.
              </p>
            </>
          )}
        </div>

        {/* Perks */}
        <div className="space-y-2.5">
          {VIP_PERKS.map((perk) => {
            const Icon = perk.icon;
            return (
              <div
                key={perk.title}
                className="flex items-start gap-3.5 rounded-2xl border border-white/8 bg-[#13161d] p-4"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">{perk.title}</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                    {perk.desc}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Demand / Activation request form when not active */}
        {vipStatus !== "active" && vipStatus !== "paused" && (
          <div className="rounded-3xl border border-amber-400/25 bg-[#13161d] p-5">
            {alreadyInterested ? (
              <div className="text-center space-y-2.5 py-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h2 className="text-lg font-extrabold text-white">
                  Заявка на VIP принята!
                </h2>
                <p className="text-xs leading-relaxed text-zinc-400">
                  Мы зафиксировали ваш интерес к подписке за {priceFormatted} ₸/мес.
                  Администратор активирует VIP сразу после оплаты на просмотре или по
                  переводу.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitVip} className="space-y-3.5">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    Подключить VIP за {priceFormatted} ₸/мес
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    Оставьте заявку — администратор клуба свяжется с вами или
                    активирует подписку на просмотре.
                  </p>
                </div>

                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Какие бонусы или подарки вам интереснее всего? (необязательно)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 py-3.5 text-sm font-black text-black shadow-lg shadow-amber-950/30 transition active:scale-[0.98] disabled:opacity-60"
                >
                  <Crown className="h-4 w-4" />
                  <span>
                    {submitting
                      ? "Сохраняем..."
                      : `Хочу в VIP за ${priceFormatted} ₸`}
                  </span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
