import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRegisterDeviceMutation } from "@/api/hooks";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { getNotificationPermissionState, requestAndGetPushToken } from "@/lib/notifications";
import { savePushToken } from "@/lib/storage";
import { Radius, Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

export function ReminderPromptBanner({ hasActiveLoans }: { hasActiveLoans: boolean }) {
  const { colors } = useAppTheme();
  const [visible, setVisible] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const registerMutation = useRegisterDeviceMutation();

  useEffect(() => {
    if (!hasActiveLoans) {
      return;
    }
    let active = true;
    void getNotificationPermissionState().then((state) => {
      if (active && state === "undetermined") {
        setVisible(true);
      }
    });
    return () => {
      active = false;
    };
  }, [hasActiveLoans]);

  if (!visible) {
    return null;
  }

  const handleEnable = async () => {
    setStatusMessage(null);
    const token = await requestAndGetPushToken();
    if (!token) {
      setStatusMessage("Reminders need notification permission on a physical Android device.");
      setVisible(false);
      return;
    }
    await savePushToken(token);
    await registerMutation.mutateAsync({ token, platform: "android" });
    setVisible(false);
  };

  return (
    <Card variant="accent">
      <View style={styles.row}>
        <View style={[styles.iconBox, { backgroundColor: colors.primary }]}>
          <Ionicons name="notifications" size={18} color={colors.primaryText} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.title, { color: colors.text }]}>Never miss an EMI due date</Text>
          <Text style={[styles.body, { color: colors.textMuted }]}>
            Get alerts 3 days before and on your EMI due date. Adjust anytime in Settings.
          </Text>
        </View>
      </View>
      {statusMessage ? (
        <Text style={[styles.body, { color: colors.textMuted }]}>{statusMessage}</Text>
      ) : null}
      <View style={styles.actions}>
        <Button
          title="Enable reminders"
          compact
          pill
          leftIcon="notifications-outline"
          loading={registerMutation.isPending}
          onPress={() => {
            void handleEnable();
          }}
        />
        <Button title="Not now" variant="ghost" compact pill onPress={() => setVisible(false)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1, gap: 2 },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
  },
  body: {
    fontSize: 13,
    lineHeight: 18,
  },
  actions: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
