import type { AccountExportResponse } from "@emi-tracker/shared";
import type { PrismaClient } from "@prisma/client";
import type { Clock } from "@/lib/clock.js";
import { formatUtcDate } from "@/lib/dates.js";
import { notFound } from "@/lib/errors.js";
import { toSafePaise } from "@/lib/money.js";
import { toLoanDetail } from "@/modules/loans/schedule.js";

export class AccountService {
  private readonly prisma: PrismaClient;
  private readonly clock: Clock;

  public constructor(deps: { prisma: PrismaClient; clock: Clock }) {
    this.prisma = deps.prisma;
    this.clock = deps.clock;
  }

  public async exportAccountData(userId: string): Promise<AccountExportResponse> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user) {
      throw notFound("User not found");
    }

    const [loans, incomeEntries, customCategories, expenses, devices] = await Promise.all([
      this.prisma.loan.findMany({
        where: { userId },
        include: {
          schedules: { orderBy: { installmentNo: "asc" } },
          payments: { orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }] },
        },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.incomeEntry.findMany({
        where: { userId },
        orderBy: [{ month: "asc" }, { source: "asc" }],
      }),
      this.prisma.category.findMany({
        where: { userId },
        orderBy: { name: "asc" },
      }),
      this.prisma.expense.findMany({
        where: { userId },
        include: { category: true },
        orderBy: [{ spentOn: "asc" }, { createdAt: "asc" }],
      }),
      this.prisma.deviceToken.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return {
      exportedAt: this.clock.now().toISOString(),
      profile: {
        id: user.id,
        email: user.email,
        name: user.name,
        timezone: user.timezone,
        reminderDaysBefore: user.reminderDaysBefore,
        reminderHour: user.reminderHour,
        createdAt: user.createdAt.toISOString(),
      },
      loans: loans.map((loan) => toLoanDetail(loan, loan.schedules, loan.payments)),
      incomeEntries: incomeEntries.map((entry) => ({
        id: entry.id,
        month: formatUtcDate(entry.month),
        amountPaise: toSafePaise(entry.amountPaise),
        source: entry.source,
        notes: entry.notes,
        createdAt: entry.createdAt.toISOString(),
        updatedAt: entry.updatedAt.toISOString(),
      })),
      customCategories: customCategories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        isDefault: false,
      })),
      expenses: expenses.map((exp) => ({
        id: exp.id,
        categoryId: exp.categoryId,
        categoryName: exp.category.name,
        amountPaise: toSafePaise(exp.amountPaise),
        spentOn: formatUtcDate(exp.spentOn),
        notes: exp.notes,
        createdAt: exp.createdAt.toISOString(),
        updatedAt: exp.updatedAt.toISOString(),
      })),
      devices: devices.map((device) => ({
        id: device.id,
        token: device.token,
        platform:
          device.platform === "ios" || device.platform === "web" ? device.platform : "android",
        lastSeenAt: device.lastSeenAt.toISOString(),
      })),
    };
  }

  public async deleteAccount(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: { id: true, email: true },
      });

      if (!user) {
        throw notFound("User not found");
      }

      // Delete expenses before user custom categories to satisfy Expense -> Category FK.
      await tx.expense.deleteMany({ where: { userId: user.id } });
      await tx.category.deleteMany({ where: { userId: user.id } });
      await tx.otpCode.deleteMany({ where: { email: user.email } });
      await tx.user.delete({ where: { id: user.id } });
    });
  }
}
