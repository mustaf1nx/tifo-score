"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Cake,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Gift,
  PauseCircle,
  PlayCircle,
  Ticket,
  ChevronRight,
  Tag,
} from "lucide-react";
import { useMe } from "@/lib/useMe";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";

const VIP_PERKS = [
  {
    icon: Tag,
    title: "Скидки у партнёров",
    desc: "Откройте VIP-предложения баров, кофеен и магазинов.",
    href: "/rewards?tab=partners",
  },
  {
    icon: Gift,
    title: "Подарки за монеты",
    desc: "Копите монеты и выбирайте подарки с отметкой «Только VIP».",
    href: "/rewards",
  },
  {
    icon: Ticket,
    title: "Ранняя бронь столиков",
    desc: "Бронируйте места на большие матчи раньше других и участвуйте в закрытых розыгрышах.",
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
  const [months, setMonths] = useState(1);
  const [referenceNote, setReferenceNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0a0b0e] flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-amber-400" />
      </div>
    );
  }
  if (!data) return <AuthGate step="auth" onSuccess={refresh} />;
  if (!data.user.cardIssuedAt) {
    return <AuthGate step="issue_card" userFullName={data.user.fullName} onSuccess={refresh} />;
  }

  const basePrice = data.settings.vip_price_kzt;
  const totalAmount = basePrice * months;
  const priceFormatted = basePrice.toLocaleString("ru-RU");
  const vipStatus = data.user.vipStatus;
  const pendingPayment = data.pendingVipPayment;
  const kaspiUrl = data.settings.kaspi_pay_url;
  const kaspiPhone = data.settings.kaspi_phone;

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/vip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_payment",
          months,
          method: "kaspi",
          referenceNote,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "Ошибка отправки" });
        return;
      }
      setFeedback({
        type: "ok",
        text: "Заявка об оплате отправлена! Администратор проверит перевод и активирует VIP.",
      });
      setReferenceNote("");
      await refresh();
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
        <h1 className="ts-title">Tifo VIP</h1>
        <div className="ts-vip space-y-4">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300">
            <Crown className="h-3.5 w-3.5" />
            {vipStatus === "active"
              ? "VIP АКТИВЕН"
              : vipStatus === "paused"
                ? "VIP НА ПАУЗЕ"
                : "TIFO SCORE VIP"}
          </div>
          {vipStatus === "active" && (
            <div className="space-y-3">
              <p className="text-xs text-white font-semibold">
                Действует до {formatDate(data.user.vipExpiresAt)}. Бонусы партнёров и подарки доступны.
              </p>
              <div className="flex gap-2">
                <Link
                  href="/rewards"
                  className="flex-1 rounded-xl bg-[#ff601f] py-2.5 text-center text-xs font-extrabold text-black"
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
                Заморожено дней: <b>{data.user.vipPausedRemainingDays}</b>. Нажмите «Возобновить», чтобы
                снова открыть бонусы партнёров и подарки.
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handlePauseResume("resume")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff601f] py-3 text-xs font-black text-black"
              >
                <PlayCircle className="h-4 w-4" />
                Возобновить VIP-подписку
              </button>
            </div>
          )}

          {(vipStatus === "none" || vipStatus === "expired") && (
            <>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-black text-amber-400">{priceFormatted} ₸</span>
                <span className="text-sm text-zinc-400">/ месяц</span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-300">
                Получайте подарки клуба и предложения партнёров.
              </p>
            </>
          )}
        </div>

        <section className="vip-guide" aria-labelledby="vip-guide-title">
          <h2 id="vip-guide-title">Что входит в <span>VIP</span></h2>
          <ul>
            {VIP_PERKS.map(({ icon: Icon, title, desc, href }) => {
              const content = (
                <>
                  <span className="vip-symbol"><Icon size={21} strokeWidth={1.8} aria-hidden /></span>
                  <span><strong>{title}</strong><small>{desc}</small></span>
                  {href && <ChevronRight size={18} aria-hidden />}
                </>
              );
              return (
                <li key={title}>
                  {href ? <Link href={href}>{content}</Link> : <div>{content}</div>}
                </li>
              );
            })}
          </ul>
          {data.birthday.bonusPoints > 0 && (
            <footer>
              <Cake size={19} aria-hidden />
              <span>Бонус ко дню рождения<small>Для всех участников</small></span>
              <b><span className="coin" aria-hidden />+{data.birthday.bonusPoints}<span className="sr-only"> монет</span></b>
            </footer>
          )}
        </section>
        {/* Payment / Renewal Block */}
        {vipStatus !== "paused" && (
          <div className="rounded-3xl border border-amber-400/25 bg-[#19191c] p-5 space-y-4">
            {pendingPayment ? (
              <div className="text-center space-y-2.5 py-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
                  <Clock className="h-7 w-7" />
                </div>
                <h2 className="text-lg font-extrabold text-white">Оплата на проверке</h2>
                <p className="text-xs leading-relaxed text-zinc-400">
                  Сумма:{" "}
                  <b className="text-white">{pendingPayment.amountKzt.toLocaleString("ru-RU")} ₸</b> (
                  {pendingPayment.months} мес.). Администратор подтвердит перевод — подписка активируется
                  автоматически.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitPayment} className="space-y-4">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    {vipStatus === "active"
                      ? "Продлить VIP-подписку"
                      : `Оформить VIP за ${priceFormatted} ₸/мес`}
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    {kaspiUrl || kaspiPhone
                      ? "Выберите срок и оплатите через Kaspi или в баре. Затем подтвердите перевод."
                      : "Выберите срок и отправьте заявку администратору клуба."}
                  </p>
                </div>

                {/* Period selector */}
                <div className="grid grid-cols-3 gap-2">
                  {[1, 3, 6].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMonths(m)}
                      className={`rounded-xl border p-2.5 text-center transition ${
                        months === m
                          ? "border-amber-400 bg-amber-400/15 text-white"
                          : "border-white/10 bg-[#0b0d12] text-zinc-400"
                      }`}
                    >
                      <div className="text-xs font-black">{m} мес.</div>
                      <div className="mt-0.5 text-[11px] font-bold text-amber-300">
                        {(basePrice * m).toLocaleString("ru-RU")} ₸
                      </div>
                    </button>
                  ))}
                </div>

                {/* Kaspi Pay link or phone if configured in Admin */}
                {(kaspiUrl || kaspiPhone) && (
                  <div className="rounded-2xl border border-red-500/25 bg-red-500/8 p-3.5 space-y-2.5">
                    <div className="text-xs font-extrabold text-white">Оплата через Kaspi</div>
                    {kaspiUrl && (
                      <a
                        href={kaspiUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f14635] py-2.5 text-xs font-extrabold text-white hover:bg-[#ff5645]"
                      >
                        <span>Открыть Kaspi Pay ({totalAmount.toLocaleString("ru-RU")} ₸)</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {kaspiPhone && (
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(kaspiPhone)}
                        className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-zinc-200"
                      >
                        <span>
                          Перевод на номер: <b className="text-white">{kaspiPhone}</b>
                        </span>
                        <Copy className="h-3.5 w-3.5 text-zinc-400" />
                      </button>
                    )}
                  </div>
                )}

                <input
                  type="text"
                  value={referenceNote}
                  onChange={(e) => setReferenceNote(e.target.value)}
                  placeholder="Комментарий: имя отправителя или пожелание (необязательно)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
                />

                {feedback && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                      feedback.type === "ok"
                        ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
                        : "border-red-500/35 bg-red-500/12 text-red-200"
                    }`}
                  >
                    {feedback.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ff601f] py-3.5 text-sm font-black text-black shadow-lg shadow-amber-950/30 transition active:scale-[0.98] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {submitting
                      ? "Отправляем..."
                      : kaspiUrl || kaspiPhone
                        ? `Я оплатил(а) ${totalAmount.toLocaleString("ru-RU")} ₸`
                        : `Хочу в VIP (${totalAmount.toLocaleString("ru-RU")} ₸)`}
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
