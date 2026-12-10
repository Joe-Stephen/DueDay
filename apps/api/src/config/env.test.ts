import { describe, expect, it } from "vitest";
import { parseEnv } from "@/config/env.js";

const validDbUrl = "postgresql://postgres:postgres@localhost:5432/due_day?schema=public";
const validSecretA = "dev-access-secret-minimum-32-characters-long";
const validSecretB = "dev-refresh-secret-minimum-32-characters-long";

describe("parseEnv", () => {
  it("uses sensible defaults when optional env vars are omitted", () => {
    const env = parseEnv({
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
    });

    expect(env).toEqual({
      NODE_ENV: "development",
      PORT: 3000,
      LOG_LEVEL: "info",
      APP_VERSION: "0.1.0",
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
      GOOGLE_CLIENT_ID: undefined,
      EXPO_ACCESS_TOKEN: undefined,
      CORS_ORIGIN: undefined,
      SENTRY_DSN: undefined,
      SMTP_HOST: undefined,
      SMTP_PORT: 587,
      SMTP_USER: undefined,
      SMTP_PASS: undefined,
      SMTP_FROM: undefined,
      SMTP_SECURE: undefined,
      RESEND_API_KEY: undefined,
      BREVO_API_KEY: undefined,
      EMAIL_FROM: undefined,
      ENABLE_CRON_JOBS: true,
    });
  });

  it("parses valid environment overrides including SMTP", () => {
    const env = parseEnv({
      NODE_ENV: "production",
      PORT: "8080",
      LOG_LEVEL: "warn",
      APP_VERSION: "1.2.0",
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
      GOOGLE_CLIENT_ID: "google-client-id-123",
      EXPO_ACCESS_TOKEN: "expo-token",
      CORS_ORIGIN: "https://app.example.com",
      SENTRY_DSN: "https://key@sentry.io/1",
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: "465",
      SMTP_USER: "mailer@example.com",
      SMTP_PASS: "app-password",
      SMTP_FROM: "Due Day <noreply@example.com>",
      SMTP_SECURE: "true",
      ENABLE_CRON_JOBS: "false",
    });

    expect(env).toEqual({
      NODE_ENV: "production",
      PORT: 8080,
      LOG_LEVEL: "warn",
      APP_VERSION: "1.2.0",
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
      GOOGLE_CLIENT_ID: "google-client-id-123",
      EXPO_ACCESS_TOKEN: "expo-token",
      CORS_ORIGIN: "https://app.example.com",
      SENTRY_DSN: "https://key@sentry.io/1",
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: 465,
      SMTP_USER: "mailer@example.com",
      SMTP_PASS: "app-password",
      SMTP_FROM: "Due Day <noreply@example.com>",
      SMTP_SECURE: true,
      RESEND_API_KEY: undefined,
      BREVO_API_KEY: undefined,
      EMAIL_FROM: undefined,
      ENABLE_CRON_JOBS: false,
    });
  });

  it("allows production config with RESEND_API_KEY and EMAIL_FROM without SMTP_HOST", () => {
    const env = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
      RESEND_API_KEY: "re_test_123",
      EMAIL_FROM: "Due Day <noreply@example.com>",
    });

    expect(env.RESEND_API_KEY).toBe("re_test_123");
    expect(env.EMAIL_FROM).toBe("Due Day <noreply@example.com>");
  });

  it("allows production config with BREVO_API_KEY and EMAIL_FROM without SMTP_HOST", () => {
    const env = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
      BREVO_API_KEY: "xkeysib-test-123",
      EMAIL_FROM: "Due Day <sender@gmail.com>",
    });

    expect(env.BREVO_API_KEY).toBe("xkeysib-test-123");
    expect(env.EMAIL_FROM).toBe("Due Day <sender@gmail.com>");
  });

  it("throws on missing DATABASE_URL, short JWT secrets, invalid SMTP config, or missing production SMTP", () => {
    expect(() => parseEnv({})).toThrow("Invalid environment configuration");
    expect(() =>
      parseEnv({
        DATABASE_URL: validDbUrl,
        JWT_ACCESS_SECRET: "too-short",
        JWT_REFRESH_SECRET: validSecretB,
      }),
    ).toThrow("Invalid environment configuration");
    expect(() =>
      parseEnv({
        DATABASE_URL: validDbUrl,
        JWT_ACCESS_SECRET: validSecretA,
        JWT_REFRESH_SECRET: validSecretB,
        SMTP_HOST: "smtp.example.com",
        SMTP_USER: "only-user-no-pass",
      }),
    ).toThrow("Invalid environment configuration");
    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        DATABASE_URL: validDbUrl,
        JWT_ACCESS_SECRET: validSecretA,
        JWT_REFRESH_SECRET: validSecretB,
      }),
    ).toThrow("Invalid environment configuration");
  });
});
