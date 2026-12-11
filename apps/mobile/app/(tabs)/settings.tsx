import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/api/auth-context";
import { apiClient } from "@/api/client";
import {
  useDeleteAccountMutation,
  useMeQuery,
  useRegisterDeviceMutation,
  useUpdateMeMutation,
} from "@/api/hooks";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { ErrorState, LoadingState } from "@/components/StateViews";
import { TextField } from "@/components/TextField";
import { mobileEnv } from "@/lib/env";
import { exportAndShareTextFile } from "@/lib/export-file";
import { getProviderInitials, type IoniconName } from "@/lib/loan-ui";
import { requestAndGetPushToken } from "@/lib/notifications";
import { clearAuthTokens, clearPushToken, savePushToken } from "@/lib/storage";
import { type ThemeTransitionOrigin } from "@/theme/ThemeProvider";
import { type ThemeMode } from "@/theme/theme-resolution";
import { Radius, Spacing, Typography } from "@/theme/tokens";
import { useTheme } from "@/theme/useTheme";

const REMINDER_DAY_OPTIONS = [1, 3, 7] as const;

const APPEARANCE_OPTIONS: readonly {
  value: ThemeMode;
  label: string;
  icon: IoniconName;
}[] = [
  { value: "system", label: "System", icon: "phone-portrait-outline" },
  { value: "light", label: "Light", icon: "sunny-outline" },
  { value: "dark", label: "Dark", icon: "moon-outline" },
];

function AppearanceOptionButton({
  option,
  active,
  disabled,
  onSelect,
}: {
  option: (typeof APPEARANCE_OPTIONS)[number];
  active: boolean;
  disabled: boolean;
  onSelect: (mode: ThemeMode, origin: ThemeTransitionOrigin) => void;
}) {
  const { colors } = useTheme();
  const buttonRef = useRef<React.ComponentRef<typeof View> | null>(null);

  return (
    <Pressable
      ref={buttonRef}
      collapsable={false}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected: active, disabled }}
      onPress={() => onSelect(option.value, buttonRef)}
      style={({ pressed }) => [
        styles.appearanceOption,
        {
          backgroundColor: active ? colors.surfaceElevated : "transparent",
          borderColor: active ? colors.border : "transparent",
          borderWidth: active ? 1 : 0,
          opacity: pressed && !disabled ? 0.8 : 1,
        },
      ]}
    >
      <Ionicons name={option.icon} size={16} color={active ? colors.primary : colors.textMuted} />
      <Text
        style={[styles.appearanceLabel, { color: active ? colors.text : colors.textMuted }]}
        numberOfLines={1}
      >
        {option.label}
      </Text>
    </Pressable>
  );
}

function SettingsActionRow({
  icon,
  iconBg,
  iconColor,
  title,
  subtitle,
  onPress,
  loading = false,
}: {
  icon: IoniconName;
  iconBg: string;
  iconColor: string;
  title: string;
  subtitle: string;
  onPress: () => void;
  loading?: boolean;
}) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => [styles.actionListRow, { opacity: pressed ? 0.75 : 1 }]}
    >
      <View style={[styles.actionIconBox, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={18} color={iconColor} />
      </View>
      <View style={styles.flex1}>
        <Text style={[styles.actionRowTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.actionRowSub, { color: colors.textSubtle }]}>{subtitle}</Text>
      </View>
      {loading ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
      )}
    </Pressable>
  );
}

export default function SettingsTabScreen() {
  const { colors, mode, resolvedTheme, isTransitioning, setThemeMode } = useTheme();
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
        filename: "due-day-export.json",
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

  const displayName = profile.name?.trim() || "Due Day Member";

  return (
    <ScreenContainer
      refreshing={meQuery.isRefetching}
      onRefresh={() => {
        void meQuery.refetch();
      }}
    >
      <View>
        <Text style={[styles.eyebrow, { color: colors.textSubtle }]}>ACCOUNT</Text>
        <Text style={[styles.heading, { color: colors.text }]}>Settings</Text>
      </View>

      <Card variant="elevated">
        <View style={styles.profileRow}>
          <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
            <Text style={[styles.avatarText, { color: colors.primary }]}>
              {getProviderInitials(profile.name?.trim() || profile.email)}
            </Text>
          </View>
          <View style={styles.flex1}>
            <Text style={[styles.profileName, { color: colors.text }]}>{displayName}</Text>
            <Text style={[styles.muted, { color: colors.textMuted }]} numberOfLines={1}>
              {profile.email}
            </Text>
          </View>
          <Badge label={profile.timezone} icon="globe-outline" tone="neutral" />
        </View>
      </Card>

      <Card>
        <View style={styles.sectionHeader}>
          <Ionicons name="color-palette-outline" size={18} color={colors.primary} />
          <View style={styles.flex1}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              {mode === "system"
                ? `Following system (${resolvedTheme === "dark" ? "Dark" : "Light"})`
                : `${mode === "dark" ? "Dark" : "Light"} theme active`}
            </Text>
          </View>
        </View>

        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Theme appearance"
          style={[
            styles.appearanceTrack,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.borderSubtle },
          ]}
        >
          {APPEARANCE_OPTIONS.map((option) => (
            <AppearanceOptionButton
              key={option.value}
              option={option}
              active={option.value === mode}
              disabled={isTransitioning}
              onSelect={(nextMode, origin) => {
                void setThemeMode(nextMode, origin);
              }}
            />
          ))}
        </View>
      </Card>

      {statusMessage ? (
        <View style={[styles.feedbackBox, { backgroundColor: colors.successSoft }]}>
          <Ionicons name="checkmark-circle" size={16} color={colors.success} />
          <Text style={[styles.feedbackText, { color: colors.success }]}>{statusMessage}</Text>
        </View>
      ) : null}

      {errorMessage ? (
        <View style={[styles.feedbackBox, { backgroundColor: colors.dangerSoft }]}>
          <Ionicons name="alert-circle" size={16} color={colors.danger} />
          <Text style={[styles.feedbackText, { color: colors.danger }]}>{errorMessage}</Text>
        </View>
      ) : null}

      <Card>
        <View style={styles.sectionHeader}>
          <Ionicons name="notifications-outline" size={18} color={colors.primary} />
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Profile & Reminders</Text>
        </View>

        <TextField
          label="Display Name"
          placeholder="Your name"
          leftIcon="person-outline"
          value={name}
          onChangeText={setName}
        />
        <TextField
          label="Timezone (IANA)"
          placeholder="Asia/Kolkata"
          leftIcon="globe-outline"
          value={timezone}
          onChangeText={setTimezone}
        />

        <Text style={[styles.label, { color: colors.text }]}>Remind me before EMI due date</Text>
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
                {active ? <Ionicons name="checkmark" size={13} color={colors.primary} /> : null}
                <Text
                  style={{
                    color: active ? colors.primary : colors.textMuted,
                    fontWeight: "600",
                    fontSize: 12,
                  }}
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
          leftIcon="time-outline"
          keyboardType="number-pad"
          value={reminderHour}
          onChangeText={setReminderHour}
        />

        <Button
          title="Save preferences"
          leftIcon="checkmark-circle-outline"
          loading={updateMe.isPending}
          onPress={() => {
            void handleSavePreferences();
          }}
        />
        <Button
          title="Enable / refresh push notifications"
          variant="outline"
          leftIcon="notifications-outline"
          loading={registerDevice.isPending}
          onPress={() => {
            void handleEnablePush();
          }}
        />
      </Card>

      <Card style={styles.listCard}>
        <Text style={[styles.sectionTitle, styles.listTitle, { color: colors.text }]}>
          Reports & Data
        </Text>
        <SettingsActionRow
          icon="stats-chart-outline"
          iconBg={colors.primarySoft}
          iconColor={colors.primary}
          title="Financial Reports"
          subtitle="Payoff timeline, cashflow & category spending"
          onPress={() => router.push("/reports")}
        />
        <View style={[styles.rowDivider, { backgroundColor: colors.borderSubtle }]} />
        <SettingsActionRow
          icon="cloud-download-outline"
          iconBg={colors.infoSoft}
          iconColor={colors.info}
          title="Export All Data (JSON)"
          subtitle="Download a complete copy of your records"
          loading={exporting}
          onPress={() => {
            void handleExportJson();
          }}
        />
        <View style={[styles.rowDivider, { backgroundColor: colors.borderSubtle }]} />
        <SettingsActionRow
          icon="shield-checkmark-outline"
          iconBg={colors.successSoft}
          iconColor={colors.success}
          title="Privacy Policy & Terms"
          subtitle="How Due Day handles and protects your data"
          onPress={() => router.push("/legal")}
        />
        <View style={[styles.rowDivider, { backgroundColor: colors.borderSubtle }]} />
        <SettingsActionRow
          icon="open-outline"
          iconBg={colors.surfaceMuted}
          iconColor={colors.textMuted}
          title="Web Deletion Instructions"
          subtitle="View account deletion steps online"
          onPress={() => {
            void Linking.openURL(mobileEnv.accountDeletionUrl);
          }}
        />
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Account Actions</Text>
        <Button
          title="Sign out"
          variant="secondary"
          leftIcon="log-out-outline"
          onPress={() => {
            void signOut();
          }}
        />
        <Button
          title="Delete account permanently"
          variant="danger"
          leftIcon="trash-outline"
          loading={deleteAccount.isPending}
          onPress={confirmDeleteAccount}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  eyebrow: {
    ...Typography.eyebrow,
  },
  heading: {
    ...Typography.pageTitle,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 16,
    fontWeight: "800",
  },
  profileName: {
    fontSize: 16,
    fontWeight: "800",
  },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  sectionTitle: {
    ...Typography.sectionTitle,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
  },
  muted: {
    fontSize: 13,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  listCard: {
    gap: 0,
  },
  listTitle: {
    marginBottom: Spacing.xs,
  },
  actionListRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  actionIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  actionRowTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  actionRowSub: {
    fontSize: 12,
  },
  rowDivider: {
    height: 1,
    marginLeft: 52,
  },
  appearanceTrack: {
    flexDirection: "row",
    padding: Spacing.xs,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.xs,
  },
  appearanceOption: {
    flex: 1,
    minHeight: 40,
    borderRadius: Radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: Spacing.sm,
  },
  appearanceLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
});
