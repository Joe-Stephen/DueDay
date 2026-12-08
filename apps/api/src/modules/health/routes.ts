import type { FastifyInstance } from "fastify";
import type { Clock } from "@/lib/clock.js";
import { getHealthStatus } from "@/modules/health/service.js";

export interface HealthRoutesOptions {
  clock: Clock;
  version: string;
}

export function registerHealthRoutes(app: FastifyInstance, options: HealthRoutesOptions): void {
  const paths = ["/health", "/v1/health"] as const;

  for (const routePath of paths) {
    app.get(routePath, async (_request, reply) => {
      const payload = getHealthStatus(options.clock, options.version);
      return reply.code(200).send(payload);
    });
  }
}
