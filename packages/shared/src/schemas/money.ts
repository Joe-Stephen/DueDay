import { z } from "zod";
import { isoDateStringSchema } from "./loan.js";

export const monthKeySchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be in YYYY-MM format");

export const monthFirstDaySchema = isoDateStringSchema.refine(
  (value) => value.endsWith("-01"),
  "Month date must be the first day of the month (YYYY-MM-01)",
);

export const createIncomeBodySchema = z.strictObject({
  month: monthFirstDaySchema,
  amountPaise: z.number().int().nonnegative().max(10_000_000_000_000),
  source: z.string().trim().min(1).max(80),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const updateIncomeBodySchema = z
  .strictObject({
    amountPaise: z.number().int().nonnegative().max(10_000_000_000_000).optional(),
    source: z.string().trim().min(1).max(80).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");

export const listIncomeQuerySchema = z.strictObject({
  month: monthKeySchema.optional(),
});

export const incomeEntryItemSchema = z.strictObject({
  id: z.string(),
  month: monthFirstDaySchema,
  amountPaise: z.number().int().nonnegative(),
  source: z.string(),
  notes: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const createCategoryBodySchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
});

export const categoryItemSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
});

export const createExpenseBodySchema = z.strictObject({
  categoryId: z.uuid(),
  amountPaise: z.number().int().positive().max(10_000_000_000_000),
  spentOn: isoDateStringSchema,
  notes: z.string().trim().max(500).nullable().optional(),
});

export const updateExpenseBodySchema = z
  .strictObject({
    categoryId: z.uuid().optional(),
    amountPaise: z.number().int().positive().max(10_000_000_000_000).optional(),
    spentOn: isoDateStringSchema.optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");

export const listExpensesQuerySchema = z.strictObject({
  month: monthKeySchema.optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const expenseItemSchema = z.strictObject({
  id: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  amountPaise: z.number().int().positive(),
  spentOn: isoDateStringSchema,
  notes: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const expenseListResponseSchema = z.strictObject({
  items: z.array(expenseItemSchema),
  nextCursor: z.string().nullable(),
  totalMonthPaise: z.number().int().nonnegative(),
});
