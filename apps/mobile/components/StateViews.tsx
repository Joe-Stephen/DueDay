import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Radius, Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

export function LoadingState({ message = "Loading..." }: { message?: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.centered}>
      <View style={[styles.loadingCircle, { backgroundColor: colors.primarySoft }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
      <Text style={[styles.muted, { color: colors.textMuted }]}>{message}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  subtitle,
  actionLabel,
  onAction,
  icon = "sparkles-outline",
}: {
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { colors } = useAppTheme();
  return (
    <Card style={styles.emptyCard}>
      <View style={[styles.iconBadge, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={icon} size={26} color={colors.primary} />
      </View>
      <View style={styles.textGroup}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>{subtitle}</Text>
      </View>
      {actionLabel && onAction ? (
        <Button title={actionLabel} leftIcon="add" pill onPress={onAction} />
      ) : null}
    </Card>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Card style={[styles.emptyCard, { borderColor: colors.danger }]}>
      <View style={[styles.iconBadge, { backgroundColor: colors.dangerSoft }]}>
        <Ionicons name="alert-circle-outline" size={28} color={colors.danger} />
      </View>
      <View style={styles.textGroup}>
        <Text style={[styles.title, { color: colors.danger }]}>Something went wrong</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>{message}</Text>
      </View>
      {onRetry ? (
        <Button title="Try again" leftIcon="refresh" variant="outline" pill onPress={onRetry} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    paddingVertical: Spacing.xxl * 1.5,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.md,
  },
  loadingCircle: {
    width: 68,
    height: 68,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  textGroup: {
    alignItems: "center",
    gap: Spacing.xs,
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  muted: {
    fontSize: 14,
    fontWeight: "500",
  },
});
