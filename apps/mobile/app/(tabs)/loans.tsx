import type { LoanStatus, LoanSummary } from "@due-day/shared";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useLoansQuery } from "@/api/hooks";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { SegmentedControl } from "@/components/SegmentedControl";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import { formatAmountInr, formatCalendarDate } from "@/lib/formatters";
import { getLoanTypeMeta } from "@/lib/loan-ui";
import { Radius, Spacing, Typography } from "@/theme/tokens";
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

  const totals = useMemo(() => {
    const list = data ?? [];
    return {
      count: list.length,
      totalEmiPaise: list.reduce((sum, l) => sum + l.emiPaise, 0),
      totalOutstandingPaise: list.reduce((sum, l) => sum + l.outstandingPrincipalPaise, 0),
    };
  }, [data]);

  return (
    <ScreenContainer
      refreshing={isRefetching}
      onRefresh={() => {
        void refetch();
      }}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.textSubtle }]}>PORTFOLIO</Text>
          <Text style={[styles.heading, { color: colors.text }]}>Loans</Text>
        </View>
        <Button
          title="Add loan"
          leftIcon="add"
          compact
          pill
          onPress={() => router.push("/loans/form")}
        />
      </View>

      <SegmentedControl
        value={statusFilter}
        onChange={setStatusFilter}
        options={[
          { value: "ACTIVE", label: "Active Loans" },
          { value: "CLOSED", label: "Closed" },
        ]}
      />

      {!isLoading && !error && totals.count > 0 ? (
        <Card variant="muted" style={styles.summaryStrip}>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
              {statusFilter === "ACTIVE" ? "Monthly EMIs" : "Closed EMIs"}
            </Text>
            <Text style={[styles.summaryValue, Typography.tabular, { color: colors.primary }]}>
              {formatAmountInr(totals.totalEmiPaise)}
            </Text>
          </View>
          <View style={[styles.summaryDivider, { backgroundColor: colors.border }]} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Outstanding</Text>
            <Text style={[styles.summaryValue, Typography.tabular, { color: colors.text }]}>
              {formatAmountInr(totals.totalOutstandingPaise)}
            </Text>
          </View>
          <View style={[styles.summaryDivider, { backgroundColor: colors.border }]} />
          <View style={styles.summaryCount}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Accounts</Text>
            <Text style={[styles.summaryValue, Typography.tabular, { color: colors.text }]}>
              {totals.count}
            </Text>
          </View>
        </Card>
      ) : null}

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
          icon={statusFilter === "ACTIVE" ? "card-outline" : "checkmark-done-circle-outline"}
          title={`No ${statusFilter.toLowerCase()} loans`}
          subtitle={
            statusFilter === "ACTIVE"
              ? "Add your first loan to track monthly EMIs, balances, and due reminders."
              : "Loans marked closed or fully paid off appear here."
          }
          actionLabel={statusFilter === "ACTIVE" ? "Add a loan" : undefined}
          onAction={statusFilter === "ACTIVE" ? () => router.push("/loans/form") : undefined}
        />
      ) : null}

      {groupedByProvider.map(([provider, loans]) => (
        <View key={provider} style={styles.providerGroup}>
          <View style={styles.providerHeader}>
            <Text style={[styles.providerTitle, { color: colors.textMuted }]}>{provider}</Text>
            <Badge label={`${loans.length}`} tone="neutral" />
          </View>

          {loans.map((loan) => {
            const typeMeta = getLoanTypeMeta(loan.loanType);
            const palette = typeMeta.getPalette(colors);
            const progressPct =
              loan.totalInstallments > 0
                ? Math.round((loan.paidInstallments / loan.totalInstallments) * 100)
                : 0;

            return (
              <Pressable
                key={loan.id}
                onPress={() => router.push({ pathname: "/loans/[id]", params: { id: loan.id } })}
                style={({ pressed }) => [{ opacity: pressed ? 0.92 : 1 }]}
              >
                <Card>
                  <View style={styles.cardTop}>
                    <View style={[styles.typeIconBox, { backgroundColor: palette.bg }]}>
                      <Ionicons name={typeMeta.icon} size={20} color={palette.fg} />
                    </View>

                    <View style={styles.cardTitleCol}>
                      <Text style={[styles.loanType, { color: colors.text }]}>
                        {typeMeta.label}
                      </Text>
                      <Text
                        style={[styles.emiAmount, Typography.tabular, { color: colors.primary }]}
                      >
                        {formatAmountInr(loan.emiPaise, true)}
                        <Text style={[styles.perMonth, { color: colors.textMuted }]}> / mo</Text>
                      </Text>
                    </View>

                    <View style={styles.cardRight}>
                      {loan.autopayEnabled ? <Badge label="AUTOPAY" tone="success" /> : null}
                      <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
                    </View>
                  </View>

                  <View style={styles.progressSection}>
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
                      <Text style={[styles.progressText, { color: colors.textMuted }]}>
                        {loan.paidInstallments} of {loan.totalInstallments} EMIs paid
                      </Text>
                      <Text
                        style={[styles.progressPct, Typography.tabular, { color: colors.text }]}
                      >
                        {progressPct}%
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.metaRow, { borderTopColor: colors.borderSubtle }]}>
                    <View style={styles.metaItem}>
                      <Text style={[styles.metaLabel, { color: colors.textSubtle }]}>
                        Outstanding
                      </Text>
                      <Text style={[styles.metaValue, Typography.tabular, { color: colors.text }]}>
                        {formatAmountInr(loan.outstandingPrincipalPaise)}
                      </Text>
                    </View>
                    <View style={styles.metaItemRight}>
                      <Text style={[styles.metaLabel, { color: colors.textSubtle }]}>Next due</Text>
                      <Text style={[styles.metaValue, { color: colors.text }]}>
                        {loan.nextDueDate ? formatCalendarDate(loan.nextDueDate) : "Paid off"}
                      </Text>
                    </View>
                  </View>
                </Card>
              </Pressable>
            );
          })}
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
  eyebrow: {
    ...Typography.eyebrow,
  },
  heading: {
    ...Typography.pageTitle,
  },
  summaryStrip: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  summaryItem: {
    flex: 1,
    gap: 2,
  },
  summaryCount: {
    alignItems: "flex-end",
    gap: 2,
  },
  summaryDivider: {
    width: 1,
    height: 28,
    marginHorizontal: Spacing.md,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: "800",
  },
  providerGroup: {
    gap: Spacing.sm,
  },
  providerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
    marginTop: Spacing.xs,
  },
  providerTitle: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  typeIconBox: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitleCol: {
    gap: 2,
    flex: 1,
  },
  cardRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  loanType: {
    fontSize: 15,
    fontWeight: "700",
  },
  emiAmount: {
    fontSize: 17,
    fontWeight: "800",
  },
  perMonth: {
    fontSize: 12,
    fontWeight: "500",
  },
  progressSection: {
    gap: 5,
    marginTop: Spacing.xs,
  },
  progressTrack: {
    height: 6,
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
  progressText: {
    fontSize: 12,
  },
  progressPct: {
    fontSize: 12,
    fontWeight: "700",
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
  },
  metaItem: {
    gap: 1,
  },
  metaItemRight: {
    alignItems: "flex-end",
    gap: 1,
  },
  metaLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  metaValue: {
    fontSize: 13,
    fontWeight: "700",
  },
});
