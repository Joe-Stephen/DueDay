import type { PrismaClient } from "@prisma/client";
import { getTodayInTimezone, toUtcDate } from "@/lib/dates.js";

export async function markOverdueForUser(
  prisma: PrismaClient,
  userId: string,
  timeZone: string,
  now: Date,
): Promise<number> {
  const todayUtc = toUtcDate(getTodayInTimezone(now, timeZone));

  const result = await prisma.emiSchedule.updateMany({
    where: {
      status: "PENDING",
      dueDate: { lt: todayUtc },
      loan: {
        userId,
        status: "ACTIVE",
      },
    },
    data: {
      status: "OVERDUE",
    },
  });

  return result.count;
}

export async function markOverdueForAllUsers(prisma: PrismaClient, now: Date): Promise<number> {
  const affectedRows = await prisma.$executeRaw`
    UPDATE "EmiSchedule" AS es
    SET "status" = 'OVERDUE', "updatedAt" = ${now}
    FROM "Loan" AS l
    INNER JOIN "User" AS u ON u."id" = l."userId"
    WHERE es."loanId" = l."id"
      AND l."status" = 'ACTIVE'
      AND u."deletedAt" IS NULL
      AND es."status" = 'PENDING'
      AND es."dueDate" < (${now}::timestamptz AT TIME ZONE u."timezone")::date
  `;

  return Number(affectedRows);
}
