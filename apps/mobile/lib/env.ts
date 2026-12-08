const rawApiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";
const apiUrl = rawApiUrl.replace(/\/+$/, "");

export const mobileEnv = {
  apiUrl,
  googleClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? "",
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? "",
  appEnv: process.env.EXPO_PUBLIC_APP_ENV ?? "development",
  accountDeletionUrl: `${apiUrl}/account-deletion`,
  privacyPolicyUrl: `${apiUrl}/privacy-policy`,
} as const;
