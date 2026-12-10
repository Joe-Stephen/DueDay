import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import {
  useCloseLoanMutation,
  useLoanDetailQuery,
  useRecordPaymentMutation,
  useUndoPaymentMutation,
} from "@/api/hooks";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { SegmentedControl } from "@/components/SegmentedControl";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import { bpsToPercentInput, formatAmountInr, formatCalendarDate } from "@/lib/formatters";
import { getLoanTypeMeta } from "@/lib/loan-ui";
import { Radius, Spacing, Typography } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

type ScheduleFilter = "ALL" | "DUE" | "PAID";

export default function LoanDetailScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { id = "" } = useLocalSearchParams<{ id: string }>();

  const { data: loan, isLoading, isRefetching, error, refetch } = useLoanDetailQuery(id);
  const recordPaymentMutation = useRecordPaymentMutation();
  const undoPaymentMutation = useUndoPaymentMutation(id);
  const closeLoanMutation = useCloseLoanMutation(id);
  const [actionError, setActionError] = useState<string | null>(null);
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilter>("ALL");

  const paymentByScheduleId = useMemo(() => {
    const map = new Map<string, string>();
    for (const payment of loan?.payments ?? []) {
      if (payment.scheduleId) {
        map.set(payment.scheduleId, payment.id);
      }
    }
    return map;
  }, [loan?.payments]);

  const filteredSchedules = useMemo(() => {
    const list = loan?.schedules ?? [];
    if (scheduleFilter === "DUE") {
      return list.filter((s) => s.status !== "PAID");
    }
    if (scheduleFilter === "PAID") {
      return list.filter((s) => s.status === "PAID");
    }
    return list;
  }, [loan?.schedules, scheduleFilter]);

  if (isLoading) {
    return (
      <ScreenContainer edges={["bottom", "left", "right"]}>
        <LoadingState message="Loading loan schedule..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer edges={["bottom", "left", "right"]}>
        <ErrorState
          message={error.message}
          onRetry={() => {
            void refetch();
          }}
        />
      </ScreenContainer>
    );
  }

  if (!loan) {
    return (
      <ScreenContainer edges={["bottom", "left", "right"]}>
        <EmptyState title="Loan not found" subtitle="This loan may have been removed." />
      </ScreenContainer>
    );
  }

  const typeMeta = getLoanTypeMeta(loan.loanType);
  const palette = typeMeta.getPalette(colors);
  const progressRatio =
    loan.totalInstallments > 0 ? loan.paidInstallments / loan.totalInstallments : 0;
  const progressPct = Math.round(progressRatio * 100);
  const dueCount = loan.schedules.filter((s) => s.status !== "PAID").length;
  const paidCount = loan.schedules.length - dueCount;

  const confirmCloseLoan = () => {
    Alert.alert(
      "Close this loan?",
      "Closing marks the loan as CLOSED without deleting past payment history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Close loan",
          style: "destructive",
          onPress: () => {
            void closeLoanMutation.mutateAsync();
          },
        },
      ],
    );
  };

  return (
    <ScreenContainer
      edges={["bottom", "left", "right"]}
      refreshing={isRefetching}
      onRefresh={() => {
        void refetch();
      }}
    >
      <Card variant="elevated">
        <View style={styles.headerRow}>
          <View style={[styles.typeIconBox, { backgroundColor: palette.bg }]}>
            <Ionicons name={typeMeta.icon} size={22} color={palette.fg} />
          </View>
          <View style={styles.flex1}>
            <Text style={[styles.provider, { color: colors.text }]}>{loan.provider}</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              {typeMeta.label} • {bpsToPercentInput(loan.interestRateBps)}% p.a.
            </Text>
          </View>
          <Badge label={loan.status} dot tone={loan.status === "ACTIVE" ? "primary" : "neutral"} />
        </View>

        <View
          style={[
            styles.metricsBox,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.metricCell}>
            <Text style={[styles.metricLabel, { color: colors.textSubtle }]}>Monthly EMI</Text>
            <Text style={[styles.metricValue, Typography.tabular, { color: colors.text }]}>
              {formatAmountInr(loan.emiPaise, true)}
            </Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: colors.border }]} />
          <View style={styles.metricCell}>
            <Text style={[styles.metricLabel, { color: colors.textSubtle }]}>Outstanding</Text>
            <Text style={[styles.metricValue, Typography.tabular, { color: colors.text }]}>
              {formatAmountInr(loan.outstandingPrincipalPaise)}
            </Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: colors.border }]} />
          <View style={styles.metricCell}>
            <Text style={[styles.metricLabel, { color: colors.textSubtle }]}>Progress</Text>
            <Text style={[styles.metricValue, Typography.tabular, { color: colors.primary }]}>
              {loan.paidInstallments}/{loan.totalInstallments}
            </Text>
          </View>
        </View>

        <View style={styles.progressWrap}>
          <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: colors.primary,
                  width: `${progressPct}%`,
                },
              ]}
            />
          </View>
          <View style={styles.progressLabels}>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Due day: {loan.dueDay} of each month
              {loan.autopayEnabled ? " • Autopay on" : ""}
            </Text>
            <Text style={[styles.progressPct, Typography.tabular, { color: colors.primary }]}>
              {progressPct}% paid
            </Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <Button
            title="Edit loan"
            variant="outline"
            compact
            pill
            leftIcon="create-outline"
            onPress={() => router.push({ pathname: "/loans/form", params: { loanId: loan.id } })}
          />
          {loan.status === "ACTIVE" ? (
            <Button
              title="Close loan"
              variant="secondary"
              compact
              pill
              leftIcon="checkmark-done-outline"
              loading={closeLoanMutation.isPending}
              onPress={confirmCloseLoan}
            />
          ) : null}
        </View>

        {actionError ? <Text style={{ color: colors.danger }}>{actionError}</Text> : null}
      </Card>

      <View style={styles.scheduleHeader}>
        <Text style={[styles.sectionHeading, { color: colors.text }]}>Installment Schedule</Text>
        <Badge label={`${loan.schedules.length} EMIs`} tone="neutral" />
      </View>

      <SegmentedControl
        value={scheduleFilter}
        onChange={setScheduleFilter}
        options={[
          { value: "ALL", label: "All", count: loan.schedules.length },
          { value: "DUE", label: "Upcoming", count: dueCount },
          { value: "PAID", label: "Paid", count: paidCount },
        ]}
      />

      {filteredSchedules.length === 0 ? (
        <EmptyState
          icon="checkmark-circle-outline"
          title="No matching installments"
          subtitle="Switch filter tabs above to view other installments."
        />
      ) : (
        filteredSchedules.map((item) => {
          const paymentId = paymentByScheduleId.get(item.id);
          const statusTone =
            item.status === "PAID" ? "success" : item.status === "OVERDUE" ? "danger" : "warning";
          const accentColor =
            item.status === "PAID"
              ? colors.successSoft
              : item.status === "OVERDUE"
                ? colors.dangerSoft
                : colors.warningSoft;
          const accentFg =
            item.status === "PAID"
              ? colors.success
              : item.status === "OVERDUE"
                ? colors.danger
                : colors.warning;

          return (
            <Card key={item.id} style={styles.scheduleCard}>
              <View style={styles.scheduleRow}>
                <View style={[styles.installmentPill, { backgroundColor: accentColor }]}>
                  <Text style={[styles.installmentNo, Typography.tabular, { color: accentFg }]}>
                    #{item.installmentNo}
                  </Text>
                </View>

                <View style={styles.flex1}>
                  <View style={styles.scheduleTopRow}>
                    <Text style={[styles.scheduleTitle, { color: colors.text }]}>
                      {formatCalendarDate(item.dueDate)}
                    </Text>
                    <Badge label={item.status} tone={statusTone} />
                  </View>
                  <Text
                    style={[styles.scheduleAmount, Typography.tabular, { color: colors.primary }]}
                  >
                    {formatAmountInr(item.amountPaise, true)}
                  </Text>
                  <Text
                    style={[styles.scheduleSub, Typography.tabular, { color: colors.textMuted }]}
                  >
                    Principal {formatAmountInr(item.principalPaise)} • Interest{" "}
                    {formatAmountInr(item.interestPaise)}
                  </Text>
                  <Text
                    style={[styles.scheduleSub, Typography.tabular, { color: colors.textSubtle }]}
                  >
                    Closing balance: {formatAmountInr(item.closingBalancePaise)}
                  </Text>
                </View>

                <View style={styles.scheduleActions}>
                  {item.status !== "PAID" ? (
                    <Button
                      title="Mark paid"
                      compact
                      pill
                      loading={recordPaymentMutation.isPending}
                      onPress={() => {
                        setActionError(null);
                        void recordPaymentMutation
                          .mutateAsync({ loanId: loan.id, body: { scheduleId: item.id } })
                          .catch((err: unknown) => {
                            setActionError(
                              err instanceof Error ? err.message : "Could not record payment",
                            );
                          });
                      }}
                    />
                  ) : paymentId ? (
                    <Button
                      title="Undo"
                      variant="outline"
                      compact
                      pill
                      loading={undoPaymentMutation.isPending}
                      onPress={() => {
                        setActionError(null);
                        void undoPaymentMutation.mutateAsync(paymentId).catch((err: unknown) => {
                          setActionError(err instanceof Error ? err.message : "Could not undo");
                        });
                      }}
                    />
                  ) : null}
                </View>
              </View>
            </Card>
          );
        })
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  typeIconBox: {
    width: 46,
    height: 46,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  provider: {
    fontSize: 20,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 12,
  },
  metricsBox: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.md,
  },
  metricCell: {
    flex: 1,
    gap: 2,
  },
  metricDivider: {
    width: 1,
    height: 28,
    marginHorizontal: Spacing.sm,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  metricValue: {
    fontSize: 14,
    fontWeight: "800",
  },
  progressWrap: {
    gap: 6,
  },
  progressTrack: {
    height: 8,
    borderRadius: Radius.pill,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: Radius.pill,
  },
  progressLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  progressPct: {
    fontSize: 12,
    fontWeight: "700",
  },
  actionRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  scheduleHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: Spacing.xs,
  },
  sectionHeading: {
    ...Typography.sectionTitle,
  },
  scheduleCard: {
    padding: Spacing.md,
  },
  scheduleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  installmentPill: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  installmentNo: {
    fontSize: 13,
    fontWeight: "800",
  },
  scheduleTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    flexWrap: "wrap",
  },
  scheduleTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  scheduleAmount: {
    fontSize: 15,
    fontWeight: "800",
    marginTop: 2,
  },
  scheduleSub: {
    fontSize: 12,
  },
  scheduleActions: {
    alignItems: "flex-end",
  },
});
