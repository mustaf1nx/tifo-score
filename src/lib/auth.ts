import crypto from "node:crypto";
import { cookies } from "next/headers";
import { query, queryOne } from "./db";

export const MEMBER_COOKIE = "tifo_member_token";
export const ADMIN_COOKIE = "tifo_admin_session";

const ADMIN_SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const MEMBER_SESSION_TTL_SEC = 60 * 60 * 24 * 90; // 90 days

export type VipStatus = "none" | "active" | "paused" | "expired";
export type AdminRole = "club" | "owner" | "scanner" | "partner";

export interface UserRecord {
  id: number;
  full_name: string;
  phone_raw: string;
  phone_normalized: string;
  card_number: number | null;
  card_code: string | null;
  qr_token: string | null;
  access_token: string;
  referral_code: string | null;
  referred_by_user_id: number | null;
  referral_rewarded: boolean;
  password_hash: string | null;
  consent_accepted_at: string | Date | null;
  password_updated_at: string | Date | null;
  last_login_at: string | Date | null;
  card_issued_at: string | Date | null;
  birth_date: string | Date | null;
  vip_status: VipStatus;
  vip_expires_at: string | Date | null;
  vip_paused_at: string | Date | null;
  vip_paused_remaining_days: number;
  is_test: boolean;
  created_at: string | Date;
}

export interface AdminRecord {
  club_id: number | null;
  id: number;
  username: string;
  display_name: string;
  role: AdminRole;
  is_active: boolean;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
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
  if (typeof val === "string") return val.slice(0, 10);
  const y = val.getUTCFullYear();
  const m = String(val.getUTCMonth() + 1).padStart(2, "0");
  const d = String(val.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("8")) return "7" + digits.slice(1);
  if (digits.length === 10 && digits.startsWith("7")) return "7" + digits;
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

export function generateReferralCode(): string {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

export function generateQrToken(cardNumber: number): string {
  const randomPart = crypto.randomBytes(6).toString("hex").toUpperCase();
  const padded = String(cardNumber).padStart(4, "0");
  return `TIFO-CARD-${padded}-${randomPart}`;
}

export function formatCardCode(cardNumber: number): string {
  return `TS-${String(cardNumber).padStart(4, "0")}`;
}

function cookieSecure(): boolean {
  return process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false";
}

/** Creates a DB-backed member session and sets the HttpOnly cookie. */
export async function createMemberSession(
  userId: number,
  meta?: { userAgent?: string; ip?: string }
): Promise<string> {
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + MEMBER_SESSION_TTL_SEC * 1000).toISOString();

  await query(
    `INSERT INTO user_sessions (user_id, token_hash, user_agent, ip, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      userId,
      tokenHash,
      (meta?.userAgent ?? "").slice(0, 250),
      (meta?.ip ?? "").slice(0, 64),
      expiresAt,
    ]
  );

  await query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [userId]);

  const store = await cookies();
  store.set(MEMBER_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: MEMBER_SESSION_TTL_SEC,
  });

  return rawToken;
}

/** Revokes the current DB session and clears cookie. */
export async function revokeCurrentMemberSession(): Promise<void> {
  const store = await cookies();
  const raw = store.get(MEMBER_COOKIE)?.value;
  if (raw) {
    await query(
      `UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
      [hashToken(raw)]
    );
  }
  store.delete(MEMBER_COOKIE);
}

/** Revokes all sessions for a user (optionally keeping the current one). */
export async function revokeAllMemberSessions(
  userId: number,
  exceptCurrent = false
): Promise<void> {
  if (exceptCurrent) {
    const store = await cookies();
    const raw = store.get(MEMBER_COOKIE)?.value;
    if (raw) {
      await query(
        `UPDATE user_sessions
         SET revoked_at = NOW()
         WHERE user_id = $1 AND token_hash != $2 AND revoked_at IS NULL`,
        [userId, hashToken(raw)]
      );
      return;
    }
  }
  await query(
    `UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
  if (!exceptCurrent) {
    const store = await cookies();
    store.delete(MEMBER_COOKIE);
  }
}

export async function getCurrentMember(): Promise<UserRecord | null> {
  const store = await cookies();
  const raw = store.get(MEMBER_COOKIE)?.value;
  if (!raw) return null;

  const row = await queryOne<UserRecord>(
    `SELECT u.*
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()`,
    [hashToken(raw)]
  );
  return row ?? null;
}

/** Creates a DB-backed admin session and sets the HttpOnly cookie. */
export async function createAdminSession(
  adminUserId: number,
  meta?: { userAgent?: string; ip?: string }
): Promise<void> {
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_SEC * 1000).toISOString();

  await query(
    `INSERT INTO admin_sessions (admin_user_id, token_hash, user_agent, ip, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      adminUserId,
      tokenHash,
      (meta?.userAgent ?? "").slice(0, 250),
      (meta?.ip ?? "").slice(0, 64),
      expiresAt,
    ]
  );

  await query(`UPDATE admin_users SET last_login_at = NOW() WHERE id = $1`, [
    adminUserId,
  ]);

  const store = await cookies();
  store.set(ADMIN_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SEC,
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const store = await cookies();
  const raw = store.get(ADMIN_COOKIE)?.value;
  if (raw) {
    await query(
      `UPDATE admin_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
      [hashToken(raw)]
    );
  }
  store.delete(ADMIN_COOKIE);
}

export async function getCurrentAdmin(): Promise<AdminRecord | null> {
  const store = await cookies();
  const raw = store.get(ADMIN_COOKIE)?.value;
  if (!raw) return null;

  const row = await queryOne<AdminRecord>(
    `SELECT a.id, a.username, a.display_name, a.role, a.club_id, a.is_active
     FROM admin_sessions s
     JOIN admin_users a ON a.id = s.admin_user_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND a.is_active = TRUE`,
    [hashToken(raw)]
  );
  return row ?? null;
}

/** True only for full administrators (`owner` role). */
export async function isAdminAuthenticated(): Promise<boolean> {
  const admin = await getCurrentAdmin();
  return admin !== null && admin.role === "owner";
}

/** True for either `owner` or `scanner` role (door check-in). */
export async function isScannerAuthenticated(): Promise<boolean> {
  const admin = await getCurrentAdmin();
  return admin !== null && (admin.role === "owner" || admin.role === "scanner");
}

/** True for `owner` or `partner` role (VIP verification). */
export async function isPartnerAuthenticated(): Promise<boolean> {
  const admin = await getCurrentAdmin();
  return admin !== null && (admin.role === "owner" || admin.role === "partner");
}
