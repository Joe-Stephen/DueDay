import {
  emiScheduleItemSchema,
  loanDetailSchema,
  loanSummarySchema,
  recordPaymentResponseSchema,
  undoPaymentResponseSchema,
} from "@emi-tracker/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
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

describe("loans & payments API integration", () => {
  const emailDomain = "loans-test.local";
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

  let userAToken = "";
  let userBToken = "";

  beforeAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
  });

  beforeEach(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
    const userA = await prisma.user.create({
      data: { email: `usera@${emailDomain}`, name: "User A" },
    });
    const userB = await prisma.user.create({
      data: { email: `userb@${emailDomain}`, name: "User B" },
    });
    userAToken = await signAccessToken(
      { userId: userA.id, email: userA.email },
      TEST_JWT_ACCESS_SECRET,
      fixedNow,
    );
    userBToken = await signAccessToken(
      { userId: userB.id, email: userB.email },
      TEST_JWT_ACCESS_SECRET,
      fixedNow,
    );
  });

  afterAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
    await app.close();
    await prisma.$disconnect();
  });

  it("creates a loan with generated schedule in one transaction and lists it", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${userAToken}` },
      payload: {
        provider: "HDFC Bank",
        loanType: "PERSONAL",
        principalPaise: 10_000_000,
        interestRateBps: 1200,
        tenureMonths: 12,
        startDate: "2026-12-01",
        dueDay: 10,
        autopayEnabled: true,
        notes: "Medical bill",
      },
    });

    expect(createRes.statusCode).toBe(201);
    const created = loanDetailSchema.parse(createRes.json());
    expect(created.emiPaise).toBe(888_488);
    expect(created.schedules).toHaveLength(12);
    expect(created.schedules[0]?.dueDate).toBe("2026-12-10");
    expect(created.schedules.at(-1)?.closingBalancePaise).toBe(0);
    expect(created.outstandingPrincipalPaise).toBe(10_000_000);

    const listRes = await app.inject({
      method: "GET",
      url: "/v1/loans?status=ACTIVE",
      headers: { authorization: `Bearer ${userAToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    const loans = z.array(loanSummarySchema).parse(listRes.json());
    expect(loans).toHaveLength(1);
    expect(loans[0]?.id).toBe(created.id);
    expect(loans[0]?.nextDueDate).toBe("2026-12-10");
  });

  it("records payment, closes loan when last installment paid, and undoes payment via DELETE /v1/payments/:id", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${userAToken}` },
      payload: {
        provider: "Bajaj Finserv",
        loanType: "BNPL",
        principalPaise: 200_000,
        interestRateBps: 0,
        tenureMonths: 2,
        startDate: "2026-12-01",
        dueDay: 5,
        autopayEnabled: false,
      },
    });
    const loan = loanDetailSchema.parse(createRes.json());
    const firstSchedule = loan.schedules[0];
    const secondSchedule = loan.schedules[1];
    expect(firstSchedule).toBeDefined();
    expect(secondSchedule).toBeDefined();

    // Pay 1st installment (auto-selects earliest unpaid)
    const pay1Res = await app.inject({
      method: "POST",
      url: `/v1/loans/${loan.id}/payments`,
      headers: { authorization: `Bearer ${userAToken}` },
      payload: { paidOn: "2026-12-05", notes: "UPI" },
    });
    expect(pay1Res.statusCode).toBe(201);
    const pay1 = recordPaymentResponseSchema.parse(pay1Res.json());
    expect(pay1.schedule.id).toBe(firstSchedule?.id);
    expect(pay1.schedule.status).toBe("PAID");
    expect(pay1.loanStatus).toBe("ACTIVE");

    // Pay 2nd installment -> loan automatically becomes CLOSED
    const pay2Res = await app.inject({
      method: "POST",
      url: `/v1/loans/${loan.id}/payments`,
      headers: { authorization: `Bearer ${userAToken}` },
      payload: { scheduleId: secondSchedule?.id, paidOn: "2027-01-05" },
    });
    expect(pay2Res.statusCode).toBe(201);
    const pay2 = recordPaymentResponseSchema.parse(pay2Res.json());
    expect(pay2.loanStatus).toBe("CLOSED");

    // Paying already-paid installment returns 409
    const duplicatePayRes = await app.inject({
      method: "POST",
      url: `/v1/loans/${loan.id}/payments`,
      headers: { authorization: `Bearer ${userAToken}` },
      payload: { scheduleId: secondSchedule?.id },
    });
    expect(duplicatePayRes.statusCode).toBe(409);

    // Undo 2nd payment -> schedule reverts to PENDING, loan reopens to ACTIVE
    const undoRes = await app.inject({
      method: "DELETE",
      url: `/v1/payments/${pay2.payment.id}`,
      headers: { authorization: `Bearer ${userAToken}` },
    });
    expect(undoRes.statusCode).toBe(200);
    const undone = undoPaymentResponseSchema.parse(undoRes.json());
    expect(undone.schedule?.status).toBe("PENDING");
    expect(undone.schedule?.paidAt).toBeNull();
    expect(undone.loanStatus).toBe("ACTIVE");
  });

  it("regenerates only future PENDING installments on loan edit without rewriting PAID history", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${userAToken}` },
      payload: {
        provider: "SBI",
        loanType: "VEHICLE",
        principalPaise: 600_000,
        interestRateBps: 0,
        tenureMonths: 3,
        startDate: "2026-12-01",
        dueDay: 10,
        autopayEnabled: false,
      },
    });
    const created = loanDetailSchema.parse(createRes.json());
    const paidInstallment = created.schedules[0];
    expect(paidInstallment).toBeDefined();

    // Mark installment 1 paid
    await app.inject({
      method: "POST",
      url: `/v1/loans/${created.id}/payments`,
      headers: { authorization: `Bearer ${userAToken}` },
      payload: {},
    });

    // Edit rate, tenure (3 -> 4 months), and dueDay (10 -> 20)
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/v1/loans/${created.id}`,
      headers: { authorization: `Bearer ${userAToken}` },
      payload: {
        interestRateBps: 1200,
        tenureMonths: 4,
        dueDay: 20,
      },
    });
    expect(patchRes.statusCode).toBe(200);
    const updated = loanDetailSchema.parse(patchRes.json());
    expect(updated.schedules).toHaveLength(4);

    // Installment 1 stays PAID with original amount and due date
    expect(updated.schedules[0]?.status).toBe("PAID");
    expect(updated.schedules[0]?.dueDate).toBe("2026-12-10");
    expect(updated.schedules[0]?.amountPaise).toBe(200_000);

    // Installments 2..4 regenerated on dueDay 20 from remaining 400,000 balance
    expect(updated.schedules[1]?.status).toBe("PENDING");
    expect(updated.schedules[1]?.dueDate).toBe("2027-01-20");
    expect(updated.schedules[2]?.dueDate).toBe("2027-02-20");
    expect(updated.schedules[3]?.dueDate).toBe("2027-03-20");
    expect(updated.schedules[3]?.closingBalancePaise).toBe(0);
    const regeneratedPrincipal = updated.schedules
      .slice(1)
      .reduce((sum, item) => sum + item.principalPaise, 0);
    expect(regeneratedPrincipal).toBe(400_000);
  });

  it("soft-closes loan via DELETE /v1/loans/:id and returns 404 when User B accesses User A's loan or payment", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/v1/loans",
      headers: { authorization: `Bearer ${userAToken}` },
      payload: {
        provider: "Axis Bank",
        loanType: "HOME",
        principalPaise: 500_000,
        interestRateBps: 900,
        tenureMonths: 5,
        startDate: "2026-12-01",
        dueDay: 15,
        autopayEnabled: true,
      },
    });
    const loan = loanDetailSchema.parse(createRes.json());

    const payRes = await app.inject({
      method: "POST",
      url: `/v1/loans/${loan.id}/payments`,
      headers: { authorization: `Bearer ${userAToken}` },
      payload: {},
    });
    const payment = recordPaymentResponseSchema.parse(payRes.json()).payment;

    // User B gets 404 (not 403!) on every loan and payment operation
    const bGet = await app.inject({
      method: "GET",
      url: `/v1/loans/${loan.id}`,
      headers: { authorization: `Bearer ${userBToken}` },
    });
    expect(bGet.statusCode).toBe(404);

    const bSchedule = await app.inject({
      method: "GET",
      url: `/v1/loans/${loan.id}/schedule`,
      headers: { authorization: `Bearer ${userBToken}` },
    });
    expect(bSchedule.statusCode).toBe(404);
    expect(emiScheduleItemSchema.array().safeParse(loan.schedules).success).toBe(true);

    const bPatch = await app.inject({
      method: "PATCH",
      url: `/v1/loans/${loan.id}`,
      headers: { authorization: `Bearer ${userBToken}` },
      payload: { provider: "Hacked" },
    });
    expect(bPatch.statusCode).toBe(404);

    const bPay = await app.inject({
      method: "POST",
      url: `/v1/loans/${loan.id}/payments`,
      headers: { authorization: `Bearer ${userBToken}` },
      payload: {},
    });
    expect(bPay.statusCode).toBe(404);

    const bDeleteLoan = await app.inject({
      method: "DELETE",
      url: `/v1/loans/${loan.id}`,
      headers: { authorization: `Bearer ${userBToken}` },
    });
    expect(bDeleteLoan.statusCode).toBe(404);

    const bUndoPay = await app.inject({
      method: "DELETE",
      url: `/v1/payments/${payment.id}`,
      headers: { authorization: `Bearer ${userBToken}` },
    });
    expect(bUndoPay.statusCode).toBe(404);

    // User A soft-closes loan
    const aDeleteLoan = await app.inject({
      method: "DELETE",
      url: `/v1/loans/${loan.id}`,
      headers: { authorization: `Bearer ${userAToken}` },
    });
    expect(aDeleteLoan.statusCode).toBe(200);
    const closed = loanSummarySchema.parse(aDeleteLoan.json());
    expect(closed.status).toBe("CLOSED");
  });
});
