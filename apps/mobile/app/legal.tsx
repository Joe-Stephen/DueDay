import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { mobileEnv } from "@/lib/env";
import { Radius, Spacing, Typography } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

export default function LegalScreen() {
  const { colors } = useAppTheme();

  return (
    <ScreenContainer edges={["bottom", "left", "right"]}>
      <View style={styles.pillRow}>
        <Badge label="No SMS Reading" icon="lock-closed-outline" tone="success" />
        <Badge label="No Bank Linking" icon="shield-checkmark-outline" tone="primary" />
        <Badge label="Encrypted Tokens" icon="key-outline" tone="info" />
      </View>

      <Card>
        <View style={styles.titleRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.successSoft }]}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.success} />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>Privacy Policy</Text>
        </View>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          Due Day collects only the minimum information required to manage your loans, EMIs, monthly
          income, and expenses: your email address for login, user-entered loan and budget entries,
          timezone and reminder settings, and optional Android push notification tokens.
        </Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          We never read your SMS inbox, never connect to your bank accounts or Account Aggregator,
          and never perform CIBIL credit score checks. All API communication uses HTTPS, and your
          auth tokens are stored encrypted in Android secure storage.
        </Text>
      </Card>

      <Card>
        <View style={styles.titleRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.infoSoft }]}>
            <Ionicons name="document-text-outline" size={18} color={colors.info} />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>Terms of Use</Text>
        </View>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          EMI schedules and financial reports are calculation aids based on the rates, tenures, and
          amounts you enter. Always verify official repayment terms with your lender.
        </Text>
      </Card>

      <Card>
        <View style={styles.titleRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="cloud-download-outline" size={18} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>Data Export & Deletion</Text>
        </View>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          You can export all your records as JSON or delete your account permanently at any time in
          Settings. You can also view deletion instructions online:
        </Text>
        <Button
          title="Open Account Deletion Page"
          variant="outline"
          leftIcon="open-outline"
          pill
          onPress={() => {
            void Linking.openURL(mobileEnv.accountDeletionUrl);
          }}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  titleRow: {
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
  title: {
    ...Typography.sectionTitle,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
  },
});
