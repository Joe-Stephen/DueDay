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
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import { bpsToPercentInput, formatAmountInr } from "@/lib/formatters";
import { Radius, Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

export default function LoanDetailScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { id = "" } = useLocalSearchParams<{ id: string }>();

  const { data: loan, isLoading, isRefetching, error, refetch } = useLoanDetailQuery(id);
  const recordPaymentMutation = useRecordPaymentMutation();
  const undoPaymentMutation = useUndoPaymentMutation(id);
  const closeLoanMutation = useCloseLoanMutation(id);
  const [actionError, setActionError] = useState<string | null>(null);

  const paymentByScheduleId = useMemo(() => {
    const map = new Map<string, string>();
    for (const payment of loan?.payments ?? []) {
      if (payment.scheduleId) {
        map.set(payment.scheduleId, payment.id);
      }
    }
    return map;
  }, [loan?.payments]);

  if (isLoading) {
    return (
      <ScreenContainer>
        <LoadingState message="Loading loan schedule..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer>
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
      <ScreenContainer>
        <EmptyState title="Loan not found" subtitle="This loan may have been removed." />
      </ScreenContainer>
    );
  }

  const progressRatio =
    loan.totalInstallments > 0 ? loan.paidInstallments / loan.totalInstallments : 0;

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
      refreshing={isRefetching}
      onRefresh={() => {
        void refetch();
      }}
    >
      <Card>
        <View style={styles.headerRow}>
          <View style={styles.flex1}>
            <Text style={[styles.provider, { color: colors.text }]}>{loan.provider}</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              {loan.loanType.replace("_", " ")} • {bpsToPercentInput(loan.interestRateBps)}% p.a.
            </Text>
          </View>
          <Badge label={loan.status} tone={loan.status === "ACTIVE" ? "primary" : "neutral"} />
        </View>

        <View style={styles.metricsRow}>
          <View>
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>EMI</Text>
            <Text style={[styles.metricValue, { color: colors.text }]}>
              {formatAmountInr(loan.emiPaise, true)}
            </Text>
          </View>
          <View>
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>Outstanding</Text>
            <Text style={[styles.metricValue, { color: colors.text }]}>
              {formatAmountInr(loan.outstandingPrincipalPaise)}
            </Text>
          </View>
          <View>
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>Progress</Text>
            <Text style={[styles.metricValue, { color: colors.primary }]}>
              {loan.paidInstallments}/{loan.totalInstallments}
            </Text>
          </View>
        </View>

        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: colors.primary,
                width: `${Math.round(progressRatio * 100)}%`,
              },
            ]}
          />
        </View>

        <View style={styles.actionRow}>
          <Button
            title="Edit loan"
            variant="outline"
            compact
            onPress={() => router.push({ pathname: "/loans/form", params: { loanId: loan.id } })}
          />
          {loan.status === "ACTIVE" ? (
            <Button
              title="Close loan"
              variant="secondary"
              compact
              loading={closeLoanMutation.isPending}
              onPress={confirmCloseLoan}
            />
          ) : null}
        </View>

        {actionError ? <Text style={{ color: colors.danger }}>{actionError}</Text> : null}
      </Card>

      <Text style={[styles.sectionHeading, { color: colors.text }]}>Installment Schedule</Text>

      {loan.schedules.map((item) => {
        const paymentId = paymentByScheduleId.get(item.id);
        const statusTone =
          item.status === "PAID" ? "success" : item.status === "OVERDUE" ? "danger" : "warning";

        return (
          <Card key={item.id}>
            <View style={styles.scheduleRow}>
              <View style={styles.flex1}>
                <Text style={[styles.scheduleTitle, { color: colors.text }]}>
                  #{item.installmentNo} • {item.dueDate}
                </Text>
                <Text style={[styles.scheduleSub, { color: colors.textMuted }]}>
                  EMI {formatAmountInr(item.amountPaise, true)} (Principal{" "}
                  {formatAmountInr(item.principalPaise)} + Interest{" "}
                  {formatAmountInr(item.interestPaise)})
                </Text>
                <Text style={[styles.scheduleSub, { color: colors.textMuted }]}>
                  Closing balance: {formatAmountInr(item.closingBalancePaise)}
                </Text>
              </View>

              <View style={styles.scheduleActions}>
                <Badge label={item.status} tone={statusTone} />
                {item.status !== "PAID" ? (
                  <Button
                    title="Mark paid"
                    compact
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
      })}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: Spacing.sm,
  },
  provider: { fontSize: 22, fontWeight: "800" },
  subtitle: { fontSize: 13 },
  metricsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.xs,
  },
  metricLabel: { fontSize: 12 },
  metricValue: { fontSize: 16, fontWeight: "700" },
  progressTrack: {
    height: 8,
    borderRadius: Radius.pill,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: Radius.pill,
  },
  actionRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: "700",
  },
  scheduleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.sm,
  },
  scheduleActions: {
    alignItems: "flex-end",
    gap: Spacing.xs,
  },
  scheduleTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  scheduleSub: {
    fontSize: 12,
  },
});
