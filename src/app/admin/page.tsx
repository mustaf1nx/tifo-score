"use client";

import { Coins } from "@/components/FanUI";
import { BrightonReport } from "@/components/BrightonReport";
import AdminMvp from "@/components/AdminMvp";
import { achievementDefaults, computeAchievements } from "@/lib/achievements";
import { VenueEditor, VenueFields } from "@/components/VenueFields";
import { AdminGamePicker } from "@/components/AdminGamePicker";
import { calendarTeam } from "@/lib/calendar";
import { MatchDraw } from "@/components/MatchDraw";
import { MatchGuests } from "@/components/MatchGuests";
import { matchTheme } from "@/lib/clubTheme";
import { RewardImageControl } from "@/components/RewardImageControl";
import { useCallback, useEffect, useState } from "react";
import "./admin.css";
import Link from "next/link";
import {
  AlertTriangle, Tickets,
  ChevronDown, CalendarDays, MapPin, ScanLine, Eye, EyeOff,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Copy,
  Crown,
  Database,
  Download,
  Gift,
  HelpCircle,
  History,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Trash2,
  Trophy,
  Unlock,
  Users,
  XCircle,
} from "lucide-react";
import { QrScannerWidget } from "@/components/QrScannerWidget";
import {
  AdminAccount,
  AdminAccountsCard,
  AdminAnalyticsPanel,
  AdminBirthday,
  AdminBirthdaysCard,
  AdminClub,
  AdminClubsCard,
  AdminGift,
  AdminPartner,
  AdminPartnerRedemption,
  AdminQuiz,
  AdminQuizzesPanel,
  AdminRedemption,
  AdminRewardsPanel,
  AdminVipPayment,
  AdminVipPaymentsCard,
} from "@/components/AdminStage2Panels";

interface AdminOverview {
  authenticated: true;
  currentAdmin: {
    id: number;
    username: string;
    displayName: string;
    role: "owner" | "scanner" | "partner" | "club";
  };
  adminUsers: AdminAccount[];
  stats: {
    totalUsers: number;
    cardsIssued: number;
    activeCheckins: number;
    totalPredictions: number;
    vipIntentCount: number;
    activeVipCount: number;
    pendingGiftsCount: number;
    pendingPaymentsCount: number;
    totalRevenueKzt: number;
  };
  visuals: Record<string,string>;
  clubs: AdminClub[];
  matches: Array<{
    id: number;
    club_id: number;
    home_team: string;
    away_team: string;
    tournament: string;
    location: string;
    map_url?: string | null;
    kickoff_at: string;
    status: string;
    predictions_locked: number;
    prediction_open: boolean;
    home_score: number | null;
    away_score: number | null;
    club_name: string;
    checkin_count: number;
    prediction_count: number;
    rsvp_count?: number;
    motm_poll?: {
      automatic: boolean; ready: boolean;
      id: number;
      candidates: string[];
      isOpen: boolean;
      pointsReward: number;
      votesCount: number;
    } | null;
  }>;
  users: Array<{
    id: number;
    fullName: string;
    phoneDisplay: string;
    cardNumber: number | null;
    cardCode: string | null;
    qrToken: string | null;
    personalLinkPath: string;
    cardIssuedAt: string | null;
    birthDate: string | null;
    vipStatus: "none" | "active" | "paused" | "expired";
    vipExpiresAt: string | null;
    vipPausedRemainingDays: number;
    isTest: boolean;
    createdAt: string;
    balance: number;
    attendanceCount: number;
    isVipIntent: boolean;
    clubs: Array<{ id: number; name: string; badge_text: string }>;
    predictions: Array<{ match_id: number; home_score: number; away_score: number; updated_at: string }>;
  }>;
  recentCheckins: Array<{
    id: number;
    user_id: number;
    match_id: number;
    scanned_at: string;
    cancelled_at: string | null;
    cancel_reason: string | null;
    full_name: string;
    card_code: string | null;
    home_team: string;
    away_team: string;
    points_awarded: number | null;
  }>;
  recentLedger: Array<{
    id: number;
    user_id: number;
    match_id: number | null;
    type: string;
    points: number;
    multiplier: number;
    note: string;
    created_at: string;
    voided_at: string | null;
    void_reason: string | null;
    full_name: string;
    card_code: string | null;
  }>;
  vipLeads: Array<{
    id: number;
    userId: number;
    fullName: string;
    phoneDisplay: string;
    cardCode: string | null;
    priceKzt: number;
    comment: string;
    createdAt: string;
  }>;
  gifts: AdminGift[];
  giftRedemptions: AdminRedemption[];
  partnerBonuses: AdminPartner[];
  quizzes: AdminQuiz[];
  upcomingBirthdays: AdminBirthday[];
  partnerRedemptions?: AdminPartnerRedemption[];
  analytics?: {
    retentionRate: number;
    returningFans: number;
    totalAttendees: number;
    totalRsvps: number;
  };
  vipPayments: AdminVipPayment[];
  settings: {
    points_attendance: number;
    points_outcome: number;
    points_exact_score: number;
    points_birthday: number;
    achievement_rewards: Record<string,number>;
    points_referral: number;
    vip_price_kzt: number;
    streak_enabled: boolean;
    streak_3_multiplier: number;
    streak_5_multiplier: number;
    kaspi_pay_url: string;
    kaspi_phone: string;
    support_telegram: string;
    telegram_chat_id: string;
  };
}

interface ScanBanner {
  status: "checked_in" | "already_checked_in" | "error";
  title: string;
  subtitle: string;
  checkinId?: number;
  vipStatus?: string;
  isBirthdayWindow?: boolean;
  pendingGifts?: Array<{ redemptionId: number; title: string; emoji: string }>;
}

let sharedAudioCtx: AudioContext | null = null;

function playBeep(kind: "ok" | "dup" | "err") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    const ctx = sharedAudioCtx;
    if (ctx.state === "suspended") void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.value = 0.12;

    if (kind === "ok") {
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(990, ctx.currentTime + 0.08);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } else if (kind === "dup") {
      osc.frequency.setValueAtTime(420, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.22);
    } else {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    }
  } catch {
    // ignore audio block
  }
}

function formatTs(raw: string): string {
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

const matchField = "mt-1 block w-full min-w-0 rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-base text-white [color-scheme:dark] sm:text-sm";

export default function AdminPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loginUsername, setLoginUsername] = useState("admin");
  const [showPassword, setShowPassword] = useState(false);
  const [pin, setPin] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<
    "scanner" | "draws" | "matches" | "clubs" | "users" | "rewards" | "quizzes" | "analytics" | "ledger" | "admins" | "settings"
  >("scanner");
  const [drawMatchId, setDrawMatchId] = useState<number | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<number>(0);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanBanner, setScanBanner] = useState<ScanBanner | null>(null);
  const [userQuery, setUserQuery] = useState("");

  // Match score inputs keyed by matchId
  const [scoreInputs, setScoreInputs] = useState<
    Record<number, { home: string; away: string }>
  >({});
  const [matchMessage, setMatchMessage] = useState<string | null>(null);

  // New match form
  const [showNewMatch, setShowNewMatch] = useState(false);
  const [creating, setCreating] = useState(false);
  const blankMatch = {
    clubId: 1,
    homeTeam: "",
    awayTeam: "",
    tournament: "Премьер-лига",
    date: "",
    time: "",
    needsTime: false,
  };
  const [newMatch, setNewMatch] = useState(blankMatch);
  const kickoffAt = newMatch.date && newMatch.time ? newMatch.date + "T" + newMatch.time + ":00+05:00" : "";
  const [venueOverride, setVenueOverride] = useState<{location: string; mapUrl: string} | null>(null);
  const newClub = data?.clubs.find(c => c.id === newMatch.clubId) ?? data?.clubs[0];
  const newClubId = newClub?.id;
  // The overview orders matches by kickoff_at DESC, id DESC.
  const previousMatch = showNewMatch && data?.matches.find(m =>
    m.club_id === newClubId && m.location?.trim() &&
    (!newMatch.date || Date.parse(m.kickoff_at) < Date.parse(kickoffAt || newMatch.date + "T00:00:00+05:00"))
  );
  const newVenue = venueOverride ?? {
    location: previousMatch ? previousMatch.location : "",
    mapUrl: previousMatch ? previousMatch.map_url ?? "" : "",
  };

  // Editable settings form
  const [settingsForm, setSettingsForm] = useState({
    points_attendance: "10",
    points_outcome: "3",
    points_exact_score: "10",
    points_birthday: "20",
    achievement_rewards: {...achievementDefaults} as Record<string,number|string>,
    points_referral: "10",
    vip_price_kzt: "4990",
    streak_enabled: false,
    streak_3_multiplier: "1.5",
    streak_5_multiplier: "2",
    kaspi_pay_url: "",
    kaspi_phone: "",
    support_telegram: "",
    telegram_chat_id: "",
  });
  const [partnerResult, setPartnerResult] = useState<{
    vipActive: boolean;
    fullName: string;
    cardCode: string | null;
    usedTodayCount: number;
    code: string;
    recorded: boolean;
  } | null>(null);


  const [settingsSaved, setSettingsSaved] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [adjustModal, setAdjustModal] = useState<{
    userId: number;
    fullName: string;
    points: string;
    note: string;
  } | null>(null);

  const notify = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 3500);
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setTab("scanner");
        setData(null);
        return;
      }
      if (res.ok) {
        const json = (await res.json()) as AdminOverview;
        setData(json);
        setSelectedMatchId(prev => {
          const now = Date.now();
          const open = json.matches.filter(m => ["live","scheduled"].includes(m.status));
          if (open.some(m => m.id === prev)) return prev;
          const distance = (m: typeof open[number]) => Math.abs(Date.parse(m.kickoff_at) - now);
          open.sort((a,b) => Number(b.status === "live") - Number(a.status === "live") || distance(a) - distance(b));
          return open[0]?.id ?? json.matches[0]?.id ?? 0;
        });
        if (json.matches.length > 0) {
          setScoreInputs((prev) => {
            const next = { ...prev };
            for (const m of json.matches) {
              if (!next[m.id]) {
                next[m.id] = {
                  home: m.home_score !== null ? String(m.home_score) : "",
                  away: m.away_score !== null ? String(m.away_score) : "",
                };
              }
            }
            return next;
          });
        }
        setSettingsForm({
          points_attendance: String(json.settings.points_attendance),
          points_outcome: String(json.settings.points_outcome),
          points_exact_score: String(json.settings.points_exact_score),
          points_birthday: String(json.settings.points_birthday ?? 20),
          achievement_rewards: {...achievementDefaults,...json.settings.achievement_rewards},
          points_referral: String(json.settings.points_referral ?? 10),
          vip_price_kzt: String(json.settings.vip_price_kzt),
          streak_enabled: json.settings.streak_enabled,
          streak_3_multiplier: String(json.settings.streak_3_multiplier),
          streak_5_multiplier: String(json.settings.streak_5_multiplier),
          kaspi_pay_url: json.settings.kaspi_pay_url ?? "",
          kaspi_phone: json.settings.kaspi_phone ?? "",
          support_telegram: json.settings.support_telegram ?? "",
          telegram_chat_id: json.settings.telegram_chat_id ?? "",
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: loginUsername, password: pin }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLoginError(json.error || "Ошибка входа");
        return;
      }
      setPin("");
      setShowPassword(false);
      await loadOverview();
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setTab("scanner");
    setShowPassword(false);
    setData(null);
    window.location.reload();
  }

  async function handlePartnerVerify(code: string, record = false) {
    setScanBusy(true);
    try {
      const res = await fetch("/api/partner/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, record, bonusNote: "Скидка VIP-партнёра" }),
      });
      const json = await res.json();
      if (!res.ok) {
        playBeep("err");
        notify("err", json.error || "Карта не найдена");
        setPartnerResult(null);
        return;
      }
      playBeep(json.vipActive ? "ok" : "dup");
      setPartnerResult({
        vipActive: json.vipActive,
        fullName: json.member.fullName,
        cardCode: json.member.cardCode,
        usedTodayCount: json.usedTodayCount,
        code,
        recorded: Boolean(json.recorded),
      });
      if (json.recorded) {
        notify("ok", "Списание VIP-скидки зафиксировано!");
        await loadOverview();
      }
    } finally {
      setScanBusy(false);
    }
  }

  async function handleTestTelegram() {
    const res = await fetch("/api/admin/telegram/test", { method: "POST" });
    const json = await res.json();
    if (res.ok) notify("ok", "Тестовое сообщение отправлено в Telegram!");
    else notify("err", json.error || "Telegram не настроен");
  }

  async function handleScan(code: string) {
    if (data?.currentAdmin?.role === "partner") {
      await handlePartnerVerify(code, false);
      return;
    }
    if (!activeMatch || activeMatch.status === "finished") {
      notify("err", "Для отметки выберите незавершённый матч");
      return;
    }
    setScanBusy(true);
    try {
      const res = await fetch("/api/admin/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, matchId: selectedMatchId }),
      });
      const json = await res.json();
      if (!res.ok) {
        playBeep("err");
        if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
        setScanBanner({
          status: "error",
          title: res.status === 409 ? "Отметка закрыта" : "Карта не найдена",
          subtitle: json.error || `Код: ${code}`,
        });
        return;
      }

      if (json.status === "checked_in") {
        playBeep("ok");
        if (navigator.vibrate) navigator.vibrate(80);
        setScanBanner({
          status: "checked_in",
          title: `Отмечен! +${json.pointsAwarded} Tifo Coins · ${json.member.fullName}`,
          subtitle: data?.currentAdmin?.role==="club" ? json.member.cardCode || "Без карты" : `${json.member.cardCode || "Без карты"} · Баланс: ${json.balance} Tifo Coins${
            json.multiplier > 1 ? ` · Серия ×${json.multiplier}` : ""
          }`,
          checkinId: json.checkinId,
          vipStatus: json.member.vipStatus,
          isBirthdayWindow: json.member.isBirthdayWindow,
          pendingGifts: json.member.pendingGifts ?? [],
        });
      } else if (json.status === "already_checked_in") {
        playBeep("dup");
        if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
        setScanBanner({
          status: "already_checked_in",
          title: `Уже отмечен · ${json.member.fullName}`,
          subtitle: `Отметка была в ${formatTs(json.scannedAt)}. Повторно Tifo Coins не начислены.`,
          checkinId: json.checkinId,
          vipStatus: json.member.vipStatus,
          isBirthdayWindow: json.member.isBirthdayWindow,
          pendingGifts: json.member.pendingGifts ?? [],
        });
      }

      await loadOverview();
    } finally {
      setScanBusy(false);
    }
  }

  async function handleCancelCheckin(checkinId: number) {
    if (!window.confirm("Отменить эту отметку и списать начисленные за неё Tifo Coins?")) {
      return;
    }
    const res = await fetch(`/api/admin/checkins/${checkinId}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Отменено администратором" }),
    });
    if (!res.ok) { notify("err", (await res.json()).error || "Операция отклонена"); return; }
    setScanBanner(null);
    await loadOverview();
  }

  async function handleVoidLedger(ledgerId: number) {
    if (!window.confirm("Отменить это начисление Tifo Coins?")) return;
    const res = await fetch(`/api/admin/ledger/${ledgerId}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Отменено в журнале администратором" }),
    });
    if (!res.ok) { notify("err", (await res.json()).error || "Операция отклонена"); return; }
    await loadOverview();
  }

  async function handleDeleteUser(userId: number, fullName: string) {
    if (
      !window.confirm(
        `Удалить участника «${fullName}»? Аккаунты с историей защищены.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/users/${userId}`, { method: "DELETE" });
    if (!res.ok) { notify("err", (await res.json()).error || "Операция отклонена"); return; }
    await loadOverview();
  }

  async function handleSubmitAdjustModal(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustModal) return;
    const points = Number(adjustModal.points.replace(",", "."));
    if (!Number.isFinite(points) || points === 0) {
      notify("err", "Введите число Tifo Coins (например, 5 или -3)");
      return;
    }
    const res = await fetch(`/api/admin/users/${adjustModal.userId}/adjust`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ points, note: adjustModal.note.trim() }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Ошибка начисления");
      return;
    }
    notify("ok", `Баланс «${adjustModal.fullName}» обновлён (${points > 0 ? "+" : ""}${points} Tifo Coins)`);
    setAdjustModal(null);
    await loadOverview();
  }

  async function handleIssueGiftFromScanner(redemptionId: number) {
    const res = await fetch(`/api/admin/gifts/redemptions/${redemptionId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "issued", note: "Выдан на входе (сканер)" }),
    });
    if (res.ok) {
      notify("ok", "Подарок отмечен как выданный ✓");
      setScanBanner((prev) =>
        prev
          ? {
              ...prev,
              pendingGifts: (prev.pendingGifts ?? []).filter(
                (g) => g.redemptionId !== redemptionId
              ),
            }
          : null
      );
      await loadOverview();
    }
  }

  async function handleDeleteMatch(matchId: number, label: string) {
    if (!window.confirm(`Удалить матч «${label}»? Матчи с активностью защищены.`)) return;
    const res = await fetch(`/api/admin/matches/${matchId}`, { method: "DELETE" });
    if (!res.ok) { notify("err", (await res.json()).error || "Операция отклонена"); return; }
    notify("ok", `Матч «${label}» удалён`);
    await loadOverview();
  }

  async function handleGenerateResetLink(userId: number, fullName: string) {
    const res = await fetch(`/api/admin/users/${userId}/reset-link`, {
      method: "POST",
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Не удалось создать ссылку сброса");
      return;
    }
    const fullUrl = `${window.location.origin}${json.resetPath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      notify("ok", `Одноразовая ссылка сброса пароля для «${fullName}» скопирована!`);
    } catch {
      window.prompt(`Одноразовая ссылка сброса для ${fullName} (24ч):`, fullUrl);
    }
  }

  async function handleUserVip(
    userId: number,
    action: "activate" | "extend" | "pause" | "resume" | "cancel"
  ) {
    const res = await fetch(`/api/admin/users/${userId}/vip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, days: 30 }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      notify("err", json.error || "Не удалось обновить VIP");
      return;
    }
    notify("ok", action === "cancel" ? "VIP снят" : "Статус VIP обновлён");
    await loadOverview();
  }

  async function handleCleanupTestUsers() {
    if (
      !window.confirm(
        "Удалить участников с пометкой «Тест» без истории операций?"
      )
    ) {
      return;
    }
    const res = await fetch("/api/admin/users/cleanup-test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const json = await res.json();
    notify("ok", `Удалено тестовых участников: ${json.deletedCount ?? 0} · Сохранено с историей: ${json.skipped ?? 0}`);
    await loadOverview();
  }

  async function handleSettleScore(matchId: number) {
    const inp = scoreInputs[matchId];
    if (!inp || inp.home === "" || inp.away === "") {
      setMatchMessage("Укажите оба значения счёта (например, 2 и 1)");
      return;
    }
    setMatchMessage(null);
    const res = await fetch(`/api/admin/matches/${matchId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "settle_score",
        homeScore: Number(inp.home),
        awayScore: Number(inp.away),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMatchMessage(json.error || "Ошибка расчёта");
      return;
    }
    const s = json.summary;
    setMatchMessage(
      `Счёт ${s.homeScore}:${s.awayScore} сохранён! Проверено прогнозов: ${s.predictionsEvaluated} · Точный счёт: ${s.exactCount} · Исход: ${s.outcomeCount} · Начислено Tifo Coins: ${s.totalPointsAwarded}`
    );
    await loadOverview();
  }

  async function handleTogglePredictionsLock(matchId: number, lock: boolean) {
    await fetch(`/api/admin/matches/${matchId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        predictionsLocked: lock,
        status: lock ? "live" : "scheduled",
      }),
    });
    await loadOverview();
  }

  async function handleCreateMatch(e: React.FormEvent) {
    e.preventDefault();
    if (creating || !newClubId || !kickoffAt) return;
    setCreating(true);
    try {
      const { homeTeam, awayTeam, tournament } = newMatch;
      const res = await fetch("/api/admin/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homeTeam, awayTeam, tournament, kickoffAt, clubId: newClubId, ...newVenue }),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        notify("err", error.error || "Не удалось создать матч");
        return;
      }
      setShowNewMatch(false);
      setVenueOverride(null);
      setNewMatch({ ...blankMatch, clubId: newClubId });
      await loadOverview();
    } catch {
      notify("err", "Нет подтверждения. Проверьте список матчей перед повторной отправкой.");
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsSaved(false);
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        points_attendance: Number(settingsForm.points_attendance),
        points_outcome: Number(settingsForm.points_outcome),
        points_exact_score: Number(settingsForm.points_exact_score),
        points_birthday: Number(settingsForm.points_birthday),
        achievement_rewards: Object.fromEntries(Object.entries(settingsForm.achievement_rewards).map(([id,n])=>[id,Number(n)])),
        points_referral: Number(settingsForm.points_referral),
        vip_price_kzt: Number(settingsForm.vip_price_kzt),
        streak_enabled: settingsForm.streak_enabled,
        streak_3_multiplier: Number(settingsForm.streak_3_multiplier),
        streak_5_multiplier: Number(settingsForm.streak_5_multiplier),
        kaspi_pay_url: settingsForm.kaspi_pay_url,
        kaspi_phone: settingsForm.kaspi_phone,
        support_telegram: settingsForm.support_telegram,
        telegram_chat_id: settingsForm.telegram_chat_id,
      }),
    });
    if (res.ok) {
      setSettingsSaved(true);
      notify("ok", "Настройки платформы сохранены!");
      await loadOverview();
    } else {
      notify("err",(await res.json().catch(()=>null))?.error || "Не удалось сохранить настройки");
    }
  }

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0a0b0e] flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#da291c]" />
      </div>
    );
  }

  // Strict Admin Auth Gate (Checklist #6)
  if (!data) {
    return (
      <main className="ops ops-login">
        <div className="ops-entry">
          <section className="ops-photo" aria-label="Tifo Score">
            <span className="ts-logo" />
            <div><span className="ops-kicker">Tifo Score · Команда</span>
            <p>За кулисами<br/>матча</p></div>
          </section>
          <section className="ops-signin">
            <div className="ops-kicker"><Shield size={15}/> Для сотрудников</div>
            <h1>Вход в админку</h1>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="employee" className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Логин
                </label>
                <input
                  type="text"
                  id="employee" autoComplete="username"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-4 py-3 text-sm font-semibold text-white focus:border-[#da291c] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="pass" className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Пароль
                </label>
                <div className="ops-pass"><input id="pass" type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Введите пароль"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-4 py-3 text-sm font-semibold text-white focus:border-[#da291c] focus:outline-none"
                />
                <button type="button" aria-label={showPassword?"Скрыть пароль":"Показать пароль"} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
              </div>

              {loginError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full rounded-2xl bg-[#da291c] py-3.5 text-sm font-bold text-white shadow-lg shadow-red-950/40 transition active:scale-[0.98] disabled:opacity-60"
              >
                {loggingIn ? "Проверяем..." : "Войти"}
              </button>
            </form>
            <Link href="/"><ArrowLeft size={16}/> На сайт болельщиков</Link>
          </section>
        </div>
      </main>
    );
  }

  const filteredUsers = data.users.filter((u) => {
    const q = userQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.phoneDisplay.toLowerCase().includes(q) ||
      (u.cardCode || "").toLowerCase().includes(q)
    );
  });

  const activeMatch = data.matches.find((m) => m.id === selectedMatchId);
  const drawMatch = data.matches.find(m => m.id === drawMatchId) ?? activeMatch;
  const role = data.currentAdmin?.role ?? "scanner";
  const isOwner = role === "owner";
  const manager = isOwner || role === "club";
  type FanPrediction = (typeof data.users)[number]["predictions"][number] & {
    id: number;
    name: string;
    card: string | null;
  };
  const predictionsByMatch = new Map<number, FanPrediction[]>();
  if (manager && tab === "matches") {
    for (const user of data.users) {
      for (const p of user.predictions) {
        const rows = predictionsByMatch.get(p.match_id) ?? [];
        rows.push({ ...p, id: user.id, name: user.fullName, card: user.cardCode });
        predictionsByMatch.set(p.match_id, rows);
      }
    }
  }
  const isPartner = role === "partner";

  const menu = [
    {id:"scanner", label:isPartner?"Проверка VIP":"QR-сканер", icon:ScanLine, count:0},
    {id:"draws", label:"Розыгрыши", icon:Tickets, count:0},
    {id:"matches", label:"Матчи и счёт", icon:Trophy, count:0},
    {id:"users", label:"Участники", icon:Users, count:data.users.length},
    {id:"rewards", label:"Подарки и партнёры", icon:Gift, count:data.stats.pendingGiftsCount},
    {id:"quizzes", label:"Квизы", icon:HelpCircle, count:0},
    {id:"analytics", label:"Аналитика", icon:BarChart3, count:0},
    {id:"ledger", label:"Журнал", icon:History, count:0},
    {id:"clubs",label:"Сообщества",icon:Users,count:0},
    {id:"admins", label:"Администраторы", icon:Shield, count:0},
    {id:"settings", label:"VIP и правила", icon:Settings, count:data.stats.pendingPaymentsCount}
  ] as const;
  const sections = menu.filter(item=>isOwner || ["scanner","matches","analytics","users","quizzes","draws"].includes(item.id));
  const current = sections.find(item=>item.id===tab) ?? sections[0];
  const openSection = (id:typeof tab) => {
    if (id === "draws") setDrawMatchId(selectedMatchId);
    setTab(id);
    window.scrollTo(0,0);
  };
  const roleName = role==="club"?data.clubs[0]?.name:isOwner ? "Владелец" : isPartner ? "Партнёр" : "Сканер";
  const stats = [
    ["Участники",data.stats.totalUsers, "С картой · "+data.stats.cardsIssued,Users],
    ["Отметки",activeMatch?.checkin_count ?? data.stats.activeCheckins, "На входе",ScanLine],
    ["Прогнозы",activeMatch?.prediction_count ?? data.stats.totalPredictions, "На матч", Trophy],
    ["VIP",data.stats.activeVipCount,"Заявки · "+data.stats.vipIntentCount,Crown]
  ] as const;
  return (
    <div className="ops ops-dashboard">
      <header className="ops-top">
        <div>
          <Link href="/" className="ts-logo" aria-label="Tifo Score · На сайт"/>
          <span className="ops-divider"/>
          <span className="ops-role">{roleName}</span>
          {data.currentAdmin?.displayName !== roleName && <span className="ops-person">{data.currentAdmin?.displayName || data.currentAdmin?.username}</span>}
          <div className="ops-tools">
            <button onClick={loadOverview} title="Обновить данные" aria-label="Обновить данные"><RefreshCw size={17}/></button>
            {isOwner && <>
              <a href="/api/admin/backup" title="Скачать резервную копию базы" aria-label="Скачать резервную копию базы"><Database size={17}/><span>Бэкап</span></a>
              <a href={`/api/admin/export?matchId=${selectedMatchId}`} title="Скачать итоги матча" aria-label="Скачать итоги матча"><Download size={17}/><span>CSV</span></a>
            </>}
            <button onClick={handleLogout} title="Выйти из админки" aria-label="Выйти из админки"><LogOut size={17}/></button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-16 right-4 z-50 max-w-xs rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl backdrop-blur-md ${
            toast.type === "ok"
              ? "border-emerald-500/40 bg-emerald-950/90 text-emerald-100"
              : "border-red-500/40 bg-red-950/90 text-red-100"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Points Adjustment Modal */}
      {adjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitAdjustModal}
            className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-3xl border border-white/15 bg-[#13161d] p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-extrabold text-white">
                Корректировка Tifo Coins
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Участник: <b className="text-white">{adjustModal.fullName}</b>
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { pts: "5", label: "+5 Квиз" },
                { pts: "10", label: "+10 Бонус" },
                { pts: "-10", label: "−10 Ошибка" },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    setAdjustModal({ ...adjustModal, points: p.pts, note: p.label })
                  }
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:bg-white/10"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              <input
                type="number"
                step="0.5"
                required
                value={adjustModal.points}
                onChange={(e) =>
                  setAdjustModal({ ...adjustModal, points: e.target.value })
                }
                placeholder="Tifo Coins (например, 5 или -10)"
                className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-sm font-bold text-white"
              />
              <input
                type="text"
                required
                value={adjustModal.note}
                onChange={(e) =>
                  setAdjustModal({ ...adjustModal, note: e.target.value })
                }
                placeholder="Причина (видна в истории участника)"
                className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustModal(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-zinc-300"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#da291c] px-4 py-2 text-xs font-bold text-white"
              >
                Применить
              </button>
            </div>
          </form>
        </div>
      )}

      <div className={manager?"ops-layout":"ops-layout compact"}>
        {manager && <nav className="ops-nav" aria-label="Разделы админки">
          {sections.map(({id,label,icon:Icon,count})=>
            <button key={id} aria-current={tab===id?"page":undefined} onClick={()=>openSection(id)}>
              <Icon size={19}/>{label}{count>0 && <small>{count}</small>}
            </button>)}
        </nav>}
        <main className="ops-main">
          <div className="ops-heading">
            <h1>{current.label}</h1>
            {manager && <label className="ops-menu">Разделы <ChevronDown size={16}/>
              <select aria-label="Разделы админки" value={tab} onChange={e=>openSection(e.target.value as typeof tab)}>
                {sections.map(({id,label,count})=><option value={id} key={id}>{label}{count?" · "+count:""}</option>)}
              </select>
            </label>}
          </div>
          {role==="club" && tab==="analytics" && <>
            <p className="mb-3 font-bold text-orange-400">{data.clubs[0]?.name} · За всё время</p>
            <div className="grid grid-cols-2 gap-3">
            {[
             ["Участники",data.users.length],
             ["Матчи",data.matches.length],
             ["Посещения",data.matches.reduce((n,m)=>n+m.checkin_count,0)],
             ["Прогнозы",data.matches.reduce((n,m)=>n+m.prediction_count,0)],
             ["Квизы и опросы",data.quizzes.length],
             ["Ответы",data.quizzes.reduce((n,q)=>n+Number(q.submissions_count||0),0)]
            ].map(([key,value])=><article key={key} className="rounded-2xl bg-white/5 p-4"><strong className="block text-2xl">{value}</strong><span className="text-zinc-300 text-sm">{key}</span></article>)}
            </div>
          </>}
          {isOwner && tab==="analytics" && <div className="ops-stats">
            {stats.map(([label,value,note,Icon])=><div key={label}><span><Icon size={16}/>{label}</span><strong>{value}</strong><small>{note}</small></div>)}
          </div>}

        {manager && tab === "draws" && (
          drawMatch ? (
            <div className="space-y-4">
              <section className="ops-match">
                <div className="ops-game" style={matchTheme(data.visuals, drawMatch.id, drawMatch.club_id)}>
                  <div className="ops-meta">
                    <span><CalendarDays size={15}/>{formatTs(drawMatch.kickoff_at)} · Алматы</span>
                    <label className="ops-menu">Выбрать матч <ChevronDown size={15}/>
                      <select aria-label="Матч для розыгрыша" value={drawMatch.id}
                        onChange={e => setDrawMatchId(Number(e.target.value))}>
                        {data.matches.map(m => (
                          <option key={m.id} value={m.id}>{m.status === "finished" ? "Завершён · " : ""}{formatTs(m.kickoff_at)} · {m.home_team} — {m.away_team} · {m.club_name}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <h2>{drawMatch.home_team} <span>—</span> {drawMatch.away_team}</h2>
                  <div className="ops-location">{drawMatch.club_name}</div>
                </div>
              </section>
              <MatchDraw key={drawMatch.id} match={drawMatch} expanded />
            </div>
          ) : <p>Сначала создайте матч в разделе «Матчи и счёт».</p>
        )}

        {/* TAB 1: QR SCANNER (owner / scanner / partner) */}
        {tab === "scanner" && (
          <div className="space-y-4">
            {isPartner ? (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-100">
                <b>Режим партнёра:</b> отсканируйте QR-код болельщика, чтобы проверить
                активность VIP-подписки и зафиксировать использование скидки.
              </div>
            ) : (
              <section className="ops-match">
                <div className="ops-game" style={activeMatch && matchTheme(data.visuals, activeMatch.id, activeMatch.club_id)}>
                  <div className="ops-meta">
                    {activeMatch && <span><CalendarDays size={15}/>{formatTs(activeMatch.kickoff_at)} · Алматы</span>}
                    <label className="ops-menu">Выбрать матч <ChevronDown size={15}/>
                      <select disabled={!data.matches.length || scanBusy} aria-label="Матч для отметки посещения" value={selectedMatchId}
                        onChange={e=>{setSelectedMatchId(Number(e.target.value));setScanBanner(null)}}>
                        {data.matches.map(m=><option key={m.id} value={m.id}>{formatTs(m.kickoff_at)} · {m.home_team} — {m.away_team} · {m.club_name}</option>)}
                      </select>
                    </label>
                  </div>
                  {activeMatch ? <>
                    {activeMatch.status === "finished" && <b className="text-orange-400">Матч завершён · отметки закрыты</b>}
                    <h2>{activeMatch.home_team} <span>—</span> {activeMatch.away_team}</h2>
                    <div className="ops-location"><MapPin size={16}/>{activeMatch.location || activeMatch.club_name}</div>
                  </> : <h2>Нет доступных матчей</h2>}
                </div>
                {activeMatch && <div className="ops-score">
                  {manager && <span><b>{activeMatch.rsvp_count ?? 0}</b>Собираются</span>}
                  <span><b>{activeMatch.checkin_count}</b>На входе</span>
                  {manager && <span><b>{activeMatch.prediction_count}</b>Прогнозы</span>}
                </div>}
                {manager && activeMatch && <MatchGuests key={activeMatch.id} match={activeMatch} />}
              </section>
            )}

            {isPartner && partnerResult && (
              <div
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  partnerResult.vipActive
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-100"
                    : "border-red-500/40 bg-red-500/15 text-red-100"
                }`}
              >
                <div className="text-base font-black">
                  {partnerResult.vipActive
                    ? "👑 VIP АКТИВЕН — скидка доступна!"
                    : "✗ VIP не активен"}
                </div>
                <div className="text-xs">
                  {partnerResult.fullName} ({partnerResult.cardCode || "без карты"}) ·
                  Использовано за 24ч: <b>{partnerResult.usedTodayCount}</b>
                </div>
                {partnerResult.vipActive && !partnerResult.recorded && (
                  <button
                    type="button"
                    onClick={() => handlePartnerVerify(partnerResult.code, true)}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                  >
                    Отметить использование скидки ✓
                  </button>
                )}
              </div>
            )}

            {/* Live Scan Result Banner */}
            {scanBanner && (
              <div
                className={`flex items-start justify-between gap-3 rounded-2xl border p-4 ${
                  scanBanner.status === "checked_in"
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-100"
                    : scanBanner.status === "already_checked_in"
                    ? "border-amber-400/40 bg-amber-500/15 text-amber-100"
                    : "border-red-500/40 bg-red-500/15 text-red-100"
                }`}
              >
                <div className="flex items-start gap-3">
                  {scanBanner.status === "checked_in" ? (
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
                  ) : scanBanner.status === "already_checked_in" ? (
                    <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
                  ) : (
                    <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-400" />
                  )}
                  <div>
                    <div className="text-sm font-extrabold">
                      {scanBanner.title}
                    </div>
                    <div className="mt-0.5 text-xs opacity-90">
                      {scanBanner.subtitle}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {scanBanner.vipStatus === "active" && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black text-black">
                          👑 VIP АКТИВЕН
                        </span>
                      )}
                      {scanBanner.isBirthdayWindow && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-pink-500 px-2 py-0.5 text-[10px] font-black text-white">
                          🎂 ИМЕНИННИК!
                        </span>
                      )}
                    </div>
                    {scanBanner.pendingGifts && scanBanner.pendingGifts.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 rounded-xl bg-black/30 p-2.5">
                        {scanBanner.pendingGifts.map((g) => (
                          <div
                            key={g.redemptionId}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-bold text-amber-200">
                              {g.emoji} Ждёт подарок: {g.title}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleIssueGiftFromScanner(g.redemptionId)}
                              className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                            >
                              Выдать ✓
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {scanBanner.checkinId && (
                  <button
                    type="button"
                    onClick={() => handleCancelCheckin(scanBanner.checkinId!)}
                    className="shrink-0 rounded-lg bg-black/30 px-2.5 py-1.5 text-[11px] font-bold hover:bg-black/50"
                  >
                    Отменить
                  </button>
                )}
              </div>
            )}

            <div className={isPartner?"ops-scan partner":"ops-scan"}>
            {(isPartner || (activeMatch && activeMatch.status !== "finished")) && <QrScannerWidget onCodeDetected={handleScan} busy={scanBusy} />}
            {!isPartner && <div className="ops-feed">

            {/* Recent Checkins Feed */}
            <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-white">
                Последние отметки
              </h3>
              {data.recentCheckins.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500">
                  Отметки появятся после первого сканирования
                </div>
              ) : (
                <div className="divide-y divide-white/8">
                  {data.recentCheckins.slice(0, 20).map((ch) => {
                    const cancelled = Boolean(ch.cancelled_at);
                    return (
                      <div
                        key={ch.id}
                        className={`flex items-center justify-between gap-3 py-2.5 ${
                          cancelled ? "opacity-50" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-xs font-bold ${
                                cancelled ? "line-through text-zinc-400" : "text-white"
                              }`}
                            >
                              {ch.full_name}
                            </span>
                            {ch.card_code && (
                              <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                                {ch.card_code}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-zinc-400">
                            {formatTs(ch.scanned_at)} · {ch.home_team} —{" "}
                            {ch.away_team}
                            {cancelled ? " · ОТМЕНЕНО" : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-xs font-black ${
                              cancelled ? "line-through text-zinc-500" : "text-emerald-400"
                            }`}
                          >
                            <Coins amount={ch.points_awarded ?? 0} plus/>
                          </span>
                          {!cancelled && (
                            <button
                              type="button"
                              onClick={() => handleCancelCheckin(ch.id)}
                              className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-500/20"
                            >
                              Отменить
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </div>}
            </div>
          </div>
        )}

        {/* TAB 2: MATCHES & SCORE SETTLEMENT */}
        {isOwner && tab==="clubs" && <div className="space-y-4">
          <AdminClubsCard owner={isOwner} clubs={data.clubs} visuals={data.visuals} onReload={loadOverview} onNotify={notify}/>
          {!!data.matches.length && <details className="visual-settings">
            <summary>Фон отдельного матча</summary>
            {data.matches.map(m=><div key={m.id}>
                  <details className="visual-settings">
                    <summary>{m.home_team} — {m.away_team} · {formatTs(m.kickoff_at)} · {data.visuals["match-bg-"+m.id] ? "Свой" : data.visuals["club-bg-"+m.club_id] ? "От клуба" : "Стандартный"}</summary>
                    <RewardImageControl kind="match-bg" id={m.id} name={m.home_team+" — "+m.away_team}
                      url={data.visuals["match-bg-"+m.id]} fallback={data.visuals["club-bg-"+m.club_id] || "/stands.webp"} onSaved={loadOverview} />
                    <p>Только для этой игры. JPG, PNG или WebP до 10 МБ · 16:9</p>
                  </details>
            </div>)}
          </details>}
        </div>}
        {manager && tab === "matches" && (
          <div className="space-y-4">
            {isOwner && <><ResultCheck /><BrightonReport /></>}
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-300">{role==="club" ? data.clubs[0]?.name : "Все матчи"}</h2>
              <button
                type="button"
                onClick={() => {
                  setVenueOverride(null);
                  setShowNewMatch((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/15"
              >
                <Plus className="h-4 w-4" />
                Новый матч
              </button>
            </div>

            {matchMessage && (
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-xs font-semibold text-emerald-200">
                {matchMessage}
              </div>
            )}

            {showNewMatch && (
              <form
                onSubmit={handleCreateMatch}
                className="rounded-3xl border border-white/12 bg-[#13161d] p-4 space-y-3"
              >
                <div className="text-sm font-bold">Добавить матч</div>
                <fieldset disabled={creating} className="min-w-0 space-y-3">
                  <label className="block text-xs font-semibold text-zinc-300">Сообщество
                    <select
                      aria-label="Сообщество"
                      value={newClubId ?? ""}
                      required
                      onChange={(e) => {
                        setVenueOverride(null);
                        setNewMatch({ ...blankMatch, clubId: Number(e.target.value) });
                      }}
                      className={matchField}
                    >
                      {data.clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  {newClub && <AdminGamePicker key={newClub.id + "-" + calendarTeam(newClub)}
                    clubId={newClub.id} team={calendarTeam(newClub)} existing={data.matches}
                    onPick={g => {
                      const local = new Date(Date.parse(g.date) + 5 * 3600000).toISOString();
                      setNewMatch({clubId:newClub.id, homeTeam:g.home, awayTeam:g.away, tournament:g.league,
                        date:(g.timed ? local : g.date).slice(0,10), time:g.timed ? local.slice(11,16) : "",
                        needsTime: !g.timed});
                    }}
                  />}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="min-w-0 text-xs font-semibold text-zinc-300">Хозяева
                    <input required placeholder="Хозяева" className={matchField} value={newMatch.homeTeam}
                      onChange={e => setNewMatch({...newMatch, homeTeam:e.target.value})}/>
                  </label>
                  <label className="min-w-0 text-xs font-semibold text-zinc-300">Гости
                    <input required placeholder="Гости" className={matchField} value={newMatch.awayTeam}
                      onChange={e => setNewMatch({...newMatch, awayTeam:e.target.value})}/>
                  </label>
                  <label className="min-w-0 text-xs font-semibold text-zinc-300 sm:col-span-2">Турнир
                    <input required placeholder="Турнир" className={matchField} value={newMatch.tournament}
                      onChange={e => setNewMatch({...newMatch,tournament:e.target.value})}/>
                  </label>
                  <label className="min-w-0 text-xs font-semibold text-zinc-300">Дата
                    <input type="date" required className={matchField} value={newMatch.date}
                      onChange={e => setNewMatch({...newMatch,date:e.target.value})}/>
                  </label>
                  <label className="min-w-0 text-xs font-semibold text-zinc-300">Время Алматы
                    <input type="time" required className={matchField} value={newMatch.time}
                      onChange={e => setNewMatch({...newMatch,time:e.target.value})}/>
                  </label>
                  {newMatch.needsTime && !newMatch.time && <p className="sm:col-span-2 text-xs text-amber-200">
                    Время начала уточняется. Проверьте дату и укажите время Алматы вручную.
                  </p>}
                  {previousMatch && (
                    <div className="venue-source sm:col-span-2 text-xs text-zinc-300">
                      {venueOverride ? (
                        <button type="button" className="py-1 font-bold text-orange-400" onClick={() => setVenueOverride(null)}>
                          Вернуть место прошлого матча
                        </button>
                      ) : (
                        <>Место из матча «{previousMatch.home_team} — {previousMatch.away_team}»</>
                      )}
                    </div>
                  )}
                  <VenueFields value={newVenue} onChange={setVenueOverride} />
                  {previousMatch && previousMatch.map_url && newVenue.mapUrl === previousMatch.map_url &&
                    newVenue.location.trim() !== previousMatch.location.trim() && (
                      <p className="sm:col-span-2 text-xs text-amber-300">
                        Адрес изменился. Проверьте ссылку на карту или очистите её для поиска по адресу.
                      </p>
                    )}
                </div>
                </fieldset>
                <button
                  type="submit"
                  disabled={creating || !newClubId}
                  className="w-full rounded-xl bg-[#ff601f] px-5 py-3 text-sm font-bold text-black disabled:opacity-60 sm:w-auto"
                >
                  {creating ? "Создаём…" : "Создать матч"}
                </button>
              </form>
            )}


            {data.matches.map((m) => {
              const forecasts = predictionsByMatch.get(m.id) ?? [];
              forecasts.sort((a,b) => b.updated_at.localeCompare(a.updated_at));
              const inp = scoreInputs[m.id] ?? { home: "", away: "" };
              return (
                <div
                  key={m.id}
                  className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-zinc-400">
                        {m.club_name} · {m.tournament}
                      </div>
                      <div className="mt-0.5 text-base font-extrabold text-white">
                        {m.home_team} — {m.away_team}
                      </div>
                      <div className="mt-1 text-xs text-zinc-400">
                        Начало: {formatTs(m.kickoff_at)} · Отмечено:{" "}
                        <b className="text-white">{m.checkin_count}</b> ·
                        Прогнозов:{" "}
                        <b className="text-white">{m.prediction_count}</b>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleTogglePredictionsLock(m.id, m.prediction_open)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition ${
                          m.prediction_open
                            ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        }`}
                      >
                        {m.prediction_open ? (
                          <>
                            <Lock className="h-3.5 w-3.5" />
                            Закрыть прогнозы
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3.5 w-3.5" />
                            Открыть прогнозы
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteMatch(m.id, `${m.home_team} — ${m.away_team}`)
                        }
                        className="rounded-xl border border-red-500/30 bg-red-500/10 p-2 text-red-400 hover:bg-red-500/20"
                        title="Удалить матч"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {manager && <MatchGuests match={m} />}
                  {manager && (
                    <details className="match-forecasts rounded-2xl border border-white/10 bg-black/20">
                      <summary className="cursor-pointer p-3 text-sm font-bold text-orange-400">
                        Прогнозы болельщиков · {forecasts.length}
                      </summary>
                      <div className="max-h-80 overflow-y-auto px-3 pb-2">
                        {forecasts.length === 0 && <p className="pb-2 text-sm text-zinc-300">Пока никто не сделал прогноз</p>}
                        {forecasts.map(p => (
                          <div key={p.id} className="flex items-center justify-between gap-2 border-t border-white/10 py-3">
                            <div className="min-w-0 break-words">
                              <b className="text-sm text-white">{p.name}</b>
                              <div className="text-xs text-zinc-400">{p.card && p.card + " · "}{formatTs(p.updated_at)}</div>
                            </div>
                            <strong className="shrink-0 rounded-xl bg-orange-500/10 px-3 py-1 text-lg tabular-nums text-orange-400">
                              {p.home_score} : {p.away_score}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}

                  {/* Final Score Input */}
                  <div className="rounded-2xl border border-white/8 bg-[#0b0d12] p-3.5 space-y-3">
                    <div className="text-xs font-bold text-zinc-300">
                      Итоговый счёт · +{data.settings.points_exact_score} за точный счёт, +{data.settings.points_outcome} за исход
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={25}
                        aria-label={"Голы · "+m.home_team} placeholder="0"
                        value={inp.home}
                        onChange={(e) =>
                          setScoreInputs((prev) => ({
                            ...prev,
                            [m.id]: { ...inp, home: e.target.value },
                          }))
                        }
                        className="w-20 rounded-xl border border-white/12 bg-[#13161d] px-3 py-2.5 text-center text-base font-black text-white"
                      />
                      <span className="font-black text-zinc-500">:</span>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        aria-label={"Голы · "+m.away_team} placeholder="0"
                        value={inp.away}
                        onChange={(e) =>
                          setScoreInputs((prev) => ({
                            ...prev,
                            [m.id]: { ...inp, away: e.target.value },
                          }))
                        }
                        className="w-20 rounded-xl border border-white/12 bg-[#13161d] px-3 py-2.5 text-center text-base font-black text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleSettleScore(m.id)}
                        className="flex-1 min-w-[180px] rounded-xl bg-[#da291c] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#e83426]"
                      >
                        {m.status === "finished"
                          ? "Пересчитать счёт и Tifo Coins"
                          : "Ввести счёт и начислить Tifo Coins"}
                      </button>
                    </div>
                  </div>

                  <VenueEditor key={JSON.stringify([m.id,m.location,m.map_url])} match={m} onSaved={loadOverview} notify={notify} />

                  <AdminMvp match={m} onReload={loadOverview} notify={notify} />
                </div>
              );
            })}


          </div>
        )}

        {/* TAB 3: USERS */}
        {role==="club" && tab==="users" && <div className="space-y-3">
          <input type="search" value={userQuery} onChange={e=>setUserQuery(e.target.value)} placeholder="Имя или карта" className="w-full rounded-xl bg-white/10 p-3"/>
          {filteredUsers.map(u=><article key={u.id} className="rounded-2xl bg-white/5 p-4 text-sm">
            <strong>{u.fullName}</strong> · {u.cardCode || "Без карты"}
            <p className="mt-2">Посещения · {u.attendanceCount}　Прогнозы · {u.predictions.length}</p>
          </article>)}
          {!filteredUsers.length && <p>Участников не найдено</p>}
        </div>}
        {isOwner && tab === "users" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 ops-search">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder="Имя, телефон или карта"
                  className="w-full rounded-xl border border-white/10 bg-[#13161d] py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#da291c] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleCleanupTestUsers}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-400/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Удалить тестовых
              </button>

              <a
                href={`/api/admin/export?matchId=${selectedMatchId}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <Download className="h-3.5 w-3.5" />
                Выгрузить CSV
              </a>
            </div>

            <div className="rounded-3xl border border-white/10 bg-[#13161d] divide-y divide-white/8 overflow-hidden">
              {filteredUsers.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500">
                  Участники не найдены
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const pred = u.predictions.find(
                    (p) => p.match_id === selectedMatchId
                  );
                  return (
                    <div
                      key={u.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-white">
                            {u.fullName}
                          </span>
                          {u.cardCode && (
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono font-bold text-zinc-200">
                              {u.cardCode}
                            </span>
                          )}
                          {u.vipStatus === "active" ? (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-black">
                              <Crown className="h-3 w-3" />
                              VIP АКТИВЕН
                            </span>
                          ) : u.vipStatus === "paused" ? (
                            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                              VIP ПАУЗА ({u.vipPausedRemainingDays}д)
                            </span>
                          ) : u.isVipIntent ? (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                              <Crown className="h-3 w-3" />
                              Хочет VIP
                            </span>
                          ) : null}
                          {u.isTest && (
                            <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-bold text-purple-300">
                              ТЕСТ
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-400">
                          {u.phoneDisplay} · Просмотров: {u.attendanceCount}
                          {pred
                            ? ` · Прогноз: ${pred.home_score}:${pred.away_score}`
                            : ""}
                        </div>
                        {u.clubs.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {u.clubs.map((c) => (
                              <span
                                key={c.id}
                                className="rounded bg-white/5 px-2 py-0.5 text-[10px] text-zinc-300"
                              >
                                {c.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <div className="text-right">
                          <div className="text-base font-black text-amber-300">
                            <span className="inline-flex items-center gap-1"><span className="coin" aria-hidden/>{u.balance}<span className="sr-only"> монет</span></span>
                          </div>
                        </div>

                        {u.vipStatus === "active" ? (
                          <button
                            type="button"
                            onClick={() => handleUserVip(u.id, "pause")}
                            className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-2.5 py-2 text-[11px] font-bold text-amber-300"
                            title="Поставить VIP на паузу"
                          >
                            Пауза VIP
                          </button>
                        ) : u.vipStatus === "paused" ? (
                          <button
                            type="button"
                            onClick={() => handleUserVip(u.id, "resume")}
                            className="rounded-xl bg-amber-400 px-2.5 py-2 text-[11px] font-extrabold text-black"
                            title="Возобновить VIP"
                          >
                            Возобновить
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUserVip(u.id, "activate")}
                            className="rounded-xl bg-amber-400 px-2.5 py-2 text-[11px] font-extrabold text-black"
                            title="Активировать VIP на 30 дней"
                          >
                            +30д VIP
                          </button>
                        )}

                        {(u.vipStatus === "active" || u.vipStatus === "paused") && (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Снять VIP у «${u.fullName}»? Оставшиеся дни сгорят.`
                                )
                              ) {
                                handleUserVip(u.id, "cancel");
                              }
                            }}
                            className="rounded-xl border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px] font-bold text-red-300 hover:bg-red-500/20"
                            title="Снять VIP полностью"
                          >
                            Снять VIP
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleGenerateResetLink(u.id, u.fullName)}
                          className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2 text-sky-300 hover:bg-sky-500/20"
                          title="Создать одноразовую ссылку сброса пароля (24 ч)"
                        >
                          <KeyRound className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const fullUrl = `${window.location.origin}${u.personalLinkPath}`;
                            navigator.clipboard
                              .writeText(fullUrl)
                              .then(() =>
                                notify("ok", `Личная ссылка для ${u.fullName} скопирована`)
                              )
                              .catch(() =>
                                notify("err", "Не удалось скопировать ссылку")
                              );
                          }}
                          className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:text-white"
                          title="Скопировать личную ссылку участника"
                        >
                          <Copy className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setAdjustModal({
                              userId: u.id,
                              fullName: u.fullName,
                              points: "5",
                              note: "Бонус",
                            })
                          }
                          className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-2.5 py-2 text-xs font-black text-amber-300 hover:bg-amber-400/20"
                          title="Начислить бонус или штраф"
                        >
                          ±
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u.id, u.fullName)}
                          className="rounded-xl border border-red-500/30 bg-red-500/10 p-2 text-red-400 hover:bg-red-500/20"
                          title="Удалить участника"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB: REWARDS & PARTNERS */}
        {isOwner && tab === "rewards" && (
          <AdminRewardsPanel
            gifts={data.gifts}
            redemptions={data.giftRedemptions}
            partners={data.partnerBonuses}
            onReload={loadOverview}
          />
        )}

        {/* TAB: QUIZZES & POLLS */}
        {tab === "quizzes" && (
          <AdminQuizzesPanel owner={isOwner} quizzes={data.quizzes} onReload={loadOverview} />
        )}

        {/* TAB: ANALYTICS */}
        {isOwner && tab === "analytics" && data.analytics && (
          <AdminAnalyticsPanel
            stats={data.stats}
            analytics={data.analytics}
            matches={data.matches}
            clubs={data.clubs}
            partnerRedemptions={data.partnerRedemptions ?? []}
          />
        )}

        {/* TAB 4: POINT LEDGER */}
        {isOwner && tab === "ledger" && (
          <div className="rounded-3xl border border-white/10 bg-[#13161d] p-4 space-y-3">
            <div>
              <h2 className="text-base font-extrabold">
                Журнал всех начислений
              </h2>
              <p className="text-xs text-zinc-400">
                Баланс каждого участника всегда считается как сумма активных
                записей. Любую ошибочную операцию можно отменить.
              </p>
            </div>

            {data.recentLedger.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                Журнал начислений пока пуст.
              </div>
            ) : (
              <div className="divide-y divide-white/8">
                {data.recentLedger.map((item) => {
                  const voided = Boolean(item.voided_at);
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-3 py-3 ${
                        voided ? "opacity-50" : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-bold ${
                              voided ? "line-through text-zinc-400" : "text-white"
                            }`}
                          >
                            {item.full_name}
                          </span>
                          {item.card_code && (
                            <span className="text-[10px] font-mono text-zinc-400">
                              {item.card_code}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          {item.note}
                        </div>
                        <div className="text-[10px] text-zinc-500 mt-0.5">
                          {formatTs(item.created_at)}
                          {voided ? ` · Отменено: ${item.void_reason}` : ""}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-sm font-black tabular-nums ${
                            voided ? "line-through text-zinc-500" : "text-emerald-400"
                          }`}
                        >
                          <Coins amount={item.points} plus/>
                        </span>
                        {!voided && !["gift_purchase","gift_refund"].includes(item.type) && (
                          <button
                            type="button"
                            onClick={() => handleVoidLedger(item.id)}
                            className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-500/20"
                          >
                            Отменить
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: VIP LEADS & SCORING SETTINGS */}
        {isOwner && tab === "admins" && data.currentAdmin && (
          <AdminAccountsCard clubs={data.clubs} admins={data.adminUsers ?? []}
            currentAdminId={data.currentAdmin.id} onReload={loadOverview} onNotify={notify}/>
        )}
        {isOwner && tab === "settings" && (
          <div className="space-y-5">
            {/* Scoring Rules Form */}
            <form
              onSubmit={handleSaveSettings}
              className="rounded-3xl border border-white/10 bg-[#13161d] p-5 space-y-4"
            >
              <div>
                <h2 className="text-base font-extrabold">
                  Правила начисления Tifo Coins
                </h2>
                <p className="text-xs text-zinc-400">
                  Новые правила действуют после сохранения.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Пришёл на просмотр (Tifo Coins)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={settingsForm.points_attendance}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        points_attendance: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-sm font-bold text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Угадал исход (Tifo Coins)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={settingsForm.points_outcome}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        points_outcome: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-sm font-bold text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Угадал точный счёт (вместо исхода)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={settingsForm.points_exact_score}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        points_exact_score: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-sm font-bold text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Цена VIP-подписки (₸)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settingsForm.vip_price_kzt}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        vip_price_kzt: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-sm font-bold text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Подарок на день рождения (Tifo Coins)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settingsForm.points_birthday}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        points_birthday: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-sm font-bold text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Бонус за приглашение друга (обоим)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settingsForm.points_referral}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        points_referral: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-sm font-bold text-white"
                  />
                </div>

                <fieldset className="award-settings">
                  <legend>Монеты за достижения</legend>
                  <p>Один раз за каждое достижение. 0 — без монет. Новые суммы не меняют прошлые начисления.</p>
                  {computeAchievements({attendanceCount:0,streak:0,predictionsCount:0,exactScoreCount:0,perfectQuizCount:0,referralsConverted:0,vipActive:false}).map(a=>(
                    <label key={a.id}>
                      <span>{a.title}</span>
                      <span className="coin" aria-hidden/>
                      <input type="number" inputMode="numeric" min={0} step={1} max={2147483647} required
                        value={settingsForm.achievement_rewards[a.id]}
                        onChange={e=>{setSettingsSaved(false);setSettingsForm({...settingsForm,achievement_rewards:{...settingsForm.achievement_rewards,[a.id]:e.target.value}})}}/>
                    </label>
                  ))}
                  <strong>За всю коллекцию · {Object.values(settingsForm.achievement_rewards).reduce<number>((sum,n)=>sum+Number(n),0)} монет</strong>
                </fieldset>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Telegram Chat ID (уведомления)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="-1001234567890"
                      value={settingsForm.telegram_chat_id}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          telegram_chat_id: e.target.value,
                        })
                      }
                      className="flex-1 rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleTestTelegram}
                      className="shrink-0 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 text-xs font-bold text-sky-300"
                    >
                      Тест
                    </button>
                  </div>
                </div>

                <label className="block text-xs font-semibold text-zinc-300">
                  Поддержка болельщиков
                  <input
                    type="text"
                    placeholder="@telegram или +7… для WhatsApp"
                    maxLength={100}
                    value={settingsForm.support_telegram}
                    onChange={e => setSettingsForm({...settingsForm, support_telegram: e.target.value})}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
                  />
                  <span className="mt-1 block font-normal">Этот контакт увидят болельщики в профиле.</span>
                </label>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Ссылка Kaspi Pay (для оплаты VIP)
                  </label>
                  <input
                    type="url"
                    placeholder="https://pay.kaspi.kz/pay/..."
                    value={settingsForm.kaspi_pay_url}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        kaspi_pay_url: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Номер Kaspi для перевода
                  </label>
                  <input
                    type="text"
                    placeholder="+7 707 123 45 67"
                    value={settingsForm.kaspi_phone}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        kaspi_phone: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2.5 text-xs text-white"
                  />
                </div>
              </div>

              {/* Streak multiplier (ready for Test #2) */}
              <div className="rounded-2xl border border-white/8 bg-[#0b0d12] p-3.5 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-white">
                      Множитель за серию просмотров (ко 2-му тесту)
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Действует только на Tifo Coins за посещение: ×1,5 за 3-й подряд
                      и ×2 за 5-й.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsForm.streak_enabled}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        streak_enabled: e.target.checked,
                      })
                    }
                    className="h-5 w-5 accent-[#da291c]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Множитель за 3-й матч
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={1}
                      value={settingsForm.streak_3_multiplier}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          streak_3_multiplier: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs font-bold text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Множитель за 5-й матч
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={1}
                      value={settingsForm.streak_5_multiplier}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          streak_5_multiplier: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#13161d] px-3 py-2 text-xs font-bold text-white"
                    />
                  </div>
                </div>
              </div>

              {settingsSaved && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300">
                  Настройки сохранены!
                </div>
              )}

              <button
                type="submit"
                className="rounded-xl bg-[#da291c] px-5 py-3 text-xs font-bold text-white hover:bg-[#e83426]"
              >
                Сохранить настройки
              </button>
            </form>

            {/* VIP Payments & Revenue */}
            <AdminVipPaymentsCard
              payments={data.vipPayments}
              totalRevenueKzt={data.stats.totalRevenueKzt}
              onReload={loadOverview}
              onNotify={notify}
            />

            {/* Upcoming Birthdays */}
            <AdminBirthdaysCard birthdays={data.upcomingBirthdays} />

            {/* VIP Leads Table */}
            <div className="rounded-3xl border border-amber-400/25 bg-[#13161d] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
                    <Crown className="h-4 w-4 text-amber-400" />
                    Заявки «Хочу в VIP» ({data.vipLeads.length})
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Ответ на вопрос теста #3: сколько человек готовы купить
                    подписку за 4 990 ₸.
                  </p>
                </div>
              </div>

              {data.vipLeads.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500">
                  Пока никто не нажал «Хочу в VIP».
                </div>
              ) : (
                <div className="divide-y divide-white/8">
                  {data.vipLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="flex items-start justify-between gap-3 py-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">
                          {lead.fullName}{" "}
                          {lead.cardCode && (
                            <span className="font-mono text-zinc-400">
                              ({lead.cardCode})
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {lead.phoneDisplay} · {formatTs(lead.createdAt)}
                        </div>
                        {lead.comment && (
                          <div className="mt-1 text-xs italic text-amber-200/90">
                            «{lead.comment}»
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 rounded-lg bg-amber-400/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                        {lead.priceKzt.toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
      </div>
    </div>
  );
}

function ResultCheck() {
  const [lines, setLines] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/football", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check" }),
      });
      if (!response.ok) throw Error();
      setLines((await response.json()).lines);
    } catch {
      setLines(["Не удалось проверить источник результатов"]);
    } finally {
      setBusy(false);
    }
  }
  return <div className="text-sm space-y-1">
    <button type="button" className="text-orange-400 font-bold py-2" disabled={busy} onClick={check}>
      {busy ? "Проверяем…" : "Проверить авторасчёт без начислений"}
    </button>
    <div role="status">{lines.map((line,i) => <p key={i}>{line}</p>)}</div>
  </div>;
}
