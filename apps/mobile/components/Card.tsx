import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { getCardShadow, Radius, Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

type CardVariant = "default" | "elevated" | "muted" | "accent";

export function Card({
  children,
  style,
  variant = "default",
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: CardVariant;
}) {
  const { colors, isDark } = useAppTheme();

  const surfaceColor =
    variant === "elevated"
      ? colors.surfaceElevated
      : variant === "muted"
        ? colors.surfaceMuted
        : variant === "accent"
          ? colors.primarySoft
          : colors.surface;

  const borderColor =
    variant === "accent"
      ? colors.primary
      : variant === "muted"
        ? colors.borderSubtle
        : colors.border;

  const shadowStyle =
    variant === "default" || variant === "elevated" ? getCardShadow(isDark) : undefined;

  return (
    <View
      style={[
        styles.card,
        shadowStyle,
        {
          backgroundColor: surfaceColor,
          borderColor,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
});
