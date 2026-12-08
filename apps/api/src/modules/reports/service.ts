import type {
  CashflowReportResponse,
  InterestReportResponse,
  LoanInterestBreakdown,
  LoanPayoffItem,
  LoanStatus,
  LoanType,
  MonthlyCashflowPoint,
  PayoffReportResponse,
  PayoffTimelinePoint,
  SpendingReportResponse,
} from "@emi-tracker/shared";
import type { PrismaClient } from "@prisma/client";
import type { Clock } from "@/lib/clock.js";
import { addCalendarMonthsFirstDay, formatUtcDate, getMonthStartInTimezone } from "@/lib/dates.js";
import { notFound } from "@/lib/errors.js";
import { toSafePaise } from "@/lib/money.js";

interface MonthSumRow {
  month_key: string;
  total_paise: bigint;
}

interface CategorySumRow {
  category_id: string;
  category_name: string;
  total_paise: bigint;
}

interface LoanInterestRow {
  loan_id: string;
  provider: string;
  loan_type: LoanType;
  status: LoanStatus;
  principal_paid_paise: bigint;
  interest_paid_paise: bigint;
  principal_remaining_paise: bigint;
  interest_remaining_paise: bigint;
}

function escapeCsvCell(value: string): string {
  const formulaSafe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(formulaSafe)) {
    return `"${formulaSafe.replaceAll('"', '""')}"`;
  }
  return formulaSafe;
}

function formatPaiseDecimal(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.trunc(abs / 100);
  const rem = abs % 100;
  return `${sign}${rupees}.${String(rem).padStart(2, "0")}`;
}

export class ReportsService {
  private readonly prisma: PrismaClient;
  private readonly clock: Clock;

  public constructor(deps: { prisma: PrismaClient; clock: Clock }) {
    this.prisma = deps.prisma;
    this.clock = deps.clock;
  }

  private async getUserTimezone(userId: string): Promise<string> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { timezone: true },
    });
    if (!user) {
      throw notFound("User not found");
    }
    return user.timezone;
  }

  public async getCashflow(userId: string, monthCount: number): Promise<CashflowReportResponse> {
    const timeZone = await this.getUserTimezone(userId);
    const currentMonthStart = getMonthStartInTimezone(this.clock.now(), timeZone);
    const windowStart = addCalendarMonthsFirstDay(currentMonthStart, -(monthCount - 1));
    const windowEndExcl = addCalendarMonthsFirstDay(currentMonthStart, 1);

    const [incomeRows, expenseRows, emiPaidRows, emiScheduledRows] = await Promise.all([
      this.prisma.$queryRaw<MonthSumRow[]>`
        SELECT
          TO_CHAR("month", 'YYYY-MM') AS month_key,
          COALESCE(SUM("amountPaise"), 0)::bigint AS total_paise
        FROM "IncomeEntry"
        WHERE "userId" = ${userId}
          AND "month" >= ${windowStart}::date
          AND "month" < ${windowEndExcl}::date
        GROUP BY 1
      `,
      this.prisma.$queryRaw<MonthSumRow[]>`
        SELECT
          TO_CHAR("spentOn", 'YYYY-MM') AS month_key,
          COALESCE(SUM("amountPaise"), 0)::bigint AS total_paise
        FROM "Expense"
        WHERE "userId" = ${userId}
          AND "spentOn" >= ${windowStart}::date
          AND "spentOn" < ${windowEndExcl}::date
        GROUP BY 1
      `,
      this.prisma.$queryRaw<MonthSumRow[]>`
        SELECT
          TO_CHAR(p."paidOn", 'YYYY-MM') AS month_key,
          COALESCE(SUM(p."amountPaise"), 0)::bigint AS total_paise
        FROM "Payment" AS p
        INNER JOIN "Loan" AS l ON l."id" = p."loanId"
        WHERE l."userId" = ${userId}
          AND p."paidOn" >= ${windowStart}::date
          AND p."paidOn" < ${windowEndExcl}::date
        GROUP BY 1
      `,
      this.prisma.$queryRaw<MonthSumRow[]>`
        SELECT
          TO_CHAR(es."dueDate", 'YYYY-MM') AS month_key,
          COALESCE(SUM(es."amountPaise"), 0)::bigint AS total_paise
        FROM "EmiSchedule" AS es
        INNER JOIN "Loan" AS l ON l."id" = es."loanId"
        WHERE l."userId" = ${userId}
          AND l."status" = 'ACTIVE'
          AND es."dueDate" >= ${windowStart}::date
          AND es."dueDate" < ${windowEndExcl}::date
        GROUP BY 1
      `,
    ]);

    const toMap = (rows: MonthSumRow[]): Map<string, number> => {
      const map = new Map<string, number>();
      for (const row of rows) {
        map.set(row.month_key, toSafePaise(row.total_paise));
      }
      return map;
    };

    const incomeMap = toMap(incomeRows);
    const expenseMap = toMap(expenseRows);
    const emiPaidMap = toMap(emiPaidRows);
    const emiScheduledMap = toMap(emiScheduledRows);

    const months: MonthlyCashflowPoint[] = [];
    for (let offset = 0; offset < monthCount; offset += 1) {
      const monthKey = addCalendarMonthsFirstDay(windowStart, offset).slice(0, 7);
      const incomePaise = incomeMap.get(monthKey) ?? 0;
      const expensePaise = expenseMap.get(monthKey) ?? 0;
      const emiPaidPaise = emiPaidMap.get(monthKey) ?? 0;
      const emiScheduledPaise = emiScheduledMap.get(monthKey) ?? 0;
      const netCashflowPaise = incomePaise - expensePaise - emiPaidPaise;
      const emiForRatio = emiScheduledPaise > 0 ? emiScheduledPaise : emiPaidPaise;
      const emiToIncomeRatio =
        incomePaise > 0 ? Math.round((emiForRatio / incomePaise) * 10_000) / 10_000 : null;

      months.push({
        month: monthKey,
        incomePaise,
        expensePaise,
        emiPaidPaise,
        emiScheduledPaise,
        netCashflowPaise,
        emiToIncomeRatio,
      });
    }

    return { months };
  }

  public async getSpending(userId: string, month?: string): Promise<SpendingReportResponse> {
    const timeZone = await this.getUserTimezone(userId);
    const targetMonth = month ?? getMonthStartInTimezone(this.clock.now(), timeZone).slice(0, 7);
    const monthStart = `${targetMonth}-01`;
    const nextMonthStart = addCalendarMonthsFirstDay(monthStart, 1);

    const rows = await this.prisma.$queryRaw<CategorySumRow[]>`
      SELECT
        c."id" AS category_id,
        c."name" AS category_name,
        COALESCE(SUM(e."amountPaise"), 0)::bigint AS total_paise
      FROM "Expense" AS e
      INNER JOIN "Category" AS c ON c."id" = e."categoryId"
      WHERE e."userId" = ${userId}
        AND e."spentOn" >= ${monthStart}::date
        AND e."spentOn" < ${nextMonthStart}::date
      GROUP BY c."id", c."name"
      ORDER BY total_paise DESC, c."name" ASC
    `;

    const totalExpensePaise = rows.reduce((sum, row) => sum + toSafePaise(row.total_paise), 0);

    const categories = rows.map((row) => {
      const amountPaise = toSafePaise(row.total_paise);
      const sharePercent =
        totalExpensePaise > 0 ? Math.round((amountPaise / totalExpensePaise) * 10_000) / 100 : 0;
      return {
        categoryId: row.category_id,
        categoryName: row.category_name,
        amountPaise,
        sharePercent,
      };
    });

    return {
      month: targetMonth,
      totalExpensePaise,
      categories,
    };
  }

  public async getInterest(userId: string): Promise<InterestReportResponse> {
    await this.getUserTimezone(userId);

    const rows = await this.prisma.$queryRaw<LoanInterestRow[]>`
      SELECT
        l."id" AS loan_id,
        l."provider" AS provider,
        l."loanType" AS loan_type,
        l."status" AS status,
        COALESCE(SUM(CASE WHEN es."status" = 'PAID' THEN es."principalPaise" ELSE 0 END), 0)::bigint AS principal_paid_paise,
        COALESCE(SUM(CASE WHEN es."status" = 'PAID' THEN es."interestPaise" ELSE 0 END), 0)::bigint AS interest_paid_paise,
        COALESCE(SUM(CASE WHEN es."status" <> 'PAID' THEN es."principalPaise" ELSE 0 END), 0)::bigint AS principal_remaining_paise,
        COALESCE(SUM(CASE WHEN es."status" <> 'PAID' THEN es."interestPaise" ELSE 0 END), 0)::bigint AS interest_remaining_paise
      FROM "Loan" AS l
      LEFT JOIN "EmiSchedule" AS es ON es."loanId" = l."id"
      WHERE l."userId" = ${userId}
      GROUP BY l."id", l."provider", l."loanType", l."status"
      ORDER BY l."status" ASC, l."createdAt" DESC
    `;

    let totalPrincipalPaidPaise = 0;
    let totalInterestPaidPaise = 0;
    let totalPrincipalRemainingPaise = 0;
    let totalInterestRemainingPaise = 0;

    const loans: LoanInterestBreakdown[] = rows.map((row) => {
      const principalPaidPaise = toSafePaise(row.principal_paid_paise);
      const interestPaidPaise = toSafePaise(row.interest_paid_paise);
      const principalRemainingPaise = toSafePaise(row.principal_remaining_paise);
      const interestRemainingPaise = toSafePaise(row.interest_remaining_paise);

      totalPrincipalPaidPaise += principalPaidPaise;
      totalInterestPaidPaise += interestPaidPaise;
      totalPrincipalRemainingPaise += principalRemainingPaise;
      totalInterestRemainingPaise += interestRemainingPaise;

      return {
        loanId: row.loan_id,
        provider: row.provider,
        loanType: row.loan_type,
        status: row.status,
        principalPaidPaise,
        interestPaidPaise,
        principalRemainingPaise,
        interestRemainingPaise,
      };
    });

    return {
      totalPrincipalPaidPaise,
      totalInterestPaidPaise,
      totalPrincipalRemainingPaise,
      totalInterestRemainingPaise,
      loans,
    };
  }

  public async getPayoff(userId: string): Promise<PayoffReportResponse> {
    await this.getUserTimezone(userId);

    const activeLoans = await this.prisma.loan.findMany({
      where: { userId, status: "ACTIVE" },
      include: {
        schedules: {
          where: { status: { in: ["PENDING", "OVERDUE"] } },
          orderBy: { dueDate: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    let debtFreeDate: string | null = null;
    let totalRemainingPrincipal = 0;

    const monthlyPaymentMap = new Map<string, number>();
    const monthlyPrincipalMap = new Map<string, number>();

    const loans: LoanPayoffItem[] = activeLoans.map((loan) => {
      let outstandingPrincipalPaise = 0;
      let lastDueDate: string | null = null;

      for (const s of loan.schedules) {
        const principal = toSafePaise(s.principalPaise);
        const amount = toSafePaise(s.amountPaise);
        const dueStr = formatUtcDate(s.dueDate);
        const monthKey = dueStr.slice(0, 7);

        outstandingPrincipalPaise += principal;
        if (lastDueDate === null || dueStr > lastDueDate) {
          lastDueDate = dueStr;
        }

        monthlyPaymentMap.set(monthKey, (monthlyPaymentMap.get(monthKey) ?? 0) + amount);
        monthlyPrincipalMap.set(monthKey, (monthlyPrincipalMap.get(monthKey) ?? 0) + principal);
      }

      totalRemainingPrincipal += outstandingPrincipalPaise;
      if (lastDueDate !== null && (debtFreeDate === null || lastDueDate > debtFreeDate)) {
        debtFreeDate = lastDueDate;
      }

      return {
        loanId: loan.id,
        provider: loan.provider,
        loanType: loan.loanType,
        remainingInstallments: loan.schedules.length,
        outstandingPrincipalPaise,
        payoffDate: lastDueDate,
      };
    });

    const sortedMonths = [...monthlyPaymentMap.keys()].sort();
    const timeline: PayoffTimelinePoint[] = [];
    let runningRemaining = totalRemainingPrincipal;

    for (const month of sortedMonths) {
      const scheduledPaymentPaise = monthlyPaymentMap.get(month) ?? 0;
      const principalReduction = monthlyPrincipalMap.get(month) ?? 0;
      runningRemaining = Math.max(0, runningRemaining - principalReduction);

      timeline.push({
        month,
        scheduledPaymentPaise,
        remainingPrincipalPaise: runningRemaining,
      });
    }

    return {
      debtFreeDate,
      loans,
      timeline,
    };
  }

  public async exportCsv(userId: string): Promise<string> {
    await this.getUserTimezone(userId);

    const [loans, incomes, expenses] = await Promise.all([
      this.prisma.loan.findMany({
        where: { userId },
        include: {
          payments: { orderBy: { paidOn: "asc" } },
        },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.incomeEntry.findMany({
        where: { userId },
        orderBy: [{ month: "asc" }, { source: "asc" }],
      }),
      this.prisma.expense.findMany({
        where: { userId },
        include: { category: true },
        orderBy: [{ spentOn: "asc" }, { createdAt: "asc" }],
      }),
    ]);

    const rows: string[][] = [
      ["RecordType", "Date", "Title", "SubType", "AmountINR", "StatusOrNotes"],
    ];

    for (const loan of loans) {
      rows.push([
        "LOAN",
        formatUtcDate(loan.startDate),
        loan.provider,
        loan.loanType,
        formatPaiseDecimal(toSafePaise(loan.principalPaise)),
        `${loan.status} (EMI ${formatPaiseDecimal(toSafePaise(loan.emiPaise))})`,
      ]);

      for (const payment of loan.payments) {
        rows.push([
          "EMI_PAYMENT",
          formatUtcDate(payment.paidOn),
          loan.provider,
          loan.loanType,
          formatPaiseDecimal(toSafePaise(payment.amountPaise)),
          payment.notes ?? "",
        ]);
      }
    }

    for (const income of incomes) {
      rows.push([
        "INCOME",
        formatUtcDate(income.month),
        income.source,
        "INCOME",
        formatPaiseDecimal(toSafePaise(income.amountPaise)),
        income.notes ?? "",
      ]);
    }

    for (const expense of expenses) {
      rows.push([
        "EXPENSE",
        formatUtcDate(expense.spentOn),
        expense.category.name,
        "EXPENSE",
        formatPaiseDecimal(toSafePaise(expense.amountPaise)),
        expense.notes ?? "",
      ]);
    }

    return rows.map((cols) => cols.map(escapeCsvCell).join(",")).join("\n");
  }
}
