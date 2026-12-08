import { describe, expect, it } from "vitest";
import { apiErrorSchema, healthResponseSchema } from "@/index.js";

describe("common schemas", () => {
  it("accepts a valid health response", () => {
    const parsed = healthResponseSchema.safeParse({
      status: "ok",
      timestamp: "2026-12-07T10:00:00.000Z",
      version: "0.1.0",
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects unknown fields on health response", () => {
    const parsed = healthResponseSchema.safeParse({
      status: "ok",
      timestamp: "2026-12-07T10:00:00.000Z",
      version: "0.1.0",
      extra: "not-allowed",
    });

    expect(parsed.success).toBe(false);
  });

  it("accepts a valid API error response", () => {
    const parsed = apiErrorSchema.safeParse({
      error: {
        code: "NOT_FOUND",
        message: "Resource not found",
      },
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects API error response with empty fields or unknown keys", () => {
    const emptyCode = apiErrorSchema.safeParse({
      error: { code: "", message: "Invalid" },
    });
    const extraKey = apiErrorSchema.safeParse({
      error: { code: "BAD_REQUEST", message: "Invalid", details: {} },
    });

    expect(emptyCode.success).toBe(false);
    expect(extraKey.success).toBe(false);
  });
});
