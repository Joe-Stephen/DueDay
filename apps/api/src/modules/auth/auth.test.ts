import { authTokensResponseSchema, userProfileSchema } from "@emi-tracker/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "@/app.js";
import type { Clock } from "@/lib/clock.js";
import type { Mailer, SendOtpEmailInput } from "@/lib/mailer.js";
import type { GoogleTokenVerifier } from "@/modules/auth/google.js";
import { generateOtpCode, hashOtpCode, verifyOtpCodeHash } from "@/modules/auth/otp.js";
import { signAccessToken, verifyAccessToken } from "@/modules/auth/tokens.js";
import {
  cleanupTestUsersByDomain,
  createTestPrisma,
  TEST_JWT_ACCESS_SECRET,
  TEST_JWT_REFRESH_SECRET,
} from "@/test/db.js";

class MutableClock implements Clock {
  private current: Date;

  public constructor(initial: Date) {
    this.current = initial;
  }

  public now(): Date {
    return new Date(this.current.getTime());
  }

  public advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }

  public setNow(next: Date): void {
    this.current = next;
  }
}

describe("auth unit helpers", () => {
  it("generates 6-digit OTPs and verifies HMAC hashes deterministically", () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);

    const hash = hashOtpCode("User@Example.com", "123456", TEST_JWT_REFRESH_SECRET);
    expect(verifyOtpCodeHash("user@example.com", "123456", hash, TEST_JWT_REFRESH_SECRET)).toBe(
      true,
    );
    expect(verifyOtpCodeHash("user@example.com", "654321", hash, TEST_JWT_REFRESH_SECRET)).toBe(
      false,
    );
  });

  it("signs 15-minute JWTs anchored to injected clock", async () => {
    const issuedAt = new Date("2026-12-08T10:00:00.000Z");
    const token = await signAccessToken(
      { userId: "user-1", email: "user@example.com" },
      TEST_JWT_ACCESS_SECRET,
      issuedAt,
    );

    const validAt14Min = await verifyAccessToken(
      token,
      TEST_JWT_ACCESS_SECRET,
      new Date("2026-12-08T10:14:59.000Z"),
    );
    expect(validAt14Min.userId).toBe("user-1");

    await expect(
      verifyAccessToken(token, TEST_JWT_ACCESS_SECRET, new Date("2026-12-08T10:15:01.000Z")),
    ).rejects.toThrow();
  });
});

describe("auth API integration", () => {
  const emailDomain = "auth-test.local";
  const prisma = createTestPrisma();
  const clock = new MutableClock(new Date("2026-12-08T10:00:00.000Z"));
  const sentEmails: SendOtpEmailInput[] = [];

  const testMailer: Mailer = {
    sendOtp(input) {
      sentEmails.push(input);
      return Promise.resolve();
    },
  };

  const testGoogleVerifier: GoogleTokenVerifier = {
    verifyIdToken(idToken) {
      if (idToken === "valid-google-token") {
        return Promise.resolve({
          email: `google.user@${emailDomain}`,
          name: "Google Tester",
        });
      }
      return Promise.reject(new Error("bad token"));
    },
  };

  const app = buildApp({
    clock,
    nodeEnv: "test",
    logLevel: "silent",
    prisma,
    auth: {
      jwtAccessSecret: TEST_JWT_ACCESS_SECRET,
      jwtRefreshSecret: TEST_JWT_REFRESH_SECRET,
      mailer: testMailer,
      googleVerifier: testGoogleVerifier,
      enableRouteRateLimits: false,
    },
  });

  beforeAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
  });

  beforeEach(async () => {
    sentEmails.length = 0;
    clock.setNow(new Date("2026-12-08T10:00:00.000Z"));
    await cleanupTestUsersByDomain(prisma, emailDomain);
  });

  afterAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
    await app.close();
    await prisma.$disconnect();
  });

  it("completes OTP login, GET /v1/me, PATCH /v1/me, and rejects unauthenticated requests", async () => {
    const email = `otp.user@${emailDomain}`;
    const reqRes = await app.inject({
      method: "POST",
      url: "/v1/auth/request-otp",
      payload: { email },
    });
    expect(reqRes.statusCode).toBe(200);
    expect(sentEmails).toHaveLength(1);
    const otpCode = sentEmails[0]?.code;
    expect(otpCode).toMatch(/^\d{6}$/);

    const verifyRes = await app.inject({
      method: "POST",
      url: "/v1/auth/verify-otp",
      payload: { email, code: otpCode },
    });
    expect(verifyRes.statusCode).toBe(200);
    const tokens = authTokensResponseSchema.parse(verifyRes.json());
    expect(tokens.expiresInSeconds).toBe(900);
    expect(tokens.user.email).toBe(email);

    // Unauthenticated /v1/me -> 401
    const unauthMe = await app.inject({ method: "GET", url: "/v1/me" });
    expect(unauthMe.statusCode).toBe(401);

    // Authenticated /v1/me -> 200
    const meRes = await app.inject({
      method: "GET",
      url: "/v1/me",
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(userProfileSchema.parse(meRes.json()).email).toBe(email);

    // Update profile preferences
    const patchRes = await app.inject({
      method: "PATCH",
      url: "/v1/me",
      headers: { authorization: `Bearer ${tokens.accessToken}` },
      payload: {
        name: "Test User",
        timezone: "Asia/Kolkata",
        reminderDaysBefore: [7, 3, 1],
        reminderHour: 8,
      },
    });
    expect(patchRes.statusCode).toBe(200);
    const updated = userProfileSchema.parse(patchRes.json());
    expect(updated.name).toBe("Test User");
    expect(updated.reminderDaysBefore).toEqual([7, 3, 1]);
    expect(updated.reminderHour).toBe(8);
  });

  it("rejects expired OTP and locks after 5 wrong attempts", async () => {
    const email = `lockout.user@${emailDomain}`;

    await app.inject({ method: "POST", url: "/v1/auth/request-otp", payload: { email } });
    const firstCode = sentEmails[0]?.code ?? "000000";
    const wrongCode = firstCode === "000000" ? "111111" : "000000";

    for (let i = 0; i < 5; i += 1) {
      const badRes = await app.inject({
        method: "POST",
        url: "/v1/auth/verify-otp",
        payload: { email, code: wrongCode },
      });
      expect(badRes.statusCode).toBe(401);
    }

    // Even the right code fails once attempts == 5
    const lockedRes = await app.inject({
      method: "POST",
      url: "/v1/auth/verify-otp",
      payload: { email, code: firstCode },
    });
    expect(lockedRes.statusCode).toBe(401);

    // Request a fresh OTP, advance past 10-minute expiry
    await app.inject({ method: "POST", url: "/v1/auth/request-otp", payload: { email } });
    const freshCode = sentEmails[1]?.code ?? "000000";
    clock.advanceMs(11 * 60 * 1000);

    const expiredRes = await app.inject({
      method: "POST",
      url: "/v1/auth/verify-otp",
      payload: { email, code: freshCode },
    });
    expect(expiredRes.statusCode).toBe(401);
  });

  it("rate-limits OTP requests per email within 15 minutes", async () => {
    const email = `ratelimit.user@${emailDomain}`;
    for (let i = 0; i < 5; i += 1) {
      const res = await app.inject({
        method: "POST",
        url: "/v1/auth/request-otp",
        payload: { email },
      });
      expect(res.statusCode).toBe(200);
    }

    const sixth = await app.inject({
      method: "POST",
      url: "/v1/auth/request-otp",
      payload: { email },
    });
    expect(sixth.statusCode).toBe(429);
  });

  it("rotates refresh tokens and revokes entire token family on reuse, plus supports logout", async () => {
    const googleRes = await app.inject({
      method: "POST",
      url: "/v1/auth/google",
      payload: { idToken: "valid-google-token" },
    });
    expect(googleRes.statusCode).toBe(200);
    const initial = authTokensResponseSchema.parse(googleRes.json());

    // Normal rotation succeeds
    clock.advanceMs(60 * 1000);
    const rotatedRes = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: initial.refreshToken },
    });
    expect(rotatedRes.statusCode).toBe(200);
    const rotated = authTokensResponseSchema.parse(rotatedRes.json());
    expect(rotated.refreshToken).not.toBe(initial.refreshToken);

    // Reusing initial (already rotated) refresh token revokes the entire family!
    const reuseRes = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: initial.refreshToken },
    });
    expect(reuseRes.statusCode).toBe(401);

    // Subsequent refresh using the newer token in that family must also fail now
    const afterReuseRes = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: rotated.refreshToken },
    });
    expect(afterReuseRes.statusCode).toBe(401);

    // Fresh sign-in + logout
    const secondLogin = await app.inject({
      method: "POST",
      url: "/v1/auth/google",
      payload: { idToken: "valid-google-token" },
    });
    const secondTokens = authTokensResponseSchema.parse(secondLogin.json());

    const logoutRes = await app.inject({
      method: "POST",
      url: "/v1/auth/logout",
      payload: { refreshToken: secondTokens.refreshToken },
    });
    expect(logoutRes.statusCode).toBe(204);

    const refreshAfterLogout = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: secondTokens.refreshToken },
    });
    expect(refreshAfterLogout.statusCode).toBe(401);
  });
});
