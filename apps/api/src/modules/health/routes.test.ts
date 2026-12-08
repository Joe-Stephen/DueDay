import { healthResponseSchema, apiErrorSchema } from "@emi-tracker/shared";
import { describe, expect, it } from "vitest";
import { buildApp } from "@/app.js";
import type { Clock } from "@/lib/clock.js";

const fixedClock: Clock = {
  now: () => new Date("2026-12-07T10:00:00.000Z"),
};

describe("health routes", () => {
  it("returns 200 with deterministic timestamp for GET /health and GET /v1/health", async () => {
    const app = buildApp({
      clock: fixedClock,
      version: "0.1.0",
      logLevel: "silent",
    });

    try {
      for (const url of ["/health", "/v1/health"]) {
        const response = await app.inject({ method: "GET", url });
        expect(response.statusCode).toBe(200);

        const parsed = healthResponseSchema.safeParse(response.json());
        expect(parsed.success).toBe(true);
        if (parsed.success) {
          expect(parsed.data).toEqual({
            status: "ok",
            timestamp: "2026-12-07T10:00:00.000Z",
            version: "0.1.0",
          });
        }
      }
    } finally {
      await app.close();
    }
  });

  it("returns standardized 404 error payload for unknown routes", async () => {
    const app = buildApp({
      clock: fixedClock,
      version: "0.1.0",
      logLevel: "silent",
    });

    try {
      const response = await app.inject({ method: "GET", url: "/v1/does-not-exist" });
      expect(response.statusCode).toBe(404);

      const parsed = apiErrorSchema.safeParse(response.json());
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.error.code).toBe("NOT_FOUND");
      }
    } finally {
      await app.close();
    }
  });
});
