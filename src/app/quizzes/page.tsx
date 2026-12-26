"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Trophy, ChartNoAxesColumn, CircleHelp } from "lucide-react";
import { Coins, Panel, Progress } from "@/components/FanUI";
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
  const [done, setDone] = useState(false);
  const [opened, setOpened] = useState<number | null>(null);
  const { data, loading, refresh } = useMe();
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [selected, setSelected] = useState<Record<number, number[]>>({});
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [pending, setPending] = useState(true);
  async function loadQuizzes() {
    const res = await fetch("/api/quizzes", { cache: "no-store" });
    if (!res.ok) throw new Error("Quiz request failed");
    if (res.ok) {
      const json = await res.json();
      setQuizzes(json.quizzes ?? []);
    }
  }

  useEffect(() => {
    if (data)
      loadQuizzes()
        .catch(() => setError("Не удалось загрузить квизы. Обновите страницу."))
        .finally(() => setPending(false));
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
    return <AuthGate step="issue_card" userFullName={data.user.fullName} onSuccess={refresh} />;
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
      setDone(true);
    } catch {
      setError("Проверьте соединение и обновите страницу");
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <AppShell balance={data.balance} cardCode={data.user.cardCode}>
      <h1 className="ts-title">Квизы</h1>
      <div className="ts-tabs">
        <button aria-pressed={!done} onClick={() => setDone(false)}>
          Активные
        </button>
        <button aria-pressed={done} onClick={() => setDone(true)}>
          Пройденные
        </button>
      </div>
      {error && opened === null && <p role="alert">{error}</p>}
      {pending && <p className="ts-muted">Загружаем квизы…</p>}
      {!error && !pending && !quizzes.some((q) => !!q.submission === done) && (
        <p className="ts-muted">{done ? "Здесь появятся ваши результаты" : "Пока нет новых квизов"}</p>
      )}
      {quizzes.map((quiz) => {
        const sub = quiz.submission;
        if (!!sub !== done && opened !== quiz.id) return null;
        const poll = quiz.kind === "poll";
        const answers = sub?.answers ?? selected[quiz.id] ?? [];
        const count = answers.filter((a) => a >= 0).length;
        const total = quiz.questions.length;
        const Icon = sub ? Trophy : poll ? ChartNoAxesColumn : CircleHelp;
        return (
          <div key={quiz.id}>
            <button
              className="ts-row"
              onClick={() => {
                setError(null);
                setOpened(quiz.id);
              }}
            >
              <Icon className="ts-icon" />
              <span className="grow">
                <b>{quiz.title}</b>
                <small>
                  {sub
                    ? poll
                      ? "Голос учтён"
                      : sub.correctCount + " из " + total + " верно"
                    : count
                      ? count + " из " + total
                      : quiz.description || (poll ? "Опрос" : "Квиз")}
                </small>
                {(!!count || !!sub) && (
                  <Progress value={sub && !poll ? sub.correctCount : count} total={total} />
                )}
              </span>
              <Coins amount={sub?.pointsAwarded ?? quiz.pointsReward} plus />
              <ChevronRight size={16} />
            </button>
            {opened === quiz.id && (
              <Panel title={quiz.title} close={() => setOpened(null)}>
                <div className="flex items-center justify-between text-sm">
                  {sub
                    ? poll
                      ? "Голос учтён"
                      : sub.correctCount + " из " + total + " верно"
                    : "Ответы · " + count + " из " + total}
                  <span className="flex items-center gap-1">
                    {!sub && !poll && "До"}
                    <Coins plus amount={sub?.pointsAwarded ?? quiz.pointsReward} />
                  </span>
                </div>
                <Progress value={count} total={total} />
                {quiz.description && <p className="ts-muted">{quiz.description}</p>}
                {quiz.questions.map((q, i) => (
                  <fieldset key={q.id} className="space-y-2">
                    <legend className="mb-3 font-bold">{q.questionText}</legend>
                    {q.options.map((option, j) => {
                      const picked = answers[i] === j;
                      const right = sub && !poll && q.correctOptionIndex === j;
                      const votes = q.optionCounts?.[j];
                      return (
                        <button
                          key={j}
                          className="ts-choice"
                          aria-pressed={picked}
                          data-right={!!right}
                          disabled={!!sub || submittingId === quiz.id}
                          onClick={() => pickOption(quiz.id, i, j, total)}
                        >
                          {right ? "✓ " : ""}
                          {option}
                          {picked && sub ? " · Ваш ответ" : ""}
                          {poll && sub && votes != null && (
                            <b>
                              {quiz.totalParticipants
                                ? Math.round((votes * 100) / quiz.totalParticipants)
                                : 0}
                              %
                            </b>
                          )}
                        </button>
                      );
                    })}
                  </fieldset>
                ))}
                {error && <p role="alert">{error}</p>}
                {!sub && (
                  <button
                    className="match-action"
                    disabled={submittingId !== null || !total || count !== total}
                    onClick={() => handleSubmit(quiz)}
                  >
                    {submittingId ? "Отправляем…" : poll ? "Проголосовать" : "Завершить квиз"}
                  </button>
                )}
              </Panel>
            )}
          </div>
        );
      })}
    </AppShell>
  );
}
