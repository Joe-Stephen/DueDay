import { accountExportResponseSchema } from "@due-day/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "@/app.js";
import type { Clock } from "@/lib/clock.js";
import type { Mailer } from "@/lib/mailer.js";
import { signAccessToken } from "@/modules/auth/tokens.js";
import {
  cleanupTestUsersByDomain,
  createTestPrisma,
  TEST_JWT_ACCESS_SECRET,
  TEST_JWT_REFRESH_SECRET,
} from "@/test/db.js";

describe("account export, deletion & API hardening integration", () => {
  const emailDomain = "account-test.local";
  const prisma = createTestPrisma();
  const fixedNow = new Date("2026-12-08T10:00:00.000Z");
  const clock: Clock = { now: () => new Date(fixedNow.getTime()) };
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

  it("exports all user data as JSON and cascades account deletion cleanly", async () => {
    const email = `owner@${emailDomain}`;
    const user = await prisma.user.create({
      data: { email, name: "Owner" },
    });
    const token = await signAccessToken(
      { userId: user.id, email },
      TEST_JWT_ACCESS_SECRET,
      fixedNow,
    );

    // Populate loan, payment, income, custom category, expense, device, and OTP
    await prisma.otpCode.create({
      data: { email, codeHash: "hash", expiresAt: new Date("2026-12-08T11:00:00.000Z") },
    });
    await app.inject({
      method: "POST",
      url: "/v1/devices",
      headers: { authorization: `Bearer ${token}` },
      payload: { token: "ExponentPushToken[delete-test-1]", platform: "android" },
    });
    const loanRes = await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: "SBI",
        loanType: "HOME",
        principalPaise: 500_000,
        interestRateBps: 900,
        tenureMonths: 3,
        startDate: "2026-12-01",
        dueDay: 5,
        autopayEnabled: true,
      },
    });
    const loan = loanRes.json<{ id: string }>();
    await app.inject({
      method: "POST",
      url: `/v1/loans/${loan.id}/payments`,
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    await app.inject({
      method: "POST",
      url: "/v1/income",
      headers: { authorization: `Bearer ${token}` },
      payload: { month: "2026-12-01", amountPaise: 1_000_000, source: "Salary" },
    });
    const catRes = await app.inject({
      method: "POST",
      url: "/v1/categories",
      headers: { authorization: `Bearer ${token}` },
      payload: { name: "Custom Delete Cat" },
    });
    const cat = catRes.json<{ id: string }>();
    await app.inject({
      method: "POST",
      url: "/v1/expenses",
      headers: { authorization: `Bearer ${token}` },
      payload: { categoryId: cat.id, amountPaise: 25_000, spentOn: "2026-12-07" },
    });

    const exportRes = await app.inject({
      method: "GET",
      url: "/v1/account/export",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(exportRes.statusCode).toBe(200);
    expect(exportRes.headers["content-disposition"]).toContain("due-day-export.json");
    const exported = accountExportResponseSchema.parse(exportRes.json());
    expect(exported.profile.email).toBe(email);
    expect(exported.loans).toHaveLength(1);
    expect(exported.incomeEntries).toHaveLength(1);
    expect(exported.customCategories).toHaveLength(1);
    expect(exported.expenses).toHaveLength(1);
    expect(exported.devices).toHaveLength(1);

    // Delete account
    const deleteRes = await app.inject({
      method: "DELETE",
      url: "/v1/account",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(deleteRes.statusCode).toBe(204);

    // Existing token is immediately rejected
    const meAfterDelete = await app.inject({
      method: "GET",
      url: "/v1/me",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(meAfterDelete.statusCode).toBe(401);

    // Verify all user rows are gone from PostgreSQL
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(0);
    expect(await prisma.loan.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.expense.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.category.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.otpCode.count({ where: { email } })).toBe(0);
  });

  it("serves public deletion/privacy HTML pages, security headers, and enforces body size limits", async () => {
    const deletionPage = await app.inject({ method: "GET", url: "/account-deletion" });
    expect(deletionPage.statusCode).toBe(200);
    expect(deletionPage.headers["content-type"]).toContain("text/html");
    expect(deletionPage.headers["x-content-type-options"]).toBe("nosniff");
    expect(deletionPage.body).toContain("Due Day");
    expect(deletionPage.body).toContain("Delete Your Account");

    const privacyPage = await app.inject({ method: "GET", url: "/privacy-policy" });
    expect(privacyPage.statusCode).toBe(200);
    expect(privacyPage.body).toContain("Due Day");
    expect(privacyPage.body).toContain("Privacy Policy");

    const oversizedRes = await app.inject({
      method: "POST",
      url: "/v1/auth/request-otp",
      payload: { email: `${"a".repeat(300_000)}@example.com` },
    });
    expect(oversizedRes.statusCode).toBe(413);
  });
});
