import type { DashboardDueItem } from "@emi-tracker/shared";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Card } from "@/components/Card";
import { formatAmountInr } from "@/lib/formatters";
import { Radius, Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

export function DueCalendar({ asOfDate, dues }: { asOfDate: string; dues: DashboardDueItem[] }) {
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
      <Text style={[styles.heading, { color: colors.text }]}>Due-date calendar ({monthLabel})</Text>
      <View style={styles.row}>
        {WEEKDAYS.map((day) => (
          <Text key={day} style={[styles.weekday, { color: colors.textMuted }]}>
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

          return (
            <Pressable
              key={iso}
              onPress={() => setSelectedDay(hasDue ? iso : null)}
              style={[
                styles.cell,
                isToday ? { borderColor: colors.primary, borderWidth: 1 } : undefined,
                isSelected ? { backgroundColor: colors.primarySoft } : undefined,
              ]}
            >
              <Text style={[styles.dayText, { color: colors.text }]}>{dayNum}</Text>
              {hasDue ? (
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: hasOverdue ? colors.danger : colors.primary },
                  ]}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {selectedDay && activeSelection.length > 0 ? (
        <View style={[styles.selectionBox, { backgroundColor: colors.surfaceMuted }]}>
          <Text style={[styles.selectionTitle, { color: colors.text }]}>Dues on {selectedDay}</Text>
          {activeSelection.map((item) => (
            <Text key={item.scheduleId} style={[styles.selectionItem, { color: colors.textMuted }]}>
              • {item.provider} #{item.installmentNo} — {formatAmountInr(item.amountPaise, true)} (
              {item.status})
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: 16,
    fontWeight: "700",
  },
  row: {
    flexDirection: "row",
  },
  weekday: {
    width: "14.28%",
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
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
    borderRadius: Radius.sm,
    gap: 2,
  },
  dayText: {
    fontSize: 13,
    fontWeight: "500",
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  selectionBox: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    gap: Spacing.xs,
  },
  selectionTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  selectionItem: {
    fontSize: 13,
  },
});
