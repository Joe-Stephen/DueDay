import { uuidParamSchema } from "@emi-tracker/shared";
import type { FastifyInstance, preHandlerAsyncHookHandler } from "fastify";
import type { LoansService } from "@/modules/loans/service.js";

export interface PaymentsRoutesOptions {
  loansService: LoansService;
  authenticate: preHandlerAsyncHookHandler;
}

export function registerPaymentRoutes(app: FastifyInstance, options: PaymentsRoutesOptions): void {
  const { loansService, authenticate } = options;

  app.delete("/v1/payments/:id", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    const result = await loansService.undoPayment(request.userId, id);
    return reply.code(200).send(result);
  });
}
