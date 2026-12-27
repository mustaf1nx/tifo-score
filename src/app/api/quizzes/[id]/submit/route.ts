import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
import { getCurrentMember } from "@/lib/auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const { id } = await context.params;
  const quizId = Number(id);
  if (!Number.isInteger(quizId) || quizId <= 0) {
    return NextResponse.json({ error: "Некорректный ID квиза" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const answers = Array.isArray(body.answers) ? body.answers.map(Number) : [];

  try {
    const result = await runInTransaction(async (client) => {
      const quizRes = await client.query<{
        id: number;
        club_id: number | null;
        title: string;
        kind: "quiz" | "poll";
        points_reward: number;
        is_active: boolean;
      }>(`SELECT * FROM quizzes WHERE id = $1 AND (club_id IS NULL OR club_id IN (SELECT club_id FROM club_memberships WHERE user_id=$2))`, [quizId,member.id]);
      const quiz = quizRes.rows[0];
      if (!quiz || !quiz.is_active) {
        throw new Error("NOT_FOUND");
      }

      const existing = await client.query(
        `SELECT id FROM quiz_submissions WHERE quiz_id = $1 AND user_id = $2`,
        [quizId, member.id]
      );
      if (existing.rows[0]) {
        throw new Error("ALREADY_SUBMITTED");
      }

      const qRes = await client.query<{
        id: number;
        options_json: string[];
        correct_option_index: number | null;
      }>(
        `SELECT id, options_json, correct_option_index
         FROM quiz_questions
         WHERE quiz_id = $1
         ORDER BY sort_order ASC, id ASC`,
        [quizId]
      );
      const questions = qRes.rows;
      if (questions.length === 0 || answers.length !== questions.length) {
        throw new Error("INVALID_ANSWERS");
      }

      let correctCount = 0;
      for (let i = 0; i < questions.length; i++) {
        const ans = answers[i];
        if (!Number.isInteger(ans) || ans < 0 || ans >= questions[i].options_json.length) {
          throw new Error("INVALID_ANSWERS");
        }
        if (
          quiz.kind === "quiz" &&
          questions[i].correct_option_index !== null &&
          ans === questions[i].correct_option_index
        ) {
          correctCount++;
        }
      }

      // Polls award full points for participating; quizzes award proportionally to correct answers
      const pointsAwarded =
        quiz.kind === "poll"
          ? Math.round(quiz.points_reward * 100) / 100
          : Math.round(((correctCount / questions.length) * quiz.points_reward) * 10) / 10;

      await client.query(
        `INSERT INTO quiz_submissions (quiz_id, user_id, answers_json, correct_count, total_questions, points_awarded)
         VALUES ($1, $2, $3::jsonb, $4, $5, $6)`,
        [
          quizId,
          member.id,
          JSON.stringify(answers),
          correctCount,
          questions.length,
          pointsAwarded,
        ]
      );

      if (pointsAwarded > 0) {
        const note =
          quiz.kind === "poll"
            ? `Участие в опросе «${quiz.title}»`
            : `Квиз «${quiz.title}» (${correctCount}/${questions.length} верных)`;
        await client.query(
          `INSERT INTO point_ledger (user_id, club_id, type, points, multiplier, note, created_by)
           VALUES ($1, $2, 'quiz', $3, 1, $4, 'system')`,
          [member.id, quiz.club_id, pointsAwarded, note]
        );
      }

      return {
        ok: true,
        kind: quiz.kind,
        correctCount,
        totalQuestions: questions.length,
        pointsAwarded,
      };
    });

    return NextResponse.json(result);
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "NOT_FOUND") {
      return NextResponse.json({ error: "Квиз не найден или закрыт" }, { status: 404 });
    }
    if (code === "ALREADY_SUBMITTED") {
      return NextResponse.json({ error: "Вы уже проходили этот квиз" }, { status: 409 });
    }
    if (code === "INVALID_ANSWERS") {
      return NextResponse.json({ error: "Ответьте на все вопросы" }, { status: 400 });
    }
    console.error("Quiz submit error:", err);
    return NextResponse.json({ error: "Ошибка сохранения ответов" }, { status: 500 });
  }
}
