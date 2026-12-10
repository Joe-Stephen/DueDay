import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { getCardShadow, Radius, Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  const { colors, isDark } = useAppTheme();

  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.borderSubtle,
        },
      ]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[
              styles.segment,
              active ? getCardShadow(isDark) : undefined,
              {
                backgroundColor: active ? colors.surfaceElevated : "transparent",
                borderColor: active ? colors.border : "transparent",
                borderWidth: active ? 1 : 0,
              },
            ]}
          >
            <Text
              style={[styles.label, { color: active ? colors.text : colors.textMuted }]}
              numberOfLines={1}
            >
              {opt.label}
            </Text>
            {opt.count !== undefined ? (
              <View
                style={[
                  styles.countPill,
                  { backgroundColor: active ? colors.primarySoft : colors.border },
                ]}
              >
                <Text
                  style={[styles.countText, { color: active ? colors.primary : colors.textMuted }]}
                >
                  {opt.count}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    padding: 4,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
  },
  countPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.pill,
  },
  countText: {
    fontSize: 11,
    fontWeight: "700",
  },
});
