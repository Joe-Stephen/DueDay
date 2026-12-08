import type { FastifyInstance, preHandlerAsyncHookHandler } from "fastify";
import type { DashboardService } from "@/modules/dashboard/service.js";

export interface DashboardRoutesOptions {
  dashboardService: DashboardService;
  authenticate: preHandlerAsyncHookHandler;
}

export function registerDashboardRoutes(
  app: FastifyInstance,
  options: DashboardRoutesOptions,
): void {
  const { dashboardService, authenticate } = options;

  app.get("/v1/dashboard", { preHandler: authenticate }, async (request, reply) => {
    const summary = await dashboardService.getDashboard(request.userId);
    return reply.code(200).send(summary);
  });
}
