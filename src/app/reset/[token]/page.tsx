"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, CheckCircle2, KeyRound, Lock } from "lucide-react";

export default function ResetPasswordPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = String(params?.token ?? "");

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Пароли не совпадают");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Не удалось обновить пароль");
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/profile"), 1200);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#0a0b0e] text-white flex items-center justify-center px-5 py-8">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#13161d] p-6 shadow-2xl space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#da291c]/15 text-[#ff453a]">
            {done ? <CheckCircle2 className="h-6 w-6 text-emerald-400" /> : <KeyRound className="h-6 w-6" />}
          </div>
          <h1 className="text-xl font-extrabold">
            {done ? "Пароль обновлён!" : "Новый пароль"}
          </h1>
          <p className="text-xs text-zinc-400">
            {done
              ? "Все старые сессии завершены. Перенаправляем в ваш кабинет…"
              : "Придумайте новый надёжный пароль (минимум 8 символов, буквы и цифры)."}
          </p>
        </div>

        {!done && (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Новый пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0d12] py-3 pl-10 pr-4 text-sm text-white focus:border-[#da291c] focus:outline-none"
              />
            </div>

            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Повторите пароль"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0d12] py-3 pl-10 pr-4 text-sm text-white focus:border-[#da291c] focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#da291c] py-3.5 text-sm font-bold text-white disabled:opacity-60"
            >
              <span>{loading ? "Сохраняем..." : "Сохранить новый пароль"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        <div className="text-center">
          <Link href="/" className="text-xs text-zinc-400 hover:text-white">
            Вернуться на главную
          </Link>
        </div>
      </div>
    </div>
  );
}
