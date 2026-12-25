"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, HelpCircle, Sparkles } from "lucide-react";
import { useMe } from "@/lib/useMe";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";

interface QuizItem {
  id: number;
  title: string;
  description: string;
  kind: "quiz" | "poll";
  pointsReward: number;
  totalParticipants?: number;
  questions: Array<{
    id: number;
    questionText: string;
    options: string[];
    correctOptionIndex: number | null;
    optionCounts?: number[] | null;
  }>;
  submission: {
    answers: number[];
    correctCount: number;
    totalQuestions: number;
    pointsAwarded: number;
    submittedAt: string;
  } | null;
}

export default function QuizzesPage() {
  const { data, loading, refresh } = useMe();
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [selected, setSelected] = useState<Record<number, number[]>>({});
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadQuizzes() {
    const res = await fetch("/api/quizzes", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setQuizzes(json.quizzes ?? []);
    }
  }

  useEffect(() => {
    if (data) loadQuizzes();
  }, [data]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0a0b0e] flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#da291c]" />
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

  function pickOption(quizId: number, qIdx: number, optIdx: number, totalQ: number) {
    setSelected((prev) => {
      const cur = prev[quizId] ? [...prev[quizId]] : Array(totalQ).fill(-1);
      cur[qIdx] = optIdx;
      return { ...prev, [quizId]: cur };
    });
  }

  async function handleSubmit(quiz: QuizItem) {
    setError(null);
    const answers = selected[quiz.id] ?? [];
    if (answers.length !== quiz.questions.length || answers.some((a) => a < 0)) {
      setError("Выберите ответ на каждый вопрос");
      return;
    }
    setSubmittingId(quiz.id);
    try {
      const res = await fetch(`/api/quizzes/${quiz.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Ошибка отправки");
        return;
      }
      await Promise.all([loadQuizzes(), refresh()]);
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <AppShell balance={data.balance} cardCode={data.user.cardCode}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              Квизы и опросы
            </h1>
            <p className="text-xs text-zinc-400">
              Отвечайте на вопросы клуба и зарабатывайте дополнительные баллы
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#da291c]/15 text-[#ff453a]">
            <HelpCircle className="h-5 w-5" />
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/35 bg-red-500/12 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {quizzes.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-[#13161d] px-5 py-10 text-center text-xs text-zinc-400">
            Пока нет активных квизов. Скоро администратор запустит новый квиз к
            матчу!
          </div>
        ) : (
          <div className="space-y-4">
            {quizzes.map((quiz) => {
              const sub = quiz.submission;
              const curAnswers = selected[quiz.id] ?? [];
              return (
                <div
                  key={quiz.id}
                  className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-md bg-white/8 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                        <Sparkles className="h-3 w-3 text-amber-400" />
                        {quiz.kind === "poll" ? "Опрос" : "Квиз"}
                      </span>
                      <h2 className="mt-1.5 text-base font-extrabold text-white">
                        {quiz.title}
                      </h2>
                      {quiz.description && (
                        <p className="mt-1 text-xs text-zinc-400">
                          {quiz.description}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 rounded-xl bg-emerald-500/15 px-2.5 py-1 text-xs font-black text-emerald-300">
                      до +{quiz.pointsReward} б.
                    </span>
                  </div>

                  {sub && (
                    <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/12 px-3.5 py-2.5 text-xs font-bold text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span>
                        {quiz.kind === "poll"
                          ? `Голос учтён! Начислено +${sub.pointsAwarded} б.`
                          : `Пройдено: ${sub.correctCount} из ${sub.totalQuestions} верных · Начислено +${sub.pointsAwarded} б.`}
                      </span>
                    </div>
                  )}

                  <div className="space-y-3">
                    {quiz.questions.map((q, qIdx) => {
                      const picked = sub ? sub.answers[qIdx] : curAnswers[qIdx];
                      return (
                        <div
                          key={q.id}
                          className="rounded-2xl border border-white/8 bg-[#0b0d12] p-3.5 space-y-2.5"
                        >
                          <div className="text-xs font-bold text-white">
                            {qIdx + 1}. {q.questionText}
                          </div>
                          <div className="space-y-1.5">
                            {q.options.map((opt, optIdx) => {
                              const isPicked = picked === optIdx;
                              const isCorrect =
                                sub && q.correctOptionIndex === optIdx;
                              const isWrongPicked =
                                sub &&
                                isPicked &&
                                q.correctOptionIndex !== null &&
                                q.correctOptionIndex !== optIdx;

                              let cls =
                                "border-white/8 bg-[#13161d] text-zinc-200 hover:border-white/20";
                              if (isCorrect) {
                                cls =
                                  "border-emerald-500/50 bg-emerald-500/15 text-emerald-200 font-bold";
                              } else if (isWrongPicked) {
                                cls =
                                  "border-red-500/50 bg-red-500/15 text-red-200";
                              } else if (isPicked) {
                                cls =
                                  "border-[#da291c] bg-[#da291c]/20 text-white font-bold";
                              }

                              const totalVotes = q.optionCounts
                                ? q.optionCounts.reduce((a, b) => a + b, 0)
                                : 0;
                              const optCount = q.optionCounts ? q.optionCounts[optIdx] ?? 0 : 0;
                              const pct =
                                sub && totalVotes > 0
                                  ? Math.round((optCount / totalVotes) * 100)
                                  : null;

                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  disabled={Boolean(sub)}
                                  onClick={() =>
                                    pickOption(
                                      quiz.id,
                                      qIdx,
                                      optIdx,
                                      quiz.questions.length
                                    )
                                  }
                                  className={`relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-left text-xs transition ${cls}`}
                                >
                                  {pct !== null && (
                                    <div
                                      className="pointer-events-none absolute inset-y-0 left-0 bg-white/10 transition-all"
                                      style={{ width: `${pct}%` }}
                                    />
                                  )}
                                  <div className="relative flex items-center justify-between gap-2">
                                    <span>{opt}</span>
                                    {pct !== null && (
                                      <span className="shrink-0 font-mono text-[11px] font-bold opacity-85">
                                        {pct}% ({optCount})
                                      </span>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {!sub && (
                    <button
                      type="button"
                      disabled={submittingId === quiz.id}
                      onClick={() => handleSubmit(quiz)}
                      className="w-full rounded-2xl bg-[#da291c] py-3 text-xs font-extrabold text-white shadow-md shadow-red-950/40 transition active:scale-[0.98] hover:bg-[#e83426] disabled:opacity-60"
                    >
                      {submittingId === quiz.id
                        ? "Проверяем ответы..."
                        : quiz.kind === "poll"
                        ? "Отправить голос"
                        : "Завершить квиз и получить баллы"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
