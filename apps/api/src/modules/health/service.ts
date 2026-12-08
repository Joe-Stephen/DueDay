import { healthResponseSchema, type HealthResponse } from "@emi-tracker/shared";
import type { Clock } from "@/lib/clock.js";

export function getHealthStatus(clock: Clock, version: string): HealthResponse {
  return healthResponseSchema.parse({
    status: "ok",
    timestamp: clock.now().toISOString(),
    version,
  });
}
