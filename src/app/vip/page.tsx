"use client";

import { useLayoutEffect, useState } from "react";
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
    desc: "Копите монеты и выбирайте подарки с отметкой «Только VIP».",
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

const money = (n: number) => n.toLocaleString("ru-RU") + " ₸";
const period = (m: number) => m + " " + (m === 1 ? "месяц" : m < 5 ? "месяца" : "месяцев");

export default function VipPage() {
  const { data, loading, refresh } = useMe();
  const [months, setMonths] = useState(1);
  const [referenceNote, setReferenceNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [copyState, setCopyState] = useState("");
  const [submitted, setSubmitted] = useState<{ amountKzt: number; months: number } | null>(null);
  const termKey = "vip-term-" + data?.user.id;
  useLayoutEffect(() => {
    if (!data) return;
    try {
      const saved = Number(sessionStorage.getItem(termKey));
      if ([1, 3, 6].includes(saved)) setMonths(saved);
    } catch {}
  }, [termKey, data]);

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
  const pending = data.pendingVipPayment ?? submitted;
  const kaspiUrl = data.settings.kaspi_pay_url;
  const kaspiPhone = data.settings.kaspi_phone;

  const hasKaspi = !!(kaspiUrl || kaspiPhone);

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || pending) return;
    setFeedback("");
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
        setFeedback(json.error || "Не удалось отправить заявку.");
        if (res.status === 409) await refresh();
        return;
      }
      setSubmitted({ months, amountKzt: json.amountKzt });
      try {
        sessionStorage.removeItem(termKey);
      } catch {}
      setReferenceNote("");
      await refresh();
    } catch {
      setFeedback(
        "Не удалось проверить статус. Обновите страницу перед повторной отправкой. Повторно переводить деньги не нужно.",
      );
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
          <h2 id="vip-guide-title">
            Что входит в <span>VIP</span>
          </h2>
          <ul>
            {VIP_PERKS.map(({ icon: Icon, title, desc, href }) => {
              const content = (
                <>
                  <span className="vip-symbol">
                    <Icon size={21} strokeWidth={1.8} aria-hidden />
                  </span>
                  <span>
                    <strong>{title}</strong>
                    <small>{desc}</small>
                  </span>
                  {href && <ChevronRight size={18} aria-hidden />}
                </>
              );
              return (
                <li key={title}>{href ? <Link href={href}>{content}</Link> : <div>{content}</div>}</li>
              );
            })}
          </ul>
          {data.birthday.bonusPoints > 0 && (
            <footer>
              <Cake size={19} aria-hidden />
              <span>
                Бонус ко дню рождения<small>Для всех участников</small>
              </span>
              <b>
                <span className="coin" aria-hidden />+{data.birthday.bonusPoints}
                <span className="sr-only"> монет</span>
              </b>
            </footer>
          )}
        </section>
        {vipStatus !== "paused" && (
          <section className="vip-guide vip-checkout" aria-label="Оформление VIP">
            {pending ? (
              <div role="status" className="vip-review">
                <span className="vip-symbol">
                  <Clock size={21} />
                </span>
                <h2>{hasKaspi ? "Оплата на проверке" : "Заявка отправлена"}</h2>
                <strong>
                  {money(pending.amountKzt)} · {period(pending.months)}
                </strong>
                <p>
                  {hasKaspi ? "Заявка отправлена." : "Уточните способ оплаты у администратора."} После
                  подтверждения платежа VIP {vipStatus === "active" ? "продлится" : "активируется"}.
                </p>
                <p>Повторно платить не нужно.</p>
                <button type="button" className="vip-submit" onClick={() => window.location.reload()}>
                  Обновить статус
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitPayment}>
                <h2>
                  {vipStatus === "active" ? "Продлить" : "Оформить"} <span>VIP</span>
                </h2>
                <fieldset disabled={submitting}>
                  <legend>
                    <i>1</i>Выберите срок
                  </legend>
                  <div className="vip-terms">
                    {[1, 3, 6].map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={months === m}
                        onClick={() => {
                          setMonths(m);
                          setFeedback("");
                          try {
                            sessionStorage.setItem(termKey, String(m));
                          } catch {}
                        }}
                      >
                        {period(m)}
                      </button>
                    ))}
                  </div>
                  <div className="vip-total" aria-live="polite">
                    <span>{hasKaspi ? "К оплате" : "Стоимость"}</span>
                    <strong>{money(totalAmount)}</strong>
                  </div>
                </fieldset>
                {hasKaspi && (
                  <div className="vip-transfer">
                    <h3>
                      <i>2</i>Оплатите через Kaspi
                    </h3>
                    {kaspiUrl && (
                      <a href={kaspiUrl} target="_blank" rel="noopener noreferrer" className="vip-kaspi">
                        Открыть Kaspi <ExternalLink size={17} />
                      </a>
                    )}
                    {kaspiPhone && (
                      <>
                        <p>
                          {kaspiUrl
                            ? "Или переведите по номеру"
                            : "Переведите указанную сумму по номеру"}
                        </p>
                        <button
                          type="button"
                          className="vip-number"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(kaspiPhone);
                              setCopyState("Скопировано");
                            } catch {
                              setCopyState("Выделите и скопируйте номер вручную");
                            }
                          }}
                        >
                          <b>{kaspiPhone}</b>
                          <Copy size={17} />
                        </button>
                        {copyState && <p role="status">{copyState}</p>}
                      </>
                    )}
                    <p>Проверьте сумму в Kaspi. После оплаты вернитесь на эту страницу.</p>
                  </div>
                )}
                <div className="vip-confirm">
                  <h3>
                    <i>{hasKaspi ? 3 : 2}</i>
                    {hasKaspi ? "Сообщите об оплате" : "Оставьте заявку"}
                  </h3>
                  <p>
                    {hasKaspi
                      ? "После оплаты в Kaspi или в баре нажмите кнопку ниже. Администратор сверит платёж."
                      : "Уточните способ оплаты у администратора клуба."}
                  </p>
                  <details>
                    <summary>Добавить комментарий</summary>
                    <input
                      type="text"
                      maxLength={200}
                      disabled={submitting}
                      aria-label="Комментарий для администратора"
                      placeholder="Например, имя отправителя"
                      value={referenceNote}
                      onChange={(e) => setReferenceNote(e.target.value)}
                    />
                  </details>
                  {feedback && (
                    <p className="vip-message" role="alert">
                      {feedback}
                    </p>
                  )}
                  <button type="submit" disabled={submitting} className="vip-submit">
                    <CheckCircle2 size={18} />
                    {submitting
                      ? "Отправляем…"
                      : hasKaspi
                        ? "Я оплатил(а) " + money(totalAmount)
                        : "Отправить заявку"}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
