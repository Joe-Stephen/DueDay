import { describe, expect, it } from "vitest";
import {
  isValidIanaTimezone,
  requestOtpBodySchema,
  updateMeBodySchema,
  verifyOtpBodySchema,
} from "@/index.js";

describe("auth schemas", () => {
  it("normalizes email casing and whitespace", () => {
    const parsed = requestOtpBodySchema.safeParse({ email: "  User@Example.COM " });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("user@example.com");
    }
  });

  it("rejects non-6-digit OTP codes and unknown keys", () => {
    expect(verifyOtpBodySchema.safeParse({ email: "a@b.com", code: "12345" }).success).toBe(false);
    expect(verifyOtpBodySchema.safeParse({ email: "a@b.com", code: "12345a" }).success).toBe(false);
    expect(
      verifyOtpBodySchema.safeParse({ email: "a@b.com", code: "123456", extra: true }).success,
    ).toBe(false);
    expect(verifyOtpBodySchema.safeParse({ email: "a@b.com", code: "012345" }).success).toBe(true);
  });

  it("validates IANA timezones and reminder preferences", () => {
    expect(isValidIanaTimezone("Asia/Kolkata")).toBe(true);
    expect(isValidIanaTimezone("Mars/Olympus_Mons")).toBe(false);

    expect(
      updateMeBodySchema.safeParse({
        timezone: "Asia/Kolkata",
        reminderDaysBefore: [3, 1],
        reminderHour: 9,
      }).success,
    ).toBe(true);

    expect(updateMeBodySchema.safeParse({ timezone: "Invalid/Zone" }).success).toBe(false);
    expect(updateMeBodySchema.safeParse({ reminderDaysBefore: [3, 3] }).success).toBe(false);
    expect(updateMeBodySchema.safeParse({ reminderHour: 24 }).success).toBe(false);
  });
});
