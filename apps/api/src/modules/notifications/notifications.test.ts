import { deviceTokenResponseSchema } from "@emi-tracker/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "@/app.js";
import type { Clock } from "@/lib/clock.js";
import type { Mailer } from "@/lib/mailer.js";
import { signAccessToken } from "@/modules/auth/tokens.js";
import type { PushMessage, PushSendResult, PushSender } from "@/modules/notifications/push.js";
import { runHourlyReminderSweep } from "@/modules/notifications/reminder-job.js";
import {
  cleanupTestUsersByDomain,
  createTestPrisma,
  TEST_JWT_ACCESS_SECRET,
  TEST_JWT_REFRESH_SECRET,
} from "@/test/db.js";

describe("notifications & reminder job integration", () => {
  const emailDomain = "notifications-test.local";
  const prisma = createTestPrisma();
  // 2026-12-01T03:30:00Z -> 2026-12-01 09:00 IST (Asia/Kolkata, 1st of month!)
  //                      -> 2026-11-30 22:30 EST (America/New_York)
  const istNineAmDecFirst = new Date("2026-12-01T03:30:00.000Z");
  let currentNow = new Date(istNineAmDecFirst.getTime());
  const clock: Clock = { now: () => new Date(currentNow.getTime()) };
  const silentMailer: Mailer = { sendOtp: () => Promise.resolve() };

  const sentMessages: PushMessage[] = [];
  let invalidTokenToSimulate: string | null = null;

  const mockPushSender: PushSender = {
    sendBatch(messages: PushMessage[]): Promise<PushSendResult> {
      const invalidTokens: string[] = [];
      let deliveredCount = 0;

      for (const msg of messages) {
        if (invalidTokenToSimulate && msg.to === invalidTokenToSimulate) {
          invalidTokens.push(msg.to);
        } else {
          sentMessages.push(msg);
          deliveredCount += 1;
        }
      }

      return Promise.resolve({ deliveredCount, invalidTokens });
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
      mailer: silentMailer,
      enableRouteRateLimits: false,
    },
  });

  beforeAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
  });

  beforeEach(async () => {
    sentMessages.length = 0;
    invalidTokenToSimulate = null;
    currentNow = new Date(istNineAmDecFirst.getTime());
    await cleanupTestUsersByDomain(prisma, emailDomain);
  });

  afterAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
    await app.close();
    await prisma.$disconnect();
  });

  it("registers and deletes device tokens scoped to the authenticated user", async () => {
    const userA = await prisma.user.create({ data: { email: `a@${emailDomain}` } });
    const userB = await prisma.user.create({ data: { email: `b@${emailDomain}` } });
    const tokenA = await signAccessToken(
      { userId: userA.id, email: userA.email },
      TEST_JWT_ACCESS_SECRET,
      currentNow,
    );
    const tokenB = await signAccessToken(
      { userId: userB.id, email: userB.email },
      TEST_JWT_ACCESS_SECRET,
      currentNow,
    );

    const regRes = await app.inject({
      method: "POST",
      url: "/v1/devices",
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { token: "ExponentPushToken[userA-device-123]", platform: "android" },
    });
    expect(regRes.statusCode).toBe(200);
    const registered = deviceTokenResponseSchema.parse(regRes.json());
    expect(registered.token).toBe("ExponentPushToken[userA-device-123]");

    // User B cannot delete User A's token -> 404
    const bDel = await app.inject({
      method: "DELETE",
      url: `/v1/devices/${encodeURIComponent(registered.token)}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(bDel.statusCode).toBe(404);

    // User A deletes own token -> 204
    const aDel = await app.inject({
      method: "DELETE",
      url: `/v1/devices/${encodeURIComponent(registered.token)}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(aDel.statusCode).toBe(204);
  });

  it("selects users matching local reminderHour, skips PAID, deduplicates sends, sends 1st-of-month income prompt, and removes invalid tokens", async () => {
    // India user: reminderHour = 9 (matches 09:00 IST at 03:30 UTC), reminderDaysBefore = [3]
    const indiaUser = await prisma.user.create({
      data: {
        email: `in-rem@${emailDomain}`,
        timezone: "Asia/Kolkata",
        reminderDaysBefore: [3],
        reminderHour: 9,
      },
    });
    // NY user: reminderHour = 9 (does NOT match 22:30 EST at 03:30 UTC)
    const nyUser = await prisma.user.create({
      data: {
        email: `ny-rem@${emailDomain}`,
        timezone: "America/New_York",
        reminderDaysBefore: [3],
        reminderHour: 9,
      },
    });

    const indiaAuth = await signAccessToken(
      { userId: indiaUser.id, email: indiaUser.email },
      TEST_JWT_ACCESS_SECRET,
      currentNow,
    );
    const nyAuth = await signAccessToken(
      { userId: nyUser.id, email: nyUser.email },
      TEST_JWT_ACCESS_SECRET,
      currentNow,
    );

    const indiaDeviceToken = "ExponentPushToken[india-valid-token]";
    const indiaStaleToken = "ExponentPushToken[india-stale-token]";
    const nyDeviceToken = "ExponentPushToken[ny-valid-token]";

    await prisma.deviceToken.createMany({
      data: [
        { userId: indiaUser.id, token: indiaDeviceToken, platform: "android" },
        { userId: indiaUser.id, token: indiaStaleToken, platform: "android" },
        { userId: nyUser.id, token: nyDeviceToken, platform: "android" },
      ],
    });

    // India loan with dueDay 4 -> 2026-12-04 (exactly 3 days from 2026-12-01!)
    await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${indiaAuth}` },
      payload: {
        provider: "HDFC Bank",
        loanType: "HOME",
        principalPaise: 120_000,
        interestRateBps: 0,
        tenureMonths: 2,
        startDate: "2026-12-01",
        dueDay: 4,
        autopayEnabled: false,
      },
    });

    // Second India loan due on Dec 4, ALREADY PAID -> must be skipped!
    const paidLoanRes = await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${indiaAuth}` },
      payload: {
        provider: "Paid Bank",
        loanType: "BNPL",
        principalPaise: 50_000,
        interestRateBps: 0,
        tenureMonths: 1,
        startDate: "2026-12-01",
        dueDay: 4,
        autopayEnabled: false,
      },
    });
    const paidLoanJson = paidLoanRes.json<{ id: string }>();
    await app.inject({
      method: "POST",
      url: `/v1/loans/${paidLoanJson.id}/payments`,
      headers: { authorization: `Bearer ${indiaAuth}` },
      payload: {},
    });

    // NY loan due on Dec 3 (3 days from Nov 30 EST), but NY user hour is 22 != 9 -> skipped at 03:30 UTC
    await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${nyAuth}` },
      payload: {
        provider: "NY Bank",
        loanType: "OTHER",
        principalPaise: 100_000,
        interestRateBps: 0,
        tenureMonths: 1,
        startDate: "2026-12-01",
        dueDay: 3,
        autopayEnabled: false,
      },
    });

    invalidTokenToSimulate = indiaStaleToken;

    const firstSweep = await runHourlyReminderSweep(prisma, mockPushSender, clock);
    expect(firstSweep.emiRemindersSent).toBe(1);
    expect(firstSweep.incomePromptsSent).toBe(1);
    expect(firstSweep.invalidTokensRemoved).toBe(1);

    // Only indiaDeviceToken received messages (1 EMI reminder for HDFC + 1 income prompt)
    expect(sentMessages.every((m) => m.to === indiaDeviceToken)).toBe(true);
    expect(sentMessages.some((m) => m.title.includes("HDFC Bank"))).toBe(true);
    expect(sentMessages.some((m) => m.body.includes("What did you earn this month?"))).toBe(true);
    expect(sentMessages.some((m) => m.title.includes("Paid Bank"))).toBe(false);

    // Stale token was removed from DB
    const remainingIndiaTokens = await prisma.deviceToken.findMany({
      where: { userId: indiaUser.id },
    });
    expect(remainingIndiaTokens.map((t) => t.token)).toEqual([indiaDeviceToken]);

    // Running again in the same hour must send 0 duplicates!
    sentMessages.length = 0;
    const secondSweep = await runHourlyReminderSweep(prisma, mockPushSender, clock);
    expect(secondSweep.emiRemindersSent).toBe(0);
    expect(secondSweep.incomePromptsSent).toBe(0);
    expect(sentMessages).toHaveLength(0);
  });
});
