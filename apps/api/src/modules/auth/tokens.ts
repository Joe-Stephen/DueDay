import { createHmac, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { unauthorized } from "@/lib/errors.js";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_DAYS = 30;

export interface AccessTokenPayload {
  userId: string;
  email: string;
}

export async function signAccessToken(
  payload: AccessTokenPayload,
  accessSecret: string,
  now: Date,
): Promise<string> {
  const secretKey = new TextEncoder().encode(accessSecret);
  const issuedAtSeconds = Math.floor(now.getTime() / 1000);

  return new SignJWT({ email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt(issuedAtSeconds)
    .setExpirationTime(issuedAtSeconds + ACCESS_TOKEN_TTL_SECONDS)
    .sign(secretKey);
}

export async function verifyAccessToken(
  token: string,
  accessSecret: string,
  now: Date,
): Promise<AccessTokenPayload> {
  const secretKey = new TextEncoder().encode(accessSecret);

  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ["HS256"],
      currentDate: now,
    });

    const userId = payload.sub;
    const email = payload.email;
    if (typeof userId !== "string" || userId.length === 0 || typeof email !== "string") {
      throw unauthorized("Invalid access token", "INVALID_TOKEN");
    }

    return { userId, email };
  } catch {
    throw unauthorized("Invalid or expired access token", "INVALID_TOKEN");
  }
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshToken(token: string, refreshSecret: string): string {
  return createHmac("sha256", refreshSecret).update(token).digest("hex");
}
