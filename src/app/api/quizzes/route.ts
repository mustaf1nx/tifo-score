import { NextResponse } from "next/server";
import { queryAll } from "@/lib/db";
import { getCurrentMember } from "@/lib/auth";

export async function GET() {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const [quizzes, questions, mySubmissions, allSubmissions] = await Promise.all([
    queryAll<{
      id: number;
      club_id: number | null;
      title: string;
      description: string;
      kind: "quiz" | "poll";
      points_reward: number;
      created_at: string | Date;
    }>(
      `SELECT id, club_id, title, description, kind, points_reward, created_at
       FROM quizzes
       WHERE is_active = TRUE AND (club_id IS NULL OR club_id IN (SELECT club_id FROM club_memberships WHERE user_id=$1))
       ORDER BY id DESC`, [member.id]
    ),
    queryAll<{
      id: number;
      quiz_id: number;
      question_text: string;
      options_json: string[];
      correct_option_index: number | null;
      sort_order: number;
    }>(`SELECT * FROM quiz_questions ORDER BY sort_order ASC, id ASC`),
    queryAll<{
      quiz_id: number;
      answers_json: number[];
      correct_count: number;
      total_questions: number;
      points_awarded: number;
      submitted_at: string | Date;
    }>(
      `SELECT quiz_id, answers_json, correct_count, total_questions, points_awarded, submitted_at
       FROM quiz_submissions
       WHERE user_id = $1`,
      [member.id]
    ),
    queryAll<{ quiz_id: number; answers_json: number[] }>(
      `SELECT quiz_id, answers_json FROM quiz_submissions`
    ),
  ]);

  const subMap = new Map(mySubmissions.map((s) => [s.quiz_id, s]));
  const qMap = new Map<number, typeof questions>();
  for (const q of questions) {
    const arr = qMap.get(q.quiz_id) ?? [];
    arr.push(q);
    qMap.set(q.quiz_id, arr);
  }

  const allSubsByQuiz = new Map<number, number[][]>();
  for (const s of allSubmissions) {
    const arr = allSubsByQuiz.get(s.quiz_id) ?? [];
    if (Array.isArray(s.answers_json)) arr.push(s.answers_json);
    allSubsByQuiz.set(s.quiz_id, arr);
  }

  return NextResponse.json({
    quizzes: quizzes.map((qz) => {
      const sub = subMap.get(qz.id);
      const qList = qMap.get(qz.id) ?? [];
      const quizSubs = allSubsByQuiz.get(qz.id) ?? [];
      const totalVotes = quizSubs.length;

      return {
        id: qz.id,
        clubId: qz.club_id,
        title: qz.title,
        description: qz.description,
        kind: qz.kind,
        pointsReward: qz.points_reward,
        totalParticipants: totalVotes,
        questions: qList.map((q, qIdx) => {
          let optionCounts: number[] | null = null;
          if (sub) {
            optionCounts = Array(q.options_json.length).fill(0);
            for (const ansArr of quizSubs) {
              const choice = ansArr[qIdx];
              if (Number.isInteger(choice) && choice >= 0 && choice < optionCounts.length) {
                optionCounts[choice]++;
              }
            }
          }
          return {
            id: q.id,
            questionText: q.question_text,
            options: q.options_json,
            correctOptionIndex: sub ? q.correct_option_index : null,
            optionCounts,
          };
        }),
        submission: sub
          ? {
              answers: sub.answers_json,
              correctCount: sub.correct_count,
              totalQuestions: sub.total_questions,
              pointsAwarded: sub.points_awarded,
              submittedAt: new Date(sub.submitted_at).toISOString(),
            }
          : null,
      };
    }),
  });
}
