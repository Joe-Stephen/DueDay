import { requestOtpBodySchema, verifyOtpBodySchema } from "@due-day/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { useAuth } from "@/api/auth-context";
import { ApiClientError, apiClient } from "@/api/client";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { TextField } from "@/components/TextField";
import { mobileEnv } from "@/lib/env";
import { Spacing } from "@/theme/tokens";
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
      disabled={!request}
      loading={submitting}
      onPress={() => {
        void handlePress();
      }}
    />
  );
}

export default function LoginScreen() {
  const { colors } = useAppTheme();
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
      <View style={styles.header}>
        <Text style={[styles.brand, { color: colors.primary }]}>Due Day</Text>
        <Text style={[styles.tagline, { color: colors.textMuted }]}>
          Track every loan, EMI due date, income, and monthly expense in one place.
        </Text>
      </View>

      <Card>
        {!pendingEmail ? (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Sign in with email</Text>
            <Controller
              control={emailForm.control}
              name="email"
              render={({ field, fieldState }) => (
                <TextField
                  label="Email address"
                  placeholder="you@example.com"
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
              loading={emailForm.formState.isSubmitting}
              onPress={() => {
                void emailForm.handleSubmit(handleRequestOtp)();
              }}
            />
          </>
        ) : (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Enter verification code
            </Text>
            <Text style={[styles.helper, { color: colors.textMuted }]}>Sent to {pendingEmail}</Text>
            <Controller
              control={otpForm.control}
              name="code"
              render={({ field, fieldState }) => (
                <TextField
                  label="6-digit OTP"
                  placeholder="123456"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />
            <Button
              title="Verify & sign in"
              loading={otpForm.formState.isSubmitting}
              onPress={() => {
                void otpForm.handleSubmit(handleVerifyOtp)();
              }}
            />
            <Button
              title="Use a different email"
              variant="outline"
              compact
              onPress={() => {
                setPendingEmail(null);
                otpForm.reset();
                setErrorMessage(null);
              }}
            />
          </>
        )}

        {infoMessage ? (
          <Text style={[styles.helper, { color: colors.success }]}>{infoMessage}</Text>
        ) : null}
        {errorMessage ? (
          <Text style={[styles.helper, { color: colors.danger }]}>{errorMessage}</Text>
        ) : null}
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Or continue with Google</Text>
        {mobileEnv.googleClientId ? (
          <GoogleSignInButton clientId={mobileEnv.googleClientId} onError={handleGoogleError} />
        ) : (
          <Text style={[styles.helper, { color: colors.textMuted }]}>
            Set EXPO_PUBLIC_GOOGLE_CLIENT_ID to enable Google Sign-In in this build.
          </Text>
        )}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: Spacing.xl,
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  brand: {
    fontSize: 30,
    fontWeight: "800",
  },
  tagline: {
    fontSize: 15,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  helper: {
    fontSize: 13,
  },
});
