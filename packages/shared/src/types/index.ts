import type { z } from "zod";
import type { accountExportResponseSchema } from "../schemas/account.js";
import type {
  authTokensResponseSchema,
  googleAuthBodySchema,
  logoutBodySchema,
  refreshTokenBodySchema,
  requestOtpBodySchema,
  requestOtpResponseSchema,
  updateMeBodySchema,
  userProfileSchema,
  verifyOtpBodySchema,
} from "../schemas/auth.js";
import type { apiErrorSchema, healthResponseSchema } from "../schemas/common.js";
import type { dashboardDueItemSchema, dashboardResponseSchema } from "../schemas/dashboard.js";
import type {
  devicePlatformSchema,
  deviceTokenResponseSchema,
  registerDeviceBodySchema,
} from "../schemas/device.js";
import type {
  createLoanBodySchema,
  createPaymentBodySchema,
  emiScheduleItemSchema,
  installmentStatusSchema,
  listLoansQuerySchema,
  loanDetailSchema,
  loanStatusSchema,
  loanSummarySchema,
  loanTypeSchema,
  paymentItemSchema,
  recordPaymentResponseSchema,
  undoPaymentResponseSchema,
  updateLoanBodySchema,
} from "../schemas/loan.js";
import type {
  categoryItemSchema,
  createCategoryBodySchema,
  createExpenseBodySchema,
  createIncomeBodySchema,
  expenseItemSchema,
  expenseListResponseSchema,
  incomeEntryItemSchema,
  listExpensesQuerySchema,
  listIncomeQuerySchema,
  updateExpenseBodySchema,
  updateIncomeBodySchema,
} from "../schemas/money.js";
import type {
  cashflowQuerySchema,
  cashflowReportResponseSchema,
  categorySpendingItemSchema,
  interestReportResponseSchema,
  loanInterestBreakdownSchema,
  loanPayoffItemSchema,
  monthlyCashflowPointSchema,
  payoffReportResponseSchema,
  payoffTimelinePointSchema,
  spendingQuerySchema,
  spendingReportResponseSchema,
} from "../schemas/reports.js";

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type ApiErrorResponse = z.infer<typeof apiErrorSchema>;

export type RequestOtpBody = z.infer<typeof requestOtpBodySchema>;
export type RequestOtpResponse = z.infer<typeof requestOtpResponseSchema>;
export type VerifyOtpBody = z.infer<typeof verifyOtpBodySchema>;
export type GoogleAuthBody = z.infer<typeof googleAuthBodySchema>;
export type RefreshTokenBody = z.infer<typeof refreshTokenBodySchema>;
export type LogoutBody = z.infer<typeof logoutBodySchema>;
export type UserProfile = z.infer<typeof userProfileSchema>;
export type UpdateMeBody = z.infer<typeof updateMeBodySchema>;
export type AuthTokensResponse = z.infer<typeof authTokensResponseSchema>;

export type LoanType = z.infer<typeof loanTypeSchema>;
export type LoanStatus = z.infer<typeof loanStatusSchema>;
export type InstallmentStatus = z.infer<typeof installmentStatusSchema>;
export type CreateLoanBody = z.infer<typeof createLoanBodySchema>;
export type UpdateLoanBody = z.infer<typeof updateLoanBodySchema>;
export type ListLoansQuery = z.infer<typeof listLoansQuerySchema>;
export type CreatePaymentBody = z.infer<typeof createPaymentBodySchema>;
export type EmiScheduleItem = z.infer<typeof emiScheduleItemSchema>;
export type PaymentItem = z.infer<typeof paymentItemSchema>;
export type LoanSummary = z.infer<typeof loanSummarySchema>;
export type LoanDetail = z.infer<typeof loanDetailSchema>;
export type RecordPaymentResponse = z.infer<typeof recordPaymentResponseSchema>;
export type UndoPaymentResponse = z.infer<typeof undoPaymentResponseSchema>;

export type DashboardDueItem = z.infer<typeof dashboardDueItemSchema>;
export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;

export type DevicePlatform = z.infer<typeof devicePlatformSchema>;
export type RegisterDeviceBody = z.infer<typeof registerDeviceBodySchema>;
export type DeviceTokenResponse = z.infer<typeof deviceTokenResponseSchema>;

export type CreateIncomeBody = z.infer<typeof createIncomeBodySchema>;
export type UpdateIncomeBody = z.infer<typeof updateIncomeBodySchema>;
export type ListIncomeQuery = z.infer<typeof listIncomeQuerySchema>;
export type IncomeEntryItem = z.infer<typeof incomeEntryItemSchema>;
export type CreateCategoryBody = z.infer<typeof createCategoryBodySchema>;
export type CategoryItem = z.infer<typeof categoryItemSchema>;
export type CreateExpenseBody = z.infer<typeof createExpenseBodySchema>;
export type UpdateExpenseBody = z.infer<typeof updateExpenseBodySchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuerySchema>;
export type ExpenseItem = z.infer<typeof expenseItemSchema>;
export type ExpenseListResponse = z.infer<typeof expenseListResponseSchema>;

export type CashflowQuery = z.infer<typeof cashflowQuerySchema>;
export type SpendingQuery = z.infer<typeof spendingQuerySchema>;
export type MonthlyCashflowPoint = z.infer<typeof monthlyCashflowPointSchema>;
export type CashflowReportResponse = z.infer<typeof cashflowReportResponseSchema>;
export type CategorySpendingItem = z.infer<typeof categorySpendingItemSchema>;
export type SpendingReportResponse = z.infer<typeof spendingReportResponseSchema>;
export type LoanInterestBreakdown = z.infer<typeof loanInterestBreakdownSchema>;
export type InterestReportResponse = z.infer<typeof interestReportResponseSchema>;
export type LoanPayoffItem = z.infer<typeof loanPayoffItemSchema>;
export type PayoffTimelinePoint = z.infer<typeof payoffTimelinePointSchema>;
export type PayoffReportResponse = z.infer<typeof payoffReportResponseSchema>;

export type AccountExportResponse = z.infer<typeof accountExportResponseSchema>;
