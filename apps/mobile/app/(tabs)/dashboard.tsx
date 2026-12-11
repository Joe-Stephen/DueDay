import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useDashboardQuery, useRecordPaymentMutation } from "@/api/hooks";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { DueCalendar } from "@/components/DueCalendar";
import { ReminderPromptBanner } from "@/components/ReminderPromptBanner";
import { ScreenContainer } from "@/components/ScreenContainer";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import {
  formatAmountInr,
  formatCalendarDate,
  formatMonthLabel,
  formatRelativeDue,
} from "@/lib/formatters";
import { getProviderInitials } from "@/lib/loan-ui";
import { getHeroShadow, Radius, Spacing, Typography } from "@/theme/tokens";
import { useTheme } from "@/theme/useTheme";

function getRatioHealth(ratio: number | null): {
  label: string;
  tone: "success" | "warning" | "danger" | "neutral";
} {
  if (ratio === null) return { label: "Set income", tone: "neutral" };
  const pct = ratio * 100;
  if (pct <= 30) return { label: `${pct.toFixed(1)}% • Healthy`, tone: "success" };
  if (pct <= 50) return { label: `${pct.toFixed(1)}% • Moderate`, tone: "warning" };
  return { label: `${pct.toFixed(1)}% • High`, tone: "danger" };
}

export default function DashboardTabScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const { data, isLoading, isRefetching, error, refetch } = useDashboardQuery();
  const recordPaymentMutation = useRecordPaymentMutation();
  const [payingScheduleId, setPayingScheduleId] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const handleQuickMarkPaid = async (loanId: string, scheduleId: string) => {
    setPayError(null);
    setPayingScheduleId(scheduleId);
    try {
      await recordPaymentMutation.mutateAsync({ loanId, body: { scheduleId } });
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Could not record payment");
    } finally {
      setPayingScheduleId(null);
    }
  };

  if (isLoading) {
    return (
      <ScreenContainer>
        <LoadingState message="Loading your financial overview..." />
      </ScreenContainer>
    );
  }

  if (error || !data) {
    return (
      <ScreenContainer>
        <ErrorState
          message={error?.message ?? "Could not load dashboard"}
          onRetry={() => {
            void refetch();
          }}
        />
      </ScreenContainer>
    );
  }

  const ratioHealth = getRatioHealth(data.emiToIncomeRatio);

  return (
    <ScreenContainer
      refreshing={isRefetching}
      onRefresh={() => {
        void refetch();
      }}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.textSubtle }]}>
            {formatMonthLabel(data.currentMonth)}
          </Text>
          <Text style={[styles.heading, { color: colors.text }]}>Dashboard</Text>
        </View>
        <View style={styles.headerActions}>
          <Button
            title="Reports"
            variant="outline"
            compact
            pill
            leftIcon="stats-chart-outline"
            onPress={() => router.push("/reports")}
          />
          <Button
            title="Add"
            compact
            pill
            leftIcon="add"
            onPress={() => router.push("/loans/form")}
          />
        </View>
      </View>

      <LinearGradient
        colors={[colors.heroGradient[0], colors.heroGradient[1], colors.heroGradient[2]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.heroCard, getHeroShadow(isDark)]}
      >
        <View style={styles.heroTopRow}>
          <Text style={[styles.heroEyebrow, { color: colors.heroTextMuted }]}>
            MONTHLY EMI OBLIGATION
          </Text>
          <View
            style={[
              styles.heroPill,
              { backgroundColor: colors.heroSurface, borderColor: colors.heroBorder },
            ]}
          >
            <Ionicons name="card-outline" size={12} color={colors.heroText} />
            <Text style={[styles.heroPillText, { color: colors.heroText }]}>
              {data.activeLoanCount} active loan{data.activeLoanCount === 1 ? "" : "s"}
            </Text>
          </View>
        </View>

        <Text style={[styles.heroAmount, Typography.tabular, { color: colors.heroText }]}>
          {formatAmountInr(data.totalMonthlyEmiPaise)}
        </Text>

        <View
          style={[
            styles.heroMetricsBar,
            { backgroundColor: colors.heroSurface, borderColor: colors.heroBorder },
          ]}
        >
          <View style={styles.heroMetricItem}>
            <Text style={[styles.heroMetricLabel, { color: colors.heroTextMuted }]}>
              Total Outstanding
            </Text>
            <Text style={[styles.heroMetricValue, Typography.tabular, { color: colors.heroText }]}>
              {formatAmountInr(data.totalOutstandingPrincipalPaise)}
            </Text>
          </View>

          <View style={[styles.heroDivider, { backgroundColor: colors.heroBorder }]} />

          <Pressable
            style={styles.heroMetricItem}
            onPress={() => {
              if (data.emiToIncomeRatio === null) {
                router.push("/(tabs)/money");
              } else {
                router.push("/reports");
              }
            }}
          >
            <Text style={[styles.heroMetricLabel, { color: colors.heroTextMuted }]}>
              EMI / Income
            </Text>
            <Text style={[styles.heroMetricValue, Typography.tabular, { color: colors.heroText }]}>
              {ratioHealth.label}
            </Text>
          </Pressable>
        </View>
      </LinearGradient>

      {data.overdueInstallments.length > 0 ? (
        <Card style={{ backgroundColor: colors.dangerSoft, borderColor: colors.danger }}>
          <View style={styles.bannerHeader}>
            <View style={[styles.bannerIcon, { backgroundColor: colors.danger }]}>
              <Ionicons name="warning" size={16} color={colors.onDanger} />
            </View>
            <View style={styles.flex1}>
              <Text style={[styles.bannerTitle, { color: colors.danger }]}>
                {data.overdueInstallments.length} Overdue EMI
                {data.overdueInstallments.length > 1 ? "s" : ""}
              </Text>
              <Text style={[styles.dueMeta, { color: colors.textMuted }]}>
                Mark paid to keep your schedule and reports accurate.
              </Text>
            </View>
          </View>

          <View style={styles.dueList}>
            {data.overdueInstallments.map((item) => {
              const rel = formatRelativeDue(item.dueDate, data.asOfDate);
              return (
                <View
                  key={item.scheduleId}
                  style={[
                    styles.overdueRow,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Pressable
                    style={styles.dueLeft}
                    onPress={() =>
                      router.push({ pathname: "/loans/[id]", params: { id: item.loanId } })
                    }
                  >
                    <View style={[styles.avatar, { backgroundColor: colors.dangerSoft }]}>
                      <Text style={[styles.avatarText, { color: colors.danger }]}>
                        {getProviderInitials(item.provider)}
                      </Text>
                    </View>
                    <View style={styles.flex1}>
                      <Text style={[styles.dueTitle, { color: colors.text }]} numberOfLines={1}>
                        {item.provider} #{item.installmentNo}
                      </Text>
                      <View style={styles.dueMetaRow}>
                        <Text
                          style={[styles.dueAmount, Typography.tabular, { color: colors.danger }]}
                        >
                          {formatAmountInr(item.amountPaise, true)}
                        </Text>
                        <Badge label={rel.label} tone="danger" />
                      </View>
                    </View>
                  </Pressable>
                  <Button
                    title="Mark paid"
                    compact
                    pill
                    variant="danger"
                    loading={payingScheduleId === item.scheduleId}
                    onPress={() => {
                      void handleQuickMarkPaid(item.loanId, item.scheduleId);
                    }}
                  />
                </View>
              );
            })}
          </View>
        </Card>
      ) : null}

      {!data.hasIncomeForCurrentMonth ? (
        <Card style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}>
          <View style={styles.bannerHeader}>
            <View style={[styles.bannerIcon, { backgroundColor: colors.warning }]}>
              <Ionicons name="wallet-outline" size={16} color={colors.onWarning} />
            </View>
            <View style={styles.flex1}>
              <Text style={[styles.bannerTitle, { color: colors.warning }]}>
                Income not logged for {formatMonthLabel(data.currentMonth, true)}
              </Text>
              <Text style={[styles.dueMeta, { color: colors.textMuted }]}>
                Add your monthly income to unlock EMI-to-income ratio and net cashflow.
              </Text>
            </View>
          </View>
          <Button
            title="Enter monthly income"
            compact
            pill
            leftIcon="add-circle-outline"
            onPress={() => router.push("/(tabs)/money")}
          />
        </Card>
      ) : null}

      <ReminderPromptBanner hasActiveLoans={data.activeLoanCount > 0} />

      {payError ? (
        <View style={[styles.errorBanner, { backgroundColor: colors.dangerSoft }]}>
          <Ionicons name="alert-circle" size={16} color={colors.danger} />
          <Text style={[styles.errorText, { color: colors.danger }]}>{payError}</Text>
        </View>
      ) : null}

      <Card>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <View style={[styles.sectionIcon, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="time-outline" size={16} color={colors.primary} />
            </View>
            <View>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Upcoming Dues</Text>
              <Text style={[styles.dueMeta, { color: colors.textSubtle }]}>Next 30 days</Text>
            </View>
          </View>
          <Badge label={`${data.upcomingNext30Days.length}`} tone="primary" />
        </View>

        {data.upcomingNext30Days.length === 0 ? (
          <View style={[styles.emptyDuesBox, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="checkmark-done-circle-outline" size={22} color={colors.success} />
            <Text style={[styles.dueMeta, { color: colors.textMuted }]}>
              All clear — no EMIs due in the next 30 days.
            </Text>
          </View>
        ) : (
          <View style={styles.dueList}>
            {data.upcomingNext30Days.map((item, idx) => {
              const rel = formatRelativeDue(item.dueDate, data.asOfDate);
              return (
                <View
                  key={item.scheduleId}
                  style={[
                    styles.upcomingRow,
                    idx > 0
                      ? {
                          borderTopWidth: 1,
                          borderTopColor: colors.borderSubtle,
                          paddingTop: Spacing.sm,
                        }
                      : undefined,
                  ]}
                >
                  <Pressable
                    style={styles.dueLeft}
                    onPress={() =>
                      router.push({ pathname: "/loans/[id]", params: { id: item.loanId } })
                    }
                  >
                    <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
                      <Text style={[styles.avatarText, { color: colors.primary }]}>
                        {getProviderInitials(item.provider)}
                      </Text>
                    </View>
                    <View style={styles.flex1}>
                      <View style={styles.titleBadgeRow}>
                        <Text style={[styles.dueTitle, { color: colors.text }]} numberOfLines={1}>
                          {item.provider} #{item.installmentNo}
                        </Text>
                        {item.autopayEnabled ? <Badge label="AUTOPAY" tone="success" /> : null}
                      </View>
                      <View style={styles.dueMetaRow}>
                        <Text
                          style={[styles.dueAmount, Typography.tabular, { color: colors.text }]}
                        >
                          {formatAmountInr(item.amountPaise, true)}
                        </Text>
                        <Badge label={rel.label} tone={rel.tone} />
                        <Text style={[styles.dueDateMuted, { color: colors.textSubtle }]}>
                          {formatCalendarDate(item.dueDate, false)}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                  <Button
                    title="Mark paid"
                    compact
                    pill
                    loading={payingScheduleId === item.scheduleId}
                    onPress={() => {
                      void handleQuickMarkPaid(item.loanId, item.scheduleId);
                    }}
                  />
                </View>
              );
            })}
          </View>
        )}
      </Card>

      {data.activeLoanCount === 0 ? (
        <EmptyState
          icon="card-outline"
          title="No active loans yet"
          subtitle="Add your first loan to see your EMI schedule, upcoming dues, and due-date calendar."
          actionLabel="Add a loan"
          onAction={() => router.push("/loans/form")}
        />
      ) : (
        <DueCalendar
          asOfDate={data.asOfDate}
          dues={[...data.overdueInstallments, ...data.upcomingNext30Days]}
          onSelectLoan={(loanId) =>
            router.push({ pathname: "/loans/[id]", params: { id: loanId } })
          }
        />
      )}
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
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  heroCard: {
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.sm,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.9,
  },
  heroPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  heroPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  heroMetricsBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  heroMetricItem: {
    flex: 1,
    gap: 2,
  },
  heroDivider: {
    width: 1,
    height: 30,
    marginHorizontal: Spacing.md,
  },
  heroMetricLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  heroMetricValue: {
    fontSize: 14,
    fontWeight: "700",
  },
  bannerHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
  },
  bannerIcon: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  sectionIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    ...Typography.sectionTitle,
  },
  dueList: {
    gap: Spacing.sm,
  },
  overdueRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  upcomingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  dueLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 13,
    fontWeight: "800",
  },
  titleBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    flexWrap: "wrap",
  },
  dueTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  dueMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    flexWrap: "wrap",
    marginTop: 2,
  },
  dueAmount: {
    fontSize: 13,
    fontWeight: "700",
  },
  dueDateMuted: {
    fontSize: 12,
  },
  dueMeta: {
    fontSize: 13,
  },
  emptyDuesBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
});
