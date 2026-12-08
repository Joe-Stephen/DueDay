import {
  createCategoryBodySchema,
  createExpenseBodySchema,
  listExpensesQuerySchema,
  updateExpenseBodySchema,
  uuidParamSchema,
} from "@emi-tracker/shared";
import type { FastifyInstance, preHandlerAsyncHookHandler } from "fastify";
import type { ExpensesService } from "@/modules/expenses/service.js";

export interface ExpenseRoutesOptions {
  expensesService: ExpensesService;
  authenticate: preHandlerAsyncHookHandler;
}

export function registerExpenseRoutes(app: FastifyInstance, options: ExpenseRoutesOptions): void {
  const { expensesService, authenticate } = options;

  app.get("/v1/categories", { preHandler: authenticate }, async (request, reply) => {
    const categories = await expensesService.listCategories(request.userId);
    return reply.code(200).send(categories);
  });

  app.post("/v1/categories", { preHandler: authenticate }, async (request, reply) => {
    const body = createCategoryBodySchema.parse(request.body);
    const created = await expensesService.createCategory(request.userId, body);
    return reply.code(201).send(created);
  });

  app.get("/v1/expenses", { preHandler: authenticate }, async (request, reply) => {
    const query = listExpensesQuerySchema.parse(request.query);
    const list = await expensesService.listExpenses(request.userId, query);
    return reply.code(200).send(list);
  });

  app.post("/v1/expenses", { preHandler: authenticate }, async (request, reply) => {
    const body = createExpenseBodySchema.parse(request.body);
    const created = await expensesService.createExpense(request.userId, body);
    return reply.code(201).send(created);
  });

  app.patch("/v1/expenses/:id", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    const body = updateExpenseBodySchema.parse(request.body);
    const updated = await expensesService.updateExpense(request.userId, id, body);
    return reply.code(200).send(updated);
  });

  app.delete("/v1/expenses/:id", { preHandler: authenticate }, async (request, reply) => {
    const { id } = uuidParamSchema.parse(request.params);
    await expensesService.deleteExpense(request.userId, id);
    return reply.code(204).send();
  });
}
