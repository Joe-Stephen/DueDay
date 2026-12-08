import { cashflowQuerySchema, spendingQuerySchema } from "@emi-tracker/shared";
import type { FastifyInstance, preHandlerAsyncHookHandler } from "fastify";
import type { ReportsService } from "@/modules/reports/service.js";

export interface ReportRoutesOptions {
  reportsService: ReportsService;
  authenticate: preHandlerAsyncHookHandler;
}

export function registerReportRoutes(app: FastifyInstance, options: ReportRoutesOptions): void {
  const { reportsService, authenticate } = options;

  app.get("/v1/reports/cashflow", { preHandler: authenticate }, async (request, reply) => {
    const query = cashflowQuerySchema.parse(request.query);
    const report = await reportsService.getCashflow(request.userId, query.months);
    return reply.code(200).send(report);
  });

  app.get("/v1/reports/spending", { preHandler: authenticate }, async (request, reply) => {
    const query = spendingQuerySchema.parse(request.query);
    const report = await reportsService.getSpending(request.userId, query.month);
    return reply.code(200).send(report);
  });

  app.get("/v1/reports/interest", { preHandler: authenticate }, async (request, reply) => {
    const report = await reportsService.getInterest(request.userId);
    return reply.code(200).send(report);
  });

  app.get("/v1/reports/payoff", { preHandler: authenticate }, async (request, reply) => {
    const report = await reportsService.getPayoff(request.userId);
    return reply.code(200).send(report);
  });

  app.get("/v1/reports/export.csv", { preHandler: authenticate }, async (request, reply) => {
    const csv = await reportsService.exportCsv(request.userId);
    return reply
      .code(200)
      .header("content-type", "text/csv; charset=utf-8")
      .header("content-disposition", 'attachment; filename="emi-tracker-report.csv"')
      .send(csv);
  });
}
