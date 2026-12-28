"use client";

import { useEffect, useState } from "react";
import { useRewardImages } from "@/lib/useRewardImages";
import Link from "next/link";
import { ChevronRight, Lock, Copy, Gift, Shirt, Sticker, CupSoda } from "lucide-react";
import { Coins, Panel, Progress } from "@/components/FanUI";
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
  outOfStock: boolean;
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
  const [giftId, setGiftId] = useState<number | null>(null);
  const [offerId, setOfferId] = useState<number | null>(null);
  const { data, loading, refresh } = useMe();
  const { images } = useRewardImages(!!data?.user.cardIssuedAt, () =>
    loadRewards().catch(() => setNotice("Не удалось обновить каталог")),
  );
  const [tab, setTab] = useState<"gifts" | "partners">("gifts");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "partners") setTab("partners");
  }, []);
  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [bonuses, setBonuses] = useState<PartnerBonusItem[]>([]);
  const [claimingId, setClaimingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [notice, setNotice] = useState("Загружаем бонусы…");
  async function loadRewards() {
    const [gRes, pRes] = await Promise.all([
      fetch("/api/gifts", { cache: "no-store" }),
      fetch("/api/partners", { cache: "no-store" }),
    ]);
    setNotice(gRes.ok && pRes.ok ? "" : "Часть предложений не загрузилась. Обновите страницу.");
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
    if (data) loadRewards().catch(() => setNotice("Не удалось загрузить бонусы. Обновите страницу."));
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
    return <AuthGate step="issue_card" userFullName={data.user.fullName} onSuccess={refresh} />;
  }

  const vipActive = data.user.vipStatus === "active";

  async function handleClaimGift(giftId: number, expectedPrice:number) {
    setMsg(null);
    setClaimingId(giftId);
    try {
      const res = await fetch(`/api/gifts/${giftId}/claim`, { method: "POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expectedPrice}) });
      const json = await res.json();
      if (!res.ok) {
        if(json.code==="OUT_OF_STOCK")setGifts(old=>old.map(g=>g.id===giftId?{...g,outOfStock:true,canClaim:false}:g));
        if(res.status===409 || res.status===400)await Promise.allSettled([loadRewards(), refresh()]);
        setMsg({ type: "err", text: json.error || "Не удалось запросить подарок" });
        return;
      }
      setMsg({
        type: "ok",
        text: (json.chargedCoins ? "Списано "+json.chargedCoins+" Tifo Coins. " : "")+"Покажите карту администратору на просмотре.",
      });
      await Promise.allSettled([loadRewards(),refresh()]);
    } catch {
      setMsg({ type: "err", text: "Проверьте соединение и обновите страницу" });
    } finally {
      setClaimingId(null);
    }
  }

  return (
    <AppShell member={data}>
      <h1 className="ts-title">Бонусы</h1>
      <div className="ts-tabs">
        <button aria-pressed={tab === "gifts"} onClick={() => setTab("gifts")}>
          Подарки
        </button>
        <button aria-pressed={tab === "partners"} onClick={() => setTab("partners")}>
          Партнёры
        </button>
      </div>
      {notice && (
        <p role="status" className="ts-muted">
          {notice}
        </p>
      )}
      {tab === "gifts" ? (
        <>
          {!notice && !gifts.length && <p className="ts-muted">Подарки скоро появятся</p>}
          <div className="ts-gifts">
            {gifts.map((g) => {
              const issued = g.redemption?.status === "issued";
              const requested = g.redemption?.status === "requested";
              const needsVip = g.requiresVip && !vipActive;
              const state = issued
                ? "Получено"
                : requested
                  ? "Заявка принята"
                  : g.outOfStock
                    ? (/сертификат/i.test(g.title)?"Сертификаты закончились":"Подарки закончились")
                    : !g.reachedPoints
                      ? "Ещё " + Number((g.pointsRequired - data.balance).toFixed(2)) + " Tifo Coins"
                      : needsVip
                        ? "Только VIP"
                        : g.canClaim
                          ? "Доступно"
                          : "Недоступно";
              const image = /шарф/i.test(g.title)
                ? "scarf"
                : /кепк|бейсболк/i.test(g.title)
                  ? "cap"
                  : /термокруж|термос/i.test(g.title)
                    ? "cup"
                    : /мяч/i.test(g.title)
                      ? "ball"
                      : null;
              const SymbolIcon = /напиток|кофе/i.test(g.title)
                ? CupSoda
                : /футболк/i.test(g.title)
                  ? Shirt
                  : /стикер/i.test(g.title)
                    ? Sticker
                    : Gift;
              const photo = images["gift-" + g.id] || (image ? "/" + image + ".webp" : null);
              const art = (
                <span
                  className="ts-art"
                  style={photo ? { backgroundImage: "url(" + photo + ")" } : undefined}
                >
                  {!photo && <SymbolIcon size={52} strokeWidth={1.5} color="#ff8748" />}
                  {!g.canClaim && !g.redemption && (
                    <span>
                      <Lock size={25} />
                    </span>
                  )}
                </span>
              );
              return (
                <div key={g.id}>
                  <button
                    className="ts-gift"
                    onClick={() => {
                      setMsg(null);
                      setGiftId(g.id);
                      void loadRewards().catch(()=>{});
                    }}
                  >
                    {art}
                    <span className="p-3 grid gap-1">
                      <b>{g.title}</b>
                      <Coins amount={g.pointsRequired} />
                      <small className={g.canClaim ? "text-emerald-300" : "text-zinc-300"}>
                        {state}
                      </small>
                    </span>
                  </button>
                  {giftId === g.id && (
                    <Panel title={g.title} close={() => setGiftId(null)}>
                      {art}
                      <div className="flex justify-between items-center gap-2">
                        <Coins amount={g.pointsRequired} />
                        <b role="status" className="text-right">{state}</b>
                      </div>
                      {!g.outOfStock && !g.redemption && !g.reachedPoints && <Progress value={data.balance} total={g.pointsRequired} />}
                      {g.description && <p>{g.description}</p>}
                      {msg && msg.text!==state && <p role="status">{msg.text}</p>}
                      {!msg && requested && <p>Покажите карту администратору на просмотре.</p>}
                      {needsVip && !g.redemption && !g.outOfStock && (
                        <Link href="/vip" className="match-action">
                          Открыть Tifo VIP
                        </Link>
                      )}
                      {g.canClaim && (
                        <button
                          className="match-action"
                          disabled={claimingId !== null}
                          onClick={() => handleClaimGift(g.id,g.pointsRequired)}
                        >
                          {claimingId ? "Отправляем…" : g.pointsRequired ? <>Обменять за <Coins amount={g.pointsRequired}/></> : "Получить бесплатно"}
                        </button>
                      )}
                    </Panel>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {!notice && !bonuses.length && <p className="ts-muted">Пока нет предложений</p>}
          {bonuses.map((b) => (
            <div key={b.id}>
              <button className="ts-row" onClick={() => setOfferId(b.id)}>
                <span className="ts-mark">
                  {images["partner-" + b.id] ? (
                    <img className="partner-logo" src={images["partner-" + b.id]} alt="" />
                  ) : (
                    b.partnerName
                      .split(/\s+/)
                      .map((word) => word[0])
                      .join("")
                      .slice(0, 2)
                  )}
                </span>
                <span className="grow">
                  <b>{b.partnerName}</b>
                  <small>{b.title}</small>
                </span>
                {b.locked ? <Lock size={18} /> : <ChevronRight size={18} />}
              </button>
              {offerId === b.id && (
                <Panel title={b.partnerName} close={() => setOfferId(null)}>
                  {images["partner-" + b.id] && (
                    <img
                      src={images["partner-" + b.id]}
                      alt={b.partnerName}
                      className="mx-auto h-20 w-40 object-contain"
                    />
                  )}
                  <h3 className="text-xl font-bold">{b.title}</h3>
                  <p>{b.description}</p>
                  {b.location && (
                    <a
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block underline"
                      href={"https://2gis.kz/almaty/search/" + encodeURIComponent(b.location)}
                    >
                      {b.location} ↗
                    </a>
                  )}
                  {b.locked ? (
                    <Link className="match-action" href="/vip">
                      Открыть с Tifo VIP
                    </Link>
                  ) : (
                    b.promoCode && (
                      <button
                        className="ts-choice"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(b.promoCode!);
                            setCopiedId(b.id);
                            setTimeout(() => setCopiedId(null), 2000);
                          } catch {
                            window.prompt("Скопируйте промокод", b.promoCode!);
                          }
                        }}
                      >
                        {copiedId === b.id ? "Скопировано" : b.promoCode}
                        <Copy size={18} />
                      </button>
                    )
                  )}
                </Panel>
              )}
            </div>
          ))}
        </>
      )}
    </AppShell>
  );
}
