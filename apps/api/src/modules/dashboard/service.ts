import type { DashboardDueItem, DashboardResponse } from "@emi-tracker/shared";
import type { PrismaClient } from "@prisma/client";
import type { Clock } from "@/lib/clock.js";
import {
  addCalendarDays,
  formatUtcDate,
  getMonthStartInTimezone,
  getTodayInTimezone,
  toUtcDate,
} from "@/lib/dates.js";
import { notFound } from "@/lib/errors.js";
import { toSafePaise } from "@/lib/money.js";
import { markOverdueForUser } from "@/modules/dashboard/overdue.js";

interface LoanAggregateRow {
  active_loan_count: bigint;
  total_monthly_emi_paise: bigint;
}

interface PrincipalAggregateRow {
  total_outstanding_principal_paise: bigint;
}

interface IncomeAggregateRow {
  entry_count: bigint;
  monthly_income_paise: bigint;
}

export interface DashboardServiceDeps {
  prisma: PrismaClient;
  clock: Clock;
}

export class DashboardService {
  private readonly prisma: PrismaClient;
  private readonly clock: Clock;

  public constructor(deps: DashboardServiceDeps) {
    this.prisma = deps.prisma;
    this.clock = deps.clock;
  }

  public async getDashboard(userId: string): Promise<DashboardResponse> {
    const now = this.clock.now();

    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, timezone: true },
    });
    if (!user) {
      throw notFound("User not found");
    }

    await markOverdueForUser(this.prisma, user.id, user.timezone, now);

    const asOfDate = getTodayInTimezone(now, user.timezone);
    const currentMonthStart = getMonthStartInTimezone(now, user.timezone);
    const currentMonth = currentMonthStart.slice(0, 7);
    const next7End = addCalendarDays(asOfDate, 7);
    const next30End = addCalendarDays(asOfDate, 30);

    const todayUtc = toUtcDate(asOfDate);
    const next30EndUtc = toUtcDate(next30End);

    const [loanAggRows, principalAggRows, incomeAggRows, upcomingRows, overdueRows] =
      await Promise.all([
        this.prisma.$queryRaw<LoanAggregateRow[]>`
          SELECT
            COUNT(*)::bigint AS active_loan_count,
            COALESCE(SUM("emiPaise"), 0)::bigint AS total_monthly_emi_paise
          FROM "Loan"
          WHERE "userId" = ${user.id}
            AND "status" = 'ACTIVE'
        `,
        this.prisma.$queryRaw<PrincipalAggregateRow[]>`
          SELECT
            COALESCE(SUM(es."principalPaise"), 0)::bigint AS total_outstanding_principal_paise
          FROM "EmiSchedule" AS es
          INNER JOIN "Loan" AS l ON l."id" = es."loanId"
          WHERE l."userId" = ${user.id}
            AND l."status" = 'ACTIVE'
            AND es."status" IN ('PENDING', 'OVERDUE')
        `,
        this.prisma.$queryRaw<IncomeAggregateRow[]>`
          SELECT
            COUNT(*)::bigint AS entry_count,
            COALESCE(SUM("amountPaise"), 0)::bigint AS monthly_income_paise
          FROM "IncomeEntry"
          WHERE "userId" = ${user.id}
            AND "month" = ${currentMonthStart}::date
        `,
        this.prisma.emiSchedule.findMany({
          where: {
            status: "PENDING",
            dueDate: { gte: todayUtc, lte: next30EndUtc },
            loan: { userId: user.id, status: "ACTIVE" },
          },
          include: {
            loan: {
              select: {
                id: true,
                provider: true,
                loanType: true,
                autopayEnabled: true,
              },
            },
          },
          orderBy: [{ dueDate: "asc" }, { installmentNo: "asc" }],
        }),
        this.prisma.emiSchedule.findMany({
          where: {
            status: "OVERDUE",
            loan: { userId: user.id, status: "ACTIVE" },
          },
          include: {
            loan: {
              select: {
                id: true,
                provider: true,
                loanType: true,
                autopayEnabled: true,
              },
            },
          },
          orderBy: [{ dueDate: "asc" }, { installmentNo: "asc" }],
        }),
      ]);

    const loanAgg = loanAggRows[0];
    const principalAgg = principalAggRows[0];
    const incomeAgg = incomeAggRows[0];

    const activeLoanCount = Number(loanAgg?.active_loan_count ?? 0n);
    const totalMonthlyEmiPaise = toSafePaise(loanAgg?.total_monthly_emi_paise ?? 0n);
    const totalOutstandingPrincipalPaise = toSafePaise(
      principalAgg?.total_outstanding_principal_paise ?? 0n,
    );
    const monthlyIncomePaise = toSafePaise(incomeAgg?.monthly_income_paise ?? 0n);
    const hasIncomeForCurrentMonth = Number(incomeAgg?.entry_count ?? 0n) > 0;

    const emiToIncomeRatio =
      monthlyIncomePaise > 0
        ? Math.round((totalMonthlyEmiPaise / monthlyIncomePaise) * 10_000) / 10_000
        : null;

    const mapItem = (row: (typeof upcomingRows)[number]): DashboardDueItem => ({
      scheduleId: row.id,
      loanId: row.loan.id,
      provider: row.loan.provider,
      loanType: row.loan.loanType,
      installmentNo: row.installmentNo,
      amountPaise: toSafePaise(row.amountPaise),
      dueDate: formatUtcDate(row.dueDate),
      autopayEnabled: row.loan.autopayEnabled,
      status: row.status,
    });

    const upcomingNext30Days = upcomingRows.map(mapItem);
    const upcomingNext7Days = upcomingNext30Days.filter((item) => item.dueDate <= next7End);
    const overdueInstallments = overdueRows.map(mapItem);

    return {
      asOfDate,
      currentMonth,
      activeLoanCount,
      totalMonthlyEmiPaise,
      totalOutstandingPrincipalPaise,
      monthlyIncomePaise,
      hasIncomeForCurrentMonth,
      emiToIncomeRatio,
      upcomingNext7Days,
      upcomingNext30Days,
      overdueInstallments,
    };
  }
}
