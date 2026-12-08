import type {
  CreateCategoryBody,
  CreateExpenseBody,
  CreateIncomeBody,
  CreateLoanBody,
  CreatePaymentBody,
  LoanStatus,
  RegisterDeviceBody,
  UpdateExpenseBody,
  UpdateIncomeBody,
  UpdateLoanBody,
  UpdateMeBody,
} from "@emi-tracker/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";

export const queryKeys = {
  me: ["me"] as const,
  dashboard: ["dashboard"] as const,
  loans: (status?: LoanStatus) => ["loans", status ?? "ALL"] as const,
  loanDetail: (id: string) => ["loan", id] as const,
  income: (month?: string) => ["income", month ?? "ALL"] as const,
  categories: ["categories"] as const,
  expenses: (month?: string) => ["expenses", month ?? "ALL"] as const,
  reports: ["reports"] as const,
  cashflowReport: (months: number) => ["reports", "cashflow", months] as const,
  spendingReport: (month: string) => ["reports", "spending", month] as const,
  interestReport: ["reports", "interest"] as const,
  payoffReport: ["reports", "payoff"] as const,
};

export function useMeQuery() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => apiClient.getMe(),
  });
}

export function useUpdateMeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateMeBody) => apiClient.updateMe(body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.me }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]);
    },
  });
}

export function useDashboardQuery() {
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: () => apiClient.getDashboard(),
  });
}

export function useLoansQuery(status?: LoanStatus) {
  return useQuery({
    queryKey: queryKeys.loans(status),
    queryFn: () => apiClient.listLoans(status),
  });
}

export function useLoanDetailQuery(loanId: string) {
  return useQuery({
    queryKey: queryKeys.loanDetail(loanId),
    queryFn: () => apiClient.getLoanDetail(loanId),
    enabled: Boolean(loanId),
  });
}

export function useCreateLoanMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateLoanBody) => apiClient.createLoan(body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["loans"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useUpdateLoanMutation(loanId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateLoanBody) => apiClient.updateLoan(loanId, body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["loans"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loanDetail(loanId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useCloseLoanMutation(loanId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.closeLoan(loanId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["loans"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loanDetail(loanId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useRecordPaymentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ loanId, body }: { loanId: string; body: CreatePaymentBody }) =>
      apiClient.recordPayment(loanId, body),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["loans"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loanDetail(variables.loanId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useUndoPaymentMutation(loanId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (paymentId: string) => apiClient.undoPayment(paymentId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["loans"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loanDetail(loanId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useIncomeQuery(month?: string) {
  return useQuery({
    queryKey: queryKeys.income(month),
    queryFn: () => apiClient.listIncome(month),
  });
}

export function useCreateIncomeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateIncomeBody) => apiClient.createIncome(body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["income"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useUpdateIncomeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ incomeId, body }: { incomeId: string; body: UpdateIncomeBody }) =>
      apiClient.updateIncome(incomeId, body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["income"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useDeleteIncomeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (incomeId: string) => apiClient.deleteIncome(incomeId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["income"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useCategoriesQuery() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => apiClient.listCategories(),
  });
}

export function useCreateCategoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateCategoryBody) => apiClient.createCategory(body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories });
    },
  });
}

export function useExpensesQuery(month?: string) {
  return useQuery({
    queryKey: queryKeys.expenses(month),
    queryFn: () => apiClient.listExpenses({ month, limit: 100 }),
  });
}

export function useCreateExpenseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateExpenseBody) => apiClient.createExpense(body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["expenses"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useUpdateExpenseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ expenseId, body }: { expenseId: string; body: UpdateExpenseBody }) =>
      apiClient.updateExpense(expenseId, body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["expenses"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useDeleteExpenseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (expenseId: string) => apiClient.deleteExpense(expenseId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["expenses"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useCashflowReportQuery(months = 12) {
  return useQuery({
    queryKey: queryKeys.cashflowReport(months),
    queryFn: () => apiClient.getCashflowReport(months),
  });
}

export function useSpendingReportQuery(month: string) {
  return useQuery({
    queryKey: queryKeys.spendingReport(month),
    queryFn: () => apiClient.getSpendingReport(month),
  });
}

export function useInterestReportQuery() {
  return useQuery({
    queryKey: queryKeys.interestReport,
    queryFn: () => apiClient.getInterestReport(),
  });
}

export function usePayoffReportQuery() {
  return useQuery({
    queryKey: queryKeys.payoffReport,
    queryFn: () => apiClient.getPayoffReport(),
  });
}

export function useRegisterDeviceMutation() {
  return useMutation({
    mutationFn: (body: RegisterDeviceBody) => apiClient.registerDevice(body),
  });
}

export function useDeleteAccountMutation() {
  return useMutation({
    mutationFn: () => apiClient.deleteAccount(),
  });
}
