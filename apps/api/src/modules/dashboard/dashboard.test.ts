import { dashboardResponseSchema } from "@emi-tracker/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "@/app.js";
import type { Clock } from "@/lib/clock.js";
import type { Mailer } from "@/lib/mailer.js";
import { signAccessToken } from "@/modules/auth/tokens.js";
import { markOverdueForAllUsers } from "@/modules/dashboard/overdue.js";
import {
  cleanupTestUsersByDomain,
  createTestPrisma,
  TEST_JWT_ACCESS_SECRET,
  TEST_JWT_REFRESH_SECRET,
} from "@/test/db.js";

describe("dashboard API & overdue job integration", () => {
  const emailDomain = "dashboard-test.local";
  const prisma = createTestPrisma();
  // 2026-12-10 19:00 UTC -> 2026-12-11 00:30 IST (Asia/Kolkata), still 2026-12-10 14:00 EST (America/New_York)
  const boundaryNow = new Date("2026-12-10T19:00:00.000Z");
  const clock: Clock = { now: () => new Date(boundaryNow.getTime()) };
  const silentMailer: Mailer = { sendOtp: () => Promise.resolve() };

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
    await cleanupTestUsersByDomain(prisma, emailDomain);
  });

  afterAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
    await app.close();
    await prisma.$disconnect();
  });

  it("computes SQL aggregates, upcoming 7/30 day windows, EMI-to-income ratio, and overdue status", async () => {
    const user = await prisma.user.create({
      data: { email: `india@${emailDomain}`, timezone: "Asia/Kolkata" },
    });
    const token = await signAccessToken(
      { userId: user.id, email: user.email },
      TEST_JWT_ACCESS_SECRET,
      boundaryNow,
    );

    // Local date in Asia/Kolkata is 2026-12-11
    // Create active loan with installments due on Dec 10 (overdue), Jan 10 (next 30 days)
    await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: "HDFC",
        loanType: "PERSONAL",
        principalPaise: 300_000,
        interestRateBps: 0,
        tenureMonths: 3,
        startDate: "2026-12-01",
        dueDay: 10,
        autopayEnabled: true,
      },
    });

    // Second active loan due on Dec 15 (next 7 days!)
    await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: "ICICI",
        loanType: "BNPL",
        principalPaise: 100_000,
        interestRateBps: 0,
        tenureMonths: 2,
        startDate: "2026-12-01",
        dueDay: 15,
        autopayEnabled: false,
      },
    });

    // Monthly income for December 2026: 1,000,000 paise (10,000 INR)
    await prisma.incomeEntry.create({
      data: {
        userId: user.id,
        month: new Date("2026-12-01T00:00:00.000Z"),
        amountPaise: BigInt(1_000_000),
        source: "Salary",
      },
    });

    const dashRes = await app.inject({
      method: "GET",
      url: "/v1/dashboard",
      headers: { authorization: `Bearer ${token}` },
    });

    expect(dashRes.statusCode).toBe(200);
    const dashboard = dashboardResponseSchema.parse(dashRes.json());
    expect(dashboard.asOfDate).toBe("2026-12-11");
    expect(dashboard.currentMonth).toBe("2026-12");
    expect(dashboard.activeLoanCount).toBe(2);
    expect(dashboard.totalMonthlyEmiPaise).toBe(150_000); // 100,000 + 50,000
    expect(dashboard.totalOutstandingPrincipalPaise).toBe(400_000);
    expect(dashboard.monthlyIncomePaise).toBe(1_000_000);
    expect(dashboard.hasIncomeForCurrentMonth).toBe(true);
    expect(dashboard.emiToIncomeRatio).toBe(0.15);

    expect(dashboard.overdueInstallments).toHaveLength(1);
    expect(dashboard.overdueInstallments[0]?.dueDate).toBe("2026-12-10");
    expect(dashboard.overdueInstallments[0]?.provider).toBe("HDFC");

    expect(dashboard.upcomingNext7Days.map((d) => d.dueDate)).toEqual(["2026-12-15"]);
    expect(dashboard.upcomingNext30Days.map((d) => d.dueDate)).toEqual([
      "2026-12-15",
      "2027-01-10",
    ]);
  });

  it("marks overdue installments per user timezone cleanly and idempotently in nightly job", async () => {
    // At 2026-12-10T19:00:00Z:
    // - India user's local date is 2026-12-11 -> 2026-12-10 installment IS overdue
    // - New York user's local date is 2026-12-10 -> 2026-12-10 installment is NOT overdue yet
    const indiaUser = await prisma.user.create({
      data: { email: `tz-in@${emailDomain}`, timezone: "Asia/Kolkata" },
    });
    const nyUser = await prisma.user.create({
      data: { email: `tz-ny@${emailDomain}`, timezone: "America/New_York" },
    });

    const indiaToken = await signAccessToken(
      { userId: indiaUser.id, email: indiaUser.email },
      TEST_JWT_ACCESS_SECRET,
      boundaryNow,
    );
    const nyToken = await signAccessToken(
      { userId: nyUser.id, email: nyUser.email },
      TEST_JWT_ACCESS_SECRET,
      boundaryNow,
    );

    const payload = {
      provider: "TestBank",
      loanType: "OTHER",
      principalPaise: 100_000,
      interestRateBps: 0,
      tenureMonths: 1,
      startDate: "2026-12-01",
      dueDay: 10,
      autopayEnabled: false,
    };

    await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${indiaToken}` },
      payload,
    });
    await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${nyToken}` },
      payload,
    });

    const firstRunCount = await markOverdueForAllUsers(prisma, boundaryNow);
    expect(firstRunCount).toBeGreaterThanOrEqual(1);

    const indiaSchedules = await prisma.emiSchedule.findMany({
      where: { loan: { userId: indiaUser.id } },
    });
    const nySchedules = await prisma.emiSchedule.findMany({
      where: { loan: { userId: nyUser.id } },
    });

    expect(indiaSchedules[0]?.status).toBe("OVERDUE");
    expect(nySchedules[0]?.status).toBe("PENDING");

    // Re-running nightly job is safe and doesn't re-update already overdue rows
    const secondRunCount = await markOverdueForAllUsers(prisma, boundaryNow);
    expect(secondRunCount).toBe(0);
  });
});
