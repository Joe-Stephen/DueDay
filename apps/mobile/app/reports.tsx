import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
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
import {
  formatAmountInr,
  formatCalendarDate,
  formatMonthLabel,
  formatShortMonthName,
  getCurrentMonthKey,
  shiftMonthKey,
} from "@/lib/formatters";
import { getHeroShadow, Radius, Spacing, Typography } from "@/theme/tokens";
import { useTheme } from "@/theme/useTheme";

export default function ReportsScreen() {
  const { colors, isDark } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const cashflowQuery = useCashflowReportQuery(12);
  const spendingQuery = useSpendingReportQuery(selectedMonth);
  const interestQuery = useInterestReportQuery();
  const payoffQuery = usePayoffReportQuery();

  const chartWidth = Math.max(220, windowWidth - 110);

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
        label: formatShortMonthName(m.month),
        spacing: 3,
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
      label: formatShortMonthName(m.month),
    }));
  }, [cashflowQuery.data?.months]);

  const pieData = useMemo(() => {
    return (spendingQuery.data?.categories ?? []).map((cat, index) => ({
      value: Math.max(1, Math.round(cat.amountPaise / 100)),
      color: colors.chartPalette[index % colors.chartPalette.length] ?? colors.primary,
      text: `${cat.sharePercent.toFixed(0)}%`,
    }));
  }, [spendingQuery.data?.categories, colors.chartPalette, colors.primary]);

  const handleExportCsv = async () => {
    setExportStatus(null);
    setExportingCsv(true);
    try {
      const csv = await apiClient.exportReportsCsv();
      const message = await exportAndShareTextFile({
        filename: "due-day-report.csv",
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

  const totalPrincipalPaid = interestQuery.data?.totalPrincipalPaidPaise ?? 0;
  const totalInterestPaid = interestQuery.data?.totalInterestPaidPaise ?? 0;
  const totalPaidSum = totalPrincipalPaid + totalInterestPaid;
  const principalPaidShare =
    totalPaidSum > 0 ? Math.round((totalPrincipalPaid / totalPaidSum) * 100) : 0;

  return (
    <ScreenContainer
      edges={["bottom", "left", "right"]}
      refreshing={
        cashflowQuery.isRefetching ||
        spendingQuery.isRefetching ||
        interestQuery.isRefetching ||
        payoffQuery.isRefetching
      }
      onRefresh={refetchAll}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.textSubtle }]}>ANALYTICS</Text>
          <Text style={[styles.heading, { color: colors.text }]}>Reports</Text>
        </View>
        <Button
          title="Export CSV"
          leftIcon="download-outline"
          compact
          pill
          loading={exportingCsv}
          onPress={() => {
            void handleExportCsv();
          }}
        />
      </View>

      {exportStatus ? (
        <View style={[styles.statusBanner, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
          <Text style={[styles.statusText, { color: colors.primary }]}>{exportStatus}</Text>
        </View>
      ) : null}

      {isLoading ? <LoadingState message="Calculating financial reports..." /> : null}
      {loadError ? <ErrorState message={loadError.message} onRetry={refetchAll} /> : null}

      {!isLoading && !loadError ? (
        <>
          <LinearGradient
            colors={[colors.heroGradient[0], colors.heroGradient[1], colors.heroGradient[2]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.heroCard, getHeroShadow(isDark)]}
          >
            <View style={styles.heroHeader}>
              <View style={[styles.heroIconBox, { backgroundColor: colors.heroSurface }]}>
                <Ionicons name="flag-outline" size={18} color={colors.heroText} />
              </View>
              <Text style={[styles.heroEyebrow, { color: colors.heroTextMuted }]}>
                PROJECTED DEBT-FREE DATE
              </Text>
            </View>
            <Text style={[styles.debtFreeDate, { color: colors.heroText }]}>
              {payoffQuery.data?.debtFreeDate
                ? formatCalendarDate(payoffQuery.data.debtFreeDate)
                : "Debt-free now"}
            </Text>

            {(payoffQuery.data?.loans ?? []).length === 0 ? (
              <Text style={[styles.heroSub, { color: colors.heroTextMuted }]}>
                No active loans remaining.
              </Text>
            ) : (
              <View
                style={[
                  styles.payoffList,
                  { backgroundColor: colors.heroSurface, borderColor: colors.heroBorder },
                ]}
              >
                {(payoffQuery.data?.loans ?? []).map((loan, idx) => (
                  <View
                    key={loan.loanId}
                    style={[
                      styles.rowBetween,
                      idx > 0
                        ? { borderTopWidth: 1, borderTopColor: colors.heroBorder, paddingTop: 8 }
                        : undefined,
                    ]}
                  >
                    <View>
                      <Text style={[styles.payoffProvider, { color: colors.heroText }]}>
                        {loan.provider}
                      </Text>
                      <Text style={[styles.payoffMeta, { color: colors.heroTextMuted }]}>
                        {loan.remainingInstallments} EMIs left
                      </Text>
                    </View>
                    <View style={styles.alignRight}>
                      <Text
                        style={[
                          styles.payoffProvider,
                          Typography.tabular,
                          { color: colors.heroText },
                        ]}
                      >
                        {formatAmountInr(loan.outstandingPrincipalPaise)}
                      </Text>
                      <Text style={[styles.payoffMeta, { color: colors.heroTextMuted }]}>
                        {loan.payoffDate ? formatCalendarDate(loan.payoffDate) : "—"}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </LinearGradient>

          <Card>
            <View style={styles.sectionHeader}>
              <View style={styles.titleIconRow}>
                <View style={[styles.sectionIcon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name="bar-chart-outline" size={16} color={colors.primary} />
                </View>
                <View>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    Monthly Cashflow
                  </Text>
                  <Text style={[styles.muted, { color: colors.textSubtle }]}>
                    Last 6 months (₹)
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.legendPills}>
              <Badge label="Income" dot tone="primary" />
              <Badge label="Expenses + EMIs" dot tone="warning" />
            </View>

            {cashflowBars.length > 0 ? (
              <View style={styles.chartWrap}>
                <BarChart
                  data={cashflowBars}
                  width={chartWidth}
                  barWidth={12}
                  spacing={18}
                  roundedTop
                  xAxisThickness={1}
                  yAxisThickness={0}
                  xAxisColor={colors.border}
                  yAxisColor={colors.border}
                  rulesColor={colors.borderSubtle}
                  backgroundColor="transparent"
                  yAxisTextStyle={{ color: colors.textSubtle, fontSize: 10 }}
                  xAxisLabelTextStyle={{ color: colors.textSubtle, fontSize: 10 }}
                  noOfSections={4}
                />
              </View>
            ) : null}

            <View style={[styles.netBox, { backgroundColor: colors.surfaceMuted }]}>
              {(cashflowQuery.data?.months ?? []).slice(-3).map((m) => (
                <View key={m.month} style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>
                    {formatMonthLabel(m.month, true)}
                  </Text>
                  <Text
                    style={[
                      Typography.tabular,
                      {
                        color: m.netCashflowPaise >= 0 ? colors.success : colors.danger,
                        fontWeight: "700",
                        fontSize: 13,
                      },
                    ]}
                  >
                    Net {formatAmountInr(m.netCashflowPaise)}
                  </Text>
                </View>
              ))}
            </View>
          </Card>

          <Card>
            <View style={styles.titleIconRow}>
              <View style={[styles.sectionIcon, { backgroundColor: colors.infoSoft }]}>
                <Ionicons name="trending-up-outline" size={16} color={colors.info} />
              </View>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  EMI-to-Income Trend
                </Text>
                <Text style={[styles.muted, { color: colors.textSubtle }]}>12-month ratio (%)</Text>
              </View>
            </View>

            {emiTrendData.length > 0 ? (
              <View style={styles.chartWrap}>
                <LineChart
                  data={emiTrendData}
                  width={chartWidth}
                  curved
                  areaChart
                  startFillColor={colors.primarySoft}
                  endFillColor={colors.surface}
                  startOpacity={0.7}
                  endOpacity={0.05}
                  color={colors.primary}
                  thickness={2.5}
                  dataPointsColor={colors.primary}
                  xAxisColor={colors.border}
                  yAxisColor={colors.border}
                  yAxisThickness={0}
                  rulesColor={colors.borderSubtle}
                  backgroundColor="transparent"
                  yAxisTextStyle={{ color: colors.textSubtle, fontSize: 10 }}
                  xAxisLabelTextStyle={{ color: colors.textSubtle, fontSize: 10 }}
                  noOfSections={4}
                />
              </View>
            ) : null}
          </Card>

          <Card>
            <View style={styles.headerRow}>
              <View style={styles.titleIconRow}>
                <View style={[styles.sectionIcon, { backgroundColor: colors.purpleSoft }]}>
                  <Ionicons name="pie-chart-outline" size={16} color={colors.purple} />
                </View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Spending</Text>
              </View>
              <View style={styles.monthButtons}>
                <Pressable
                  onPress={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                  style={[styles.monthBtn, { backgroundColor: colors.surfaceMuted }]}
                >
                  <Ionicons name="chevron-back" size={15} color={colors.text} />
                </Pressable>
                <Text style={[styles.itemTitle, { color: colors.text }]}>
                  {formatMonthLabel(selectedMonth, true)}
                </Text>
                <Pressable
                  onPress={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                  style={[styles.monthBtn, { backgroundColor: colors.surfaceMuted }]}
                >
                  <Ionicons name="chevron-forward" size={15} color={colors.text} />
                </Pressable>
              </View>
            </View>

            {pieData.length === 0 ? (
              <EmptyState
                icon="pie-chart-outline"
                title={`No expenses in ${formatMonthLabel(selectedMonth, true)}`}
                subtitle="Record expenses in the Money tab to view category distribution."
              />
            ) : (
              <>
                <View style={styles.pieWrap}>
                  <PieChart
                    data={pieData}
                    donut
                    radius={78}
                    innerRadius={48}
                    innerCircleColor={colors.surface}
                    centerLabelComponent={() => (
                      <View style={styles.pieCenter}>
                        <Text style={[styles.pieCenterLabel, { color: colors.textSubtle }]}>
                          Total
                        </Text>
                        <Text
                          style={[styles.pieCenterVal, Typography.tabular, { color: colors.text }]}
                        >
                          {formatAmountInr(spendingQuery.data?.totalExpensePaise ?? 0)}
                        </Text>
                      </View>
                    )}
                  />
                </View>

                <View style={styles.catList}>
                  {(spendingQuery.data?.categories ?? []).map((cat, idx) => {
                    const swatchColor =
                      colors.chartPalette[idx % colors.chartPalette.length] ?? colors.primary;
                    return (
                      <View key={cat.categoryId} style={styles.catItem}>
                        <View style={styles.rowBetween}>
                          <View style={styles.legendLeft}>
                            <View style={[styles.swatch, { backgroundColor: swatchColor }]} />
                            <Text style={[styles.itemTitle, { color: colors.text }]}>
                              {cat.categoryName}
                            </Text>
                          </View>
                          <Text
                            style={[styles.catAmount, Typography.tabular, { color: colors.text }]}
                          >
                            {formatAmountInr(cat.amountPaise)}{" "}
                            <Text style={{ color: colors.textSubtle }}>
                              ({cat.sharePercent.toFixed(1)}%)
                            </Text>
                          </Text>
                        </View>
                        <View style={[styles.catTrack, { backgroundColor: colors.surfaceMuted }]}>
                          <View
                            style={[
                              styles.catFill,
                              {
                                backgroundColor: swatchColor,
                                width: `${Math.min(100, Math.max(2, cat.sharePercent))}%`,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              </>
            )}
          </Card>

          <Card>
            <View style={styles.titleIconRow}>
              <View style={[styles.sectionIcon, { backgroundColor: colors.successSoft }]}>
                <Ionicons name="layers-outline" size={16} color={colors.success} />
              </View>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Interest vs Principal Paid
              </Text>
            </View>

            <View style={styles.rowBetween}>
              <Badge
                label={`Principal: ${formatAmountInr(totalPrincipalPaid)}`}
                dot
                tone="success"
              />
              <Badge label={`Interest: ${formatAmountInr(totalInterestPaid)}`} dot tone="warning" />
            </View>

            {totalPaidSum > 0 ? (
              <View style={[styles.stackedTrack, { backgroundColor: colors.warning }]}>
                <View
                  style={[
                    styles.stackedPrincipal,
                    { backgroundColor: colors.success, width: `${principalPaidShare}%` },
                  ]}
                />
              </View>
            ) : null}

            {(interestQuery.data?.loans ?? []).map((loan) => (
              <View
                key={loan.loanId}
                style={[styles.loanInterestRow, { borderTopColor: colors.borderSubtle }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>{loan.provider}</Text>
                  <Badge
                    label={loan.status}
                    tone={loan.status === "ACTIVE" ? "primary" : "neutral"}
                  />
                </View>
                <Text style={[styles.muted, Typography.tabular, { color: colors.textMuted }]}>
                  Paid: {formatAmountInr(loan.principalPaidPaise)} principal •{" "}
                  {formatAmountInr(loan.interestPaidPaise)} interest
                </Text>
                <Text style={[styles.muted, Typography.tabular, { color: colors.textSubtle }]}>
                  Remaining: {formatAmountInr(loan.principalRemainingPaise)} principal •{" "}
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
  eyebrow: {
    ...Typography.eyebrow,
  },
  heading: {
    ...Typography.pageTitle,
  },
  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
  },
  statusText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  heroCard: {
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  heroHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  heroIconBox: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.9,
  },
  debtFreeDate: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  heroSub: {
    fontSize: 13,
  },
  payoffList: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 8,
    marginTop: Spacing.xs,
  },
  payoffProvider: {
    fontSize: 13,
    fontWeight: "700",
  },
  payoffMeta: {
    fontSize: 11,
  },
  alignRight: {
    alignItems: "flex-end",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  titleIconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  sectionIcon: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    ...Typography.sectionTitle,
  },
  legendPills: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  chartWrap: {
    paddingTop: Spacing.sm,
    overflow: "hidden",
  },
  netBox: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    gap: Spacing.xs,
    marginTop: Spacing.xs,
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
  monthBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pieWrap: {
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  pieCenter: {
    alignItems: "center",
  },
  pieCenterLabel: {
    fontSize: 10,
    fontWeight: "600",
  },
  pieCenterVal: {
    fontSize: 13,
    fontWeight: "800",
  },
  catList: {
    gap: Spacing.sm,
  },
  catItem: {
    gap: 5,
  },
  catAmount: {
    fontSize: 12,
    fontWeight: "700",
  },
  catTrack: {
    height: 6,
    borderRadius: Radius.pill,
    overflow: "hidden",
  },
  catFill: {
    height: "100%",
    borderRadius: Radius.pill,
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
  stackedTrack: {
    height: 10,
    borderRadius: Radius.pill,
    overflow: "hidden",
    marginVertical: Spacing.xs,
  },
  stackedPrincipal: {
    height: "100%",
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  muted: {
    fontSize: 12,
  },
  loanInterestRow: {
    gap: 3,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
  },
});
