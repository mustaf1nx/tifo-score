import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function POST(request: Request) {
  const admin=await getCurrentAdmin();
  if (admin?.role!=="owner" && (admin?.role!=="club"||!admin.club_id)) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const title = String(body.title ?? "").trim().slice(0, 140);
  const description = String(body.description ?? "").trim().slice(0, 300);
  const kind = body.kind === "poll" ? "poll" : "quiz";
  const pointsReward = admin.role==="club" ? 5 : Math.max(0, Number(body.pointsReward) || 0);
  const clubId = body.clubId ? Number(body.clubId) : admin.club_id;
  if(admin.role==="club" && clubId!==admin.club_id)return NextResponse.json({error:"Нет доступа"},{status:403});
  const questions = Array.isArray(body.questions) ? body.questions : [];

  if (!title || questions.length === 0) {
    return NextResponse.json(
      { error: "Укажите название и хотя бы один вопрос" },
      { status: 400 }
    );
  }

  const quizId = await runInTransaction(async (client) => {
    const qzRes = await client.query<{ id: number }>(
      `INSERT INTO quizzes (club_id, title, description, kind, points_reward, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id`,
      [clubId, title, description, kind, pointsReward]
    );
    const id = qzRes.rows[0].id;

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const text = String(q.questionText ?? "").trim();
      const options = Array.isArray(q.options)
        ? q.options.map((o: unknown) => String(o).trim()).filter(Boolean)
        : [];
      if (!text || options.length < 2) {
        throw new Error("Каждый вопрос должен иметь текст и минимум 2 варианта ответа");
      }
      const correctIdx =
        kind === "quiz" && Number.isInteger(Number(q.correctOptionIndex))
          ? Number(q.correctOptionIndex)
          : null;

      await client.query(
        `INSERT INTO quiz_questions (quiz_id, question_text, options_json, correct_option_index, sort_order)
         VALUES ($1, $2, $3::jsonb, $4, $5)`,
        [id, text, JSON.stringify(options), correctIdx, i + 1]
      );
    }

    return id;
  });

  return NextResponse.json({ ok: true, quizId }, { status: 201 });
}
