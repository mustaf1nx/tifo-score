import crypto from "node:crypto";
import { cookies } from "next/headers";
import { queryOne } from "./db";

export const MEMBER_COOKIE = "tifo_member_token";
export const ADMIN_COOKIE = "tifo_admin_session";

const ADMIN_SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const MEMBER_SESSION_TTL_SEC = 60 * 60 * 24 * 180; // 180 days

export type VipStatus = "none" | "active" | "paused" | "expired";

export interface UserRecord {
  id: number;
  full_name: string;
  phone_raw: string;
  phone_normalized: string;
  card_number: number | null;
  card_code: string | null;
  qr_token: string | null;
  access_token: string;
  card_issued_at: string | Date | null;
  birth_date: string | Date | null;
  vip_status: VipStatus;
  vip_expires_at: string | Date | null;
  vip_paused_at: string | Date | null;
  vip_paused_remaining_days: number;
  is_test: boolean;
  created_at: string | Date;
}

const isProd = process.env.NODE_ENV === "production";

export function getAdminPin(): string | null {
  if (process.env.ADMIN_PIN && process.env.ADMIN_PIN.length >= 6) {
    return process.env.ADMIN_PIN;
  }
  return isProd ? null : "271226";
}

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (isProd) {
    throw new Error("SESSION_SECRET is not configured");
  }
  return "tifo-score-local-dev-secret-2026";
}

export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/ё/g, "е")
    .split(/[\s\-.,]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function nameMatches(registered: string, input: string): boolean {
  const reg = new Set(nameTokens(registered));
  const inp = nameTokens(input);
  return inp.length > 0 && inp.some((t) => reg.has(t));
}

export function maskName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "Болельщик";
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

export function computeEffectiveVipStatus(user: {
  vip_status: VipStatus;
  vip_expires_at: string | Date | null;
}): VipStatus {
  if (user.vip_status === "active") {
    if (!user.vip_expires_at) return "active";
    const expMs = new Date(user.vip_expires_at).getTime();
    if (Number.isFinite(expMs) && expMs < Date.now()) {
      return "expired";
    }
    return "active";
  }
  return user.vip_status || "none";
}

export function isVipActive(user: {
  vip_status: VipStatus;
  vip_expires_at: string | Date | null;
}): boolean {
  return computeEffectiveVipStatus(user) === "active";
}

export function formatBirthDateIso(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (typeof val === "string") {
    return val.slice(0, 10);
  }
  const y = val.getUTCFullYear();
  const m = String(val.getUTCMonth() + 1).padStart(2, "0");
  const d = String(val.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("8")) {
    return "7" + digits.slice(1);
  }
  if (digits.length === 10 && digits.startsWith("7")) {
    return "7" + digits;
  }
  return digits;
}

export function formatPhoneDisplay(normalized: string): string {
  if (normalized.length === 11 && normalized.startsWith("7")) {
    return `+7 (${normalized.slice(1, 4)}) ${normalized.slice(4, 7)}-${normalized.slice(7, 9)}-${normalized.slice(9, 11)}`;
  }
  return normalized.startsWith("+") ? normalized : `+${normalized}`;
}

export function generateAccessToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

export function generateQrToken(cardNumber: number): string {
  const randomPart = crypto.randomBytes(6).toString("hex").toUpperCase();
  const padded = String(cardNumber).padStart(4, "0");
  return `TIFO-CARD-${padded}-${randomPart}`;
}

export function formatCardCode(cardNumber: number): string {
  return `TS-${String(cardNumber).padStart(4, "0")}`;
}

function signAdminPayload(exp: number): string {
  const payload = `admin.${exp}`;
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "admin") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || Date.now() / 1000 > exp) return false;
  const expected = signAdminPayload(exp);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function setMemberSessionCookie(accessToken: string): Promise<void> {
  const store = await cookies();
  store.set(MEMBER_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
    path: "/",
    maxAge: MEMBER_SESSION_TTL_SEC,
  });
}

export async function clearMemberSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(MEMBER_COOKIE);
}

export async function getCurrentMember(): Promise<UserRecord | null> {
  const store = await cookies();
  const token = store.get(MEMBER_COOKIE)?.value;
  if (!token) return null;
  const row = await queryOne<UserRecord>(
    `SELECT * FROM users WHERE access_token = $1`,
    [token]
  );
  return row ?? null;
}

export async function setAdminSessionCookie(): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SEC;
  const token = signAdminPayload(exp);
  const store = await cookies();
  store.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SEC,
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  return verifyAdminToken(token);
}
