import { z } from "zod";

export function isValidIanaTimezone(value: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const normalizedEmailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const requestOtpBodySchema = z.strictObject({
  email: normalizedEmailSchema,
});

export const requestOtpResponseSchema = z.strictObject({
  message: z.string().min(1),
});

export const verifyOtpBodySchema = z.strictObject({
  email: normalizedEmailSchema,
  code: z.string().regex(/^\d{6}$/, "OTP must be a 6-digit code"),
});

export const googleAuthBodySchema = z.strictObject({
  idToken: z.string().min(1),
});

export const refreshTokenBodySchema = z.strictObject({
  refreshToken: z.string().min(1),
});

export const logoutBodySchema = z.strictObject({
  refreshToken: z.string().min(1),
});

export const userProfileSchema = z.strictObject({
  id: z.string().min(1),
  email: z.email(),
  name: z.string().nullable(),
  timezone: z.string().min(1),
  reminderDaysBefore: z.array(z.number().int().min(0).max(30)),
  reminderHour: z.number().int().min(0).max(23),
  createdAt: z.iso.datetime(),
});

export const updateMeBodySchema = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  timezone: z.string().trim().refine(isValidIanaTimezone, "Invalid IANA timezone").optional(),
  reminderDaysBefore: z
    .array(z.number().int().min(0).max(30))
    .min(1)
    .max(5)
    .refine((days) => new Set(days).size === days.length, "Duplicate reminder days are not allowed")
    .optional(),
  reminderHour: z.number().int().min(0).max(23).optional(),
});

export const authTokensResponseSchema = z.strictObject({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresInSeconds: z.number().int().positive(),
  user: userProfileSchema,
});
