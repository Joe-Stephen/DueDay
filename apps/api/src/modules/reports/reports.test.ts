import {
  cashflowReportResponseSchema,
  interestReportResponseSchema,
  payoffReportResponseSchema,
  spendingReportResponseSchema,
} from "@due-day/shared";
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

describe("reports API integration", () => {
  const emailDomain = "reports-test.local";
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

  let token = "";

  beforeAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
  });

  beforeEach(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
    const user = await prisma.user.create({
      data: { email: `rep@${emailDomain}`, timezone: "Asia/Kolkata" },
    });
    token = await signAccessToken(
      { userId: user.id, email: user.email },
      TEST_JWT_ACCESS_SECRET,
      fixedNow,
    );
  });

  afterAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
    await app.close();
    await prisma.$disconnect();
  });

  it("computes cashflow, spending, interest, payoff reports and escapes CSV formula payloads", async () => {
    // Create a 3-month 12% loan starting Dec 2026 and pay installment 1
    const loanRes = await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: "HDFC",
        loanType: "PERSONAL",
        principalPaise: 300_000,
        interestRateBps: 1200,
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
      payload: { paidOn: "2026-12-05" },
    });

    // Income for Dec 2026: 1,000,000 paise
    await app.inject({
      method: "POST",
      url: "/v1/income",
      headers: { authorization: `Bearer ${token}` },
      payload: { month: "2026-12-01", amountPaise: 1_000_000, source: "Salary" },
    });

    // Category + expense (including CSV injection payload in notes)
    const catRes = await app.inject({
      method: "POST",
      url: "/v1/categories",
      headers: { authorization: `Bearer ${token}` },
      payload: { name: "Dining" },
    });
    const cat = catRes.json<{ id: string }>();

    await app.inject({
      method: "POST",
      url: "/v1/expenses",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        categoryId: cat.id,
        amountPaise: 250_000,
        spentOn: "2026-12-06",
        notes: "=CMD('calc')",
      },
    });

    const cashflowRes = await app.inject({
      method: "GET",
      url: "/v1/reports/cashflow?months=3",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(cashflowRes.statusCode).toBe(200);
    const cashflow = cashflowReportResponseSchema.parse(cashflowRes.json());
    expect(cashflow.months.map((m) => m.month)).toEqual(["2026-10", "2026-11", "2026-12"]);
    const dec = cashflow.months[2];
    expect(dec?.incomePaise).toBe(1_000_000);
    expect(dec?.expensePaise).toBe(250_000);
    expect(dec?.emiPaidPaise).toBeGreaterThan(0);
    expect(dec?.netCashflowPaise).toBe(1_000_000 - 250_000 - (dec?.emiPaidPaise ?? 0));

    const spendingRes = await app.inject({
      method: "GET",
      url: "/v1/reports/spending?month=2026-12",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(spendingRes.statusCode).toBe(200);
    const spending = spendingReportResponseSchema.parse(spendingRes.json());
    expect(spending.totalExpensePaise).toBe(250_000);
    expect(spending.categories[0]?.categoryName).toBe("Dining");
    expect(spending.categories[0]?.sharePercent).toBe(100);

    const interestRes = await app.inject({
      method: "GET",
      url: "/v1/reports/interest",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(interestRes.statusCode).toBe(200);
    const interest = interestReportResponseSchema.parse(interestRes.json());
    expect(interest.totalInterestPaidPaise).toBe(3_000); // 1% of 300,000 on month 1
    expect(interest.totalPrincipalPaidPaise + interest.totalPrincipalRemainingPaise).toBe(300_000);

    const payoffRes = await app.inject({
      method: "GET",
      url: "/v1/reports/payoff",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(payoffRes.statusCode).toBe(200);
    const payoff = payoffReportResponseSchema.parse(payoffRes.json());
    expect(payoff.debtFreeDate).toBe("2027-02-05");
    expect(payoff.loans[0]?.remainingInstallments).toBe(2);
    expect(payoff.timeline.at(-1)?.remainingPrincipalPaise).toBe(0);

    const csvRes = await app.inject({
      method: "GET",
      url: "/v1/reports/export.csv",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.headers["content-disposition"]).toContain("due-day-report.csv");
    expect(csvRes.body).toContain("RecordType,Date,Title,SubType,AmountINR,StatusOrNotes");
    expect(csvRes.body).toContain("'=CMD('calc')");
    expect(csvRes.body).not.toContain(",=CMD");
  });
});
