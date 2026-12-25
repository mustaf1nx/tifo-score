"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";

interface AuthGateProps {
  step: "auth" | "issue_card";
  userFullName?: string;
  initialError?: string | null;
  onSuccess: () => Promise<void> | void;
}

export function AuthGate({
  step,
  userFullName,
  initialError,
  onSuccess,
}: AuthGateProps) {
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
      <div className="min-h-dvh bg-[#0a0b0e] text-white flex flex-col items-center justify-center px-5 py-8">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Добро пожаловать, {userFullName?.split(" ")[0] || "болельщик"}!
            </h1>
            <p className="text-sm text-zinc-400">
              Остался один шаг — создайте персональную карту участника с QR-кодом
              для сканирования на просмотре.
            </p>
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-[#da291c] via-[#7c130c] to-[#12141a] p-6 shadow-2xl shadow-red-950/50">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-widest text-white/80">
                TIFO SCORE PASS
              </span>
              <CreditCard className="h-5 w-5 text-white/70" />
            </div>
            <div className="mt-8">
              <div className="text-xs uppercase tracking-wider text-white/60">
                Владелец карты
              </div>
              <div className="mt-1 text-xl font-bold tracking-tight text-white">
                {userFullName}
              </div>
            </div>
            <div className="mt-6 flex items-center justify-between text-xs text-white/75">
              <span>Номер и QR-код появятся сразу</span>
              <span className="rounded-full bg-black/30 px-2.5 py-1 font-semibold">
                +10 б. на входе
              </span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleIssueCard}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#da291c] px-6 py-4 text-base font-bold text-white shadow-lg shadow-red-900/40 transition active:scale-[0.98] hover:bg-[#e83426] disabled:opacity-60"
          >
            {loading ? (
              <span>Создаём карту...</span>
            ) : (
              <>
                <span>Создать карту участника</span>
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#0a0b0e] text-white flex flex-col justify-between px-5 py-8">
      <div className="mx-auto w-full max-w-md my-auto space-y-6">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#da291c] to-[#87120a] text-xl font-black tracking-tighter shadow-xl shadow-red-950/50">
            TS
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Tifo Score</h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              Карта болельщика с QR, баллы за просмотры матчей, прогнозы, квизы и
              рейтинг сообщества.
            </p>
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#13161d] p-5 shadow-2xl">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#0b0d12] p-1 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`rounded-xl py-2.5 text-xs font-bold transition ${
                mode === "register"
                  ? "bg-[#1e2330] text-white shadow"
                  : "text-zinc-400 hover:text-zinc-200"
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
                mode === "login"
                  ? "bg-[#1e2330] text-white shadow"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Войти
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Имя и фамилия
                </label>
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
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] py-3.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#da291c] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Номер телефона
              </label>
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
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] py-3.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#da291c] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Пароль
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  minLength={mode === "register" ? 8 : 1}
                  placeholder={
                    mode === "register"
                      ? "Минимум 8 символов (буквы и цифры)"
                      : "Введите ваш пароль"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] py-3.5 pl-10 pr-11 text-sm text-white placeholder:text-zinc-500 focus:border-[#da291c] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                  aria-label="Показать или скрыть пароль"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <label className="flex items-start gap-2.5 text-[11px] leading-relaxed text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#da291c]"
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
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#da291c] py-3.5 text-sm font-bold text-white shadow-lg shadow-red-950/40 transition active:scale-[0.98] hover:bg-[#e83426] disabled:opacity-60"
            >
              <span>
                {loading
                  ? "Секунду..."
                  : mode === "register"
                  ? "Зарегистрироваться"
                  : "Войти в кабинет"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-zinc-500">
            {mode === "login"
              ? "Забыли пароль? Попросите администратора клуба прислать одноразовую ссылку для сброса."
              : "Пароли хранятся в зашифрованном виде (scrypt). Один номер телефона — один аккаунт."}
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-zinc-500">
          <ShieldCheck className="h-4 w-4 text-zinc-500" />
          <span>United of Almaty · Madridistas Almaty</span>
        </div>
      </div>
    </div>
  );
}
