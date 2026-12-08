import { z } from "zod";
import { parseCalendarDate } from "../loan-math/dates.js";

export const loanTypeSchema = z.enum([
  "HOME",
  "PERSONAL",
  "VEHICLE",
  "EDUCATION",
  "CREDIT_CARD",
  "BNPL",
  "OTHER",
]);

export const loanStatusSchema = z.enum(["ACTIVE", "CLOSED"]);

export const installmentStatusSchema = z.enum(["PENDING", "PAID", "OVERDUE"]);

export const isoDateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine((value) => {
    try {
      parseCalendarDate(value);
      return true;
    } catch {
      return false;
    }
  }, "Invalid calendar date");

export const createLoanBodySchema = z.strictObject({
  provider: z.string().trim().min(1).max(120),
  loanType: loanTypeSchema,
  principalPaise: z.number().int().positive().max(10_000_000_000_000),
  interestRateBps: z.number().int().min(0).max(100_000),
  tenureMonths: z.number().int().min(1).max(600),
  emiPaise: z.number().int().positive().max(10_000_000_000_000).optional(),
  startDate: isoDateStringSchema,
  dueDay: z.number().int().min(1).max(31),
  autopayEnabled: z.boolean().default(false),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const updateLoanBodySchema = z
  .strictObject({
    provider: z.string().trim().min(1).max(120).optional(),
    loanType: loanTypeSchema.optional(),
    principalPaise: z.number().int().positive().max(10_000_000_000_000).optional(),
    interestRateBps: z.number().int().min(0).max(100_000).optional(),
    tenureMonths: z.number().int().min(1).max(600).optional(),
    emiPaise: z.number().int().positive().max(10_000_000_000_000).optional(),
    startDate: isoDateStringSchema.optional(),
    dueDay: z.number().int().min(1).max(31).optional(),
    autopayEnabled: z.boolean().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");

export const listLoansQuerySchema = z.strictObject({
  status: loanStatusSchema.optional(),
});

export const uuidParamSchema = z.strictObject({
  id: z.uuid(),
});

export const createPaymentBodySchema = z.strictObject({
  scheduleId: z.uuid().optional(),
  amountPaise: z.number().int().positive().max(10_000_000_000_000).optional(),
  paidOn: isoDateStringSchema.optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const emiScheduleItemSchema = z.strictObject({
  id: z.string(),
  loanId: z.string(),
  installmentNo: z.number().int().positive(),
  dueDate: isoDateStringSchema,
  amountPaise: z.number().int().nonnegative(),
  interestPaise: z.number().int().nonnegative(),
  principalPaise: z.number().int().nonnegative(),
  closingBalancePaise: z.number().int().nonnegative(),
  status: installmentStatusSchema,
  paidAt: z.iso.datetime().nullable(),
});

export const paymentItemSchema = z.strictObject({
  id: z.string(),
  loanId: z.string(),
  scheduleId: z.string().nullable(),
  amountPaise: z.number().int().positive(),
  paidOn: isoDateStringSchema,
  notes: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const loanSummarySchema = z.strictObject({
  id: z.string(),
  provider: z.string(),
  loanType: loanTypeSchema,
  principalPaise: z.number().int().positive(),
  interestRateBps: z.number().int().nonnegative(),
  tenureMonths: z.number().int().positive(),
  emiPaise: z.number().int().positive(),
  startDate: isoDateStringSchema,
  dueDay: z.number().int().min(1).max(31),
  autopayEnabled: z.boolean(),
  status: loanStatusSchema,
  notes: z.string().nullable(),
  paidInstallments: z.number().int().nonnegative(),
  totalInstallments: z.number().int().nonnegative(),
  outstandingPrincipalPaise: z.number().int().nonnegative(),
  nextDueDate: isoDateStringSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const loanDetailSchema = loanSummarySchema.extend({
  schedules: z.array(emiScheduleItemSchema),
  payments: z.array(paymentItemSchema),
});

export const recordPaymentResponseSchema = z.strictObject({
  payment: paymentItemSchema,
  schedule: emiScheduleItemSchema,
  loanStatus: loanStatusSchema,
});

export const undoPaymentResponseSchema = z.strictObject({
  deletedPaymentId: z.string(),
  schedule: emiScheduleItemSchema.nullable(),
  loanStatus: loanStatusSchema,
});
