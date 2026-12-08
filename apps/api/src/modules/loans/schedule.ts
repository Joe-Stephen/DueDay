import {
  calculateEmi,
  generateSchedule,
  type EmiScheduleItem,
  type GeneratedInstallment,
  type LoanDetail,
  type LoanSummary,
  type PaymentItem,
} from "@emi-tracker/shared";
import type { EmiSchedule, Loan, Payment } from "@prisma/client";
import { addCalendarMonthsFirstDay, formatUtcDate } from "@/lib/dates.js";
import { badRequest } from "@/lib/errors.js";
import { toSafePaise } from "@/lib/money.js";

export function toScheduleItem(row: EmiSchedule): EmiScheduleItem {
  return {
    id: row.id,
    loanId: row.loanId,
    installmentNo: row.installmentNo,
    dueDate: formatUtcDate(row.dueDate),
    amountPaise: toSafePaise(row.amountPaise),
    interestPaise: toSafePaise(row.interestPaise),
    principalPaise: toSafePaise(row.principalPaise),
    closingBalancePaise: toSafePaise(row.closingBalancePaise),
    status: row.status,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
  };
}

export function toPaymentItem(row: Payment): PaymentItem {
  return {
    id: row.id,
    loanId: row.loanId,
    scheduleId: row.scheduleId,
    amountPaise: toSafePaise(row.amountPaise),
    paidOn: formatUtcDate(row.paidOn),
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toLoanSummary(loan: Loan, schedules: EmiSchedule[]): LoanSummary {
  const sorted = [...schedules].sort((a, b) => a.installmentNo - b.installmentNo);
  const paidInstallments = sorted.filter((s) => s.status === "PAID").length;
  const unpaidSchedules = sorted.filter((s) => s.status !== "PAID");
  const outstandingPrincipalPaise = unpaidSchedules.reduce(
    (sum, s) => sum + toSafePaise(s.principalPaise),
    0,
  );
  const nextSchedule = unpaidSchedules[0];

  return {
    id: loan.id,
    provider: loan.provider,
    loanType: loan.loanType,
    principalPaise: toSafePaise(loan.principalPaise),
    interestRateBps: loan.interestRateBps,
    tenureMonths: loan.tenureMonths,
    emiPaise: toSafePaise(loan.emiPaise),
    startDate: formatUtcDate(loan.startDate),
    dueDay: loan.dueDay,
    autopayEnabled: loan.autopayEnabled,
    status: loan.status,
    notes: loan.notes,
    paidInstallments,
    totalInstallments: sorted.length,
    outstandingPrincipalPaise,
    nextDueDate: nextSchedule ? formatUtcDate(nextSchedule.dueDate) : null,
    createdAt: loan.createdAt.toISOString(),
    updatedAt: loan.updatedAt.toISOString(),
  };
}

export function toLoanDetail(
  loan: Loan,
  schedules: EmiSchedule[],
  payments: Payment[],
): LoanDetail {
  const sortedSchedules = [...schedules].sort((a, b) => a.installmentNo - b.installmentNo);
  const sortedPayments = [...payments].sort(
    (a, b) =>
      b.paidOn.getTime() - a.paidOn.getTime() || b.createdAt.getTime() - a.createdAt.getTime(),
  );

  return {
    ...toLoanSummary(loan, sortedSchedules),
    schedules: sortedSchedules.map(toScheduleItem),
    payments: sortedPayments.map(toPaymentItem),
  };
}

export interface RegenerateScheduleInput {
  existingSchedules: EmiSchedule[];
  principalPaise: number;
  interestRateBps: number;
  tenureMonths: number;
  startDate: string;
  dueDay: number;
  emiPaiseOverride?: number;
  recalculateEmiFromRemaining: boolean;
  currentLoanEmiPaise: number;
}

export interface RegeneratedScheduleResult {
  emiPaise: number;
  installments: GeneratedInstallment[];
}

export function buildRegeneratedSchedule(
  input: RegenerateScheduleInput,
): RegeneratedScheduleResult {
  const sorted = [...input.existingSchedules].sort((a, b) => a.installmentNo - b.installmentNo);
  const preservedRows = sorted.filter((row) => row.status !== "PENDING");
  const preservedCount = preservedRows.length;

  if (input.tenureMonths < preservedCount) {
    throw badRequest(
      `tenureMonths (${input.tenureMonths}) cannot be less than already processed installments (${preservedCount})`,
    );
  }

  const accountedPrincipal = preservedRows.reduce(
    (sum, row) => sum + toSafePaise(row.principalPaise),
    0,
  );
  const remainingPrincipal = input.principalPaise - accountedPrincipal;

  if (remainingPrincipal < 0) {
    throw badRequest("principalPaise cannot be less than already accounted principal");
  }

  const remainingCount = input.tenureMonths - preservedCount;
  if (remainingCount === 0) {
    if (remainingPrincipal > 0) {
      throw badRequest("Increase tenureMonths to cover the remaining loan principal");
    }
    return {
      emiPaise: input.emiPaiseOverride ?? input.currentLoanEmiPaise,
      installments: [],
    };
  }

  if (remainingPrincipal === 0) {
    return {
      emiPaise: input.emiPaiseOverride ?? input.currentLoanEmiPaise,
      installments: [],
    };
  }

  const lastPreserved = preservedRows.at(-1);
  const nextAnchorDate = lastPreserved
    ? addCalendarMonthsFirstDay(formatUtcDate(lastPreserved.dueDate), 1)
    : input.startDate;
  const startInstallmentNo = lastPreserved ? lastPreserved.installmentNo + 1 : 1;

  const targetEmi =
    input.emiPaiseOverride ??
    (input.recalculateEmiFromRemaining
      ? calculateEmi(remainingPrincipal, input.interestRateBps, remainingCount)
      : input.currentLoanEmiPaise);

  try {
    const installments = generateSchedule({
      principalPaise: remainingPrincipal,
      annualRateBps: input.interestRateBps,
      tenureMonths: remainingCount,
      startDate: nextAnchorDate,
      dueDay: input.dueDay,
      emiPaiseOverride: targetEmi,
      startInstallmentNo,
    });

    return {
      emiPaise: targetEmi,
      installments,
    };
  } catch (error) {
    if (error instanceof RangeError) {
      throw badRequest(error.message);
    }
    throw error;
  }
}
