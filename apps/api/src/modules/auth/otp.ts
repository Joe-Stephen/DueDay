import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RATE_LIMIT_WINDOW_MINUTES = 15;
export const OTP_RATE_LIMIT_MAX_REQUESTS = 5;

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashOtpCode(email: string, code: string, secret: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  return createHmac("sha256", secret).update(`${normalizedEmail}:${code}`).digest("hex");
}

export function verifyOtpCodeHash(
  email: string,
  code: string,
  storedHash: string,
  secret: string,
): boolean {
  const candidate = Buffer.from(hashOtpCode(email, code, secret), "hex");
  const expected = Buffer.from(storedHash, "hex");
  if (candidate.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(candidate, expected);
}
