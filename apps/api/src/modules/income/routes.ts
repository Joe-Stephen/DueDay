import {
  createIncomeBodySchema,
  listIncomeQuerySchema,
  updateIncomeBodySchema,
  uuidParamSchema,
} from "@emi-tracker/shared";
import type { FastifyInstance, preHandlerAsyncHookHandler } from "fastify";
import type { IncomeService } from "@/modules/income/service.js";

export interface IncomeRoutesOptions {
  incomeService: IncomeService;
  authenticate: preHandlerAsyncHookHandler;
}

export function registerIncomeRoutes(app: FastifyInstance, options: IncomeRoutesOptions): void {
  const { incomeService, authenticate } = options;

  app.get("/v1/income", { preHandler: authenticate }, async (request, reply) => {
    const query = listIncomeQuerySchema.parse(request.query);
    const items = await incomeService.listIncome(request.userId, query.month);
    return reply.code(200).send(items);
  });

  app.post("/v1/income", { preHandler: authenticate }, async (request, reply) => {
    const body = createIncomeBodySchema.parse(request.body);
    const created = await incomeService.createIncome(request.userId, body);
    return reply.code(201).send(created);
  });

  app.patch("/v1/income/:id", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    const body = updateIncomeBodySchema.parse(request.body);
    const updated = await incomeService.updateIncome(request.userId, id, body);
    return reply.code(200).send(updated);
  });

  app.delete("/v1/income/:id", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    await incomeService.deleteIncome(request.userId, id);
    return reply.code(204).send();
  });
}
