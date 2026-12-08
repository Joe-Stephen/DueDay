import {
  createLoanBodySchema,
  createPaymentBodySchema,
  listLoansQuerySchema,
  updateLoanBodySchema,
  uuidParamSchema,
} from "@emi-tracker/shared";
import type { FastifyInstance, preHandlerAsyncHookHandler } from "fastify";
import type { LoansService } from "@/modules/loans/service.js";

export interface LoansRoutesOptions {
  loansService: LoansService;
  authenticate: preHandlerAsyncHookHandler;
}

export function registerLoanRoutes(app: FastifyInstance, options: LoansRoutesOptions): void {
  const { loansService, authenticate } = options;

  app.get("/v1/loans", { preHandler: authenticate }, async (request, reply) => {
    const query = listLoansQuerySchema.parse(request.query);
    const loans = await loansService.listLoans(request.userId, query.status);
    return reply.code(200).send(loans);
  });

  app.post("/v1/loans", { preHandler: authenticate }, async (request, reply) => {
    const body = createLoanBodySchema.parse(request.body);
    const loan = await loansService.createLoan(request.userId, body);
    return reply.code(201).send(loan);
  });

  app.get("/v1/loans/:id", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    const loan = await loansService.getLoan(request.userId, id);
    return reply.code(200).send(loan);
  });

  app.get("/v1/loans/:id/schedule", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    const schedule = await loansService.getLoanSchedule(request.userId, id);
    return reply.code(200).send(schedule);
  });

  app.patch("/v1/loans/:id", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    const body = updateLoanBodySchema.parse(request.body);
    const loan = await loansService.updateLoan(request.userId, id, body);
    return reply.code(200).send(loan);
  });

  app.delete("/v1/loans/:id", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    const loan = await loansService.closeLoan(request.userId, id);
    return reply.code(200).send(loan);
  });

  app.post("/v1/loans/:id/payments", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    const body = createPaymentBodySchema.parse(request.body ?? {});
    const result = await loansService.recordPayment(request.userId, id, body);
    return reply.code(201).send(result);
  });
}
