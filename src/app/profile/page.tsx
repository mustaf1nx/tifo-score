"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Cake,
  Check,
  Copy,
  Crown,
  Download,
  Flame,
  History,
  KeyRound,
  Link2,
  LogOut,
  Pencil,
  Share2,
  ShieldAlert,
} from "lucide-react";
import QRCode from "qrcode";
import { useMe } from "@/lib/useMe";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { QrCodeCanvas } from "@/components/QrCodeCanvas";

const TYPE_LABELS: Record<string, string> = {
  attendance: "Просмотр матча",
  prediction_exact: "Точный счёт",
  prediction_outcome: "Угаданный исход",
  manual_adjustment: "Корректировка",
  quiz: "Квиз / опрос",
  birthday: "День рождения 🎂",
  referral: "Реферальный бонус 🤝",
  motm: "Игрок матча ⭐",
};

function formatDateTime(raw: string): string {
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T") + "Z";
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Almaty",
  }).format(d);
}

export default function ProfilePage() {
  const { data, loading, refresh } = useMe();
  const [copied, setCopied] = useState(false);
  const [birthInput, setBirthInput] = useState("");
  const [birthSaved, setBirthSaved] = useState<string | null>(null);
  const [savingBirth, setSavingBirth] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingPw, setSavingPw] = useState(false);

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

  const personalLink =
    typeof window !== "undefined"
      ? `${window.location.origin}${data.user.personalLinkPath}`
      : data.user.personalLinkPath;

  const currentBirthValue = birthInput || data.user.birthDate || "";
  const vipActive = data.user.vipStatus === "active";

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(personalLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Скопируйте вашу личную ссылку:", personalLink);
    }
  }

  async function handleShareLink() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Моя карта Tifo Score",
          text: "Моя личная ссылка для входа в кабинет Tifo Score",
          url: personalLink,
        });
        return;
      } catch {
        // cancelled
      }
    }
    await handleCopyLink();
  }

  async function handleLogoutAll() {
    if (!window.confirm("Выйти из кабинета на ВСЕХ устройствах?")) return;
    await fetch("/api/auth/logout?all=1", { method: "POST" });
    await refresh();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    setSavingPw(true);
    try {
      const res = await fetch("/api/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: curPw, newPassword: newPw }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPwMsg({ type: "err", text: json.error || "Ошибка смены пароля" });
        return;
      }
      setCurPw("");
      setNewPw("");
      setPwMsg({
        type: "ok",
        text: "Пароль обновлён! Остальные устройства разлогинены.",
      });
      await refresh();
    } finally {
      setSavingPw(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await refresh();
  }

  async function handleRotateLink() {
    if (
      !window.confirm(
        "Создать новую личную ссылку? Старая ссылка перестанет работать, а другие устройства будут выведены из кабинета."
      )
    ) {
      return;
    }
    const res = await fetch("/api/me/rotate-link", { method: "POST" });
    if (res.ok) {
      await refresh();
      window.alert("Готово! Скопируйте и сохраните новую ссылку.");
    }
  }

  async function handleSaveBirthday(e: React.FormEvent) {
    e.preventDefault();
    if (!currentBirthValue) return;
    setSavingBirth(true);
    setBirthSaved(null);
    try {
      const res = await fetch("/api/me/birthday", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_date", birthDate: currentBirthValue }),
      });
      const json = await res.json();
      if (res.ok) {
        setBirthSaved("Дата рождения сохранена!");
        await refresh();
      } else {
        setBirthSaved(json.error || "Ошибка сохранения");
      }
    } finally {
      setSavingBirth(false);
    }
  }

  async function handleClaimBirthday() {
    setSavingBirth(true);
    setBirthSaved(null);
    try {
      const res = await fetch("/api/me/birthday", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim" }),
      });
      const json = await res.json();
      if (res.ok) {
        setBirthSaved(`С днём рождения! Начислено +${json.pointsAwarded} б. 🎂`);
        await refresh();
      } else {
        setBirthSaved(json.error || "Ошибка");
      }
    } finally {
      setSavingBirth(false);
    }
  }

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setSavingName(true);
    try {
      const res = await fetch("/api/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: nameInput.trim() }),
      });
      if (res.ok) {
        setEditingName(false);
        await refresh();
      }
    } finally {
      setSavingName(false);
    }
  }

  async function handleDownloadPassPng() {
    if (!data?.user.qrToken) return;
    setDownloadingCard(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 760;
      canvas.height = 1080;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Background metallic gradient
      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      if (vipActive) {
        grad.addColorStop(0, "#b45309");
        grad.addColorStop(0.45, "#452707");
        grad.addColorStop(1, "#0f1117");
      } else {
        grad.addColorStop(0, "#da291c");
        grad.addColorStop(0.45, "#72110a");
        grad.addColorStop(1, "#0f1117");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Header text
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.font = "bold 24px -apple-system, Segoe UI, sans-serif";
      ctx.fillText(vipActive ? "TIFO SCORE · VIP PASS" : "Карта болельщика УЧАСТНИКА", 52, 78);

      ctx.fillStyle = "#ffffff";
      ctx.font = "900 46px -apple-system, Segoe UI, sans-serif";
      ctx.fillText(data.user.cardCode || "TS", 52, 136);

      ctx.fillStyle = "#fcd34d";
      ctx.font = "900 40px -apple-system, Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(`${data.balance} б.`, 708, 130);
      ctx.textAlign = "left";

      // White QR card
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(70, 190, 620, 640, 36);
      ctx.fill();

      const qrUrl = await QRCode.toDataURL(data.user.qrToken, {
        width: 520,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#0a0b0e", light: "#ffffff" },
      });
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = rej;
        img.src = qrUrl;
      });
      ctx.drawImage(img, 120, 225, 520, 520);

      ctx.fillStyle = "#18181b";
      ctx.font = "bold 28px monospace";
      ctx.textAlign = "center";
      ctx.fillText(data.user.cardCode || "", 380, 790);
      ctx.textAlign = "left";

      // Owner footer
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.font = "600 22px -apple-system, Segoe UI, sans-serif";
      ctx.fillText("УЧАСТНИК", 52, 905);

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 38px -apple-system, Segoe UI, sans-serif";
      ctx.fillText(data.user.fullName.slice(0, 28), 52, 955);

      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = "600 24px -apple-system, Segoe UI, sans-serif";
      ctx.fillText(data.user.phoneDisplay, 52, 1002);

      const link = document.createElement("a");
      link.download = `tifo-score-${data.user.cardCode || "card"}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } finally {
      setDownloadingCard(false);
    }
  }

  const joinedClubs = data.clubs.filter((c) => c.joined);

  return (
    <AppShell balance={data.balance} cardCode={data.user.cardCode}>
      <div className="space-y-5">
        {/* Member Pass Card */}
        <div
          className={`overflow-hidden rounded-[28px] border p-5 shadow-2xl ${
            vipActive
              ? "border-amber-400/45 bg-gradient-to-b from-amber-600/80 via-[#4a3109] to-[#13161d] shadow-amber-950/40"
              : "border-white/15 bg-gradient-to-br from-[#bc3118] via-[#8c1018] to-[#151015] shadow-red-950/50"
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-white/80">
                <span>TIFO SCORE · КАРТА</span>
                {vipActive && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-black">
                    <Crown className="h-3 w-3" />
                    VIP
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-lg font-black tracking-tight text-white">
                {data.user.cardCode}
              </div>
            </div>
            <div className="rounded-2xl bg-black/35 px-3.5 py-2 text-right backdrop-blur-sm border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-white/70">
                Баланс
              </div>
              <div className="text-lg font-black leading-none text-amber-300 mt-0.5">
                {data.balance} б.
              </div>
            </div>
          </div>

          {/* QR Container */}
          <div id="qr" className="scroll-mt-24 my-5 flex flex-col items-center rounded-3xl bg-white p-4 text-center shadow-inner">
            {data.user.qrToken && (
              <QrCodeCanvas value={data.user.qrToken} size={210} />
            )}
            <div className="mt-2.5 text-xs font-extrabold tracking-wide text-zinc-900">
              {data.user.cardCode}
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-500">
              Покажите этот QR администратору на входе в бар
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-white/60">
                  Участник
                </div>
                {editingName ? (
                  <form onSubmit={handleSaveName} className="mt-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={80}
                      className="w-44 rounded-lg bg-black/45 px-2.5 py-1 text-xs font-bold text-white border border-white/25 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingName}
                      className="rounded-lg bg-white px-2 py-1 text-[11px] font-extrabold text-black"
                    >
                      OK
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <div className="text-base font-extrabold text-white">
                      {data.user.fullName}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNameInput(data.user.fullName);
                        setEditingName(true);
                      }}
                      className="rounded-md bg-white/10 p-1 text-white/75 hover:text-white"
                      title="Изменить ФИО"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  </div>
                )}
                <div className="text-xs text-white/75">
                  {data.user.phoneDisplay}
                </div>
              </div>

              <div className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white">
                <Flame className="h-4 w-4 text-amber-400" />
                <span>Серия: {data.streak}</span>
              </div>
            </div>

            {joinedClubs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {joinedClubs.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-lg bg-black/35 px-2.5 py-1 text-[11px] font-semibold text-white/90 border border-white/10"
                  >
                    {c.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Save Offline PNG Pass */}
        <button
          type="button"
          disabled={downloadingCard}
          onClick={handleDownloadPassPng}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/12 bg-[#161922] px-5 py-3 text-xs font-bold text-white transition active:scale-[0.98] hover:border-white/25 disabled:opacity-60"
        >
          <Download className="h-4 w-4 text-zinc-300" />
          <span>
            {downloadingCard
              ? "Генерируем карту..."
              : "Сохранить карту в галерею (PNG, работает без интернета)"}
          </span>
        </button>

        {/* VIP Button */}
        <Link
          href="/vip"
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3.5 text-sm font-extrabold text-black shadow-lg shadow-amber-950/30 transition active:scale-[0.98]"
        >
          <Crown className="h-4 w-4" />
          <span>
            {vipActive
              ? "Управление VIP-подпиской (Активна)"
              : data.user.vipStatus === "paused"
              ? "VIP на паузе · Возобновить"
              : data.vipIntent.interested
              ? "Вы записаны в VIP · Подробнее"
              : `Хочу в VIP (${data.settings.vip_price_kzt.toLocaleString("ru-RU")} ₸/мес)`}
          </span>
        </Link>

        {/* Achievements / Badges */}
        {data.achievements && data.achievements.length > 0 && (
          <section className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">Достижения</h3>
              <span className="text-xs font-bold text-amber-300">
                {data.achievements.filter((a) => a.unlocked).length} /{" "}
                {data.achievements.length}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {data.achievements.map((a) => (
                <div
                  key={a.id}
                  className={`rounded-2xl border p-2.5 flex items-center gap-2.5 ${
                    a.unlocked
                      ? "border-amber-400/30 bg-amber-400/8"
                      : "border-white/5 bg-[#0b0d12] opacity-50"
                  }`}
                >
                  <span className="text-xl shrink-0">{a.emoji}</span>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-bold text-white">
                      {a.title}
                    </div>
                    <div className="line-clamp-1 text-[10px] text-zinc-400">
                      {a.description}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Referral Program Card */}
        {data.referrals && (
          <section className="rounded-3xl border border-emerald-500/25 bg-[#13161d] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-white">
                  🤝 Приведи друга (+{data.referrals.rewardPerFriend} б.)
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Когда друг придёт на свой первый просмотр — оба получите по{" "}
                  <b className="text-emerald-300">
                    +{data.referrals.rewardPerFriend} баллов
                  </b>
                  !
                </p>
              </div>
              <div className="text-right shrink-0 text-[11px] text-zinc-400">
                <div>
                  Приглашено: <b className="text-white">{data.referrals.invitedCount}</b>
                </div>
                <div>
                  Пришли: <b className="text-emerald-300">{data.referrals.convertedCount}</b>
                </div>
              </div>
            </div>

            {(() => {
              const refUrl =
                typeof window !== "undefined"
                  ? `${window.location.origin}/?ref=${data.referrals!.code}`
                  : `/?ref=${data.referrals!.code}`;
              return (
                <div className="flex items-center gap-2">
                  <div className="flex-1 truncate rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-[11px] font-mono text-zinc-300">
                    {refUrl}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(refUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    Копировать
                  </button>
                </div>
              );
            })()}
          </section>
        )}

        {/* Birthday Card (Stage 2) */}
        <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pink-500/15 text-pink-400">
              <Cake className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">День рождения</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                Укажите дату рождения — в ваш день (±3 дня) мы поздравим вас и
                подарим <b className="text-amber-300">+{data.birthday.bonusPoints} баллов</b>!
              </p>
            </div>
          </div>

          {data.birthday.isBirthdayWindow && !data.birthday.claimedThisYear && (
            <button
              type="button"
              disabled={savingBirth}
              onClick={handleClaimBirthday}
              className="w-full rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 py-3 text-xs font-black text-white shadow-lg transition active:scale-[0.98]"
            >
              🎂 Забрать подарок на день рождения (+{data.birthday.bonusPoints} б.)
            </button>
          )}

          {data.birthday.claimedThisYear && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
              Подарок на день рождения в этом году уже получен 🎂
            </div>
          )}

          <form onSubmit={handleSaveBirthday} className="flex items-center gap-2">
            <input
              type="date"
              value={currentBirthValue}
              onChange={(e) => setBirthInput(e.target.value)}
              className="flex-1 rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white [color-scheme:dark]"
            />
            <button
              type="submit"
              disabled={savingBirth || !currentBirthValue}
              className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15 disabled:opacity-50"
            >
              Сохранить
            </button>
          </form>

          {birthSaved && (
            <div className="text-xs font-semibold text-emerald-300">{birthSaved}</div>
          )}
        </div>

        {/* Personal Magic Link Card */}
        <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Link2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Личная ссылка на ваш кабинет
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                Откройте эту ссылку на другом телефоне — и сразу попадёте в свой
                кабинет с картой и баллами. Не делитесь ей с посторонними.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#0b0d12] px-3 py-2.5 text-[11px] font-mono text-zinc-300 truncate select-all">
            {personalLink}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition active:scale-95 hover:bg-white/15"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span className="text-emerald-300">Скопировано</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Скопировать</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleShareLink}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition active:scale-95 hover:bg-white/15"
            >
              <Share2 className="h-4 w-4" />
              <span>Сохранить / Поделиться</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleRotateLink}
            className="w-full text-center text-[11px] font-semibold text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline"
          >
            Ссылка попала к чужим? Создать новую
          </button>
        </div>

        {/* Points Ledger History */}
        <section className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
              <History className="h-4 w-4 text-zinc-400" />
              История начислений
            </h3>
            <span className="text-xs font-bold text-amber-400">
              Итого: {data.balance} б.
            </span>
          </div>

          {data.ledger.length === 0 ? (
            <div className="rounded-2xl bg-[#0d1016] px-4 py-6 text-center text-xs text-zinc-500">
              Пока нет начислений. Приходите на просмотр матча, пройдите квиз или
              оставьте прогноз!
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {data.ledger.map((item) => {
                const voided = Boolean(item.voided_at);
                return (
                  <div
                    key={item.id}
                    className={`flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1 ${
                      voided ? "opacity-55" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold ${
                          voided ? "line-through text-zinc-400" : "text-white"
                        }`}
                      >
                        {TYPE_LABELS[item.type] || item.type}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">
                        {item.note}
                      </div>
                      {voided && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-red-400">
                          <ShieldAlert className="h-3 w-3" />
                          Отменено: {item.void_reason || "администратором"}
                        </div>
                      )}
                      <div className="mt-1 text-[10px] text-zinc-500">
                        {formatDateTime(item.created_at)}
                      </div>
                    </div>
                    <div
                      className={`shrink-0 text-sm font-black tabular-nums ${
                        voided
                          ? "line-through text-zinc-500"
                          : item.points >= 0
                          ? "text-emerald-400"
                          : "text-red-400"
                      }`}
                    >
                      {item.points > 0 ? `+${item.points}` : item.points}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Password & Security Card */}
        <section className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {data.user.hasPassword ? "Смена пароля" : "Установите пароль для входа"}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                {data.user.hasPassword
                  ? "При смене пароля все остальные открытые сессии автоматически завершатся."
                  : "Ваш аккаунт был создан без пароля — задайте пароль, чтобы входить с любого устройства."}
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-2">
            {data.user.hasPassword && (
              <input
                type="password"
                required
                placeholder="Текущий пароль"
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
              />
            )}
            <input
              type="password"
              required
              minLength={8}
              placeholder="Новый пароль (от 8 символов, буквы и цифры)"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
            />
            {pwMsg && (
              <div
                className={`text-xs font-semibold ${
                  pwMsg.type === "ok" ? "text-emerald-300" : "text-red-300"
                }`}
              >
                {pwMsg.text}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingPw}
                className="flex-1 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white hover:bg-white/15 disabled:opacity-60"
              >
                {savingPw ? "Сохраняем..." : "Сохранить пароль"}
              </button>
              <button
                type="button"
                onClick={handleLogoutAll}
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-[11px] font-bold text-red-300"
              >
                Выйти везде
              </button>
            </div>
          </form>
        </section>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#13161d] py-3 text-xs font-semibold text-zinc-400 transition hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span>Выйти из кабинета на этом устройстве</span>
        </button>
      </div>
    </AppShell>
  );
}
