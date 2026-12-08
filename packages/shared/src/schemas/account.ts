import { z } from "zod";
import { userProfileSchema } from "./auth.js";
import { deviceTokenResponseSchema } from "./device.js";
import { loanDetailSchema } from "./loan.js";
import { categoryItemSchema, expenseItemSchema, incomeEntryItemSchema } from "./money.js";

export const accountExportResponseSchema = z.strictObject({
  exportedAt: z.iso.datetime(),
  profile: userProfileSchema,
  loans: z.array(loanDetailSchema),
  incomeEntries: z.array(incomeEntryItemSchema),
  customCategories: z.array(categoryItemSchema),
  expenses: z.array(expenseItemSchema),
  devices: z.array(deviceTokenResponseSchema),
});
