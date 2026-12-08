import { z } from "zod";
import { installmentStatusSchema, isoDateStringSchema, loanTypeSchema } from "./loan.js";

export const dashboardDueItemSchema = z.strictObject({
  scheduleId: z.string(),
  loanId: z.string(),
  provider: z.string(),
  loanType: loanTypeSchema,
  installmentNo: z.number().int().positive(),
  amountPaise: z.number().int().nonnegative(),
  dueDate: isoDateStringSchema,
  autopayEnabled: z.boolean(),
  status: installmentStatusSchema,
});

export const dashboardResponseSchema = z.strictObject({
  asOfDate: isoDateStringSchema,
  currentMonth: z.string().regex(/^\d{4}-\d{2}$/),
  activeLoanCount: z.number().int().nonnegative(),
  totalMonthlyEmiPaise: z.number().int().nonnegative(),
  totalOutstandingPrincipalPaise: z.number().int().nonnegative(),
  monthlyIncomePaise: z.number().int().nonnegative(),
  hasIncomeForCurrentMonth: z.boolean(),
  emiToIncomeRatio: z.number().nonnegative().nullable(),
  upcomingNext7Days: z.array(dashboardDueItemSchema),
  upcomingNext30Days: z.array(dashboardDueItemSchema),
  overdueInstallments: z.array(dashboardDueItemSchema),
});
