import { z } from "zod";
import { isoDateStringSchema, loanStatusSchema, loanTypeSchema } from "./loan.js";
import { monthKeySchema } from "./money.js";

export const cashflowQuerySchema = z.strictObject({
  months: z.coerce.number().int().min(1).max(24).default(12),
});

export const spendingQuerySchema = z.strictObject({
  month: monthKeySchema.optional(),
});

export const monthlyCashflowPointSchema = z.strictObject({
  month: monthKeySchema,
  incomePaise: z.number().int().nonnegative(),
  expensePaise: z.number().int().nonnegative(),
  emiPaidPaise: z.number().int().nonnegative(),
  emiScheduledPaise: z.number().int().nonnegative(),
  netCashflowPaise: z.number().int(),
  emiToIncomeRatio: z.number().nonnegative().nullable(),
});

export const cashflowReportResponseSchema = z.strictObject({
  months: z.array(monthlyCashflowPointSchema),
});

export const categorySpendingItemSchema = z.strictObject({
  categoryId: z.string(),
  categoryName: z.string(),
  amountPaise: z.number().int().nonnegative(),
  sharePercent: z.number().nonnegative(),
});

export const spendingReportResponseSchema = z.strictObject({
  month: monthKeySchema,
  totalExpensePaise: z.number().int().nonnegative(),
  categories: z.array(categorySpendingItemSchema),
});

export const loanInterestBreakdownSchema = z.strictObject({
  loanId: z.string(),
  provider: z.string(),
  loanType: loanTypeSchema,
  status: loanStatusSchema,
  principalPaidPaise: z.number().int().nonnegative(),
  interestPaidPaise: z.number().int().nonnegative(),
  principalRemainingPaise: z.number().int().nonnegative(),
  interestRemainingPaise: z.number().int().nonnegative(),
});

export const interestReportResponseSchema = z.strictObject({
  totalPrincipalPaidPaise: z.number().int().nonnegative(),
  totalInterestPaidPaise: z.number().int().nonnegative(),
  totalPrincipalRemainingPaise: z.number().int().nonnegative(),
  totalInterestRemainingPaise: z.number().int().nonnegative(),
  loans: z.array(loanInterestBreakdownSchema),
});

export const loanPayoffItemSchema = z.strictObject({
  loanId: z.string(),
  provider: z.string(),
  loanType: loanTypeSchema,
  remainingInstallments: z.number().int().nonnegative(),
  outstandingPrincipalPaise: z.number().int().nonnegative(),
  payoffDate: isoDateStringSchema.nullable(),
});

export const payoffTimelinePointSchema = z.strictObject({
  month: monthKeySchema,
  scheduledPaymentPaise: z.number().int().nonnegative(),
  remainingPrincipalPaise: z.number().int().nonnegative(),
});

export const payoffReportResponseSchema = z.strictObject({
  debtFreeDate: isoDateStringSchema.nullable(),
  loans: z.array(loanPayoffItemSchema),
  timeline: z.array(payoffTimelinePointSchema),
});
