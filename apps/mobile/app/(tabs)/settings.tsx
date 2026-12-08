import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { useAuth } from "@/api/auth-context";
import { apiClient } from "@/api/client";
import {
  useDeleteAccountMutation,
  useMeQuery,
  useRegisterDeviceMutation,
  useUpdateMeMutation,
} from "@/api/hooks";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { ErrorState, LoadingState } from "@/components/StateViews";
import { TextField } from "@/components/TextField";
import { mobileEnv } from "@/lib/env";
import { exportAndShareTextFile } from "@/lib/export-file";
import { requestAndGetPushToken } from "@/lib/notifications";
import { clearAuthTokens, clearPushToken, savePushToken } from "@/lib/storage";
import { Radius, Spacing } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

const REMINDER_DAY_OPTIONS = [1, 3, 7] as const;

export default function SettingsTabScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { signOut } = useAuth();
  const meQuery = useMeQuery();
  const updateMe = useUpdateMeMutation();
  const registerDevice = useRegisterDeviceMutation();
  const deleteAccount = useDeleteAccountMutation();

  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [reminderDays, setReminderDays] = useState<number[]>([3]);
  const [reminderHour, setReminderHour] = useState("9");
  const [initializedForUser, setInitializedForUser] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const profile = meQuery.data;
  if (profile && initializedForUser !== profile.id) {
    setInitializedForUser(profile.id);
    setName(profile.name ?? "");
    setTimezone(profile.timezone);
    setReminderDays(profile.reminderDaysBefore);
    setReminderHour(String(profile.reminderHour));
  }

  const toggleDay = (day: number) => {
    setReminderDays((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return [...prev, day].sort((a, b) => b - a);
    });
  };

  const handleSavePreferences = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    const parsedHour = Number.parseInt(reminderHour, 10);
    if (!Number.isInteger(parsedHour) || parsedHour < 0 || parsedHour > 23) {
      setErrorMessage("Reminder hour must be between 0 and 23.");
      return;
    }

    try {
      await updateMe.mutateAsync({
        ...(name.trim() ? { name: name.trim() } : {}),
        timezone: timezone.trim(),
        reminderDaysBefore: reminderDays,
        reminderHour: parsedHour,
      });
      setStatusMessage("Preferences saved.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not update preferences");
    }
  };

  const handleEnablePush = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await requestAndGetPushToken();
      if (!token) {
        setStatusMessage("Push permission denied or unavailable on simulator/web.");
        return;
      }
      await savePushToken(token);
      await registerDevice.mutateAsync({ token, platform: "android" });
      setStatusMessage("Push reminders enabled for this device.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to register device");
    }
  };

  const handleExportJson = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setExporting(true);
    try {
      const payload = await apiClient.exportAccountData();
      const message = await exportAndShareTextFile({
        filename: "emi-tracker-export.json",
        content: JSON.stringify(payload, null, 2),
        mimeType: "application/json",
      });
      setStatusMessage(message);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      "Delete account permanently?",
      "This permanently erases your profile, loans, schedules, payments, income, and expenses. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete everything",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await deleteAccount.mutateAsync();
                await clearAuthTokens();
                await clearPushToken();
                await signOut();
              } catch (err) {
                setErrorMessage(err instanceof Error ? err.message : "Account deletion failed");
              }
            })();
          },
        },
      ],
    );
  };

  if (meQuery.isLoading) {
    return (
      <ScreenContainer>
        <LoadingState message="Loading settings..." />
      </ScreenContainer>
    );
  }

  if (meQuery.error || !profile) {
    return (
      <ScreenContainer>
        <ErrorState
          message={meQuery.error?.message ?? "Could not load settings"}
          onRetry={() => {
            void meQuery.refetch();
          }}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      refreshing={meQuery.isRefetching}
      onRefresh={() => {
        void meQuery.refetch();
      }}
    >
      <Text style={[styles.heading, { color: colors.text }]}>Settings</Text>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Profile & Reminders</Text>
        <Text style={[styles.muted, { color: colors.textMuted }]}>
          Signed in as {profile.email}
        </Text>

        <TextField label="Name" placeholder="Your name" value={name} onChangeText={setName} />
        <TextField
          label="Timezone (IANA)"
          placeholder="Asia/Kolkata"
          value={timezone}
          onChangeText={setTimezone}
        />

        <Text style={[styles.label, { color: colors.text }]}>Remind me days before EMI due</Text>
        <View style={styles.chipRow}>
          {REMINDER_DAY_OPTIONS.map((day) => {
            const active = reminderDays.includes(day);
            return (
              <Pressable
                key={day}
                onPress={() => toggleDay(day)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{ color: active ? colors.primary : colors.textMuted, fontWeight: "600" }}
                >
                  {day} day{day > 1 ? "s" : ""} before
                </Text>
              </Pressable>
            );
          })}
        </View>

        <TextField
          label="Reminder hour (0–23 local time)"
          placeholder="9"
          keyboardType="number-pad"
          value={reminderHour}
          onChangeText={setReminderHour}
        />

        <Button
          title="Save preferences"
          loading={updateMe.isPending}
          onPress={() => {
            void handleSavePreferences();
          }}
        />
        <Button
          title="Enable / refresh push notifications"
          variant="outline"
          loading={registerDevice.isPending}
          onPress={() => {
            void handleEnablePush();
          }}
        />
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Reports & Data</Text>
        <Button
          title="Open financial reports"
          variant="secondary"
          onPress={() => router.push("/reports")}
        />
        <Button
          title="Export all data (JSON)"
          variant="outline"
          loading={exporting}
          onPress={() => {
            void handleExportJson();
          }}
        />
        <Button
          title="Privacy Policy & Terms"
          variant="outline"
          onPress={() => router.push("/legal")}
        />
        <Button
          title="Web deletion instructions"
          variant="outline"
          onPress={() => {
            void Linking.openURL(mobileEnv.accountDeletionUrl);
          }}
        />
      </Card>

      {statusMessage ? <Text style={{ color: colors.success }}>{statusMessage}</Text> : null}
      {errorMessage ? <Text style={{ color: colors.danger }}>{errorMessage}</Text> : null}

      <Card>
        <View style={styles.dangerRow}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Account Actions</Text>
          <Switch value={false} disabled style={{ opacity: 0 }} />
        </View>
        <Button
          title="Sign out"
          variant="secondary"
          onPress={() => {
            void signOut();
          }}
        />
        <Button
          title="Delete account permanently"
          variant="danger"
          loading={deleteAccount.isPending}
          onPress={confirmDeleteAccount}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: 26,
    fontWeight: "800",
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
  muted: {
    fontSize: 13,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  dangerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
});
