import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useDashboardQuery, useRecordPaymentMutation } from "@/api/hooks";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { DueCalendar } from "@/components/DueCalendar";
import { ReminderPromptBanner } from "@/components/ReminderPromptBanner";
import { ScreenContainer } from "@/components/ScreenContainer";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import { formatAmountInr } from "@/lib/formatters";
import { Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

export default function DashboardTabScreen() {
  const { colors } = useAppTheme();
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
        <LoadingState message="Loading dashboard..." />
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

  const ratioPercent =
    data.emiToIncomeRatio !== null ? `${(data.emiToIncomeRatio * 100).toFixed(1)}%` : "Set income";

  return (
    <ScreenContainer
      refreshing={isRefetching}
      onRefresh={() => {
        void refetch();
      }}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>Dashboard</Text>
        <Button title="Reports" variant="outline" compact onPress={() => router.push("/reports")} />
      </View>

      {data.overdueInstallments.length > 0 ? (
        <Card style={{ backgroundColor: colors.dangerSoft, borderColor: colors.danger }}>
          <Text style={[styles.bannerTitle, { color: colors.danger }]}>
            {data.overdueInstallments.length} Overdue EMI
            {data.overdueInstallments.length > 1 ? "s" : ""}
          </Text>
          {data.overdueInstallments.map((item) => (
            <View key={item.scheduleId} style={styles.dueRow}>
              <View style={styles.flex1}>
                <Text style={[styles.dueTitle, { color: colors.text }]}>
                  {item.provider} #{item.installmentNo}
                </Text>
                <Text style={[styles.dueMeta, { color: colors.textMuted }]}>
                  Due {item.dueDate} • {formatAmountInr(item.amountPaise, true)}
                </Text>
              </View>
              <Button
                title="Mark paid"
                compact
                variant="danger"
                loading={payingScheduleId === item.scheduleId}
                onPress={() => {
                  void handleQuickMarkPaid(item.loanId, item.scheduleId);
                }}
              />
            </View>
          ))}
        </Card>
      ) : null}

      {!data.hasIncomeForCurrentMonth ? (
        <Card style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}>
          <Text style={[styles.bannerTitle, { color: colors.warning }]}>
            Missing income for {data.currentMonth}
          </Text>
          <Text style={[styles.dueMeta, { color: colors.textMuted }]}>
            Add your monthly income to calculate your EMI-to-income ratio and monthly cashflow.
          </Text>
          <Button
            title="Enter monthly income"
            compact
            onPress={() => router.push("/(tabs)/money")}
          />
        </Card>
      ) : null}

      <ReminderPromptBanner hasActiveLoans={data.activeLoanCount > 0} />

      <View style={styles.summaryGrid}>
        <Card style={styles.summaryCard}>
          <Text style={[styles.cardLabel, { color: colors.textMuted }]}>Monthly EMI</Text>
          <Text style={[styles.cardValue, { color: colors.primary }]}>
            {formatAmountInr(data.totalMonthlyEmiPaise)}
          </Text>
          <Text style={[styles.cardSub, { color: colors.textMuted }]}>
            {data.activeLoanCount} active loan{data.activeLoanCount === 1 ? "" : "s"}
          </Text>
        </Card>

        <Card style={styles.summaryCard}>
          <Text style={[styles.cardLabel, { color: colors.textMuted }]}>Outstanding</Text>
          <Text style={[styles.cardValue, { color: colors.text }]}>
            {formatAmountInr(data.totalOutstandingPrincipalPaise)}
          </Text>
          <Text style={[styles.cardSub, { color: colors.textMuted }]}>
            EMI / Income: {ratioPercent}
          </Text>
        </Card>
      </View>

      {payError ? <Text style={{ color: colors.danger }}>{payError}</Text> : null}

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Upcoming dues (next 30 days)
        </Text>
        {data.upcomingNext30Days.length === 0 ? (
          <Text style={[styles.dueMeta, { color: colors.textMuted }]}>
            No EMIs due in the next 30 days.
          </Text>
        ) : (
          data.upcomingNext30Days.map((item) => (
            <View key={item.scheduleId} style={[styles.dueRow, { borderColor: colors.border }]}>
              <View style={styles.flex1}>
                <View style={styles.titleBadgeRow}>
                  <Text style={[styles.dueTitle, { color: colors.text }]}>
                    {item.provider} #{item.installmentNo}
                  </Text>
                  {item.autopayEnabled ? <Badge label="AUTOPAY" tone="success" /> : null}
                </View>
                <Text style={[styles.dueMeta, { color: colors.textMuted }]}>
                  {item.dueDate} • {formatAmountInr(item.amountPaise, true)}
                </Text>
              </View>
              <Button
                title="Mark paid"
                compact
                loading={payingScheduleId === item.scheduleId}
                onPress={() => {
                  void handleQuickMarkPaid(item.loanId, item.scheduleId);
                }}
              />
            </View>
          ))
        )}
      </Card>

      {data.activeLoanCount === 0 ? (
        <EmptyState
          title="No active loans yet"
          subtitle="Add a loan to see your EMI schedule, upcoming dues, and due-date calendar."
          actionLabel="Add a loan"
          onAction={() => router.push("/loans/form")}
        />
      ) : (
        <DueCalendar
          asOfDate={data.asOfDate}
          dues={[...data.overdueInstallments, ...data.upcomingNext30Days]}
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
  heading: {
    fontSize: 26,
    fontWeight: "800",
  },
  summaryGrid: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  summaryCard: {
    flex: 1,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  cardValue: {
    fontSize: 20,
    fontWeight: "800",
  },
  cardSub: {
    fontSize: 12,
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  dueRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  titleBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  dueTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  dueMeta: {
    fontSize: 13,
  },
});
