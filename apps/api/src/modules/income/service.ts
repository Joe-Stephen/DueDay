import type { CreateIncomeBody, IncomeEntryItem, UpdateIncomeBody } from "@emi-tracker/shared";
import { Prisma, type IncomeEntry, type PrismaClient } from "@prisma/client";
import { formatUtcDate, toUtcDate } from "@/lib/dates.js";
import { conflict, notFound } from "@/lib/errors.js";
import { toSafePaise } from "@/lib/money.js";

function toIncomeItem(row: IncomeEntry): IncomeEntryItem {
  return {
    id: row.id,
    month: formatUtcDate(row.month),
    amountPaise: toSafePaise(row.amountPaise),
    source: row.source,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export class IncomeService {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public async listIncome(userId: string, month?: string): Promise<IncomeEntryItem[]> {
    const rows = await this.prisma.incomeEntry.findMany({
      where: {
        userId,
        ...(month !== undefined ? { month: toUtcDate(`${month}-01`) } : {}),
      },
      orderBy: [{ month: "desc" }, { source: "asc" }],
    });

    return rows.map(toIncomeItem);
  }

  public async createIncome(userId: string, body: CreateIncomeBody): Promise<IncomeEntryItem> {
    try {
      const created = await this.prisma.incomeEntry.create({
        data: {
          userId,
          month: toUtcDate(body.month),
          amountPaise: BigInt(body.amountPaise),
          source: body.source,
          notes: body.notes ?? null,
        },
      });
      return toIncomeItem(created);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict("An income entry for this month and source already exists");
      }
      throw error;
    }
  }

  public async updateIncome(
    userId: string,
    incomeId: string,
    body: UpdateIncomeBody,
  ): Promise<IncomeEntryItem> {
    const existing = await this.prisma.incomeEntry.findFirst({
      where: { id: incomeId, userId },
      select: { id: true },
    });

    if (!existing) {
      throw notFound("Income entry not found");
    }

    try {
      const updated = await this.prisma.incomeEntry.update({
        where: { id: existing.id },
        data: {
          ...(body.amountPaise !== undefined ? { amountPaise: BigInt(body.amountPaise) } : {}),
          ...(body.source !== undefined ? { source: body.source } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
      });
      return toIncomeItem(updated);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict("An income entry for this month and source already exists");
      }
      throw error;
    }
  }

  public async deleteIncome(userId: string, incomeId: string): Promise<void> {
    const deleted = await this.prisma.incomeEntry.deleteMany({
      where: { id: incomeId, userId },
    });

    if (deleted.count === 0) {
      throw notFound("Income entry not found");
    }
  }
}
