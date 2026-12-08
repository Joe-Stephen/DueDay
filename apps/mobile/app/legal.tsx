import * as Linking from "expo-linking";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { mobileEnv } from "@/lib/env";
import { useAppTheme } from "@/theme/useAppTheme";

export default function LegalScreen() {
  const { colors } = useAppTheme();

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Privacy Policy</Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          EMI Tracker collects only the minimum information required to manage your loans, EMIs,
          monthly income, and expenses: your email address for login, user-entered loan and budget
          entries, timezone and reminder settings, and optional Android push notification tokens.
        </Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          We never read your SMS inbox, never connect to your bank accounts or Account Aggregator,
          and never perform CIBIL credit score checks. All API communication uses HTTPS, and your
          auth tokens are stored encrypted in Android secure storage.
        </Text>
      </Card>

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Terms of Use</Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          EMI schedules and financial reports are calculation aids based on the rates, tenures, and
          amounts you enter. Always verify official repayment terms with your lender.
        </Text>
      </Card>

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Data Export & Deletion</Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          You can export all your records as JSON or delete your account permanently at any time in
          Settings. You can also view deletion instructions online:
        </Text>
        <Button
          title="Open Account Deletion Page"
          variant="outline"
          onPress={() => {
            void Linking.openURL(mobileEnv.accountDeletionUrl);
          }}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 17,
    fontWeight: "700",
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
  },
});
