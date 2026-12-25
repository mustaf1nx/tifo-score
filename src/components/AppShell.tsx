"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Crown, Home, Trophy, User, Shield } from "lucide-react";

interface AppShellProps {
  children: React.ReactNode;
  balance?: number;
  cardCode?: string | null;
}

export function AppShell({ children, balance = 0 }: AppShellProps) {
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "Клубы", icon: Home },
    { href: "/leaderboard", label: "Рейтинг", icon: Trophy },
    { href: "/vip", label: "VIP", icon: Crown },
    { href: "/profile", label: "Профиль", icon: User },
  ];

  return (
    <div className="min-h-dvh bg-[#0a0b0e] text-[#f4f6fa] flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0a0b0e]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-md items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#da291c] to-[#8f160d] font-black text-sm tracking-tighter text-white shadow-lg shadow-red-950/40">
              TS
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight leading-none">
                TIFO SCORE
              </div>
              <div className="text-[10px] font-medium text-zinc-400 tracking-wide uppercase mt-0.5">
                Fan Club Platform
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/profile"
              className="flex items-center gap-1.5 rounded-full border border-white/12 bg-[#161922] px-3 py-1.5 text-xs font-semibold text-white transition active:scale-95 hover:border-white/25"
            >
              <span className="text-amber-400 font-bold">{balance} б.</span>
              <span className="h-3 w-px bg-white/15" />
              <User className="h-3.5 w-3.5 text-zinc-300" />
              <span>Профиль</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-24">
        {children}
      </main>

      {/* Bottom Mobile Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#0d0f14]/95 backdrop-blur-lg">
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? item.href === "/vip"
                      ? "text-amber-400"
                      : "text-[#ff453a]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    active && item.href === "/vip" ? "fill-amber-400/20" : ""
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Subtle admin link in footer space only accessible via /admin */}
      <div className="sr-only">
        <Link href="/admin">
          <Shield /> Админ-панель
        </Link>
      </div>
    </div>
  );
}
