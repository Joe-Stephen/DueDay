import {
  calculateEmi,
  generateSchedule,
  type CreateLoanBody,
  type CreatePaymentBody,
  type EmiScheduleItem,
  type LoanDetail,
  type LoanStatus,
  type LoanSummary,
  type RecordPaymentResponse,
  type UndoPaymentResponse,
  type UpdateLoanBody,
} from "@emi-tracker/shared";
import type { PrismaClient } from "@prisma/client";
import type { Clock } from "@/lib/clock.js";
import { formatUtcDate, getTodayInTimezone, toUtcDate } from "@/lib/dates.js";
import { badRequest, conflict, notFound } from "@/lib/errors.js";
import { toSafePaise } from "@/lib/money.js";
import {
  buildRegeneratedSchedule,
  toLoanDetail,
  toLoanSummary,
  toPaymentItem,
  toScheduleItem,
} from "@/modules/loans/schedule.js";

export interface LoansServiceDeps {
  prisma: PrismaClient;
  clock: Clock;
}

export class LoansService {
  private readonly prisma: PrismaClient;
  private readonly clock: Clock;

  public constructor(deps: LoansServiceDeps) {
    this.prisma = deps.prisma;
    this.clock = deps.clock;
  }

  public async listLoans(userId: string, status?: LoanStatus): Promise<LoanSummary[]> {
    const loans = await this.prisma.loan.findMany({
      where: {
        userId,
        ...(status !== undefined ? { status } : {}),
      },
      include: {
        schedules: {
          orderBy: { installmentNo: "asc" },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });

    return loans.map((loan) => toLoanSummary(loan, loan.schedules));
  }

  public async createLoan(userId: string, body: CreateLoanBody): Promise<LoanDetail> {
    const emiPaise =
      body.emiPaise ?? calculateEmi(body.principalPaise, body.interestRateBps, body.tenureMonths);

    let generated;
    try {
      generated = generateSchedule({
        principalPaise: body.principalPaise,
        annualRateBps: body.interestRateBps,
        tenureMonths: body.tenureMonths,
        startDate: body.startDate,
        dueDay: body.dueDay,
        emiPaiseOverride: emiPaise,
      });
    } catch (error) {
      if (error instanceof RangeError) {
        throw badRequest(error.message);
      }
      throw error;
    }

    return this.prisma.$transaction(async (tx) => {
      const loan = await tx.loan.create({
        data: {
          userId,
          provider: body.provider,
          loanType: body.loanType,
          principalPaise: BigInt(body.principalPaise),
          interestRateBps: body.interestRateBps,
          tenureMonths: body.tenureMonths,
          emiPaise: BigInt(emiPaise),
          startDate: toUtcDate(body.startDate),
          dueDay: body.dueDay,
          autopayEnabled: body.autopayEnabled,
          status: "ACTIVE",
          notes: body.notes ?? null,
        },
      });

      await tx.emiSchedule.createMany({
        data: generated.map((item) => ({
          loanId: loan.id,
          installmentNo: item.installmentNo,
          dueDate: toUtcDate(item.dueDate),
          amountPaise: BigInt(item.amountPaise),
          interestPaise: BigInt(item.interestPaise),
          principalPaise: BigInt(item.principalPaise),
          closingBalancePaise: BigInt(item.closingBalancePaise),
          status: "PENDING",
        })),
      });

      const schedules = await tx.emiSchedule.findMany({
        where: { loanId: loan.id },
        orderBy: { installmentNo: "asc" },
      });

      return toLoanDetail(loan, schedules, []);
    });
  }

  public async getLoan(userId: string, loanId: string): Promise<LoanDetail> {
    const loan = await this.prisma.loan.findFirst({
      where: { id: loanId, userId },
      include: {
        schedules: { orderBy: { installmentNo: "asc" } },
        payments: { orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }] },
      },
    });

    if (!loan) {
      throw notFound("Loan not found");
    }

    return toLoanDetail(loan, loan.schedules, loan.payments);
  }

  public async getLoanSchedule(userId: string, loanId: string): Promise<EmiScheduleItem[]> {
    const loan = await this.prisma.loan.findFirst({
      where: { id: loanId, userId },
      select: { id: true },
    });

    if (!loan) {
      throw notFound("Loan not found");
    }

    const schedules = await this.prisma.emiSchedule.findMany({
      where: { loanId: loan.id },
      orderBy: { installmentNo: "asc" },
    });

    return schedules.map(toScheduleItem);
  }

  public async updateLoan(
    userId: string,
    loanId: string,
    body: UpdateLoanBody,
  ): Promise<LoanDetail> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.loan.findFirst({
        where: { id: loanId, userId },
        include: {
          schedules: { orderBy: { installmentNo: "asc" } },
          payments: { orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }] },
        },
      });

      if (!existing) {
        throw notFound("Loan not found");
      }

      const nextPrincipalPaise = body.principalPaise ?? toSafePaise(existing.principalPaise);
      const nextRateBps = body.interestRateBps ?? existing.interestRateBps;
      const nextTenureMonths = body.tenureMonths ?? existing.tenureMonths;
      const nextStartDate = body.startDate ?? formatUtcDate(existing.startDate);
      const nextDueDay = body.dueDay ?? existing.dueDay;

      const financialTermsChanged =
        body.principalPaise !== undefined ||
        body.interestRateBps !== undefined ||
        body.tenureMonths !== undefined;

      const scheduleNeedsRegen =
        financialTermsChanged ||
        body.emiPaise !== undefined ||
        body.startDate !== undefined ||
        body.dueDay !== undefined;

      let nextEmiPaise = body.emiPaise ?? toSafePaise(existing.emiPaise);
      let nextStatus: LoanStatus = existing.status;

      if (scheduleNeedsRegen) {
        const regen = buildRegeneratedSchedule({
          existingSchedules: existing.schedules,
          principalPaise: nextPrincipalPaise,
          interestRateBps: nextRateBps,
          tenureMonths: nextTenureMonths,
          startDate: nextStartDate,
          dueDay: nextDueDay,
          emiPaiseOverride: body.emiPaise,
          recalculateEmiFromRemaining: financialTermsChanged,
          currentLoanEmiPaise: toSafePaise(existing.emiPaise),
        });

        nextEmiPaise = regen.emiPaise;

        await tx.emiSchedule.deleteMany({
          where: { loanId: existing.id, status: "PENDING" },
        });

        if (regen.installments.length > 0) {
          await tx.emiSchedule.createMany({
            data: regen.installments.map((item) => ({
              loanId: existing.id,
              installmentNo: item.installmentNo,
              dueDate: toUtcDate(item.dueDate),
              amountPaise: BigInt(item.amountPaise),
              interestPaise: BigInt(item.interestPaise),
              principalPaise: BigInt(item.principalPaise),
              closingBalancePaise: BigInt(item.closingBalancePaise),
              status: "PENDING",
            })),
          });
          nextStatus = "ACTIVE";
        } else {
          const unpaidCount = await tx.emiSchedule.count({
            where: { loanId: existing.id, status: { not: "PAID" } },
          });
          nextStatus = unpaidCount === 0 ? "CLOSED" : "ACTIVE";
        }
      }

      const updatedLoan = await tx.loan.update({
        where: { id: existing.id },
        data: {
          ...(body.provider !== undefined ? { provider: body.provider } : {}),
          ...(body.loanType !== undefined ? { loanType: body.loanType } : {}),
          principalPaise: BigInt(nextPrincipalPaise),
          interestRateBps: nextRateBps,
          tenureMonths: nextTenureMonths,
          emiPaise: BigInt(nextEmiPaise),
          startDate: toUtcDate(nextStartDate),
          dueDay: nextDueDay,
          ...(body.autopayEnabled !== undefined ? { autopayEnabled: body.autopayEnabled } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
          status: nextStatus,
        },
      });

      const schedules = await tx.emiSchedule.findMany({
        where: { loanId: existing.id },
        orderBy: { installmentNo: "asc" },
      });

      return toLoanDetail(updatedLoan, schedules, existing.payments);
    });
  }

  public async closeLoan(userId: string, loanId: string): Promise<LoanSummary> {
    const existing = await this.prisma.loan.findFirst({
      where: { id: loanId, userId },
      select: { id: true },
    });

    if (!existing) {
      throw notFound("Loan not found");
    }

    const updated = await this.prisma.loan.update({
      where: { id: existing.id },
      data: { status: "CLOSED" },
      include: {
        schedules: { orderBy: { installmentNo: "asc" } },
      },
    });

    return toLoanSummary(updated, updated.schedules);
  }

  public async recordPayment(
    userId: string,
    loanId: string,
    body: CreatePaymentBody,
  ): Promise<RecordPaymentResponse> {
    const now = this.clock.now();

    return this.prisma.$transaction(async (tx) => {
      const loan = await tx.loan.findFirst({
        where: { id: loanId, userId },
        include: {
          user: { select: { timezone: true } },
        },
      });

      if (!loan) {
        throw notFound("Loan not found");
      }

      const targetSchedule = body.scheduleId
        ? await tx.emiSchedule.findFirst({
            where: { id: body.scheduleId, loanId: loan.id },
          })
        : await tx.emiSchedule.findFirst({
            where: {
              loanId: loan.id,
              status: { in: ["OVERDUE", "PENDING"] },
            },
            orderBy: { installmentNo: "asc" },
          });

      if (!targetSchedule) {
        if (body.scheduleId) {
          throw notFound("Installment not found");
        }
        throw conflict("All installments are already paid", "NO_UNPAID_INSTALLMENTS");
      }

      if (targetSchedule.status === "PAID") {
        throw conflict("Installment is already paid", "ALREADY_PAID");
      }

      const paidOn = body.paidOn ?? getTodayInTimezone(now, loan.user.timezone);
      const amountPaise = body.amountPaise ?? toSafePaise(targetSchedule.amountPaise);

      const payment = await tx.payment.create({
        data: {
          loanId: loan.id,
          scheduleId: targetSchedule.id,
          amountPaise: BigInt(amountPaise),
          paidOn: toUtcDate(paidOn),
          notes: body.notes ?? null,
        },
      });

      const updatedSchedule = await tx.emiSchedule.update({
        where: { id: targetSchedule.id },
        data: {
          status: "PAID",
          paidAt: now,
        },
      });

      const remainingUnpaid = await tx.emiSchedule.count({
        where: {
          loanId: loan.id,
          status: { not: "PAID" },
        },
      });

      let loanStatus = loan.status;
      if (remainingUnpaid === 0 && loan.status !== "CLOSED") {
        await tx.loan.update({
          where: { id: loan.id },
          data: { status: "CLOSED" },
        });
        loanStatus = "CLOSED";
      }

      return {
        payment: toPaymentItem(payment),
        schedule: toScheduleItem(updatedSchedule),
        loanStatus,
      };
    });
  }

  public async undoPayment(userId: string, paymentId: string): Promise<UndoPaymentResponse> {
    const now = this.clock.now();

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: {
          id: paymentId,
          loan: { userId },
        },
        include: {
          loan: {
            include: {
              user: { select: { timezone: true } },
            },
          },
          schedule: true,
        },
      });

      if (!payment) {
        throw notFound("Payment not found");
      }

      await tx.payment.delete({
        where: { id: payment.id },
      });

      let revertedSchedule = null;
      if (payment.schedule) {
        const remainingPaymentsForSchedule = await tx.payment.count({
          where: { scheduleId: payment.schedule.id },
        });

        if (remainingPaymentsForSchedule === 0) {
          const today = getTodayInTimezone(now, payment.loan.user.timezone);
          const dueDate = formatUtcDate(payment.schedule.dueDate);
          const nextInstallmentStatus = dueDate < today ? "OVERDUE" : "PENDING";

          revertedSchedule = await tx.emiSchedule.update({
            where: { id: payment.schedule.id },
            data: {
              status: nextInstallmentStatus,
              paidAt: null,
            },
          });
        } else {
          revertedSchedule = payment.schedule;
        }
      }

      let loanStatus = payment.loan.status;
      if (payment.loan.status === "CLOSED") {
        const unpaidCount = await tx.emiSchedule.count({
          where: {
            loanId: payment.loan.id,
            status: { not: "PAID" },
          },
        });
        if (unpaidCount > 0) {
          await tx.loan.update({
            where: { id: payment.loan.id },
            data: { status: "ACTIVE" },
          });
          loanStatus = "ACTIVE";
        }
      }

      return {
        deletedPaymentId: payment.id,
        schedule: revertedSchedule ? toScheduleItem(revertedSchedule) : null,
        loanStatus,
      };
    });
  }
}
