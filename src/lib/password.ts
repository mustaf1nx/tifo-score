import crypto from "node:crypto";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;
const MAX_MEM = 64 * 1024 * 1024;

function scryptAsync(
  password: string,
  salt: Buffer,
  keyLen: number,
  opts: { N: number; r: number; p: number }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password.normalize("NFKC"),
      salt,
      keyLen,
      { ...opts, maxmem: MAX_MEM },
      (err, key) => (err ? reject(err) : resolve(key))
    );
  });
}

/** Format: scrypt$N$r$p$saltB64$hashB64 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

let dummyHashPromise: Promise<string> | null = null;

/** Verifies a password. If `stored` is empty a dummy hash is checked to keep timing uniform. */
export async function verifyPassword(
  password: string,
  stored: string | null | undefined
): Promise<boolean> {
  if (!stored) {
    if (!dummyHashPromise) dummyHashPromise = hashPassword("dummy-password-for-timing");
    const dummy = await dummyHashPromise;
    await verifyPassword(password, dummy);
    return false;
  }
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64");
  try {
    const key = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return key.length === expected.length && crypto.timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

const COMMON_PASSWORDS = new Set([
  "password1",
  "password123",
  "qwerty123",
  "qwerty1234",
  "12345678a",
  "a12345678",
  "1q2w3e4r",
  "1qaz2wsx",
  "zaq12wsx",
  "football1",
  "manutd1878",
]);

/** Returns an error message or null if the password is acceptable. */
export function validatePasswordStrength(password: string, phoneDigits?: string): string | null {
  if (typeof password !== "string" || password.length < 8) {
    return "Пароль должен быть не короче 8 символов";
  }
  if (password.length > 128) {
    return "Пароль слишком длинный (максимум 128 символов)";
  }
  if (!/[A-Za-zА-Яа-яЁё]/.test(password) || !/\d/.test(password)) {
    return "Пароль должен содержать хотя бы одну букву и одну цифру";
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return "Этот пароль слишком простой — придумайте другой";
  }
  if (phoneDigits && phoneDigits.length >= 7) {
    const digits = password.replace(/\D/g, "");
    if (digits.length >= 7 && phoneDigits.includes(digits)) {
      return "Пароль не должен совпадать с номером телефона";
    }
  }
  return null;
}
