import {
  accountExportResponseSchema,
  apiErrorSchema,
  authTokensResponseSchema,
  cashflowReportResponseSchema,
  categoryItemSchema,
  dashboardResponseSchema,
  deviceTokenResponseSchema,
  emiScheduleItemSchema,
  expenseItemSchema,
  expenseListResponseSchema,
  incomeEntryItemSchema,
  interestReportResponseSchema,
  loanDetailSchema,
  loanSummarySchema,
  payoffReportResponseSchema,
  recordPaymentResponseSchema,
  requestOtpResponseSchema,
  spendingReportResponseSchema,
  undoPaymentResponseSchema,
  userProfileSchema,
  type AccountExportResponse,
  type AuthTokensResponse,
  type CashflowReportResponse,
  type CategoryItem,
  type CreateCategoryBody,
  type CreateExpenseBody,
  type CreateIncomeBody,
  type CreateLoanBody,
  type CreatePaymentBody,
  type DashboardResponse,
  type DeviceTokenResponse,
  type EmiScheduleItem,
  type ExpenseItem,
  type ExpenseListResponse,
  type GoogleAuthBody,
  type IncomeEntryItem,
  type InterestReportResponse,
  type LoanDetail,
  type LoanStatus,
  type LoanSummary,
  type PayoffReportResponse,
  type RecordPaymentResponse,
  type RegisterDeviceBody,
  type RequestOtpBody,
  type RequestOtpResponse,
  type SpendingReportResponse,
  type UndoPaymentResponse,
  type UpdateExpenseBody,
  type UpdateIncomeBody,
  type UpdateLoanBody,
  type UpdateMeBody,
  type UserProfile,
  type VerifyOtpBody,
} from "@due-day/shared";
import { z } from "zod";
import { mobileEnv } from "@/lib/env";
import { clearAuthTokens, getAuthTokens, saveAuthTokens, type StoredTokens } from "@/lib/storage";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  public constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

type AuthExpiredListener = () => void;

class ApiClient {
  private refreshPromise: Promise<StoredTokens | null> | null = null;
  private authExpiredListeners = new Set<AuthExpiredListener>();

  public subscribeAuthExpired(listener: AuthExpiredListener): () => void {
    this.authExpiredListeners.add(listener);
    return () => {
      this.authExpiredListeners.delete(listener);
    };
  }

  private notifyAuthExpired(): void {
    for (const listener of this.authExpiredListeners) {
      listener();
    }
  }

  private async refreshTokensSingleFlight(): Promise<StoredTokens | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      try {
        const current = await getAuthTokens();
        if (!current?.refreshToken) {
          await clearAuthTokens();
          return null;
        }

        const res = await fetch(`${mobileEnv.apiUrl}/v1/auth/refresh`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json",
          },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });

        if (!res.ok) {
          await clearAuthTokens();
          this.notifyAuthExpired();
          return null;
        }

        const json: unknown = await res.json();
        const parsed = authTokensResponseSchema.parse(json);
        const nextTokens: StoredTokens = {
          accessToken: parsed.accessToken,
          refreshToken: parsed.refreshToken,
        };
        await saveAuthTokens(nextTokens);
        return nextTokens;
      } catch {
        await clearAuthTokens();
        this.notifyAuthExpired();
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  private async parseError(res: Response): Promise<ApiClientError> {
    try {
      const json: unknown = await res.json();
      const parsed = apiErrorSchema.safeParse(json);
      if (parsed.success) {
        return new ApiClientError(res.status, parsed.data.error.code, parsed.data.error.message);
      }
    } catch {
      // Ignore non-JSON error body.
    }
    return new ApiClientError(res.status, "HTTP_ERROR", `Request failed with status ${res.status}`);
  }

  private async executeFetch(
    path: string,
    options: {
      method?: string;
      body?: unknown;
      auth?: boolean;
      accept?: string;
    },
    retried = false,
  ): Promise<Response> {
    const authRequired = options.auth ?? true;
    const headers: Record<string, string> = {
      accept: options.accept ?? "application/json",
    };

    if (options.body !== undefined) {
      headers["content-type"] = "application/json";
    }

    if (authRequired) {
      const tokens = await getAuthTokens();
      if (!tokens?.accessToken) {
        this.notifyAuthExpired();
        throw new ApiClientError(401, "UNAUTHENTICATED", "Please sign in to continue");
      }
      headers.authorization = `Bearer ${tokens.accessToken}`;
    }

    let response: Response;
    try {
      response = await fetch(`${mobileEnv.apiUrl}${path}`, {
        method: options.method ?? "GET",
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch (error) {
      const detail = error instanceof Error ? ` (${error.message})` : "";
      const message = __DEV__
        ? `Cannot reach API at ${mobileEnv.apiUrl}${detail}`
        : "Unable to reach the server. Check your internet connection and try again.";
      throw new ApiClientError(0, "NETWORK_ERROR", message);
    }

    if (response.status === 401 && authRequired && !retried) {
      const refreshed = await this.refreshTokensSingleFlight();
      if (refreshed) {
        return this.executeFetch(path, options, true);
      }
      throw new ApiClientError(401, "SESSION_EXPIRED", "Your session expired. Sign in again.");
    }

    if (!response.ok) {
      throw await this.parseError(response);
    }

    return response;
  }

  private async requestJson<T>(
    path: string,
    schema: z.ZodType<T>,
    options: { method?: string; body?: unknown; auth?: boolean } = {},
  ): Promise<T> {
    const res = await this.executeFetch(path, options);
    const json: unknown = await res.json();
    return schema.parse(json);
  }

  private async requestVoid(
    path: string,
    options: { method?: string; body?: unknown; auth?: boolean } = {},
  ): Promise<void> {
    await this.executeFetch(path, options);
  }

  public async requestText(path: string, accept = "text/plain"): Promise<string> {
    const res = await this.executeFetch(path, { method: "GET", accept });
    return res.text();
  }

  // Auth
  public requestOtp(body: RequestOtpBody): Promise<RequestOtpResponse> {
    return this.requestJson("/v1/auth/request-otp", requestOtpResponseSchema, {
      method: "POST",
      body,
      auth: false,
    });
  }

  public verifyOtp(body: VerifyOtpBody): Promise<AuthTokensResponse> {
    return this.requestJson("/v1/auth/verify-otp", authTokensResponseSchema, {
      method: "POST",
      body,
      auth: false,
    });
  }

  public googleLogin(body: GoogleAuthBody): Promise<AuthTokensResponse> {
    return this.requestJson("/v1/auth/google", authTokensResponseSchema, {
      method: "POST",
      body,
      auth: false,
    });
  }

  public logout(refreshToken: string): Promise<void> {
    return this.requestVoid("/v1/auth/logout", {
      method: "POST",
      body: { refreshToken },
      auth: false,
    });
  }

  public getMe(): Promise<UserProfile> {
    return this.requestJson("/v1/me", userProfileSchema);
  }

  public updateMe(body: UpdateMeBody): Promise<UserProfile> {
    return this.requestJson("/v1/me", userProfileSchema, { method: "PATCH", body });
  }

  // Dashboard
  public getDashboard(): Promise<DashboardResponse> {
    return this.requestJson("/v1/dashboard", dashboardResponseSchema);
  }

  // Loans & Payments
  public listLoans(status?: LoanStatus): Promise<LoanSummary[]> {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return this.requestJson(`/v1/loans${query}`, z.array(loanSummarySchema));
  }

  public createLoan(body: CreateLoanBody): Promise<LoanDetail> {
    return this.requestJson("/v1/loans", loanDetailSchema, { method: "POST", body });
  }

  public getLoanDetail(loanId: string): Promise<LoanDetail> {
    return this.requestJson(`/v1/loans/${encodeURIComponent(loanId)}`, loanDetailSchema);
  }

  public getLoanSchedule(loanId: string): Promise<EmiScheduleItem[]> {
    return this.requestJson(
      `/v1/loans/${encodeURIComponent(loanId)}/schedule`,
      z.array(emiScheduleItemSchema),
    );
  }

  public updateLoan(loanId: string, body: UpdateLoanBody): Promise<LoanDetail> {
    return this.requestJson(`/v1/loans/${encodeURIComponent(loanId)}`, loanDetailSchema, {
      method: "PATCH",
      body,
    });
  }

  public closeLoan(loanId: string): Promise<LoanSummary> {
    return this.requestJson(`/v1/loans/${encodeURIComponent(loanId)}`, loanSummarySchema, {
      method: "DELETE",
    });
  }

  public recordPayment(loanId: string, body: CreatePaymentBody): Promise<RecordPaymentResponse> {
    return this.requestJson(
      `/v1/loans/${encodeURIComponent(loanId)}/payments`,
      recordPaymentResponseSchema,
      { method: "POST", body },
    );
  }

  public undoPayment(paymentId: string): Promise<UndoPaymentResponse> {
    return this.requestJson(
      `/v1/payments/${encodeURIComponent(paymentId)}`,
      undoPaymentResponseSchema,
      { method: "DELETE" },
    );
  }

  // Income & Expenses
  public listIncome(month?: string): Promise<IncomeEntryItem[]> {
    const query = month ? `?month=${encodeURIComponent(month)}` : "";
    return this.requestJson(`/v1/income${query}`, z.array(incomeEntryItemSchema));
  }

  public createIncome(body: CreateIncomeBody): Promise<IncomeEntryItem> {
    return this.requestJson("/v1/income", incomeEntryItemSchema, { method: "POST", body });
  }

  public updateIncome(incomeId: string, body: UpdateIncomeBody): Promise<IncomeEntryItem> {
    return this.requestJson(`/v1/income/${encodeURIComponent(incomeId)}`, incomeEntryItemSchema, {
      method: "PATCH",
      body,
    });
  }

  public deleteIncome(incomeId: string): Promise<void> {
    return this.requestVoid(`/v1/income/${encodeURIComponent(incomeId)}`, { method: "DELETE" });
  }

  public listCategories(): Promise<CategoryItem[]> {
    return this.requestJson("/v1/categories", z.array(categoryItemSchema));
  }

  public createCategory(body: CreateCategoryBody): Promise<CategoryItem> {
    return this.requestJson("/v1/categories", categoryItemSchema, { method: "POST", body });
  }

  public listExpenses(params: {
    month?: string;
    cursor?: string;
    limit?: number;
  }): Promise<ExpenseListResponse> {
    const search = new URLSearchParams();
    if (params.month) search.set("month", params.month);
    if (params.cursor) search.set("cursor", params.cursor);
    if (params.limit) search.set("limit", String(params.limit));
    const qs = search.toString();
    return this.requestJson(`/v1/expenses${qs ? `?${qs}` : ""}`, expenseListResponseSchema);
  }

  public createExpense(body: CreateExpenseBody): Promise<ExpenseItem> {
    return this.requestJson("/v1/expenses", expenseItemSchema, { method: "POST", body });
  }

  public updateExpense(expenseId: string, body: UpdateExpenseBody): Promise<ExpenseItem> {
    return this.requestJson(`/v1/expenses/${encodeURIComponent(expenseId)}`, expenseItemSchema, {
      method: "PATCH",
      body,
    });
  }

  public deleteExpense(expenseId: string): Promise<void> {
    return this.requestVoid(`/v1/expenses/${encodeURIComponent(expenseId)}`, { method: "DELETE" });
  }

  // Reports
  public getCashflowReport(months = 12): Promise<CashflowReportResponse> {
    return this.requestJson(`/v1/reports/cashflow?months=${months}`, cashflowReportResponseSchema);
  }

  public getSpendingReport(month?: string): Promise<SpendingReportResponse> {
    const query = month ? `?month=${encodeURIComponent(month)}` : "";
    return this.requestJson(`/v1/reports/spending${query}`, spendingReportResponseSchema);
  }

  public getInterestReport(): Promise<InterestReportResponse> {
    return this.requestJson("/v1/reports/interest", interestReportResponseSchema);
  }

  public getPayoffReport(): Promise<PayoffReportResponse> {
    return this.requestJson("/v1/reports/payoff", payoffReportResponseSchema);
  }

  public exportReportsCsv(): Promise<string> {
    return this.requestText("/v1/reports/export.csv", "text/csv");
  }

  // Devices & Account
  public registerDevice(body: RegisterDeviceBody): Promise<DeviceTokenResponse> {
    return this.requestJson("/v1/devices", deviceTokenResponseSchema, { method: "POST", body });
  }

  public unregisterDevice(token: string): Promise<void> {
    return this.requestVoid(`/v1/devices/${encodeURIComponent(token)}`, { method: "DELETE" });
  }

  public exportAccountData(): Promise<AccountExportResponse> {
    return this.requestJson("/v1/account/export", accountExportResponseSchema);
  }

  public deleteAccount(): Promise<void> {
    return this.requestVoid("/v1/account", { method: "DELETE" });
  }
}

export const apiClient = new ApiClient();
