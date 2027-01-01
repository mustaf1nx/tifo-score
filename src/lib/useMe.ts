"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MatchItem } from "@/components/MatchPredictionCard";

export interface ClubItem {
  id: number;
  slug: string;
  calendarTeam: number;
  name: string;
  subtitle: string;
  description: string;
  accentColor: string;
  badgeText: string;
  memberCount: number;
  joined: boolean;
}

export interface LedgerItem {
  id: number;
  type:
    | "attendance"
    | "prediction_outcome"
    | "prediction_exact"
    | "achievement"
    | "manual_adjustment"
    | "quiz"
    | "birthday"
    | "referral"
    | "motm";
  points: number;
  multiplier: number;
  note: string;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
}

export type CoinNotice = Pick<LedgerItem,"id"|"type"|"points"> & {badge:string|null};

export interface MeData {
  revision?: string;
  coinNotices?: CoinNotice[];
  visuals: Record<string,string>;
  authenticated: true;
  user: {
    id: number;
    fullName: string;
    phoneDisplay: string;
    cardNumber: number | null;
    cardCode: string | null;
    qrToken: string | null;
    cardIssuedAt: string | null;
    birthDate: string | null;
    vipStatus: "none" | "active" | "paused" | "expired";
    vipExpiresAt: string | null;
    vipPausedRemainingDays: number;
    personalLinkPath: string;
    referralCode?: string;
    hasPassword?: boolean;
    createdAt: string;
  };
  referrals?: {
    code: string;
    invitedCount: number;
    convertedCount: number;
    rewardPerFriend: number;
  };
  achievements?: import("./achievements").Achievement[];
  birthday: {
    birthDate: string | null;
    isBirthdayWindow: boolean;
    isExactBirthday: boolean;
    daysUntil: number | null;
    claimedThisYear: boolean;
    bonusPoints: number;
  };
  balance: number;
  streak: number;
  clubs: ClubItem[];
  matches: MatchItem[];
  ledger: LedgerItem[];
  vipIntent: {
    interested: boolean;
    priceKzt?: number;
    comment?: string;
    createdAt?: string;
  };
  pendingVipPayment: {
    id: number;
    amountKzt: number;
    months: number;
    method: string;
    createdAt: string;
  } | null;
  settings: {
    points_attendance: number;
    points_outcome: number;
    points_exact_score: number;
    points_birthday: number;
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

export function useMe() {
  const [data, setData] = useState<MeData | null>(null);
  const [loading, setLoading] = useState(true);

  const request = useRef(0);
  const revision = useRef<string | undefined>(undefined);
  const refresh = useCallback(async () => {
    const current = ++request.current;
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      if (current !== request.current) return;
      if (res.status === 401) {
        setData(null);
        return;
      }
      if (res.ok) {
        const json = (await res.json()) as MeData;
        if (current !== request.current) return;
        revision.current = json.revision;
        setData(json);
      }
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const userId = data?.user.id;
  useEffect(() => {
    if (!userId) return;
    const update = () => {
      if (!document.hidden) void refresh().catch(() => {});
    };
    const onRevision = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== revision.current) update();
    };
    window.addEventListener("tifo:revision", onRevision);
    // Safety refresh for unrelated settings and profile edits.
    const timer = window.setInterval(update, 10 * 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.removeEventListener("tifo:revision", onRevision);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [userId, refresh]);
  return { data, loading, refresh };
}
