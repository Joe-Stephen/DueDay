import type { ExpenseItem, IncomeEntryItem } from "@emi-tracker/shared";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  useCategoriesQuery,
  useCreateCategoryMutation,
  useCreateExpenseMutation,
  useCreateIncomeMutation,
  useDeleteExpenseMutation,
  useDeleteIncomeMutation,
  useExpensesQuery,
  useIncomeQuery,
  useUpdateExpenseMutation,
  useUpdateIncomeMutation,
} from "@/api/hooks";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import { TextField } from "@/components/TextField";
import {
  formatAmountInr,
  getCurrentMonthKey,
  getTodayCalendarDate,
  paiseToRupeeInput,
  parseRupeesToPaise,
  shiftMonthKey,
} from "@/lib/formatters";
import { Radius, Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

export default function MoneyTabScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey);

  const incomeQuery = useIncomeQuery(selectedMonth);
  const categoriesQuery = useCategoriesQuery();
  const expensesQuery = useExpensesQuery(selectedMonth);

  const createIncome = useCreateIncomeMutation();
  const updateIncome = useUpdateIncomeMutation();
  const deleteIncome = useDeleteIncomeMutation();
  const createCategory = useCreateCategoryMutation();
  const createExpense = useCreateExpenseMutation();
  const updateExpense = useUpdateExpenseMutation();
  const deleteExpense = useDeleteExpenseMutation();

  // Income form state
  const [editingIncomeId, setEditingIncomeId] = useState<string | null>(null);
  const [incomeSource, setIncomeSource] = useState("Salary");
  const [incomeRupees, setIncomeRupees] = useState("");
  const [incomeError, setIncomeError] = useState<string | null>(null);

  // Expense form state
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategoryId, setExpenseCategoryId] = useState("");
  const [expenseDate, setExpenseDate] = useState(getTodayCalendarDate);
  const [expenseNotes, setExpenseNotes] = useState("");
  const [expenseError, setExpenseError] = useState<string | null>(null);

  // Custom category inline state
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const categories = categoriesQuery.data ?? [];
  const activeCategoryId = expenseCategoryId || categories[0]?.id || "";
  const isCurrentMonth = selectedMonth === getCurrentMonthKey();
  const incomeEntries = incomeQuery.data ?? [];
  const totalIncomePaise = incomeEntries.reduce((sum, item) => sum + item.amountPaise, 0);

  const startEditIncome = (item: IncomeEntryItem) => {
    setEditingIncomeId(item.id);
    setIncomeSource(item.source);
    setIncomeRupees(paiseToRupeeInput(item.amountPaise));
    setIncomeError(null);
  };

  const resetIncomeForm = () => {
    setEditingIncomeId(null);
    setIncomeSource("Salary");
    setIncomeRupees("");
    setIncomeError(null);
  };

  const submitIncome = async () => {
    setIncomeError(null);
    const amountPaise = parseRupeesToPaise(incomeRupees);
    if (amountPaise === null) {
      setIncomeError("Enter a valid income amount in ₹");
      return;
    }
    if (!incomeSource.trim()) {
      setIncomeError("Source is required");
      return;
    }
    try {
      if (editingIncomeId) {
        await updateIncome.mutateAsync({
          incomeId: editingIncomeId,
          body: { source: incomeSource.trim(), amountPaise },
        });
      } else {
        await createIncome.mutateAsync({
          month: `${selectedMonth}-01`,
          source: incomeSource.trim(),
          amountPaise,
        });
      }
      resetIncomeForm();
    } catch (err) {
      setIncomeError(err instanceof Error ? err.message : "Could not save income");
    }
  };

  const handleAddCategory = async () => {
    setCategoryError(null);
    if (!newCategoryName.trim()) {
      setCategoryError("Enter a category name");
      return;
    }
    try {
      const created = await createCategory.mutateAsync({ name: newCategoryName.trim() });
      setExpenseCategoryId(created.id);
      setNewCategoryName("");
    } catch (err) {
      setCategoryError(err instanceof Error ? err.message : "Could not add category");
    }
  };

  const startEditExpense = (item: ExpenseItem) => {
    setEditingExpenseId(item.id);
    setExpenseAmount(paiseToRupeeInput(item.amountPaise));
    setExpenseCategoryId(item.categoryId);
    setExpenseDate(item.spentOn);
    setExpenseNotes(item.notes ?? "");
    setExpenseError(null);
  };

  const resetExpenseForm = () => {
    setEditingExpenseId(null);
    setExpenseAmount("");
    setExpenseNotes("");
    setExpenseDate(getTodayCalendarDate());
    setExpenseError(null);
  };

  const submitExpense = async () => {
    setExpenseError(null);
    const amountPaise = parseRupeesToPaise(expenseAmount);
    if (!amountPaise || amountPaise <= 0) {
      setExpenseError("Enter a valid positive expense amount in ₹");
      return;
    }
    if (!activeCategoryId) {
      setExpenseError("Select or create a category first");
      return;
    }
    try {
      if (editingExpenseId) {
        await updateExpense.mutateAsync({
          expenseId: editingExpenseId,
          body: {
            categoryId: activeCategoryId,
            amountPaise,
            spentOn: expenseDate,
            notes: expenseNotes.trim() ? expenseNotes.trim() : null,
          },
        });
      } else {
        await createExpense.mutateAsync({
          categoryId: activeCategoryId,
          amountPaise,
          spentOn: expenseDate,
          notes: expenseNotes.trim() ? expenseNotes.trim() : null,
        });
      }
      resetExpenseForm();
    } catch (err) {
      setExpenseError(err instanceof Error ? err.message : "Could not save expense");
    }
  };

  const isLoading = incomeQuery.isLoading || categoriesQuery.isLoading || expensesQuery.isLoading;
  const loadError = incomeQuery.error ?? categoriesQuery.error ?? expensesQuery.error;

  const refetchAll = () => {
    void Promise.all([incomeQuery.refetch(), categoriesQuery.refetch(), expensesQuery.refetch()]);
  };

  return (
    <ScreenContainer
      refreshing={incomeQuery.isRefetching || expensesQuery.isRefetching}
      onRefresh={refetchAll}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>Money</Text>
        <Button title="Reports" variant="outline" compact onPress={() => router.push("/reports")} />
      </View>

      <Card>
        <View style={styles.monthRow}>
          <Button
            title="Prev"
            variant="secondary"
            compact
            onPress={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
          />
          <Text style={[styles.monthText, { color: colors.text }]}>{selectedMonth}</Text>
          <Button
            title="Next"
            variant="secondary"
            compact
            onPress={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
          />
        </View>
      </Card>

      {isLoading ? <LoadingState message="Loading income & expenses..." /> : null}
      {loadError ? <ErrorState message={loadError.message} onRetry={refetchAll} /> : null}

      {!isLoading && !loadError ? (
        <>
          {isCurrentMonth && incomeEntries.length === 0 ? (
            <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                What did you earn this month?
              </Text>
              <Text style={[styles.muted, { color: colors.textMuted }]}>
                Log your income for {selectedMonth} to unlock accurate cashflow & EMI-to-income
                insights.
              </Text>
            </Card>
          ) : null}

          <Card>
            <View style={styles.headerRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Monthly Income</Text>
              <Badge label={`Total ${formatAmountInr(totalIncomePaise)}`} tone="success" />
            </View>

            {incomeEntries.map((entry) => (
              <View key={entry.id} style={styles.itemRow}>
                <View style={styles.flex1}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>{entry.source}</Text>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>
                    {formatAmountInr(entry.amountPaise, true)}
                  </Text>
                </View>
                <View style={styles.rowActions}>
                  <Button
                    title="Edit"
                    variant="outline"
                    compact
                    onPress={() => startEditIncome(entry)}
                  />
                  <Button
                    title="Del"
                    variant="secondary"
                    compact
                    onPress={() => {
                      void deleteIncome.mutateAsync(entry.id);
                    }}
                  />
                </View>
              </View>
            ))}

            <TextField
              label="Source"
              placeholder="Salary"
              value={incomeSource}
              onChangeText={setIncomeSource}
            />
            <TextField
              label="Amount (₹)"
              placeholder="100000"
              keyboardType="decimal-pad"
              value={incomeRupees}
              onChangeText={setIncomeRupees}
            />
            {incomeError ? <Text style={{ color: colors.danger }}>{incomeError}</Text> : null}
            <View style={styles.rowActions}>
              <Button
                title={editingIncomeId ? "Update income" : "Add income"}
                compact
                loading={createIncome.isPending || updateIncome.isPending}
                onPress={() => {
                  void submitIncome();
                }}
              />
              {editingIncomeId ? (
                <Button title="Cancel" variant="outline" compact onPress={resetIncomeForm} />
              ) : null}
            </View>
          </Card>

          <Card>
            <View style={styles.headerRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                {editingExpenseId ? "Edit Expense" : "Quick-Add Expense"}
              </Text>
              <Badge
                label={`Spent ${formatAmountInr(expensesQuery.data?.totalMonthPaise ?? 0)}`}
                tone="warning"
              />
            </View>

            <TextField
              label="Amount (₹)"
              placeholder="450"
              keyboardType="decimal-pad"
              value={expenseAmount}
              onChangeText={setExpenseAmount}
            />

            <Text style={[styles.label, { color: colors.text }]}>Category</Text>
            <View style={styles.chipWrap}>
              {categories.map((cat) => {
                const selected = cat.id === activeCategoryId;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setExpenseCategoryId(cat.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? colors.primarySoft : colors.surfaceMuted,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? colors.primary : colors.textMuted },
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.inlineRow}>
              <View style={styles.flex1}>
                <TextField
                  label="Add custom category"
                  placeholder="e.g. Fuel"
                  value={newCategoryName}
                  onChangeText={setNewCategoryName}
                />
              </View>
              <Button
                title="Add"
                variant="secondary"
                compact
                loading={createCategory.isPending}
                onPress={() => {
                  void handleAddCategory();
                }}
              />
            </View>
            {categoryError ? <Text style={{ color: colors.danger }}>{categoryError}</Text> : null}

            <TextField
              label="Date (YYYY-MM-DD)"
              placeholder="2026-12-08"
              value={expenseDate}
              onChangeText={setExpenseDate}
            />
            <TextField
              label="Notes (optional)"
              placeholder="Groceries, cab, etc."
              value={expenseNotes}
              onChangeText={setExpenseNotes}
            />
            {expenseError ? <Text style={{ color: colors.danger }}>{expenseError}</Text> : null}

            <View style={styles.rowActions}>
              <Button
                title={editingExpenseId ? "Update expense" : "Save expense"}
                compact
                loading={createExpense.isPending || updateExpense.isPending}
                onPress={() => {
                  void submitExpense();
                }}
              />
              {editingExpenseId ? (
                <Button title="Cancel" variant="outline" compact onPress={resetExpenseForm} />
              ) : null}
            </View>
          </Card>

          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Expenses in {selectedMonth}
          </Text>

          {(expensesQuery.data?.items ?? []).length === 0 ? (
            <EmptyState
              title={`No expenses in ${selectedMonth}`}
              subtitle="Use Quick-Add Expense above to record your daily spending."
            />
          ) : (
            (expensesQuery.data?.items ?? []).map((item) => (
              <Card key={item.id}>
                <View style={styles.itemRow}>
                  <View style={styles.flex1}>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>
                      {item.categoryName} • {formatAmountInr(item.amountPaise, true)}
                    </Text>
                    <Text style={[styles.muted, { color: colors.textMuted }]}>
                      {item.spentOn}
                      {item.notes ? ` — ${item.notes}` : ""}
                    </Text>
                  </View>
                  <View style={styles.rowActions}>
                    <Button
                      title="Edit"
                      variant="outline"
                      compact
                      onPress={() => startEditExpense(item)}
                    />
                    <Button
                      title="Del"
                      variant="secondary"
                      compact
                      onPress={() => {
                        void deleteExpense.mutateAsync(item.id);
                      }}
                    />
                  </View>
                </View>
              </Card>
            ))
          )}
        </>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  heading: {
    fontSize: 26,
    fontWeight: "800",
  },
  monthRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  monthText: {
    fontSize: 17,
    fontWeight: "700",
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
  muted: {
    fontSize: 13,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  rowActions: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  inlineRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: Spacing.sm,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
