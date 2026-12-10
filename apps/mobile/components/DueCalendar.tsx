import type { DashboardDueItem } from "@due-day/shared";
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Badge } from "@/components/Badge";
import { Card } from "@/components/Card";
import { formatAmountInr, formatCalendarDate } from "@/lib/formatters";
import { Radius, Spacing, Typography } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

export function DueCalendar({
  asOfDate,
  dues,
  onSelectLoan,
}: {
  asOfDate: string;
  dues: DashboardDueItem[];
  onSelectLoan?: (loanId: string) => void;
}) {
  const { colors } = useAppTheme();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const [yearStr, monthStr] = asOfDate.split("-");
  const year = Number.parseInt(yearStr ?? "2026", 10);
  const monthIndex = Number.parseInt(monthStr ?? "1", 10) - 1;

  const { monthLabel, cells, dueMap } = useMemo(() => {
    const firstDay = new Date(year, monthIndex, 1);
    const label = firstDay.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const map = new Map<string, DashboardDueItem[]>();
    for (const item of dues) {
      const list = map.get(item.dueDate) ?? [];
      list.push(item);
      map.set(item.dueDate, list);
    }

    const grid: (string | null)[] = [];
    for (let i = 0; i < startWeekday; i += 1) {
      grid.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      grid.push(iso);
    }
    return { monthLabel: label, cells: grid, dueMap: map };
  }, [year, monthIndex, dues]);

  const activeSelection = selectedDay ? (dueMap.get(selectedDay) ?? []) : [];

  return (
    <Card>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="calendar-outline" size={16} color={colors.primary} />
          </View>
          <View>
            <Text style={[styles.heading, { color: colors.text }]}>Due Calendar</Text>
            <Text style={[styles.subHeading, { color: colors.textMuted }]}>{monthLabel}</Text>
          </View>
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.legendText, { color: colors.textMuted }]}>Due</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
            <Text style={[styles.legendText, { color: colors.textMuted }]}>Overdue</Text>
          </View>
        </View>
      </View>

      <View style={styles.row}>
        {WEEKDAYS.map((day) => (
          <Text key={day} style={[styles.weekday, { color: colors.textSubtle }]}>
            {day}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((iso, index) => {
          if (!iso) {
            return <View key={`empty-${index}`} style={styles.cell} />;
          }

          const items = dueMap.get(iso) ?? [];
          const hasOverdue = items.some((d) => d.status === "OVERDUE");
          const hasDue = items.length > 0;
          const isToday = iso === asOfDate;
          const isSelected = iso === selectedDay;
          const dayNum = Number.parseInt(iso.slice(-2), 10);

          const cellBg = isSelected
            ? colors.primary
            : hasOverdue
              ? colors.dangerSoft
              : hasDue
                ? colors.primarySoft
                : "transparent";

          const dayTextColor = isSelected
            ? colors.primaryText
            : hasOverdue
              ? colors.danger
              : hasDue
                ? colors.primary
                : isToday
                  ? colors.primary
                  : colors.text;

          return (
            <Pressable
              key={iso}
              onPress={() => setSelectedDay(hasDue ? (isSelected ? null : iso) : null)}
              style={[
                styles.cell,
                {
                  backgroundColor: cellBg,
                  borderColor: isToday && !isSelected ? colors.primary : "transparent",
                  borderWidth: isToday && !isSelected ? 1.5 : 0,
                },
              ]}
            >
              <Text
                style={[
                  styles.dayText,
                  Typography.tabular,
                  {
                    color: dayTextColor,
                    fontWeight: isToday || hasDue || isSelected ? "700" : "500",
                  },
                ]}
              >
                {dayNum}
              </Text>
              {hasDue ? (
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: isSelected
                        ? colors.primaryText
                        : hasOverdue
                          ? colors.danger
                          : colors.primary,
                    },
                  ]}
                />
              ) : (
                <View style={styles.dotPlaceholder} />
              )}
            </Pressable>
          );
        })}
      </View>

      {selectedDay && activeSelection.length > 0 ? (
        <View
          style={[
            styles.selectionBox,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.borderSubtle },
          ]}
        >
          <Text style={[styles.selectionTitle, { color: colors.text }]}>
            {formatCalendarDate(selectedDay)}
          </Text>
          {activeSelection.map((item) => (
            <Pressable
              key={item.scheduleId}
              onPress={() => onSelectLoan?.(item.loanId)}
              style={[
                styles.selectionCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.flex1}>
                <Text style={[styles.selectionProvider, { color: colors.text }]}>
                  {item.provider} #{item.installmentNo}
                </Text>
                <Text
                  style={[styles.selectionAmount, Typography.tabular, { color: colors.primary }]}
                >
                  {formatAmountInr(item.amountPaise, true)}
                </Text>
              </View>
              <Badge label={item.status} tone={item.status === "OVERDUE" ? "danger" : "primary"} />
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={[styles.tapHint, { color: colors.textSubtle }]}>
          Tap any highlighted date to inspect its EMI breakdown.
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  titleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: {
    fontSize: 16,
    fontWeight: "700",
  },
  subHeading: {
    fontSize: 12,
    fontWeight: "500",
  },
  legendRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: "600",
  },
  row: {
    flexDirection: "row",
  },
  weekday: {
    width: "14.28%",
    textAlign: "center",
    fontSize: 11,
    fontWeight: "700",
    paddingVertical: Spacing.xs,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    width: "14.28%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.md,
    gap: 2,
  },
  dayText: {
    fontSize: 13,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  dotPlaceholder: {
    width: 5,
    height: 5,
  },
  selectionBox: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  selectionTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  selectionCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.sm,
    borderRadius: Radius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  selectionProvider: {
    fontSize: 13,
    fontWeight: "700",
  },
  selectionAmount: {
    fontSize: 13,
    fontWeight: "600",
  },
  tapHint: {
    fontSize: 12,
    textAlign: "center",
    marginTop: Spacing.xs,
  },
});
