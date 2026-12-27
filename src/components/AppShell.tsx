"use client";

import { createContext, useContext, useState, useCallback } from "react";
import { Coins, Panel } from "./FanUI";
import { FanInbox } from "./FanInbox";
import { UnlockToast } from "./UnlockToast";
import type { MeData } from "@/lib/useMe";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gift, HelpCircle, QrCode, Goal, Trophy, User, Shield } from "lucide-react";

interface AppShellProps {
  children: React.ReactNode;
  member: MeData;
}

const DisplayBalance = createContext(0);
export function BalanceCoins() {
  return <Coins amount={useContext(DisplayBalance)} />;
}

export function AppShell(props: AppShellProps) {
  return <MemberShell key={props.member.user.id} {...props} />;
}

function MemberShell({ children, member }: AppShellProps) {
  const [showGuide, setShowGuide] = useState(false);
  const [landed, setLanded] = useState<Set<number>>(() => new Set());
  const onLand = useCallback(
    (id: number) => setLanded((prev) => (prev.has(id) ? prev : new Set(prev).add(id))),
    [],
  );
  const pending = (member.coinNotices ?? []).filter((n) => !landed.has(n.id));
  const balance =
    Math.round((member.balance - pending.reduce((total, n) => total + n.points, 0)) * 100) / 100;
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "Матчи", icon: Goal },
    { href: "/quizzes", label: "Квизы", icon: HelpCircle },
    { href: "/rewards", label: "Бонусы", icon: Gift },
    { href: "/leaderboard", label: "Рейтинг", icon: Trophy },
    { href: "/profile", label: "Профиль", icon: User },
  ];

  return (
    <div className="ts-shell min-h-dvh bg-[#0b0b0d] text-[#f4f6fa] flex flex-col">
      <UnlockToast items={member.achievements ?? []} next={pending[0]} onLand={onLand} />
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0b0d]/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 flex-wrap gap-y-2 py-2 max-w-md items-center justify-between px-4">
          <Link
            href="/"
            aria-label="Tifo Score"
            className="h-8 w-24 bg-[url('/tifo.webp')] bg-contain bg-left bg-no-repeat"
          />
          <FanInbox />
          <button
            type="button"
            data-coin-balance
            aria-haspopup="dialog"
            aria-label={`Баланс ${balance}. Как заработать монеты?`}
            onClick={() => setShowGuide(true)}
            className="mr-2 flex items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-1 text-sm font-bold text-amber-200"
          >
            <span className="coin" aria-hidden />
            {balance}
            <span className="sr-only"> монет</span>
          </button>
          <a
            href="/profile#qr"
            className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-xs font-bold"
          >
            <QrCode size={17} /><span className="max-[360px]:sr-only">Мой QR</span>
          </a>
        </div>
      </header>

      {showGuide && (
        <Panel title="Как заработать монеты?" close={() => setShowGuide(false)} className="coin-guide">
          <section className="rounded-3xl bg-[#18181b] px-4 text-white divide-y divide-white/10">
            {[
              ["Просмотр", "Покажи «Мой QR» на входе. «Я приду» только подтверждает планы.", member.settings.points_attendance],
              ["Точный счёт", "Сохрани прогноз до начала матча.", member.settings.points_exact_score],
              ["Верный исход", "Угадай победителя или ничью. За точный счёт начисляется только его награда.", member.settings.points_outcome],
              ["Приглашение", "Отправь ссылку из профиля. После первого просмотра друга монеты получите оба.", member.settings.points_referral],
            ].map(([title, hint, amount]) => Number(amount) > 0 && (
              <div key={title} className="py-3">
                <div className="flex flex-wrap justify-between gap-1 text-sm font-bold">
                  {title}<Coins plus amount={Number(amount)} />
                </div>
                <p className="mt-1 text-[13px] leading-snug text-zinc-300">{hint}</p>
              </div>
            ))}
          </section>
          <p className="text-sm leading-snug">Ещё монеты можно получить за квизы и достижения. Все начисления — в профиле в «Истории монет».</p>
          <Link href="/rewards" onClick={() => setShowGuide(false)} className="block rounded-2xl bg-[#ff601f] p-3 text-center font-bold text-black">Посмотреть подарки</Link>
        </Panel>
      )}
      {/* Main Content */}
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <DisplayBalance.Provider value={balance}>{children}</DisplayBalance.Provider>
      </main>

      {/* Bottom Mobile Navigation (5 tabs) */}
      <nav className="fixed pb-[env(safe-area-inset-bottom)] bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#0b0b0d]/95 backdrop-blur-lg">
        <div className="mx-auto grid max-w-md grid-cols-5 px-1.5 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-semibold transition ${
                  active ? "text-[#ff601f]" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="sr-only">
        <Link href="/admin">
          <Shield /> Админ-панель
        </Link>
      </div>
    </div>
  );
}
