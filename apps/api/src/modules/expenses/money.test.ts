import {
  categoryItemSchema,
  expenseItemSchema,
  expenseListResponseSchema,
  incomeEntryItemSchema,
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

describe("income, categories & expenses API integration", () => {
  const emailDomain = "money-test.local";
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

  let tokenA = "";
  let tokenB = "";

  beforeAll(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
  });

  beforeEach(async () => {
    await cleanupTestUsersByDomain(prisma, emailDomain);
    const userA = await prisma.user.create({ data: { email: `a@${emailDomain}` } });
    const userB = await prisma.user.create({ data: { email: `b@${emailDomain}` } });
    tokenA = await signAccessToken(
      { userId: userA.id, email: userA.email },
      TEST_JWT_ACCESS_SECRET,
      fixedNow,
    );
    tokenB = await signAccessToken(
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

  it("handles monthly income CRUD, duplicate source conflict, and user scoping", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/v1/income",
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { month: "2026-12-01", amountPaise: 10_000_000, source: "Salary" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = incomeEntryItemSchema.parse(createRes.json());

    const dupRes = await app.inject({
      method: "POST",
      url: "/v1/income",
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { month: "2026-12-01", amountPaise: 2_000_000, source: "Salary" },
    });
    expect(dupRes.statusCode).toBe(409);

    const bUpdateRes = await app.inject({
      method: "PATCH",
      url: `/v1/income/${created.id}`,
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { amountPaise: 1 },
    });
    expect(bUpdateRes.statusCode).toBe(404);

    const aUpdateRes = await app.inject({
      method: "PATCH",
      url: `/v1/income/${created.id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { amountPaise: 12_000_000 },
    });
    expect(aUpdateRes.statusCode).toBe(200);
    expect(incomeEntryItemSchema.parse(aUpdateRes.json()).amountPaise).toBe(12_000_000);

    const listRes = await app.inject({
      method: "GET",
      url: "/v1/income?month=2026-12",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(listRes.statusCode).toBe(200);
    expect(z.array(incomeEntryItemSchema).parse(listRes.json())).toHaveLength(1);

    const delRes = await app.inject({
      method: "DELETE",
      url: `/v1/income/${created.id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(delRes.statusCode).toBe(204);
  });

  it("handles custom categories, cursor-paginated expenses, month filtering, and cross-user isolation", async () => {
    const catRes = await app.inject({
      method: "POST",
      url: "/v1/categories",
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { name: "Coffee & Chai" },
    });
    expect(catRes.statusCode).toBe(201);
    const customCat = categoryItemSchema.parse(catRes.json());
    expect(customCat.isDefault).toBe(false);

    // Case-insensitive duplicate rejected
    const dupCat = await app.inject({
      method: "POST",
      url: "/v1/categories",
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { name: "coffee & chai" },
    });
    expect(dupCat.statusCode).toBe(409);

    // User B cannot create an expense in User A's custom category -> 404
    const crossCatExpense = await app.inject({
      method: "POST",
      url: "/v1/expenses",
      headers: { authorization: `Bearer ${tokenB}` },
      payload: {
        categoryId: customCat.id,
        amountPaise: 5_000,
        spentOn: "2026-12-05",
      },
    });
    expect(crossCatExpense.statusCode).toBe(404);

    // Create 3 expenses in Dec + 1 in Nov for User A
    const dates = ["2026-12-01", "2026-12-03", "2026-12-07", "2026-11-20"] as const;
    const createdIds: string[] = [];
    for (const spentOn of dates) {
      const expRes = await app.inject({
        method: "POST",
        url: "/v1/expenses",
        headers: { authorization: `Bearer ${tokenA}` },
        payload: { categoryId: customCat.id, amountPaise: 10_000, spentOn },
      });
      expect(expRes.statusCode).toBe(201);
      createdIds.push(expenseItemSchema.parse(expRes.json()).id);
    }

    // Cursor pagination over December expenses (limit=2)
    const page1Res = await app.inject({
      method: "GET",
      url: "/v1/expenses?month=2026-12&limit=2",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(page1Res.statusCode).toBe(200);
    const page1 = expenseListResponseSchema.parse(page1Res.json());
    expect(page1.items).toHaveLength(2);
    expect(page1.totalMonthPaise).toBe(30_000);
    expect(page1.nextCursor).not.toBeNull();

    const page2Res = await app.inject({
      method: "GET",
      url: `/v1/expenses?month=2026-12&limit=2&cursor=${page1.nextCursor}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    const page2 = expenseListResponseSchema.parse(page2Res.json());
    expect(page2.items).toHaveLength(1);
    expect(page2.nextCursor).toBeNull();

    // User B gets 404 deleting User A's expense
    const firstId = createdIds[0];
    expect(firstId).toBeDefined();
    const bDel = await app.inject({
      method: "DELETE",
      url: `/v1/expenses/${firstId}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(bDel.statusCode).toBe(404);
  });
});
