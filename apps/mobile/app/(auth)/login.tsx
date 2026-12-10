import { requestOtpBodySchema, verifyOtpBodySchema } from "@due-day/shared";
import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import * as Google from "expo-auth-session/providers/google";
import { LinearGradient } from "expo-linear-gradient";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { useAuth } from "@/api/auth-context";
import { ApiClientError, apiClient } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { TextField } from "@/components/TextField";
import { mobileEnv } from "@/lib/env";
import { getHeroShadow, Radius, Spacing, Typography } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

WebBrowser.maybeCompleteAuthSession();

const emailFormSchema = requestOtpBodySchema;
type EmailFormValues = z.infer<typeof emailFormSchema>;

const otpFormSchema = z.strictObject({
  code: verifyOtpBodySchema.shape.code,
});
type OtpFormValues = z.infer<typeof otpFormSchema>;

function GoogleSignInButton({
  clientId,
  onError,
}: {
  clientId: string;
  onError: (msg: string) => void;
}) {
  const { signInWithAuthResponse } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const lastHandledResponseRef = useRef<unknown>(null);

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId,
  });

  useEffect(() => {
    if (!response || response === lastHandledResponseRef.current) {
      return;
    }
    lastHandledResponseRef.current = response;

    let cancelled = false;
    const processResponse = async () => {
      try {
        if (response.type === "error") {
          onError(response.error?.message || "Google Sign-In failed");
          return;
        }

        if (response.type !== "success") {
          return;
        }

        const idToken = response.authentication?.idToken ?? response.params.id_token;
        if (!idToken) {
          onError("Google Sign-In did not return an ID token.");
          return;
        }

        const authRes = await apiClient.googleLogin({ idToken });
        await signInWithAuthResponse(authRes);
      } catch (err) {
        if (!cancelled) {
          onError(err instanceof Error ? err.message : "Google Sign-In failed");
        }
      } finally {
        if (!cancelled) {
          setSubmitting(false);
        }
      }
    };

    void processResponse();

    return () => {
      cancelled = true;
    };
  }, [response, onError, signInWithAuthResponse]);

  const handlePress = async () => {
    onError("");
    setSubmitting(true);
    try {
      const result = await promptAsync();
      // On Android, promptAsync() resolves with the auth code before useIdTokenAuthRequest
      // exchanges it into `response`, so only stop submitting here if the prompt didn't succeed.
      if (result.type !== "success") {
        if (result.type === "error") {
          onError(result.error?.message || "Google Sign-In failed");
        }
        setSubmitting(false);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Google Sign-In failed");
      setSubmitting(false);
    }
  };

  return (
    <Button
      title="Continue with Google"
      variant="outline"
      leftIcon="logo-google"
      disabled={!request}
      loading={submitting}
      onPress={() => {
        void handlePress();
      }}
    />
  );
}

export default function LoginScreen() {
  const { colors, isDark } = useAppTheme();
  const { signInWithAuthResponse } = useAuth();
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleGoogleError = useCallback((msg: string) => {
    setErrorMessage(msg || null);
  }, []);

  const emailForm = useForm<EmailFormValues>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: { email: "" },
  });

  const otpForm = useForm<OtpFormValues>({
    resolver: zodResolver(otpFormSchema),
    defaultValues: { code: "" },
  });

  const handleRequestOtp = async (values: EmailFormValues) => {
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const res = await apiClient.requestOtp(values);
      setPendingEmail(values.email);
      setInfoMessage(res.message);
    } catch (error) {
      setErrorMessage(error instanceof ApiClientError ? error.message : "Could not send OTP");
    }
  };

  const handleVerifyOtp = async (values: OtpFormValues) => {
    if (!pendingEmail) return;
    setErrorMessage(null);
    try {
      const authRes = await apiClient.verifyOtp({ email: pendingEmail, code: values.code });
      await signInWithAuthResponse(authRes);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : "Invalid verification code",
      );
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.hero}>
        <LinearGradient
          colors={[colors.heroGradient[0], colors.heroGradient[1]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.logoMark, getHeroShadow(isDark)]}
        >
          <Ionicons name="calendar-clear" size={28} color={colors.heroText} />
        </LinearGradient>

        <Text style={[styles.brand, { color: colors.text }]}>Due Day</Text>
        <Text style={[styles.tagline, { color: colors.textMuted }]}>
          Stay ahead of every EMI, monthly expense, and payoff milestone in one calm place.
        </Text>

        <View style={styles.pillRow}>
          <Badge label="EMI Schedules" icon="card-outline" tone="primary" />
          <Badge label="Due Reminders" icon="notifications-outline" tone="success" />
          <Badge label="Cashflow" icon="stats-chart-outline" tone="info" />
        </View>
      </View>

      <Card variant="elevated" style={styles.authCard}>
        {!pendingEmail ? (
          <>
            <View style={styles.cardHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Welcome back</Text>
              <Text style={[styles.helper, { color: colors.textMuted }]}>
                Sign in or create an account with a 6-digit email code.
              </Text>
            </View>

            <Controller
              control={emailForm.control}
              name="email"
              render={({ field, fieldState }) => (
                <TextField
                  label="Email address"
                  placeholder="you@example.com"
                  leftIcon="mail-outline"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />

            <Button
              title="Send 6-digit code"
              rightIcon="arrow-forward"
              loading={emailForm.formState.isSubmitting}
              onPress={() => {
                void emailForm.handleSubmit(handleRequestOtp)();
              }}
            />
          </>
        ) : (
          <>
            <View style={styles.cardHeader}>
              <Badge label="Verification Sent" icon="checkmark-circle" tone="success" />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Enter verification code
              </Text>
              <Text style={[styles.helper, { color: colors.textMuted }]}>
                We sent a 6-digit code to {pendingEmail}
              </Text>
            </View>

            <Controller
              control={otpForm.control}
              name="code"
              render={({ field, fieldState }) => (
                <TextField
                  label="6-digit OTP"
                  placeholder="000000"
                  leftIcon="key-outline"
                  keyboardType="number-pad"
                  maxLength={6}
                  style={styles.otpInput}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />

            <Button
              title="Verify & sign in"
              leftIcon="shield-checkmark-outline"
              loading={otpForm.formState.isSubmitting}
              onPress={() => {
                void otpForm.handleSubmit(handleVerifyOtp)();
              }}
            />
            <Button
              title="Use a different email"
              variant="ghost"
              compact
              leftIcon="arrow-back"
              onPress={() => {
                setPendingEmail(null);
                otpForm.reset();
                setErrorMessage(null);
                setInfoMessage(null);
              }}
            />
          </>
        )}

        {infoMessage ? (
          <View style={[styles.feedbackBox, { backgroundColor: colors.successSoft }]}>
            <Ionicons name="information-circle" size={16} color={colors.success} />
            <Text style={[styles.feedbackText, { color: colors.success }]}>{infoMessage}</Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View style={[styles.feedbackBox, { backgroundColor: colors.dangerSoft }]}>
            <Ionicons name="alert-circle" size={16} color={colors.danger} />
            <Text style={[styles.feedbackText, { color: colors.danger }]}>{errorMessage}</Text>
          </View>
        ) : null}

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          <Text style={[styles.dividerLabel, { color: colors.textSubtle }]}>OR</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
        </View>

        {mobileEnv.googleClientId ? (
          <GoogleSignInButton clientId={mobileEnv.googleClientId} onError={handleGoogleError} />
        ) : (
          <View style={[styles.googleFallback, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="logo-google" size={16} color={colors.textSubtle} />
            <Text style={[styles.helper, { color: colors.textMuted, flex: 1 }]}>
              Set EXPO_PUBLIC_GOOGLE_CLIENT_ID to enable Google Sign-In in this build.
            </Text>
          </View>
        )}
      </Card>

      <View style={styles.trustFooter}>
        <Ionicons name="lock-closed-outline" size={14} color={colors.textSubtle} />
        <Text style={[styles.trustText, { color: colors.textSubtle }]}>
          Private by design • No SMS reading • No bank linking
        </Text>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginTop: Spacing.lg,
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  logoMark: {
    width: 60,
    height: 60,
    borderRadius: Radius.xl,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xs,
  },
  brand: {
    ...Typography.pageTitle,
    fontSize: 32,
  },
  tagline: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  authCard: {
    gap: Spacing.md,
    padding: Spacing.xl,
  },
  cardHeader: {
    gap: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "800",
  },
  helper: {
    fontSize: 13,
    lineHeight: 19,
  },
  otpInput: {
    letterSpacing: 6,
    fontWeight: "700",
    fontSize: 18,
  },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.sm,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    marginVertical: Spacing.xs,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  googleFallback: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
  },
  trustFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: Spacing.xs,
  },
  trustText: {
    fontSize: 12,
    fontWeight: "500",
  },
});
