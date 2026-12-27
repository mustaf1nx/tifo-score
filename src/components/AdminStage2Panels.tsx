"use client";

import { calendarTeam, teams } from "@/lib/calendar";
import { RewardImageControl } from "@/components/RewardImageControl";
import { useRewardImages, notifyImages } from "@/lib/useRewardImages";
import { useState } from "react";
import { Camera, Cake, CheckCircle2, Crown, Gift, HelpCircle, Plus, Tag, Trash2 } from "lucide-react";

export interface AdminGift {
  id: number;
  title: string;
  description: string;
  points_required: number;
  image_emoji: string;
  requires_vip: boolean;
  stock_qty?: number | null;
}

export interface AdminClub {
  calendar_team?: number | null;
  id: number;
  slug: string;
  name: string;
  subtitle?: string;
  description?: string;
  badge_text: string;
  accent_color: string;
  member_count?: number;
}

export interface AdminVipPayment {
  id: number;
  userId: number;
  fullName: string;
  phoneDisplay: string;
  cardCode: string | null;
  amountKzt: number;
  months: number;
  method: string;
  status: string;
  referenceNote: string;
  createdAt: string;
  reviewedAt: string | null;
}

export interface AdminRedemption {
  id: number;
  user_id: number;
  gift_id: number;
  status: string;
  requested_at: string;
  issued_at: string | null;
  note: string;
  full_name: string;
  phoneDisplay: string;
  card_code: string | null;
  gift_title: string;
  gift_emoji: string;
  points_required: number;
}

export interface AdminPartner {
  id: number;
  partner_name: string;
  category: string;
  title: string;
  description: string;
  promo_code: string;
  location: string;
  requires_vip: boolean;
}

export interface AdminQuiz {
  id: number;
  title: string;
  description: string;
  kind: string;
  points_reward: number;
  is_active: boolean;
  submissions_count: number;
  questions: Array<{
    id: number;
    question_text: string;
    options_json: string[];
    correct_option_index: number | null;
  }>;
}

export interface AdminBirthday {
  userId: number;
  fullName: string;
  phoneDisplay: string;
  cardCode: string | null;
  birthDate: string | null;
  daysUntil: number | null;
  isVipActive: boolean;
}

export function AdminRewardsPanel({
  gifts,
  redemptions,
  partners,
  onReload,
}: {
  gifts: AdminGift[];
  redemptions: AdminRedemption[];
  partners: AdminPartner[];
  onReload: () => Promise<void>;
}) {
  const { images, reload } = useRewardImages();
  const [giftFile, setGiftFile] = useState<File | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState("");
  const [failure, setFailure] = useState({ kind: "", message: "" });
  const [reset, setReset] = useState({ gift: 0, partner: 0 });
  async function create(kind: "gift" | "partner", item: object, file: File | null) {
    if (saving) return false;
    setSaving(kind);
    setFailure({ kind: "", message: "" });
    try {
      const form = new FormData();
      form.set("item", JSON.stringify(item));
      if (file) form.set("image", file);
      const response = await fetch("/api/admin/" + kind + "s", { method: "POST", body: form });
      if (!response.ok) {
        setFailure({ kind, message: (await response.json()).error || "Не удалось сохранить" });
        return false;
      }
      setReset((prev) => ({ ...prev, [kind]: prev[kind] + 1 }));
      notifyImages();
      await reload().catch(() => {});
      return true;
    } catch {
      setFailure({ kind, message: "Проверьте соединение и обновите страницу" });
      return false;
    } finally {
      setSaving("");
    }
  }
  const [newGift, setNewGift] = useState({
    title: "",
    description: "",
    pointsRequired: "50",
    emoji: "🎁",
    stockQty: "",
    requiresVip: true,
  });
  const [newPartner, setNewPartner] = useState({
    partnerName: "",
    category: "Бар / Еда",
    title: "",
    description: "",
    promoCode: "",
    location: "Алматы",
    requiresVip: true,
  });

  async function handleMarkRedemption(id: number, status: "issued" | "cancelled") {
    await fetch(`/api/admin/gifts/redemptions/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await onReload();
  }

  async function handleAddGift(e: React.FormEvent) {
    e.preventDefault();
    if (await create("gift", newGift, giftFile)) {
      setGiftFile(null);
      setNewGift({
        title: "",
        description: "",
        pointsRequired: "50",
        emoji: "🎁",
        stockQty: "",
        requiresVip: true,
      });
      await onReload();
    }
  }

  async function handleDeleteGift(id: number) {
    if (!window.confirm("Удалить этот подарок из лестницы?")) return;
    await fetch(`/api/admin/gifts/${id}`, { method: "DELETE" });
    await onReload();
  }

  async function handleAddPartner(e: React.FormEvent) {
    e.preventDefault();
    if (await create("partner", newPartner, logoFile)) {
      setLogoFile(null);
      setNewPartner({
        partnerName: "",
        category: "Бар / Еда",
        title: "",
        description: "",
        promoCode: "",
        location: "Алматы",
        requiresVip: true,
      });
      await onReload();
    }
  }

  async function handleDeletePartner(id: number) {
    if (!window.confirm("Удалить бонус партнёра?")) return;
    await fetch(`/api/admin/partners/${id}`, { method: "DELETE" });
    await onReload();
  }

  return (
    <div className="space-y-5">
      {/* Pending & Completed Gift Redemptions */}
      <div className="rounded-3xl border border-amber-400/25 bg-[#13161d] p-4 space-y-3">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
          <Gift className="h-4 w-4 text-amber-400" />
          Выдача подарков ({redemptions.filter((r) => r.status === "requested").length} ожидают)
        </h2>

        {redemptions.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-500">Пока нет заявок на подарки.</div>
        ) : (
          <div className="divide-y divide-white/8">
            {redemptions.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-xs font-bold text-white">
                    {r.gift_emoji} {r.gift_title} ({r.points_required} б.)
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {r.full_name} {r.card_code ? `(${r.card_code})` : ""} · {r.phoneDisplay}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {r.status === "requested" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleMarkRedemption(r.id, "issued")}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Выдан
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMarkRedemption(r.id, "cancelled")}
                        className="rounded-xl border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-bold text-red-300"
                      >
                        Отмена
                      </button>
                    </>
                  ) : r.status === "issued" ? (
                    <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                      Выдан ✓
                    </span>
                  ) : (
                    <span className="rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-zinc-500">
                      Отменён
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Gift Ladder Management */}
      <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-4">
        <h3 className="text-sm font-extrabold text-white">Подарки</h3>
        <p className="text-xs text-zinc-400">Фото обрезается до квадрата. JPG, PNG или WebP до 10 МБ.</p>
        <div className="divide-y divide-white/8">
          {gifts.map((g) => (
            <div key={g.id} className="reward-line">
              <div>
                <div className="text-xs font-bold text-white">
                  {g.image_emoji} {g.title} ·{" "}
                  <span className="text-amber-300">{g.points_required} б.</span>
                  {g.stock_qty !== null && g.stock_qty !== undefined && (
                    <span className="ml-1.5 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300">
                      Остаток: {g.stock_qty}
                    </span>
                  )}
                  {g.requires_vip && (
                    <span className="ml-1.5 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                      VIP
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-zinc-400">{g.description}</div>
              </div>
              <button
                type="button"
                aria-label={"Удалить запись · " + g.title}
                onClick={() => handleDeleteGift(g.id)}
                className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <RewardImageControl
                kind="gift"
                name={g.title}
                id={g.id}
                url={images["gift-" + g.id]}
                onSaved={reload}
              />
            </div>
          ))}
        </div>

        <form onSubmit={handleAddGift} className="rounded-2xl bg-[#0b0d12] p-3.5 space-y-2.5">
          <div className="text-xs font-bold text-zinc-300">+ Добавить ступень подарка</div>
          <RewardImageControl
            kind="gift"
            name="Новая запись"
            key={reset.gift}
            onChoose={setGiftFile}
            disabled={!!saving}
          />
          {failure.kind === "gift" && (
            <p className="text-red-300 text-sm" role="alert">
              {failure.message}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              required
              placeholder="Название подарка"
              value={newGift.title}
              onChange={(e) => setNewGift({ ...newGift, title: e.target.value })}
              className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
            />
            <input
              required
              type="number"
              min={0}
              placeholder="Порог баллов"
              value={newGift.pointsRequired}
              onChange={(e) => setNewGift({ ...newGift, pointsRequired: e.target.value })}
              className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              min={0}
              placeholder="Остаток (пусто = ∞)"
              value={newGift.stockQty}
              onChange={(e) => setNewGift({ ...newGift, stockQty: e.target.value })}
              className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
            />
            <input
              placeholder="Эмодзи (🎁)"
              value={newGift.emoji}
              onChange={(e) => setNewGift({ ...newGift, emoji: e.target.value })}
              className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
            />
          </div>
          <input
            placeholder="Описание подарка"
            value={newGift.description}
            onChange={(e) => setNewGift({ ...newGift, description: e.target.value })}
            className="w-full rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
          />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={newGift.requiresVip}
                onChange={(e) => setNewGift({ ...newGift, requiresVip: e.target.checked })}
                className="accent-amber-400"
              />
              Только для VIP-подписчиков
            </label>
            <button
              disabled={!!saving}
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#da291c] px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить
            </button>
          </div>
        </form>
      </div>

      {/* Partner Bonuses Management */}
      <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-4">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
          <Tag className="h-4 w-4 text-sky-400" />
          Бонусы партнёров ({partners.length})
        </h3>

        <div className="divide-y divide-white/8">
          <p className="text-xs text-zinc-400 pb-3">
            Логотип общий для всех акций с одинаковым названием партнёра.
          </p>
          {partners.map((p) => (
            <div key={p.id} className="reward-line">
              <div>
                <div className="text-xs font-bold text-white">
                  {p.partner_name} · <span className="text-amber-300">{p.title}</span>
                </div>
                <div className="text-[11px] text-zinc-400">
                  {p.category} · {p.location}
                  {p.promo_code ? ` · Промокод: ${p.promo_code}` : ""}
                </div>
              </div>
              <button
                type="button"
                aria-label={"Удалить запись · " + p.partner_name}
                onClick={() => handleDeletePartner(p.id)}
                className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <RewardImageControl
                kind="partner"
                name={p.partner_name}
                id={p.id}
                url={images["partner-" + p.id]}
                onSaved={reload}
              />
            </div>
          ))}
        </div>

        <form onSubmit={handleAddPartner} className="rounded-2xl bg-[#0b0d12] p-3.5 space-y-2.5">
          <div className="text-xs font-bold text-zinc-300">+ Добавить бонус партнёра</div>
          <RewardImageControl
            kind="partner"
            name="Новая запись"
            key={reset.partner}
            onChoose={setLogoFile}
            disabled={!!saving}
          />
          {failure.kind === "partner" && (
            <p className="text-red-300 text-sm" role="alert">
              {failure.message}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              required
              placeholder="Партнёр (например, Pub Almaty)"
              value={newPartner.partnerName}
              onChange={(e) => setNewPartner({ ...newPartner, partnerName: e.target.value })}
              className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
            />
            <input
              required
              placeholder="Бонус (например, −15% на меню)"
              value={newPartner.title}
              onChange={(e) => setNewPartner({ ...newPartner, title: e.target.value })}
              className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
            />
            <input
              placeholder="Промокод (например, TIFO15)"
              value={newPartner.promoCode}
              onChange={(e) => setNewPartner({ ...newPartner, promoCode: e.target.value })}
              className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
            />
            <input
              placeholder="Категория / Адрес"
              value={newPartner.location}
              onChange={(e) => setNewPartner({ ...newPartner, location: e.target.value })}
              className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
            />
          </div>
          <input
            placeholder="Условия получения бонуса"
            value={newPartner.description}
            onChange={(e) => setNewPartner({ ...newPartner, description: e.target.value })}
            className="w-full rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
          />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={newPartner.requiresVip}
                onChange={(e) => setNewPartner({ ...newPartner, requiresVip: e.target.checked })}
                className="accent-amber-400"
              />
              Только для VIP
            </label>
            <button
              disabled={!!saving}
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#da291c] px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminQuizzesPanel({
  owner,
  quizzes,
  onReload,
}: {
  owner:boolean;
  quizzes: AdminQuiz[];
  onReload: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<"quiz" | "poll">("quiz");
  const [pointsReward, setPointsReward] = useState("5");
  const [questions, setQuestions] = useState([
    { questionText: "", options: ["", "", ""], correctOptionIndex: 0 },
  ]);

  function addQuestion() {
    setQuestions((prev) => [
      ...prev,
      { questionText: "", options: ["", "", ""], correctOptionIndex: 0 },
    ]);
  }

  async function handleCreateQuiz(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/quizzes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        kind,
        pointsReward: Number(pointsReward),
        questions,
      }),
    });
    if (res.ok) {
      setTitle("");
      setDescription("");
      setQuestions([{ questionText: "", options: ["", "", ""], correctOptionIndex: 0 }]);
      await onReload();
    } else {
      const j = await res.json();
      window.alert(j.error || "Ошибка создания квиза");
    }
  }

  async function handleToggleQuiz(id: number, isActive: boolean) {
    await fetch(`/api/admin/quizzes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive }),
    });
    await onReload();
  }

  async function handleDeleteQuiz(id: number) {
    if (!window.confirm("Удалить квиз вместе со статистикой прохождений?")) return;
    await fetch(`/api/admin/quizzes/${id}`, { method: "DELETE" });
    await onReload();
  }

  return (
    <div className="space-y-5">
      {/* Quiz Constructor */}
      <form
        onSubmit={handleCreateQuiz}
        className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3.5"
      >
        <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
          <HelpCircle className="h-4 w-4 text-[#ff453a]" />
          Конструктор квизов и опросов
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            required
            placeholder="Название квиза или опроса"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="sm:col-span-2 rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
          />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as "quiz" | "poll")}
            className="rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
          >
            <option value="quiz">Квиз (с верными ответами)</option>
            <option value="poll">Опрос (без верного ответа)</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            placeholder="Краткое описание"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="sm:col-span-2 rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
          />
          <input
            type="number"
            min={0}
            step="0.5"
            placeholder="Награда (баллы)"
            disabled={!owner} aria-label="Награда за квиз" value={pointsReward}
            onChange={(e) => setPointsReward(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
          />
        </div>

        <div className="space-y-3">
          {questions.map((q, qIdx) => (
            <div
              key={qIdx}
              className="rounded-2xl border border-white/8 bg-[#0b0d12] p-3 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-zinc-400">
                  Вопрос #{qIdx + 1}
                </span>
                {questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                    }
                    className="text-[11px] text-red-400"
                  >
                    Удалить
                  </button>
                )}
              </div>
              <input
                required
                placeholder="Текст вопроса"
                value={q.questionText}
                onChange={(e) =>
                  setQuestions((prev) =>
                    prev.map((item, i) =>
                      i === qIdx ? { ...item, questionText: e.target.value } : item
                    )
                  )
                }
                className="w-full rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
              />
              <div className="space-y-1.5">
                {q.options.map((opt, optIdx) => (
                  <div key={optIdx} className="flex items-center gap-2">
                    {kind === "quiz" && (
                      <input
                        type="radio"
                        name={`correct-${qIdx}`}
                        checked={q.correctOptionIndex === optIdx}
                        onChange={() =>
                          setQuestions((prev) =>
                            prev.map((item, i) =>
                              i === qIdx
                                ? { ...item, correctOptionIndex: optIdx }
                                : item
                            )
                          )
                        }
                        title="Отметить как верный ответ"
                        className="accent-emerald-500"
                      />
                    )}
                    <input
                      required={optIdx < 2}
                      placeholder={`Вариант ${optIdx + 1}`}
                      value={opt}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) => {
                            if (i !== qIdx) return item;
                            const nextOpts = [...item.options];
                            nextOpts[optIdx] = e.target.value;
                            return { ...item, options: nextOpts };
                          })
                        )
                      }
                      className="flex-1 rounded-lg border border-white/10 bg-[#13161d] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={addQuestion}
            className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Ещё вопрос
          </button>
          <button
            type="submit"
            className="rounded-xl bg-[#da291c] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#e83426]"
          >
            Опубликовать {kind === "poll" ? "опрос" : "квиз"}
          </button>
        </div>
      </form>

      {/* Existing Quizzes */}
      <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
        <h3 className="text-sm font-extrabold text-white">
          Созданные квизы и опросы ({quizzes.length})
        </h3>
        <div className="divide-y divide-white/8">
          {quizzes.map((q) => (
            <div key={q.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <div className="text-xs font-bold text-white">
                  {q.title}{" "}
                  <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-zinc-300">
                    {q.kind === "poll" ? "Опрос" : "Квиз"}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  Вопросов: {q.questions.length} · Награда: +{q.points_reward} б. ·
                  Прошли: {q.submissions_count}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleQuiz(q.id, !q.is_active)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    q.is_active
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-white/8 text-zinc-400"
                  }`}
                >
                  {q.is_active ? "Активен" : "Скрыт"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteQuiz(q.id)}
                  className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export interface AdminAccount {
  club_id?:number|null;
  id: number;
  username: string;
  display_name: string;
  role: "owner" | "scanner" | "partner" | "club";
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface AdminPartnerRedemption {
  id: number;
  partnerUsername: string;
  fullName: string;
  cardCode: string | null;
  bonusNote: string;
  redeemedAt: string;
}

export function AdminAnalyticsPanel({
  stats,
  analytics,
  matches,
  clubs,
  partnerRedemptions,
}: {
  stats: {
    totalUsers: number;
    vipIntentCount: number;
    activeVipCount: number;
    totalRevenueKzt: number;
  };
  analytics: {
    retentionRate: number;
    returningFans: number;
    totalAttendees: number;
    totalRsvps: number;
  };
  matches: Array<{
    id: number;
    home_team: string;
    away_team: string;
    checkin_count: number;
    rsvp_count?: number;
    prediction_count: number;
  }>;
  clubs: AdminClub[];
  partnerRedemptions: AdminPartnerRedemption[];
}) {
  const maxAttendance = Math.max(
    1,
    ...matches.map((m) => Math.max(m.checkin_count, m.rsvp_count ?? 0, m.prediction_count))
  );
  const maxClubMembers = Math.max(1, ...clubs.map((c) => c.member_count ?? 0));
  const vipConv =
    stats.totalUsers > 0
      ? Math.round((stats.activeVipCount / stats.totalUsers) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl border border-white/10 bg-[#13161d] p-3.5">
          <div className="text-[11px] text-zinc-400">Возвращаемость</div>
          <div className="mt-1 text-2xl font-black text-emerald-400">
            {analytics.retentionRate}%
          </div>
          <div className="text-[10px] text-zinc-500">
            {analytics.returningFans} из {analytics.totalAttendees} пришли 2+ раза
          </div>
        </div>
        <div className="rounded-2xl border border-amber-400/25 bg-[#13161d] p-3.5">
          <div className="text-[11px] text-zinc-400">Конверсия в VIP</div>
          <div className="mt-1 text-2xl font-black text-amber-300">{vipConv}%</div>
          <div className="text-[10px] text-zinc-500">
            {stats.activeVipCount} акт. / {stats.vipIntentCount} заявок
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-500/25 bg-[#13161d] p-3.5">
          <div className="text-[11px] text-zinc-400">Выручка VIP</div>
          <div className="mt-1 text-xl font-black text-white">
            {stats.totalRevenueKzt.toLocaleString("ru-RU")} ₸
          </div>
          <div className="text-[10px] text-zinc-500">подтверждённые оплаты</div>
        </div>
        <div className="rounded-2xl border border-sky-500/25 bg-[#13161d] p-3.5">
          <div className="text-[11px] text-zinc-400">RSVP (пойдут)</div>
          <div className="mt-1 text-2xl font-black text-sky-400">
            {analytics.totalRsvps}
          </div>
          <div className="text-[10px] text-zinc-500">отметок «Я приду»</div>
        </div>
      </div>

      {/* Match Attendance & RSVP Bar Chart */}
      <div className="rounded-3xl border border-white/10 bg-[#13161d] p-5 space-y-4">
        <h3 className="text-sm font-extrabold text-white">
          Посещаемость, RSVP и прогнозы по матчам
        </h3>
        <div className="space-y-4">
          {matches.map((m) => (
            <div key={m.id} className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold text-white">
                <span>
                  {m.home_team} — {m.away_team}
                </span>
                <span className="text-zinc-400 font-normal">
                  Пришли: <b className="text-emerald-300">{m.checkin_count}</b> · RSVP:{" "}
                  <b className="text-sky-300">{m.rsvp_count ?? 0}</b> · Прогнозы:{" "}
                  <b className="text-amber-300">{m.prediction_count}</b>
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-400"
                    style={{
                      width: `${Math.round((m.checkin_count / maxAttendance) * 100)}%`,
                    }}
                  />
                </div>
                <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-sky-400"
                    style={{
                      width: `${Math.round(((m.rsvp_count ?? 0) / maxAttendance) * 100)}%`,
                    }}
                  />
                </div>
                <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{
                      width: `${Math.round((m.prediction_count / maxAttendance) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Club Distribution */}
      <div className="rounded-3xl border border-white/10 bg-[#13161d] p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-white">
          Распределение по сообществам
        </h3>
        <div className="space-y-3">
          {clubs.map((c) => {
            const cnt = c.member_count ?? 0;
            return (
              <div key={c.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-white">{c.name}</span>
                  <span className="font-bold text-zinc-300">{cnt} чел.</span>
                </div>
                <div className="h-2.5 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.round((cnt / maxClubMembers) * 100)}%`,
                      backgroundColor: c.accent_color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Partner Discount Logs */}
      <div className="rounded-3xl border border-white/10 bg-[#13161d] p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-white">
          Использования VIP-скидок у партнёров ({partnerRedemptions.length})
        </h3>
        {partnerRedemptions.length === 0 ? (
          <div className="py-4 text-center text-xs text-zinc-500">
            Пока партнёры не фиксировали списания скидок.
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {partnerRedemptions.slice(0, 20).map((pr) => (
              <div key={pr.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                <div>
                  <b className="text-white">{pr.fullName}</b>{" "}
                  <span className="text-zinc-400">({pr.cardCode || "без карты"})</span>
                  <div className="text-[11px] text-zinc-500">{pr.bonusNote}</div>
                </div>
                <span className="font-mono text-[11px] text-sky-300">
                  @{pr.partnerUsername}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminAccountsCard({
  clubs,
  admins,
  currentAdminId,
  onReload,
  onNotify,
}: {
  clubs: AdminClub[];
  admins: AdminAccount[];
  currentAdminId: number;
  onReload: () => Promise<void>;
  onNotify: (type: "ok" | "err", text: string) => void;
}) {
  const [form, setForm] = useState({
    username: "",
    displayName: "",
    password: "",
    clubId:"",role: "scanner" as "owner" | "scanner" | "partner" | "club",
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok) {
      onNotify("err", json.error || "Не удалось создать аккаунт");
      return;
    }
    setForm({ username: "", displayName: "", password: "", clubId:"",role: "scanner" });
    onNotify("ok", "Аккаунт сотрудника создан!");
    await onReload();
  }

  async function handleToggle(id: number, isActive: boolean) {
    const res = await fetch(`/api/admin/admins/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      onNotify("err", json.error || "Ошибка");
      return;
    }
    onNotify("ok", isActive ? "Аккаунт включён" : "Аккаунт отключён");
    await onReload();
  }

  async function handleDelete(id: number, username: string) {
    if (!window.confirm(`Удалить сотрудника «${username}»?`)) return;
    const res = await fetch(`/api/admin/admins/${id}`, { method: "DELETE" });
    if (res.ok) {
      onNotify("ok", `Сотрудник «${username}» удалён`);
      await onReload();
    }
  }

  return (
    <div className="rounded-3xl border border-sky-500/25 bg-[#13161d] p-5 space-y-4">
      <div>
        <h2 className="text-base font-extrabold text-white">
          Сотрудники и роли ({admins.length})
        </h2>
        <p className="text-xs text-zinc-400">
          <b>Админ сообщества</b> управляет матчами и активностями одного клуба. Только владелец меняет балансы и VIP.<br/>
          Роль <b>Сканер</b> видит только QR-сканер и выдачу подарков на входе (без
          телефонов, выручки и удаления участников).
        </p>
      </div>

      <div className="divide-y divide-white/8">
        {admins.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <span>{a.display_name || a.username}</span>
                <span className="font-mono text-zinc-400">@{a.username}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    a.role === "owner"
                      ? "bg-amber-400/20 text-amber-300"
                      : a.role === "partner"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-sky-500/20 text-sky-300"
                  }`}
                >
                  {a.role === "club" ? "Админ · "+clubs.find(c=>c.id===a.club_id)?.name : a.role === "owner"
                    ? "Владелец"
                    : a.role === "partner"
                    ? "Партнёр"
                    : "Сканер"}
                </span>
                {!a.is_active && (
                  <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] text-red-300">
                    Отключён
                  </span>
                )}
              </div>
            </div>
            {a.id !== currentAdminId && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggle(a.id, !a.is_active)}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-zinc-200"
                >
                  {a.is_active ? "Отключить" : "Включить"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(a.id, a.username)}
                  className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={handleCreate} className="rounded-2xl bg-[#0b0d12] p-3.5 space-y-2.5">
        <div className="text-xs font-bold text-zinc-300">+ Добавить сотрудника</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            required
            placeholder="Логин (напр. door1)"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
          />
          <input
            placeholder="Имя (напр. Дамир — вход)"
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
          />
          <input
            required
            type="password"
            minLength={8}
            placeholder="Пароль (от 8 символов, буквы и цифры)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
          />
          <select
            value={form.role}
            onChange={(e) =>
              setForm({
                ...form,
                role: e.target.value as "owner" | "scanner" | "partner" | "club",
              })
            }
            className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
          >
            <option value="club">Админ сообщества</option>
            <option value="scanner">Сканер (только вход и подарки)</option>
            <option value="partner">Партнёр (проверка VIP и списание скидки)</option>
            <option value="owner">Владелец (полный доступ)</option>
          </select>
          {form.role==="club"&&<select required aria-label="Сообщество администратора" value={form.clubId} onChange={e=>setForm({...form,clubId:e.target.value})} className="min-w-0 rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-sm">
            <option value="">Выберите сообщество</option>
            {clubs.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select>}
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-xl bg-[#da291c] px-4 py-2 text-xs font-bold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          Создать аккаунт
        </button>
      </form>
    </div>
  );
}

export function AdminBirthdaysCard({
  birthdays,
}: {
  birthdays: AdminBirthday[];
}) {
  return (
    <div className="rounded-3xl border border-pink-500/25 bg-[#13161d] p-5 space-y-3">
      <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
        <Cake className="h-4 w-4 text-pink-400" />
        Ближайшие дни рождения (30 дней)
      </h2>
      {birthdays.length === 0 ? (
        <div className="py-4 text-center text-xs text-zinc-500">
          В ближайшие 30 дней именинников нет (участники указывают дату в профиле).
        </div>
      ) : (
        <div className="divide-y divide-white/8">
          {birthdays.map((b) => (
            <div
              key={b.userId}
              className="flex items-center justify-between gap-3 py-2.5"
            >
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <span>{b.fullName}</span>
                  {b.isVipActive && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                </div>
                <div className="text-[11px] text-zinc-400">
                  {b.phoneDisplay} · {b.birthDate}
                </div>
              </div>
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  b.daysUntil === 0
                    ? "bg-pink-500/20 text-pink-300"
                    : "bg-white/8 text-zinc-300"
                }`}
              >
                {b.daysUntil === 0 ? "Сегодня 🎂" : `Через ${b.daysUntil} дн.`}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminVipPaymentsCard({
  payments,
  totalRevenueKzt,
  onReload,
  onNotify,
}: {
  payments: AdminVipPayment[];
  totalRevenueKzt: number;
  onReload: () => Promise<void>;
  onNotify: (type: "ok" | "err", text: string) => void;
}) {
  async function handleReview(id: number, status: "approved" | "rejected") {
    const res = await fetch(`/api/admin/vip-payments/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onNotify(
        "ok",
        status === "approved"
          ? "Оплата подтверждена, VIP активирован!"
          : "Заявка об оплате отклонена"
      );
      await onReload();
    } else {
      const j = await res.json().catch(() => ({}));
      onNotify("err", j.error || "Ошибка обработки оплаты");
    }
  }

  return (
    <div className="rounded-3xl border border-emerald-500/25 bg-[#13161d] p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
            <Crown className="h-4 w-4 text-emerald-400" />
            Оплаты VIP и выручка
          </h2>
          <p className="text-xs text-zinc-400">
            Подтверждённая выручка:{" "}
            <b className="text-emerald-300">
              {totalRevenueKzt.toLocaleString("ru-RU")} ₸
            </b>
          </p>
        </div>
      </div>

      {payments.length === 0 ? (
        <div className="py-5 text-center text-xs text-zinc-500">
          Пока нет отправленных оплат VIP.
        </div>
      ) : (
        <div className="divide-y divide-white/8">
          {payments.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <div className="text-xs font-bold text-white">
                  {p.fullName} {p.cardCode ? `(${p.cardCode})` : ""} ·{" "}
                  <span className="text-amber-300">
                    {p.amountKzt.toLocaleString("ru-RU")} ₸
                  </span>{" "}
                  ({p.months} мес.)
                </div>
                <div className="text-[11px] text-zinc-400">
                  {p.phoneDisplay} · {p.method.toUpperCase()}
                  {p.referenceNote ? ` · «${p.referenceNote}»` : ""}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {p.status === "pending" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleReview(p.id, "approved")}
                      className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                    >
                      Подтвердить (+{p.months * 30}д)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(p.id, "rejected")}
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-bold text-red-300"
                    >
                      Отклонить
                    </button>
                  </>
                ) : p.status === "approved" ? (
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    Оплачено ✓
                  </span>
                ) : (
                  <span className="rounded-lg bg-red-500/10 px-2.5 py-1 text-[11px] font-bold text-red-300">
                    Отклонено
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminClubsCard({
  owner,
  visuals,
  clubs,
  onReload,
  onNotify,
}: {
  owner:boolean;
  visuals: Record<string,string>;
  clubs: AdminClub[];
  onReload: () => Promise<void>;
  onNotify: (type: "ok" | "err", text: string) => void;
}) {
  const [form, setForm] = useState({
    name: "",
    subtitle: "",
    badgeText: "",
    accentColor: "#DA291C",
  });

  async function handleAddClub(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/clubs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({ name: "", subtitle: "", badgeText: "", accentColor: "#DA291C" });
      onNotify("ok", "Новое сообщество добавлено!");
      await onReload();
    } else {
      const j = await res.json().catch(() => ({}));
      onNotify("err", j.error || "Не удалось добавить сообщество");
    }
  }

  const [savingTeam, setSavingTeam] = useState(false);
  async function saveTeam(id:number, team:number) {
    setSavingTeam(true);
    try {
      const r=await fetch("/api/admin/clubs/"+id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({calendarTeam:team})});
      if(!r.ok) throw Error();
      await onReload();
      onNotify("ok","Календарь обновлён");
    } catch { onNotify("err","Не удалось обновить календарь"); }
    finally { setSavingTeam(false); }
  }

  async function handleDeleteClub(id: number, name: string) {
    if (!window.confirm(`Удалить сообщество «${name}» вместе с его матчами?`)) return;
    await fetch(`/api/admin/clubs/${id}`, { method: "DELETE" });
    onNotify("ok", `Сообщество «${name}» удалено`);
    await onReload();
  }

  return (
    <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-4">
      <h3 className="text-sm font-extrabold text-white">
        Спортивные сообщества ({clubs.length})
      </h3>
      <div className="divide-y divide-white/8">
        {clubs.map((c) => (
          <div key={c.id} className="pb-4">
          <div className="club-admin-heading">
            <div>
              <button
                type="button"
                className="club-avatar-edit"
                style={{ backgroundColor: c.accent_color }}
                aria-label={"Изменить аватар · " + c.name}
                title="Изменить аватар"
                onClick={() => document.getElementById("club-avatar-" + c.id)?.click()}
              >
                {visuals["club-"+c.id] ? <img className="club-mark" alt="" src={visuals["club-"+c.id]}/> : c.badge_text}
                <Camera size={18} aria-hidden />
              </button>
              <div>
                <div className="text-xs font-bold text-white">{c.name}</div>
                <div className="text-[11px] text-zinc-400">
                  Участников: {c.member_count ?? 0}
                  {c.subtitle ? ` · ${c.subtitle}` : ""}
                </div>
              </div>
            </div>
            {owner&&<button
              type="button"
              onClick={() => handleDeleteClub(c.id, c.name)}
              className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-400"
              title="Удалить сообщество"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>}
          </div>
          <label className="my-3 flex flex-wrap items-center gap-3 text-sm font-bold">
            Календарь команды
            <select className="max-w-full rounded-xl bg-black/60 p-3 text-white" value={calendarTeam(c)}
              disabled={savingTeam} onChange={e=>saveTeam(c.id,Number(e.target.value))}>
              <option value={0}>Только матчи сообщества</option>
              {Object.entries(teams).sort((a,b)=>a[1].localeCompare(b[1],"ru")).map(([id,name])=>
                <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <div className="club-assets">
            <div><strong>Аватар сообщества</strong>
            <RewardImageControl kind="club" name={c.name} id={c.id} url={visuals["club-"+c.id]} onSaved={onReload}/></div>
            <div><strong>Фон матчей клуба</strong>
            <RewardImageControl kind="club-bg" name={c.name} id={c.id} url={visuals["club-bg-"+c.id]} fallback="/stands.webp" onSaved={onReload}/></div>
          </div>
          <p>JPG, PNG или WebP до 10 МБ. Фон лучше в формате 16:9, главный объект справа.</p>
          </div>
        ))}
      </div>

      {owner&&<form onSubmit={handleAddClub} className="rounded-2xl bg-[#0b0d12] p-3.5 space-y-2.5">
        <div className="text-xs font-bold text-zinc-300">+ Добавить сообщество клуба</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            required
            placeholder="Название (напр. Barca Almaty)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
          />
          <input
            placeholder="Аббревиатура (FCB)"
            maxLength={5}
            value={form.badgeText}
            onChange={(e) => setForm({ ...form, badgeText: e.target.value })}
            className="rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
          />
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#13161d] px-3 py-1.5">
            <span className="text-[11px] text-zinc-400">Цвет:</span>
            <input
              type="color"
              value={form.accentColor}
              onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
              className="h-6 w-10 cursor-pointer bg-transparent"
            />
          </div>
        </div>
        <div className="flex gap-2">
          <input
            placeholder="Краткое описание сообщества"
            value={form.subtitle}
            onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
            className="flex-1 rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-[#da291c] px-4 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Добавить
          </button>
        </div>
      </form>}
    </div>
  );
}
