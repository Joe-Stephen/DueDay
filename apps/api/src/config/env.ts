import { existsSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

const optionalNonEmptyString = z.preprocess((value) => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
}, z.string().trim().min(1).optional());

const optionalBooleanFromEnv = z.preprocess(
  (value) => {
    if (typeof value === "string" && value.trim() === "") {
      return undefined;
    }
    return value;
  },
  z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    APP_VERSION: z.string().min(1).default("0.1.0"),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
    JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
    GOOGLE_CLIENT_ID: optionalNonEmptyString,
    EXPO_ACCESS_TOKEN: optionalNonEmptyString,
    CORS_ORIGIN: optionalNonEmptyString,
    SENTRY_DSN: optionalNonEmptyString,
    SMTP_HOST: optionalNonEmptyString,
    SMTP_PORT: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.coerce.number().int().min(1).max(65535).default(587),
    ),
    SMTP_USER: optionalNonEmptyString,
    SMTP_PASS: optionalNonEmptyString,
    SMTP_FROM: optionalNonEmptyString,
    SMTP_SECURE: optionalBooleanFromEnv,
    RESEND_API_KEY: optionalNonEmptyString,
    BREVO_API_KEY: optionalNonEmptyString,
    EMAIL_FROM: optionalNonEmptyString,
    ENABLE_CRON_JOBS: z
      .enum(["true", "false"])
      .default("true")
      .transform((v) => v === "true"),
  })
  .superRefine((data, ctx) => {
    if ((data.SMTP_USER && !data.SMTP_PASS) || (!data.SMTP_USER && data.SMTP_PASS)) {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_USER"],
        message: "Both SMTP_USER and SMTP_PASS must be provided together",
      });
    }

    if (data.SMTP_HOST && !data.SMTP_FROM && !data.SMTP_USER) {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_FROM"],
        message: "SMTP_FROM (or SMTP_USER) is required when SMTP_HOST is configured",
      });
    }

    if (data.BREVO_API_KEY && !data.EMAIL_FROM && !data.SMTP_FROM && !data.SMTP_USER) {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_FROM"],
        message: "EMAIL_FROM (or SMTP_FROM) is required when BREVO_API_KEY is configured",
      });
    }

    if (data.RESEND_API_KEY && !data.EMAIL_FROM && !data.SMTP_FROM) {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_FROM"],
        message: "EMAIL_FROM (or SMTP_FROM) is required when RESEND_API_KEY is configured",
      });
    }

    if (
      data.NODE_ENV === "production" &&
      !data.SMTP_HOST &&
      !data.RESEND_API_KEY &&
      !data.BREVO_API_KEY
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["BREVO_API_KEY"],
        message: "BREVO_API_KEY, RESEND_API_KEY, or SMTP_HOST is required in production",
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnvFiles(): void {
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(import.meta.dirname, "../../../../.env"),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      dotenv.config({ path: candidate, quiet: true });
    }
  }
}

export function parseEnv(rawEnv: Record<string, string | undefined>): AppEnv {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return result.data;
}
