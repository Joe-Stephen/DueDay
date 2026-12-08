import type { LoanStatus, LoanSummary } from "@emi-tracker/shared";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useLoansQuery } from "@/api/hooks";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import { formatAmountInr } from "@/lib/formatters";
import { Radius, Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

export default function LoansTabScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<LoanStatus>("ACTIVE");
  const { data, isLoading, isRefetching, error, refetch } = useLoansQuery(statusFilter);

  const groupedByProvider = useMemo(() => {
    const map = new Map<string, LoanSummary[]>();
    for (const loan of data ?? []) {
      const list = map.get(loan.provider) ?? [];
      list.push(loan);
      map.set(loan.provider, list);
    }
    return [...map.entries()];
  }, [data]);

  return (
    <ScreenContainer
      refreshing={isRefetching}
      onRefresh={() => {
        void refetch();
      }}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>Loans</Text>
        <Button title="+ Add loan" compact onPress={() => router.push("/loans/form")} />
      </View>

      <View style={styles.filterRow}>
        {(["ACTIVE", "CLOSED"] as const).map((status) => {
          const active = statusFilter === status;
          return (
            <Pressable
              key={status}
              onPress={() => setStatusFilter(status)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? colors.primarySoft : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[styles.filterText, { color: active ? colors.primary : colors.textMuted }]}
              >
                {status === "ACTIVE" ? "Active" : "Closed"}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading ? <LoadingState message="Loading loans..." /> : null}

      {error ? (
        <ErrorState
          message={error.message}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : null}

      {!isLoading && !error && groupedByProvider.length === 0 ? (
        <EmptyState
          title={`No ${statusFilter.toLowerCase()} loans`}
          subtitle={
            statusFilter === "ACTIVE"
              ? "Add your first loan to track monthly EMIs, balances, and reminders."
              : "Loans marked closed or fully paid off appear here."
          }
          actionLabel={statusFilter === "ACTIVE" ? "Add a loan" : undefined}
          onAction={statusFilter === "ACTIVE" ? () => router.push("/loans/form") : undefined}
        />
      ) : null}

      {groupedByProvider.map(([provider, loans]) => (
        <View key={provider} style={styles.providerGroup}>
          <Text style={[styles.providerTitle, { color: colors.textMuted }]}>{provider}</Text>
          {loans.map((loan) => (
            <Pressable
              key={loan.id}
              onPress={() => router.push({ pathname: "/loans/[id]", params: { id: loan.id } })}
            >
              <Card>
                <View style={styles.cardTop}>
                  <View style={styles.cardTitleCol}>
                    <Text style={[styles.loanType, { color: colors.text }]}>
                      {loan.loanType.replace("_", " ")}
                    </Text>
                    <Text style={[styles.emiAmount, { color: colors.primary }]}>
                      {formatAmountInr(loan.emiPaise, true)} / mo
                    </Text>
                  </View>
                  <View style={styles.badgeCol}>
                    {loan.autopayEnabled ? <Badge label="AUTOPAY" tone="success" /> : null}
                    <Badge
                      label={`${loan.paidInstallments}/${loan.totalInstallments} paid`}
                      tone="neutral"
                    />
                  </View>
                </View>

                <View style={styles.metaRow}>
                  <Text style={[styles.metaText, { color: colors.textMuted }]}>
                    Outstanding: {formatAmountInr(loan.outstandingPrincipalPaise)}
                  </Text>
                  <Text style={[styles.metaText, { color: colors.textMuted }]}>
                    {loan.nextDueDate ? `Next due: ${loan.nextDueDate}` : "Paid off"}
                  </Text>
                </View>
              </Card>
            </Pressable>
          ))}
        </View>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heading: {
    fontSize: 26,
    fontWeight: "800",
  },
  filterRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  filterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 13,
    fontWeight: "600",
  },
  providerGroup: {
    gap: Spacing.sm,
  },
  providerTitle: {
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: Spacing.sm,
  },
  cardTitleCol: {
    gap: 2,
    flex: 1,
  },
  badgeCol: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  loanType: {
    fontSize: 16,
    fontWeight: "700",
  },
  emiAmount: {
    fontSize: 17,
    fontWeight: "700",
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.sm,
    flexWrap: "wrap",
  },
  metaText: {
    fontSize: 13,
  },
});
