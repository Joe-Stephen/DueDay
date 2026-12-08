import { calculateEmi, generateSchedule } from "@emi-tracker/shared";
import { PrismaClient } from "@prisma/client";
import { loadEnvFiles } from "../src/config/env.js";

loadEnvFiles();

const DEFAULT_CATEGORIES = [
  "Food & Dining",
  "Groceries",
  "Rent & Utilities",
  "Transport",
  "Shopping",
  "Healthcare",
  "Entertainment",
  "Other",
] as const;

function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

async function seedDefaultCategories(prisma: PrismaClient): Promise<Map<string, string>> {
  const categoryIds = new Map<string, string>();

  for (const name of DEFAULT_CATEGORIES) {
    const existing = await prisma.category.findFirst({
      where: { userId: null, name },
      select: { id: true },
    });

    if (existing) {
      categoryIds.set(name, existing.id);
    } else {
      const created = await prisma.category.create({
        data: { userId: null, name },
        select: { id: true },
      });
      categoryIds.set(name, created.id);
    }
  }

  return categoryIds;
}

async function seed(): Promise<void> {
  const prisma = new PrismaClient();

  try {
    const categories = await seedDefaultCategories(prisma);
    const foodCategoryId = categories.get("Food & Dining");
    const groceriesCategoryId = categories.get("Groceries");
    const transportCategoryId = categories.get("Transport");

    if (!foodCategoryId || !groceriesCategoryId || !transportCategoryId) {
      throw new Error("Default categories missing after seed");
    }

    const aarav = await prisma.user.upsert({
      where: { email: "aarav.sharma@example.com" },
      update: { name: "Aarav Sharma" },
      create: {
        email: "aarav.sharma@example.com",
        name: "Aarav Sharma",
        timezone: "Asia/Kolkata",
        reminderDaysBefore: [3, 1],
        reminderHour: 9,
      },
    });

    const aaravLoanCount = await prisma.loan.count({ where: { userId: aarav.id } });
    if (aaravLoanCount === 0) {
      const homeEmi = calculateEmi(250_000_000, 875, 120);
      const homeSchedule = generateSchedule({
        principalPaise: 250_000_000,
        annualRateBps: 875,
        tenureMonths: 120,
        startDate: "2026-09-01",
        dueDay: 5,
      });

      const homeLoan = await prisma.loan.create({
        data: {
          userId: aarav.id,
          provider: "HDFC Bank",
          loanType: "HOME",
          principalPaise: BigInt(250_000_000),
          interestRateBps: 875,
          tenureMonths: 120,
          emiPaise: BigInt(homeEmi),
          startDate: toUtcDate("2026-09-01"),
          dueDay: 5,
          autopayEnabled: true,
          status: "ACTIVE",
          notes: "Home loan - Mumbai apartment",
        },
      });

      await prisma.emiSchedule.createMany({
        data: homeSchedule.map((item) => ({
          loanId: homeLoan.id,
          installmentNo: item.installmentNo,
          dueDate: toUtcDate(item.dueDate),
          amountPaise: BigInt(item.amountPaise),
          interestPaise: BigInt(item.interestPaise),
          principalPaise: BigInt(item.principalPaise),
          closingBalancePaise: BigInt(item.closingBalancePaise),
          status: item.installmentNo <= 2 ? "PAID" : "PENDING",
          paidAt: item.installmentNo <= 2 ? toUtcDate(item.dueDate) : null,
        })),
      });

      const paidRows = await prisma.emiSchedule.findMany({
        where: { loanId: homeLoan.id, status: "PAID" },
        orderBy: { installmentNo: "asc" },
      });

      for (const row of paidRows) {
        await prisma.payment.create({
          data: {
            loanId: homeLoan.id,
            scheduleId: row.id,
            amountPaise: row.amountPaise,
            paidOn: row.dueDate,
            notes: "Autopay debit",
          },
        });
      }

      const carEmi = calculateEmi(60_000_000, 950, 36);
      const carSchedule = generateSchedule({
        principalPaise: 60_000_000,
        annualRateBps: 950,
        tenureMonths: 36,
        startDate: "2026-10-01",
        dueDay: 10,
      });

      const carLoan = await prisma.loan.create({
        data: {
          userId: aarav.id,
          provider: "ICICI Bank",
          loanType: "VEHICLE",
          principalPaise: BigInt(60_000_000),
          interestRateBps: 950,
          tenureMonths: 36,
          emiPaise: BigInt(carEmi),
          startDate: toUtcDate("2026-10-01"),
          dueDay: 10,
          autopayEnabled: false,
          status: "ACTIVE",
        },
      });

      await prisma.emiSchedule.createMany({
        data: carSchedule.map((item) => ({
          loanId: carLoan.id,
          installmentNo: item.installmentNo,
          dueDate: toUtcDate(item.dueDate),
          amountPaise: BigInt(item.amountPaise),
          interestPaise: BigInt(item.interestPaise),
          principalPaise: BigInt(item.principalPaise),
          closingBalancePaise: BigInt(item.closingBalancePaise),
          status: "PENDING",
        })),
      });

      await prisma.incomeEntry.create({
        data: {
          userId: aarav.id,
          month: toUtcDate("2026-12-01"),
          amountPaise: BigInt(15_000_000),
          source: "Salary",
        },
      });

      await prisma.expense.createMany({
        data: [
          {
            userId: aarav.id,
            categoryId: groceriesCategoryId,
            amountPaise: BigInt(450_000),
            spentOn: toUtcDate("2026-12-03"),
            notes: "Weekly groceries",
          },
          {
            userId: aarav.id,
            categoryId: foodCategoryId,
            amountPaise: BigInt(120_000),
            spentOn: toUtcDate("2026-12-05"),
            notes: "Dinner out",
          },
        ],
      });
    }

    const priya = await prisma.user.upsert({
      where: { email: "priya.nair@example.com" },
      update: { name: "Priya Nair" },
      create: {
        email: "priya.nair@example.com",
        name: "Priya Nair",
        timezone: "Asia/Kolkata",
        reminderDaysBefore: [3],
        reminderHour: 10,
      },
    });

    const priyaLoanCount = await prisma.loan.count({ where: { userId: priya.id } });
    if (priyaLoanCount === 0) {
      const personalEmi = calculateEmi(30_000_000, 1150, 24);
      const personalSchedule = generateSchedule({
        principalPaise: 30_000_000,
        annualRateBps: 1150,
        tenureMonths: 24,
        startDate: "2026-11-01",
        dueDay: 15,
      });

      const personalLoan = await prisma.loan.create({
        data: {
          userId: priya.id,
          provider: "Axis Bank",
          loanType: "PERSONAL",
          principalPaise: BigInt(30_000_000),
          interestRateBps: 1150,
          tenureMonths: 24,
          emiPaise: BigInt(personalEmi),
          startDate: toUtcDate("2026-11-01"),
          dueDay: 15,
          autopayEnabled: true,
          status: "ACTIVE",
        },
      });

      await prisma.emiSchedule.createMany({
        data: personalSchedule.map((item) => ({
          loanId: personalLoan.id,
          installmentNo: item.installmentNo,
          dueDate: toUtcDate(item.dueDate),
          amountPaise: BigInt(item.amountPaise),
          interestPaise: BigInt(item.interestPaise),
          principalPaise: BigInt(item.principalPaise),
          closingBalancePaise: BigInt(item.closingBalancePaise),
          status: "PENDING",
        })),
      });

      await prisma.incomeEntry.create({
        data: {
          userId: priya.id,
          month: toUtcDate("2026-12-01"),
          amountPaise: BigInt(9_500_000),
          source: "Salary",
        },
      });

      await prisma.expense.create({
        data: {
          userId: priya.id,
          categoryId: transportCategoryId,
          amountPaise: BigInt(180_000),
          spentOn: toUtcDate("2026-12-04"),
          notes: "Metro & cab pass",
        },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

seed().catch((error: unknown) => {
  console.error("Failed to seed database:", error);
  process.exit(1);
});
