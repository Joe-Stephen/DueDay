import type { ExpenseItem, IncomeEntryItem } from "@due-day/shared";
import { Ionicons } from "@expo/vector-icons";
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
import { SegmentedControl } from "@/components/SegmentedControl";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import { TextField } from "@/components/TextField";
import {
  formatAmountInr,
  formatCalendarDate,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayCalendarDate,
  getYesterdayCalendarDate,
  paiseToRupeeInput,
  parseRupeesToPaise,
  shiftMonthKey,
} from "@/lib/formatters";
import { Radius, Spacing, Typography } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

type MoneyTabMode = "EXPENSES" | "INCOME";

export default function MoneyTabScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey);
  const [activeTab, setActiveTab] = useState<MoneyTabMode>("EXPENSES");
  const [expenseFormOpen, setExpenseFormOpen] = useState(false);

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
  const expenseItems = expensesQuery.data?.items ?? [];
  const totalIncomePaise = incomeEntries.reduce((sum, item) => sum + item.amountPaise, 0);
  const totalExpensePaise = expensesQuery.data?.totalMonthPaise ?? 0;
  const remainingPaise = totalIncomePaise - totalExpensePaise;
  const spendRatioPct =
    totalIncomePaise > 0
      ? Math.min(100, Math.round((totalExpensePaise / totalIncomePaise) * 100))
      : 0;

  const startEditIncome = (item: IncomeEntryItem) => {
    setActiveTab("INCOME");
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
    setActiveTab("EXPENSES");
    setExpenseFormOpen(true);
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
      setExpenseFormOpen(false);
    } catch (err) {
      setExpenseError(err instanceof Error ? err.message : "Could not save expense");
    }
  };

  const isLoading = incomeQuery.isLoading || categoriesQuery.isLoading || expensesQuery.isLoading;
  const loadError = incomeQuery.error ?? categoriesQuery.error ?? expensesQuery.error;

  const refetchAll = () => {
    void Promise.all([incomeQuery.refetch(), categoriesQuery.refetch(), expensesQuery.refetch()]);
  };

  const todayDate = getTodayCalendarDate();
  const yesterdayDate = getYesterdayCalendarDate();

  return (
    <ScreenContainer
      refreshing={incomeQuery.isRefetching || expensesQuery.isRefetching}
      onRefresh={refetchAll}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.textSubtle }]}>CASHFLOW</Text>
          <Text style={[styles.heading, { color: colors.text }]}>Money</Text>
        </View>
        <Button
          title="Reports"
          variant="outline"
          leftIcon="stats-chart-outline"
          compact
          pill
          onPress={() => router.push("/reports")}
        />
      </View>

      <Card style={styles.monthCard}>
        <View style={styles.monthRow}>
          <Pressable
            onPress={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
            style={[styles.monthNavBtn, { backgroundColor: colors.surfaceMuted }]}
            accessibilityLabel="Previous month"
          >
            <Ionicons name="chevron-back" size={18} color={colors.text} />
          </Pressable>
          <View style={styles.monthCenter}>
            <Ionicons name="calendar-outline" size={15} color={colors.primary} />
            <Text style={[styles.monthText, { color: colors.text }]}>
              {formatMonthLabel(selectedMonth)}
            </Text>
          </View>
          <Pressable
            onPress={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
            style={[styles.monthNavBtn, { backgroundColor: colors.surfaceMuted }]}
            accessibilityLabel="Next month"
          >
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
          </Pressable>
        </View>
      </Card>

      {isLoading ? <LoadingState message="Loading income & expenses..." /> : null}
      {loadError ? <ErrorState message={loadError.message} onRetry={refetchAll} /> : null}

      {!isLoading && !loadError ? (
        <>
          <Card variant="elevated">
            <View style={styles.summaryGrid}>
              <View style={styles.summaryCol}>
                <Text style={[styles.summaryLabel, { color: colors.textSubtle }]}>Income</Text>
                <Text style={[styles.summaryValue, Typography.tabular, { color: colors.success }]}>
                  {formatAmountInr(totalIncomePaise)}
                </Text>
              </View>
              <View style={[styles.summaryDivider, { backgroundColor: colors.border }]} />
              <View style={styles.summaryCol}>
                <Text style={[styles.summaryLabel, { color: colors.textSubtle }]}>Expenses</Text>
                <Text style={[styles.summaryValue, Typography.tabular, { color: colors.warning }]}>
                  {formatAmountInr(totalExpensePaise)}
                </Text>
              </View>
              <View style={[styles.summaryDivider, { backgroundColor: colors.border }]} />
              <View style={styles.summaryCol}>
                <Text style={[styles.summaryLabel, { color: colors.textSubtle }]}>Left</Text>
                <Text
                  style={[
                    styles.summaryValue,
                    Typography.tabular,
                    { color: remainingPaise >= 0 ? colors.text : colors.danger },
                  ]}
                >
                  {formatAmountInr(remainingPaise)}
                </Text>
              </View>
            </View>

            {totalIncomePaise > 0 ? (
              <View style={styles.ratioWrap}>
                <View style={[styles.ratioTrack, { backgroundColor: colors.surfaceMuted }]}>
                  <View
                    style={[
                      styles.ratioFill,
                      {
                        backgroundColor:
                          spendRatioPct > 90
                            ? colors.danger
                            : spendRatioPct > 70
                              ? colors.warning
                              : colors.primary,
                        width: `${spendRatioPct}%`,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.ratioCaption, { color: colors.textSubtle }]}>
                  {spendRatioPct}% of monthly income spent on expenses
                </Text>
              </View>
            ) : null}
          </Card>

          {isCurrentMonth && incomeEntries.length === 0 ? (
            <Card variant="accent">
              <View style={styles.promptRow}>
                <View style={[styles.promptIcon, { backgroundColor: colors.primary }]}>
                  <Ionicons name="cash-outline" size={18} color={colors.primaryText} />
                </View>
                <View style={styles.flex1}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    What did you earn this month?
                  </Text>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>
                    Log income for {formatMonthLabel(selectedMonth, true)} to unlock cashflow &
                    EMI-to-income insights.
                  </Text>
                </View>
              </View>
              <Button
                title="Log monthly income"
                compact
                pill
                leftIcon="add"
                onPress={() => setActiveTab("INCOME")}
              />
            </Card>
          ) : null}

          <SegmentedControl
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: "EXPENSES", label: "Expenses", count: expenseItems.length },
              { value: "INCOME", label: "Income", count: incomeEntries.length },
            ]}
          />

          {activeTab === "EXPENSES" ? (
            <>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Expenses ({formatMonthLabel(selectedMonth, true)})
                </Text>
                <Button
                  title={expenseFormOpen ? "Close" : "Add expense"}
                  leftIcon={expenseFormOpen ? "close" : "add"}
                  variant={expenseFormOpen ? "outline" : "primary"}
                  compact
                  pill
                  onPress={() => {
                    if (expenseFormOpen) {
                      resetExpenseForm();
                      setExpenseFormOpen(false);
                    } else {
                      setExpenseFormOpen(true);
                    }
                  }}
                />
              </View>

              {expenseFormOpen || editingExpenseId ? (
                <Card variant="elevated">
                  <View style={styles.headerRow}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      {editingExpenseId ? "Edit Expense" : "Quick-Add Expense"}
                    </Text>
                    <Badge label={`Spent ${formatAmountInr(totalExpensePaise)}`} tone="warning" />
                  </View>

                  <TextField
                    label="Amount"
                    placeholder="450"
                    prefix="₹"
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
                  {categoryError ? (
                    <Text style={{ color: colors.danger, fontSize: 12 }}>{categoryError}</Text>
                  ) : null}

                  <View style={styles.dateQuickRow}>
                    <Text style={[styles.label, { color: colors.text }]}>Date</Text>
                    <View style={styles.quickDateChips}>
                      <Pressable
                        onPress={() => setExpenseDate(todayDate)}
                        style={[
                          styles.miniChip,
                          {
                            backgroundColor:
                              expenseDate === todayDate ? colors.primarySoft : colors.surfaceMuted,
                            borderColor: expenseDate === todayDate ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            {
                              color: expenseDate === todayDate ? colors.primary : colors.textMuted,
                            },
                          ]}
                        >
                          Today
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setExpenseDate(yesterdayDate)}
                        style={[
                          styles.miniChip,
                          {
                            backgroundColor:
                              expenseDate === yesterdayDate
                                ? colors.primarySoft
                                : colors.surfaceMuted,
                            borderColor:
                              expenseDate === yesterdayDate ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            {
                              color:
                                expenseDate === yesterdayDate ? colors.primary : colors.textMuted,
                            },
                          ]}
                        >
                          Yesterday
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  <TextField
                    label="Spent On (YYYY-MM-DD)"
                    placeholder="2026-12-08"
                    leftIcon="calendar-outline"
                    value={expenseDate}
                    onChangeText={setExpenseDate}
                  />
                  <TextField
                    label="Notes (optional)"
                    placeholder="Groceries, cab, etc."
                    leftIcon="document-text-outline"
                    value={expenseNotes}
                    onChangeText={setExpenseNotes}
                  />
                  {expenseError ? (
                    <Text style={{ color: colors.danger, fontSize: 13 }}>{expenseError}</Text>
                  ) : null}

                  <View style={styles.rowActions}>
                    <Button
                      title={editingExpenseId ? "Update expense" : "Save expense"}
                      leftIcon="checkmark-outline"
                      compact
                      pill
                      loading={createExpense.isPending || updateExpense.isPending}
                      onPress={() => {
                        void submitExpense();
                      }}
                    />
                    <Button
                      title="Cancel"
                      variant="outline"
                      compact
                      pill
                      onPress={() => {
                        resetExpenseForm();
                        setExpenseFormOpen(false);
                      }}
                    />
                  </View>
                </Card>
              ) : null}

              {expenseItems.length === 0 ? (
                <EmptyState
                  icon="receipt-outline"
                  title={`No expenses in ${formatMonthLabel(selectedMonth, true)}`}
                  subtitle="Tap Add expense to record your daily spending."
                  actionLabel={expenseFormOpen ? undefined : "Add expense"}
                  onAction={expenseFormOpen ? undefined : () => setExpenseFormOpen(true)}
                />
              ) : (
                expenseItems.map((item) => (
                  <Card key={item.id} style={styles.txCard}>
                    <View style={styles.itemRow}>
                      <View style={[styles.txIconBox, { backgroundColor: colors.warningSoft }]}>
                        <Ionicons name="receipt-outline" size={18} color={colors.warning} />
                      </View>
                      <View style={styles.flex1}>
                        <View style={styles.txTop}>
                          <Text style={[styles.itemTitle, { color: colors.text }]}>
                            {item.categoryName}
                          </Text>
                          <Text
                            style={[styles.txAmount, Typography.tabular, { color: colors.text }]}
                          >
                            {formatAmountInr(item.amountPaise, true)}
                          </Text>
                        </View>
                        <Text style={[styles.muted, { color: colors.textMuted }]} numberOfLines={1}>
                          {formatCalendarDate(item.spentOn)}
                          {item.notes ? ` • ${item.notes}` : ""}
                        </Text>
                      </View>
                      <View style={styles.iconActions}>
                        <Pressable
                          onPress={() => startEditExpense(item)}
                          style={[styles.iconBtn, { backgroundColor: colors.surfaceMuted }]}
                          accessibilityLabel={`Edit ${item.categoryName} expense`}
                        >
                          <Ionicons name="create-outline" size={16} color={colors.text} />
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            void deleteExpense.mutateAsync(item.id);
                          }}
                          style={[styles.iconBtn, { backgroundColor: colors.dangerSoft }]}
                          accessibilityLabel={`Delete ${item.categoryName} expense`}
                        >
                          <Ionicons name="trash-outline" size={16} color={colors.danger} />
                        </Pressable>
                      </View>
                    </View>
                  </Card>
                ))
              )}
            </>
          ) : (
            <>
              <Card variant="elevated">
                <View style={styles.headerRow}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    {editingIncomeId ? "Edit Income Entry" : "Add Monthly Income"}
                  </Text>
                  <Badge label={`Total ${formatAmountInr(totalIncomePaise)}`} tone="success" />
                </View>

                <TextField
                  label="Income Source"
                  placeholder="Salary"
                  leftIcon="briefcase-outline"
                  value={incomeSource}
                  onChangeText={setIncomeSource}
                />
                <TextField
                  label="Amount"
                  placeholder="100000"
                  prefix="₹"
                  keyboardType="decimal-pad"
                  value={incomeRupees}
                  onChangeText={setIncomeRupees}
                />
                {incomeError ? (
                  <Text style={{ color: colors.danger, fontSize: 13 }}>{incomeError}</Text>
                ) : null}
                <View style={styles.rowActions}>
                  <Button
                    title={editingIncomeId ? "Update income" : "Add income"}
                    leftIcon="checkmark-outline"
                    compact
                    pill
                    loading={createIncome.isPending || updateIncome.isPending}
                    onPress={() => {
                      void submitIncome();
                    }}
                  />
                  {editingIncomeId ? (
                    <Button
                      title="Cancel"
                      variant="outline"
                      compact
                      pill
                      onPress={resetIncomeForm}
                    />
                  ) : null}
                </View>
              </Card>

              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Income Sources ({formatMonthLabel(selectedMonth, true)})
              </Text>

              {incomeEntries.length === 0 ? (
                <EmptyState
                  icon="wallet-outline"
                  title={`No income logged for ${formatMonthLabel(selectedMonth, true)}`}
                  subtitle="Add your salary or other monthly income above to track savings and EMI ratio."
                />
              ) : (
                incomeEntries.map((entry) => (
                  <Card key={entry.id} style={styles.txCard}>
                    <View style={styles.itemRow}>
                      <View style={[styles.txIconBox, { backgroundColor: colors.successSoft }]}>
                        <Ionicons name="cash-outline" size={18} color={colors.success} />
                      </View>
                      <View style={styles.flex1}>
                        <Text style={[styles.itemTitle, { color: colors.text }]}>
                          {entry.source}
                        </Text>
                        <Text
                          style={[styles.txAmount, Typography.tabular, { color: colors.success }]}
                        >
                          {formatAmountInr(entry.amountPaise, true)}
                        </Text>
                      </View>
                      <View style={styles.iconActions}>
                        <Pressable
                          onPress={() => startEditIncome(entry)}
                          style={[styles.iconBtn, { backgroundColor: colors.surfaceMuted }]}
                          accessibilityLabel={`Edit ${entry.source} income`}
                        >
                          <Ionicons name="create-outline" size={16} color={colors.text} />
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            void deleteIncome.mutateAsync(entry.id);
                          }}
                          style={[styles.iconBtn, { backgroundColor: colors.dangerSoft }]}
                          accessibilityLabel={`Delete ${entry.source} income`}
                        >
                          <Ionicons name="trash-outline" size={16} color={colors.danger} />
                        </Pressable>
                      </View>
                    </View>
                  </Card>
                ))
              )}
            </>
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
  eyebrow: {
    ...Typography.eyebrow,
  },
  heading: {
    ...Typography.pageTitle,
  },
  monthCard: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  monthRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  monthNavBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  monthCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  monthText: {
    fontSize: 16,
    fontWeight: "700",
  },
  summaryGrid: {
    flexDirection: "row",
    alignItems: "center",
  },
  summaryCol: {
    flex: 1,
    gap: 2,
  },
  summaryDivider: {
    width: 1,
    height: 30,
    marginHorizontal: Spacing.sm,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: "800",
  },
  ratioWrap: {
    gap: 5,
    marginTop: Spacing.xs,
  },
  ratioTrack: {
    height: 6,
    borderRadius: Radius.pill,
    overflow: "hidden",
  },
  ratioFill: {
    height: "100%",
    borderRadius: Radius.pill,
  },
  ratioCaption: {
    fontSize: 12,
  },
  promptRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
  },
  promptIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    ...Typography.sectionTitle,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
  },
  muted: {
    fontSize: 12,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  inlineRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: Spacing.sm,
  },
  dateQuickRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  quickDateChips: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  miniChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  miniChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  rowActions: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  txCard: {
    padding: Spacing.md,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  txIconBox: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  txTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.sm,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  txAmount: {
    fontSize: 15,
    fontWeight: "800",
  },
  iconActions: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
