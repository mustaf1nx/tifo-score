"use client";

import { supportLink } from "@/lib/support";
import { Coins, Panel } from "@/components/FanUI";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Headset,
  Cake,
  Check,
  Copy,
  Crown,
  Download,
  Trophy,
  Settings,
  ChevronRight,
  UserPlus,
  History,
  KeyRound,
  Link2,
  LogOut,
  Pencil,
  ShieldAlert,
} from "lucide-react";
import QRCode from "qrcode";
import { TrophyRoom } from "@/components/TrophyRoom";
import { useMe } from "@/lib/useMe";
import { AppShell, BalanceCoins } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { QrCodeCanvas } from "@/components/QrCodeCanvas";

const TYPE_LABELS: Record<string, string> = {
  attendance: "Просмотр матча",
  prediction_exact: "Точный счёт",
  prediction_outcome: "Угаданный исход",
  achievement: "Достижение 🏆",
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
  const [panel, setPanel] = useState("");
  const [clubId, setClubId] = useState<number | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  useEffect(() => {
    const sync = () => setPanel(location.hash === "#qr" ? "Мой QR" : "");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  function close() {
    if (location.hash === "#qr") history.replaceState(null, "", location.pathname + location.search);
    setPanel("");
  }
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
    return <AuthGate step="issue_card" userFullName={data.user.fullName} onSuccess={refresh} />;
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
      window.prompt("Скопируйте личную ссылку для входа", personalLink);
    }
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
        "Создать новую личную ссылку? Старая ссылка перестанет работать, а другие устройства будут выведены из кабинета.",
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
      ctx.fillText(vipActive ? "TIFO SCORE · VIP PASS" : "Карта болельщика", 52, 78);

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
  const club = joinedClubs.find((c) => c.id === clubId) ?? joinedClubs[0];
  const invite = data.referrals?.code
    ? new URL("/?ref=" + encodeURIComponent(data.referrals.code), location.origin).href
    : "";
  const views = data.matches.filter((m) => m.checkedInAt).length;
  const items = [
    { name: "Достижения", icon: Trophy, visible: !!data.achievements?.length },
    { name: "История монет", icon: History, visible: true },
    { name: "Пригласить друга", icon: UserPlus, visible: !!invite },
    { name: "Поддержка", icon: Headset, visible: true },
    { name: "Настройки", icon: Settings, visible: true },
  ];

  const contact = supportLink(data.settings.support_telegram);
  return (
    <AppShell member={data}>
      <div className="flex items-center justify-between mb-5">
        <h1 className="ts-title">Профиль</h1>
        <Link href="/vip" className="ts-vip-link">
          <Crown size={16} /> Tifo VIP{vipActive && " ✓"}
        </Link>
      </div>
      <button
        className="ts-pass"
        data-white={/madrid|мадрид/i.test(club?.name ?? "")}
        onClick={() => setPanel("Мой QR")}
        aria-label="Открыть карту с QR"
      >
        <span className="ts-logo" />
        {club && data.visuals["club-"+club.id] && <img className="club-mark" alt="" src={data.visuals["club-"+club.id]}/>}
        <span className="ts-owner">
          <span>{club?.name ?? "Карта болельщика"}</span>
          <b>{data.user.fullName}</b>
          <small>{data.user.cardCode}</small>
        </span>
        {data.user.qrToken && (
          <span className="ts-code">
            <QrCodeCanvas value={data.user.qrToken} size={100} />
          </span>
        )}
      </button>
      {joinedClubs.length > 1 && (
        <div className="ts-tabs">
          {joinedClubs.map((c) => (
            <button key={c.id} aria-pressed={c.id === club?.id} onClick={() => setClubId(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="ts-stats">
        <div>
          <BalanceCoins />
          <small>Монеты</small>
        </div>
        <div>
          {views}
          <small>Просмотры</small>
        </div>
        {data.settings.streak_enabled && (
          <div>
            {data.streak}
            <small>Подряд</small>
          </div>
        )}
      </div>
      <div className="ts-list">
        {items
          .filter((i) => i.visible)
          .map(({ name, icon: Icon }) => (
            <button key={name} className="ts-row" onClick={() => setPanel(name)}>
              <Icon className="ts-icon" />
              <b className="grow">{name}</b>
              {name === "Достижения" && data.achievements && <span className="trophy-count">{data.achievements.filter(a=>a.unlocked).length} / {data.achievements.length}</span>}
              {name === "Пригласить друга" && data.referrals && (
                <Coins plus amount={data.referrals.rewardPerFriend} />
              )}
              <ChevronRight size={17} />
            </button>
          ))}
      </div>
      {panel && (
        <Panel title={panel} close={close} className={panel === "Достижения" ? "trophy-panel" : ""}>
          {panel === "Мой QR" && (
            <div className="text-center space-y-4">
              <div className="ts-qr">
                {data.user.qrToken ? (
                  <QrCodeCanvas value={data.user.qrToken} size={240} />
                ) : (
                  "QR пока недоступен"
                )}
              </div>
              <b>
                {data.user.fullName} · {data.user.cardCode}
              </b>
              <p className="ts-muted">Покажите код на входе в бар</p>
              {/* Save Offline PNG Pass */}
              <button
                type="button"
                disabled={downloadingCard}
                onClick={handleDownloadPassPng}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/12 bg-[#161922] px-5 py-3 text-xs font-bold text-white transition active:scale-[0.98] hover:border-white/25 disabled:opacity-60"
              >
                <Download className="h-4 w-4 text-zinc-300" />
                <span>{downloadingCard ? "Генерируем карту..." : "Скачать карту"}</span>
              </button>
            </div>
          )}
          {panel === "Достижения" && <TrophyRoom items={data.achievements ?? []} />}
          {panel === "История монет" && (
            <section className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                  <History className="h-4 w-4 text-zinc-400" />
                  Баланс
                </h3>
                <span className="text-xs font-bold text-amber-400">
                  <BalanceCoins />
                </span>
              </div>

              {data.ledger.length === 0 ? (
                <div className="rounded-2xl bg-[#0d1016] px-4 py-6 text-center text-xs text-zinc-500">
                  Пока нет начислений. Приходите на просмотр матча, пройдите квиз или оставьте прогноз!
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
                          <div className="mt-0.5 text-[11px] text-zinc-400">{item.note}</div>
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
          )}
          {panel === "Пригласить друга" && data.referrals && (
            <>
              <div className="ts-row">
                <Coins amount={data.referrals.rewardPerFriend} plus />
                <b>Каждому после первого просмотра друга</b>
              </div>
              <button
                className="ts-choice"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(invite);
                    setInviteCopied(true);
                    setTimeout(() => setInviteCopied(false), 2000);
                  } catch {
                    window.prompt("Скопируйте приглашение", invite);
                  }
                }}
              >
                {inviteCopied ? "Скопировано" : "Копировать ссылку"}
                <Copy size={18} />
              </button>
              <div className="grid grid-cols-2 gap-2">
                <a
                  className="ts-choice"
                  rel="noopener noreferrer"
                  target="_blank"
                  href={"https://wa.me/?text=" + encodeURIComponent("Смотрим матч вместе? " + invite)}
                >
                  WhatsApp ↗
                </a>
                <a
                  className="ts-choice"
                  rel="noopener noreferrer"
                  target="_blank"
                  href={"https://t.me/share/url?url=" + encodeURIComponent(invite)}
                >
                  Telegram ↗
                </a>
              </div>
              {typeof navigator.share === "function" && (
                <button
                  className="match-action"
                  onClick={() => navigator.share({ url: invite, title: "Tifo Score" }).catch(() => {})}
                >
                  Поделиться
                </button>
              )}
              <p className="ts-muted">
                Приглашено · {data.referrals.invitedCount} &nbsp; Пришли ·{" "}
                {data.referrals.convertedCount}
              </p>
            </>
          )}
          {panel === "Поддержка" && (
            <>
              <p className="text-sm">Вопрос по монетам, карте или VIP? Напиши администратору{contact ? "" : " в чате своего клуба"}. Укажи номер карты и опиши, что произошло.</p>
              <div className="rounded-2xl bg-[#18181b] p-4 text-white">
                <div className="text-sm text-zinc-300">Номер карты</div>
                <b className="text-xl select-all">{data.user.cardCode}</b>
              </div>
              <p className="text-sm">Не отправляй пароль, QR-код или ссылку для входа.</p>
              {contact && (
                <a className="block rounded-2xl bg-[#ff601f] p-3 text-center font-bold text-black"
                  href={contact.href} target="_blank" rel="noopener noreferrer">
                  Написать в {contact.name} ↗
                </a>
              )}
            </>
          )}
          {panel === "Настройки" && (
            <>
              <div className="ts-list p-4">
                {editingName ? (
                  <form onSubmit={handleSaveName} className="mt-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={80}
                      className="min-w-0 w-full rounded-lg bg-black/45 px-2.5 py-1 text-xs font-bold text-white border border-white/25 focus:outline-none"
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
                    <div className="text-base font-extrabold text-white">{data.user.fullName}</div>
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
                <div className="text-xs text-white/75">{data.user.phoneDisplay}</div>
              </div>
              <details>
                <summary className="ts-choice">День рождения</summary>
                {/* Birthday Card (Stage 2) */}
                <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pink-500/15 text-pink-400">
                      <Cake className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">День рождения</h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                        Укажите дату рождения — в день рождения (±3 дня) мы поздравим вас и подарим{" "}
                        <b className="text-amber-300">+{data.birthday.bonusPoints} баллов</b>!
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
              </details>
              <details>
                <summary className="ts-choice">Личная ссылка для входа</summary>
                {/* Personal Magic Link Card */}
                <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                      <Link2 className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Личная ссылка на ваш кабинет</h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                        Откройте эту ссылку на другом телефоне — и сразу попадёте в свой кабинет с картой
                        и баллами. Не делитесь ей с посторонними.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/8 bg-[#0b0d12] px-3 py-2.5 text-[11px] font-mono text-zinc-300 truncate select-all">
                    {personalLink}
                  </div>

                  <div className="grid">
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
                  </div>

                  <button
                    type="button"
                    onClick={handleRotateLink}
                    className="w-full text-center text-[11px] font-semibold text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline"
                  >
                    Ссылка попала к чужим? Создать новую
                  </button>
                </div>
              </details>
              <details>
                <summary className="ts-choice">Пароль и вход</summary>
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
                      placeholder="8+ символов, буквы и цифры"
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
              </details>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#13161d] py-3 text-xs font-semibold text-zinc-400 transition hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                <span>Выйти из кабинета на этом устройстве</span>
              </button>
            </>
          )}
        </Panel>
      )}
    </AppShell>
  );
}
