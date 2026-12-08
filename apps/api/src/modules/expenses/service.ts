import type {
  CategoryItem,
  CreateCategoryBody,
  CreateExpenseBody,
  ExpenseItem,
  ExpenseListResponse,
  ListExpensesQuery,
  UpdateExpenseBody,
} from "@emi-tracker/shared";
import type { Category, Expense, Prisma, PrismaClient } from "@prisma/client";
import { addCalendarMonthsFirstDay, formatUtcDate, toUtcDate } from "@/lib/dates.js";
import { conflict, notFound } from "@/lib/errors.js";
import { toSafePaise } from "@/lib/money.js";

function toCategoryItem(row: Category): CategoryItem {
  return {
    id: row.id,
    name: row.name,
    isDefault: row.userId === null,
  };
}

function toExpenseItem(row: Expense & { category: Category }): ExpenseItem {
  return {
    id: row.id,
    categoryId: row.categoryId,
    categoryName: row.category.name,
    amountPaise: toSafePaise(row.amountPaise),
    spentOn: formatUtcDate(row.spentOn),
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class ExpensesService {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public async listCategories(userId: string): Promise<CategoryItem[]> {
    const rows = await this.prisma.category.findMany({
      where: {
        OR: [{ userId: null }, { userId }],
      },
      orderBy: [{ name: "asc" }],
    });

    return rows.map(toCategoryItem);
  }

  public async createCategory(userId: string, body: CreateCategoryBody): Promise<CategoryItem> {
    const existing = await this.prisma.category.findFirst({
      where: {
        name: { equals: body.name, mode: "insensitive" },
        OR: [{ userId: null }, { userId }],
      },
      select: { id: true },
    });

    if (existing) {
      throw conflict("Category with this name already exists");
    }

    const created = await this.prisma.category.create({
      data: {
        userId,
        name: body.name,
      },
    });

    return toCategoryItem(created);
  }

  private async ensureAccessibleCategory(userId: string, categoryId: string): Promise<void> {
    const category = await this.prisma.category.findFirst({
      where: {
        id: categoryId,
        OR: [{ userId: null }, { userId }],
      },
      select: { id: true },
    });

    if (!category) {
      throw notFound("Category not found");
    }
  }

  public async listExpenses(
    userId: string,
    query: ListExpensesQuery,
  ): Promise<ExpenseListResponse> {
    const where: Prisma.ExpenseWhereInput = { userId };

    if (query.month !== undefined) {
      const monthStart = `${query.month}-01`;
      const nextMonthStart = addCalendarMonthsFirstDay(monthStart, 1);
      where.spentOn = {
        gte: toUtcDate(monthStart),
        lt: toUtcDate(nextMonthStart),
      };
    }

    const [rows, totalAgg] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        include: { category: true },
        orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        take: query.limit + 1,
        ...(query.cursor !== undefined ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      }),
      this.prisma.expense.aggregate({
        where,
        _sum: { amountPaise: true },
      }),
    ]);

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (pageRows.at(-1)?.id ?? null) : null;

    return {
      items: pageRows.map(toExpenseItem),
      nextCursor,
      totalMonthPaise: toSafePaise(totalAgg._sum.amountPaise ?? 0n),
    };
  }

  public async createExpense(userId: string, body: CreateExpenseBody): Promise<ExpenseItem> {
    await this.ensureAccessibleCategory(userId, body.categoryId);

    const created = await this.prisma.expense.create({
      data: {
        userId,
        categoryId: body.categoryId,
        amountPaise: BigInt(body.amountPaise),
        spentOn: toUtcDate(body.spentOn),
        notes: body.notes ?? null,
      },
      include: { category: true },
    });

    return toExpenseItem(created);
  }

  public async updateExpense(
    userId: string,
    expenseId: string,
    body: UpdateExpenseBody,
  ): Promise<ExpenseItem> {
    const existing = await this.prisma.expense.findFirst({
      where: { id: expenseId, userId },
      select: { id: true },
    });

    if (!existing) {
      throw notFound("Expense not found");
    }

    if (body.categoryId !== undefined) {
      await this.ensureAccessibleCategory(userId, body.categoryId);
    }

    const updated = await this.prisma.expense.update({
      where: { id: existing.id },
      data: {
        ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
        ...(body.amountPaise !== undefined ? { amountPaise: BigInt(body.amountPaise) } : {}),
        ...(body.spentOn !== undefined ? { spentOn: toUtcDate(body.spentOn) } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
      include: { category: true },
    });

    return toExpenseItem(updated);
  }

  public async deleteExpense(userId: string, expenseId: string): Promise<void> {
    const deleted = await this.prisma.expense.deleteMany({
      where: { id: expenseId, userId },
    });

    if (deleted.count === 0) {
      throw notFound("Expense not found");
    }
  }
}
