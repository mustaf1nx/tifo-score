"use client";

import { useEffect, useState } from "react";
import { Panel } from "./FanUI";
import { SupportLinks } from "./SupportLinks";
import Link from "next/link";
import { ArrowRight, CreditCard, Goal, Gift, QrCode, Eye, EyeOff, Lock, Phone, ShieldCheck, User } from "lucide-react";

interface AuthGateProps {
  step: "auth" | "issue_card";
  userFullName?: string;
  initialError?: string | null;
  onSuccess: () => Promise<void> | void;
}

export function AuthGate({ step, userFullName, initialError, onSuccess }: AuthGateProps) {
  const [support, setSupport] = useState(false);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [consent, setConsent] = useState(true);
  const [refCode, setRefCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const r = sp.get("ref");
      if (r) setRefCode(r.trim().toUpperCase());
    }
  }, []);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, fullName, phone, password, consent, refCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "PHONE_EXISTS") {
          setMode("login");
        }
        setError(data.error || "Ошибка входа");
        return;
      }
      await onSuccess();
    } catch {
      setError("Не удалось подключиться к серверу");
    } finally {
      setLoading(false);
    }
  }

  async function handleIssueCard() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/card/issue", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Не удалось выпустить карту");
        return;
      }
      await onSuccess();
    } catch {
      setError("Не удалось подключиться к серверу");
    } finally {
      setLoading(false);
    }
  }

  if (step === "issue_card") {
    return (
      <div className="ts-auth min-h-dvh bg-[#0b0b0d] text-white flex flex-col items-center justify-center px-5 py-8">
        <div className="w-full max-w-md space-y-6">
          <h1 className="ts-title text-balance">Добро пожаловать в Tifo Score!</h1>
          <div className="ts-pass">
            <span className="ts-logo" />
            <span className="ts-owner">
              <span>Карта болельщика</span>
              <b>{userFullName}</b>
            </span>
            <CreditCard className="row-start-2 justify-self-end" size={38} />
          </div>
          <ul className="space-y-4 text-sm leading-snug">
            {[
              { Icon: Goal, title: "Вступи в свой клуб", hint: "На странице «Матчи» выбери клуб и сделай прогноз." },
              { Icon: QrCode, title: "Приходи на просмотр", hint: "Покажи «Мой QR» на входе. После сканирования получишь монеты." },
              { Icon: Gift, title: "Выбирай подарки", hint: "Смотри, что уже доступно в разделе «Бонусы»." },
            ].map(({ Icon, title, hint }) => (
              <li key={title} className="flex gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-orange-500/10 text-[#ff702e]"><Icon size={21} /></span>
                <div><b className="block mb-1">{title}</b><span className="text-zinc-300">{hint}</span></div>
              </li>
            ))}
          </ul>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleIssueCard}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#ff5c19] px-6 py-4 text-base font-bold text-black shadow-lg shadow-red-900/40 transition active:scale-[0.98] hover:bg-orange-400 disabled:opacity-60"
          >
            {loading ? (
              <span>Создаём карту...</span>
            ) : (
              <>
                <span>Получить карту</span>
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ts-auth min-h-dvh bg-[#0b0b0d] text-white flex flex-col justify-between px-5 py-8">
      <div className="mx-auto w-full max-w-md my-auto space-y-6">
        <div className="ts-welcome">
          <div className="ts-logo" role="img" aria-label="Tifo Score" />
          <h1 className="ts-title">{mode === "login" ? "Вход в клуб" : "Вступить в клуб"}</h1>
          <p>Смотрите матчи вместе и копите монеты.</p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#19191c] p-5 shadow-2xl">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#0e0e10] p-1 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`rounded-xl py-2.5 text-xs font-bold transition ${
                mode === "register" ? "bg-[#f4f1eb] text-black" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Регистрация
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`rounded-xl py-2.5 text-xs font-bold transition ${
                mode === "login" ? "bg-[#f4f1eb] text-black" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Войти
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">Имя и фамилия</label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    maxLength={80}
                    placeholder="Например, Аскар Сериков"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0e0e10] py-3.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#ff5c19] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">Номер телефона</label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="tel"
                  required
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="+7 707 123 45 67"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0e0e10] py-3.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#ff5c19] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">Пароль</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  minLength={mode === "register" ? 8 : 1}
                  placeholder={mode === "register" ? "8+ символов, буквы и цифры" : "Введите ваш пароль"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0e0e10] py-3.5 pl-10 pr-11 text-sm text-white placeholder:text-zinc-500 focus:border-[#ff5c19] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                  aria-label="Показать или скрыть пароль"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <label className="flex items-start gap-2.5 text-[11px] leading-relaxed text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#ff5c19]"
                />
                <span>
                  Я согласен(на) на обработку имени и номера телефона согласно{" "}
                  <Link
                    href="/privacy"
                    target="_blank"
                    className="underline text-zinc-200 hover:text-white"
                  >
                    политике конфиденциальности
                  </Link>
                  .{refCode ? ` (Приглашение: ${refCode})` : ""}
                </span>
              </label>
            )}

            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#ff5c19] py-3.5 text-sm font-bold text-black shadow-lg shadow-red-950/40 transition active:scale-[0.98] hover:bg-orange-400 disabled:opacity-60"
            >
              <span>
                {loading ? "Секунду..." : mode === "register" ? "Зарегистрироваться" : "Войти в кабинет"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-zinc-500">
            {mode === "login"
              ? "Забыли пароль? Попросите администратора клуба прислать одноразовую ссылку для сброса."
              : "Один номер телефона — один аккаунт."}
          </p>
        </div>

        <button type="button" className="block mx-auto p-2 text-sm font-bold text-orange-400" onClick={() => setSupport(true)}>Поддержка</button>
        {support && (
          <Panel title="Поддержка" close={() => setSupport(false)}>
            <p className="text-sm">Не получается войти? Напиши администратору. Не отправляй пароль или ссылку для входа.</p>
            <SupportLinks />
          </Panel>
        )}
        <div className="flex items-center justify-center gap-2 text-xs text-zinc-500">
          <ShieldCheck className="h-4 w-4 text-zinc-500" />
          <span>United of Almaty · Madridistas Almaty</span>
        </div>
      </div>
    </div>
  );
}
