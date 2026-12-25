"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Copy, Crown, Gift, Lock, MapPin, Tag } from "lucide-react";
import { useMe } from "@/lib/useMe";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";

interface GiftItem {
  id: number;
  title: string;
  description: string;
  pointsRequired: number;
  emoji: string;
  requiresVip: boolean;
  reachedPoints: boolean;
  canClaim: boolean;
  redemption: {
    id: number;
    status: string;
    requestedAt: string;
    issuedAt: string | null;
  } | null;
}

interface PartnerBonusItem {
  id: number;
  partnerName: string;
  category: string;
  title: string;
  description: string;
  location: string;
  requiresVip: boolean;
  locked: boolean;
  promoCode: string | null;
}

export default function RewardsPage() {
  const { data, loading, refresh } = useMe();
  const [tab, setTab] = useState<"gifts" | "partners">("gifts");
  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [bonuses, setBonuses] = useState<PartnerBonusItem[]>([]);
  const [claimingId, setClaimingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function loadRewards() {
    const [gRes, pRes] = await Promise.all([
      fetch("/api/gifts", { cache: "no-store" }),
      fetch("/api/partners", { cache: "no-store" }),
    ]);
    if (gRes.ok) {
      const gj = await gRes.json();
      setGifts(gj.gifts ?? []);
    }
    if (pRes.ok) {
      const pj = await pRes.json();
      setBonuses(pj.bonuses ?? []);
    }
  }

  useEffect(() => {
    if (data) loadRewards();
  }, [data]);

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

  const vipActive = data.user.vipStatus === "active";

  async function handleClaimGift(giftId: number) {
    setMsg(null);
    setClaimingId(giftId);
    try {
      const res = await fetch(`/api/gifts/${giftId}/claim`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Не удалось запросить подарок" });
        return;
      }
      setMsg({
        type: "ok",
        text: "Заявка на подарок отправлена! Покажите карту администратору на следующем просмотре.",
      });
      await loadRewards();
    } finally {
      setClaimingId(null);
    }
  }

  return (
    <AppShell balance={data.balance} cardCode={data.user.cardCode}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              Подарки и бонусы
            </h1>
            <p className="text-xs text-zinc-400">
              Ваш баланс: <b className="text-amber-300">{data.balance} б.</b>
            </p>
          </div>
          <Link
            href="/vip"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold ${
              vipActive
                ? "bg-amber-400/20 text-amber-300 border border-amber-400/35"
                : "bg-white/10 text-zinc-300 border border-white/10"
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            {vipActive ? "VIP активен" : "Без VIP"}
          </Link>
        </div>

        {!vipActive && (
          <Link
            href="/vip"
            className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs"
          >
            <div className="text-amber-200 leading-relaxed">
              <b className="text-amber-300">Подписка VIP не активна.</b> Без VIP
              баллы копятся, но получение подарков и промокодов партнёров закрыто.
            </div>
            <span className="shrink-0 rounded-xl bg-amber-400 px-3 py-1.5 font-extrabold text-black">
              VIP
            </span>
          </Link>
        )}

        {/* Sub-tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#13161d] p-1 border border-white/8">
          <button
            type="button"
            onClick={() => setTab("gifts")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === "gifts"
                ? "bg-[#da291c] text-white shadow"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Gift className="h-4 w-4" />
            Лестница подарков
          </button>
          <button
            type="button"
            onClick={() => setTab("partners")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === "partners"
                ? "bg-[#da291c] text-white shadow"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Tag className="h-4 w-4" />
            Партнёры ({bonuses.length})
          </button>
        </div>

        {msg && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
              msg.type === "ok"
                ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
                : "border-red-500/35 bg-red-500/12 text-red-200"
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* TAB 1: GIFT LADDER */}
        {tab === "gifts" && (
          <div className="space-y-3">
            {gifts.map((g) => {
              const pct = Math.min(
                100,
                g.pointsRequired > 0
                  ? Math.round((data.balance / g.pointsRequired) * 100)
                  : 100
              );
              const issued = g.redemption?.status === "issued";
              const requested = g.redemption?.status === "requested";

              return (
                <div
                  key={g.id}
                  className={`rounded-3xl border p-4 space-y-3 ${
                    issued
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "border-white/10 bg-[#13161d]"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1b202c] text-2xl">
                      {g.emoji}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-extrabold text-white">
                          {g.title}
                        </div>
                        <span className="shrink-0 rounded-lg bg-amber-400/15 px-2 py-0.5 text-xs font-black text-amber-300">
                          {g.pointsRequired} б.
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                        {g.description}
                      </p>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/8">
                      <div
                        className={`h-full rounded-full transition-all ${
                          g.reachedPoints ? "bg-emerald-400" : "bg-[#da291c]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-zinc-500">
                      <span>
                        {g.reachedPoints
                          ? "Порог баллов достигнут ✓"
                          : `Осталось ${Math.max(0, Math.round((g.pointsRequired - data.balance) * 10) / 10)} б.`}
                      </span>
                      <span>{pct}%</span>
                    </div>
                  </div>

                  {/* Action / Status */}
                  {issued ? (
                    <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Подарок выдан администратором
                    </div>
                  ) : requested ? (
                    <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-200">
                      Заявка принята — покажите карту администратору на просмотре для выдачи
                    </div>
                  ) : g.requiresVip && !vipActive ? (
                    <Link
                      href="/vip"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-bold text-zinc-300"
                    >
                      <Lock className="h-3.5 w-3.5 text-amber-400" />
                      Доступно с подпиской VIP
                    </Link>
                  ) : g.canClaim ? (
                    <button
                      type="button"
                      disabled={claimingId === g.id}
                      onClick={() => handleClaimGift(g.id)}
                      className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white transition active:scale-[0.98] hover:bg-emerald-500 disabled:opacity-60"
                    >
                      {claimingId === g.id ? "Отправляем..." : "Запросить подарок"}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: PARTNER BONUSES */}
        {tab === "partners" && (
          <div className="space-y-3">
            {bonuses.map((b) => (
              <div
                key={b.id}
                className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block rounded-md bg-white/8 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                      {b.category}
                    </span>
                    <div className="mt-1 text-base font-extrabold text-white">
                      {b.partnerName}
                    </div>
                  </div>
                  {b.requiresVip && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 px-2 py-1 text-[10px] font-extrabold text-amber-300">
                      <Crown className="h-3 w-3" />
                      VIP
                    </span>
                  )}
                </div>

                <div className="text-sm font-bold text-amber-300">{b.title}</div>
                <p className="text-xs leading-relaxed text-zinc-400">
                  {b.description}
                </p>

                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>{b.location}</span>
                </div>

                {b.locked ? (
                  <Link
                    href="/vip"
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 py-2.5 text-xs font-bold text-amber-300"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Открыть промокод с VIP
                  </Link>
                ) : b.promoCode ? (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(b.promoCode!);
                      setCopiedId(b.id);
                      setTimeout(() => setCopiedId(null), 2000);
                    }}
                    className="flex w-full items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-200"
                  >
                    <span>
                      Промокод: <b className="font-mono text-white">{b.promoCode}</b>
                    </span>
                    {copiedId === b.id ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Copy className="h-4 w-4 text-emerald-300" />
                    )}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
