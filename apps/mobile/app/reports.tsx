import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BarChart, LineChart, PieChart } from "react-native-gifted-charts";
import { apiClient } from "@/api/client";
import {
  useCashflowReportQuery,
  useInterestReportQuery,
  usePayoffReportQuery,
  useSpendingReportQuery,
} from "@/api/hooks";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import { exportAndShareTextFile } from "@/lib/export-file";
import { formatAmountInr, getCurrentMonthKey, shiftMonthKey } from "@/lib/formatters";
import { Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

const PIE_PALETTE = [
  "#0F766E",
  "#2563EB",
  "#D97706",
  "#DC2626",
  "#7C3AED",
  "#059669",
  "#DB2777",
  "#475569",
] as const;

export default function ReportsScreen() {
  const { colors } = useAppTheme();
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const cashflowQuery = useCashflowReportQuery(12);
  const spendingQuery = useSpendingReportQuery(selectedMonth);
  const interestQuery = useInterestReportQuery();
  const payoffQuery = usePayoffReportQuery();

  const isLoading =
    cashflowQuery.isLoading ||
    spendingQuery.isLoading ||
    interestQuery.isLoading ||
    payoffQuery.isLoading;
  const loadError =
    cashflowQuery.error ?? spendingQuery.error ?? interestQuery.error ?? payoffQuery.error;

  const refetchAll = () => {
    void Promise.all([
      cashflowQuery.refetch(),
      spendingQuery.refetch(),
      interestQuery.refetch(),
      payoffQuery.refetch(),
    ]);
  };

  const cashflowBars = useMemo(() => {
    const recentSix = (cashflowQuery.data?.months ?? []).slice(-6);
    return recentSix.flatMap((m) => [
      {
        value: Math.round(m.incomePaise / 100),
        label: m.month.slice(5),
        spacing: 2,
        frontColor: colors.primary,
      },
      {
        value: Math.round((m.expensePaise + m.emiPaidPaise) / 100),
        frontColor: colors.warning,
      },
    ]);
  }, [cashflowQuery.data?.months, colors.primary, colors.warning]);

  const emiTrendData = useMemo(() => {
    return (cashflowQuery.data?.months ?? []).map((m) => ({
      value: m.emiToIncomeRatio !== null ? Math.round(m.emiToIncomeRatio * 1000) / 10 : 0,
      label: m.month.slice(5),
    }));
  }, [cashflowQuery.data?.months]);

  const pieData = useMemo(() => {
    return (spendingQuery.data?.categories ?? []).map((cat, index) => ({
      value: Math.max(1, Math.round(cat.amountPaise / 100)),
      color: PIE_PALETTE[index % PIE_PALETTE.length] ?? colors.primary,
      text: `${cat.sharePercent.toFixed(0)}%`,
    }));
  }, [spendingQuery.data?.categories, colors.primary]);

  const handleExportCsv = async () => {
    setExportStatus(null);
    setExportingCsv(true);
    try {
      const csv = await apiClient.exportReportsCsv();
      const message = await exportAndShareTextFile({
        filename: "emi-tracker-report.csv",
        content: csv,
        mimeType: "text/csv",
      });
      setExportStatus(message);
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : "CSV export failed");
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <ScreenContainer
      refreshing={
        cashflowQuery.isRefetching ||
        spendingQuery.isRefetching ||
        interestQuery.isRefetching ||
        payoffQuery.isRefetching
      }
      onRefresh={refetchAll}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>Reports</Text>
        <Button
          title="Export CSV"
          compact
          loading={exportingCsv}
          onPress={() => {
            void handleExportCsv();
          }}
        />
      </View>

      {exportStatus ? <Text style={{ color: colors.primary }}>{exportStatus}</Text> : null}

      {isLoading ? <LoadingState message="Calculating financial reports..." /> : null}
      {loadError ? <ErrorState message={loadError.message} onRetry={refetchAll} /> : null}

      {!isLoading && !loadError ? (
        <>
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Payoff Timeline & Debt-Free Date
            </Text>
            <View style={styles.highlightBox}>
              <Text style={[styles.muted, { color: colors.textMuted }]}>Debt-free by</Text>
              <Text style={[styles.debtFreeDate, { color: colors.primary }]}>
                {payoffQuery.data?.debtFreeDate ?? "Debt-free now"}
              </Text>
            </View>
            {(payoffQuery.data?.loans ?? []).length === 0 ? (
              <Text style={[styles.muted, { color: colors.textMuted }]}>
                No active loans remaining.
              </Text>
            ) : (
              (payoffQuery.data?.loans ?? []).map((loan) => (
                <View key={loan.loanId} style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>
                    {loan.provider} ({loan.remainingInstallments} left)
                  </Text>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>
                    {loan.payoffDate ?? "—"} • {formatAmountInr(loan.outstandingPrincipalPaise)}
                  </Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Monthly Cashflow (Last 6 Months, ₹)
            </Text>
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              Teal: Income • Amber: Expenses + EMIs paid
            </Text>
            {cashflowBars.length > 0 ? (
              <BarChart
                data={cashflowBars}
                barWidth={14}
                spacing={16}
                roundedTop
                xAxisThickness={1}
                yAxisThickness={0}
                xAxisColor={colors.border}
                yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                xAxisLabelTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                noOfSections={4}
              />
            ) : null}
            {(cashflowQuery.data?.months ?? []).slice(-3).map((m) => (
              <View key={m.month} style={styles.rowBetween}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>{m.month}</Text>
                <Text
                  style={{
                    color: m.netCashflowPaise >= 0 ? colors.success : colors.danger,
                    fontWeight: "700",
                  }}
                >
                  Net {formatAmountInr(m.netCashflowPaise)}
                </Text>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              12-Month EMI-to-Income Trend (%)
            </Text>
            {emiTrendData.length > 0 ? (
              <LineChart
                data={emiTrendData}
                color={colors.primary}
                thickness={2}
                dataPointsColor={colors.primary}
                xAxisColor={colors.border}
                yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                xAxisLabelTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                noOfSections={4}
              />
            ) : null}
          </Card>

          <Card>
            <View style={styles.headerRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Spending by Category
              </Text>
              <View style={styles.monthButtons}>
                <Button
                  title="<"
                  variant="secondary"
                  compact
                  onPress={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                />
                <Text style={[styles.itemTitle, { color: colors.text }]}>{selectedMonth}</Text>
                <Button
                  title=">"
                  variant="secondary"
                  compact
                  onPress={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                />
              </View>
            </View>

            {pieData.length === 0 ? (
              <EmptyState
                title={`No expenses in ${selectedMonth}`}
                subtitle="Record expenses in the Money tab to view category distribution."
              />
            ) : (
              <>
                <View style={styles.pieWrap}>
                  <PieChart
                    data={pieData}
                    donut
                    radius={72}
                    innerRadius={42}
                    innerCircleColor={colors.surface}
                    centerLabelComponent={() => (
                      <Text style={{ color: colors.text, fontWeight: "700", fontSize: 12 }}>
                        {formatAmountInr(spendingQuery.data?.totalExpensePaise ?? 0)}
                      </Text>
                    )}
                  />
                </View>
                {(spendingQuery.data?.categories ?? []).map((cat, idx) => (
                  <View key={cat.categoryId} style={styles.rowBetween}>
                    <View style={styles.legendLeft}>
                      <View
                        style={[
                          styles.swatch,
                          { backgroundColor: PIE_PALETTE[idx % PIE_PALETTE.length] },
                        ]}
                      />
                      <Text style={[styles.itemTitle, { color: colors.text }]}>
                        {cat.categoryName}
                      </Text>
                    </View>
                    <Text style={[styles.muted, { color: colors.textMuted }]}>
                      {formatAmountInr(cat.amountPaise)} ({cat.sharePercent.toFixed(1)}%)
                    </Text>
                  </View>
                ))}
              </>
            )}
          </Card>

          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Interest vs Principal Paid
            </Text>
            <View style={styles.rowBetween}>
              <Badge
                label={`Principal Paid: ${formatAmountInr(
                  interestQuery.data?.totalPrincipalPaidPaise ?? 0,
                )}`}
                tone="success"
              />
              <Badge
                label={`Interest Paid: ${formatAmountInr(
                  interestQuery.data?.totalInterestPaidPaise ?? 0,
                )}`}
                tone="warning"
              />
            </View>

            {(interestQuery.data?.loans ?? []).map((loan) => (
              <View key={loan.loanId} style={styles.loanInterestRow}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>
                  {loan.provider} ({loan.status})
                </Text>
                <Text style={[styles.muted, { color: colors.textMuted }]}>
                  Paid: {formatAmountInr(loan.principalPaidPaise)} principal /{" "}
                  {formatAmountInr(loan.interestPaidPaise)} interest
                </Text>
                <Text style={[styles.muted, { color: colors.textMuted }]}>
                  Remaining: {formatAmountInr(loan.principalRemainingPaise)} principal /{" "}
                  {formatAmountInr(loan.interestRemainingPaise)} interest
                </Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.sm,
  },
  heading: {
    fontSize: 26,
    fontWeight: "800",
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  highlightBox: {
    gap: 2,
  },
  debtFreeDate: {
    fontSize: 22,
    fontWeight: "800",
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.sm,
    flexWrap: "wrap",
  },
  monthButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  pieWrap: {
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  legendLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  muted: {
    fontSize: 12,
  },
  loanInterestRow: {
    gap: 2,
    paddingVertical: Spacing.xs,
  },
});
