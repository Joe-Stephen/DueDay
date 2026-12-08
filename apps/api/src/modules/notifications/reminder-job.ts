import { formatInr } from "@emi-tracker/shared";
import type { PrismaClient } from "@prisma/client";
import type { Clock } from "@/lib/clock.js";
import {
  addCalendarDays,
  formatUtcDate,
  getDayOfMonthInTimezone,
  getHourInTimezone,
  getMonthStartInTimezone,
  getTodayInTimezone,
  toUtcDate,
} from "@/lib/dates.js";
import { toSafePaise } from "@/lib/money.js";
import type { PushMessage, PushSender } from "@/modules/notifications/push.js";

export interface ReminderSweepSummary {
  usersEvaluated: number;
  emiRemindersSent: number;
  incomePromptsSent: number;
  invalidTokensRemoved: number;
}

export async function runHourlyReminderSweep(
  prisma: PrismaClient,
  pushSender: PushSender,
  clock: Clock,
): Promise<ReminderSweepSummary> {
  const now = clock.now();
  const users = await prisma.user.findMany({
    where: {
      deletedAt: null,
      deviceTokens: { some: {} },
    },
    include: {
      deviceTokens: { select: { token: true } },
    },
  });

  let usersEvaluated = 0;
  let emiRemindersSent = 0;
  let incomePromptsSent = 0;
  const invalidTokenSet = new Set<string>();

  for (const user of users) {
    let localHour: number;
    try {
      localHour = getHourInTimezone(now, user.timezone);
    } catch {
      continue;
    }

    if (localHour !== user.reminderHour) {
      continue;
    }

    usersEvaluated += 1;
    const todayStr = getTodayInTimezone(now, user.timezone);
    const todayUtc = toUtcDate(todayStr);
    const deviceTokens = user.deviceTokens.map((d) => d.token);
    if (deviceTokens.length === 0) {
      continue;
    }

    const offsetSet = new Set<number>([0, ...user.reminderDaysBefore]);
    const targetDates = [...offsetSet].map((days) => toUtcDate(addCalendarDays(todayStr, days)));

    const [dueSchedules, existingLogs] = await Promise.all([
      prisma.emiSchedule.findMany({
        where: {
          status: { in: ["PENDING", "OVERDUE"] },
          dueDate: { in: targetDates },
          loan: { userId: user.id, status: "ACTIVE" },
        },
        include: {
          loan: { select: { id: true, provider: true } },
        },
      }),
      prisma.notificationLog.findMany({
        where: {
          userId: user.id,
          sentForDate: todayUtc,
        },
        select: { scheduleId: true, type: true },
      }),
    ]);

    const loggedScheduleIds = new Set(
      existingLogs
        .filter((l) => l.type === "EMI_REMINDER" && l.scheduleId !== null)
        .map((l) => l.scheduleId as string),
    );
    const incomePromptAlreadyLogged = existingLogs.some((l) => l.type === "INCOME_PROMPT");

    const schedulesToNotify = dueSchedules.filter((s) => !loggedScheduleIds.has(s.id));

    const messages: PushMessage[] = [];
    for (const schedule of schedulesToNotify) {
      const dueStr = formatUtcDate(schedule.dueDate);
      const amountLabel = formatInr(toSafePaise(schedule.amountPaise));
      const timingText = dueStr === todayStr ? "today" : `on ${dueStr}`;

      for (const token of deviceTokens) {
        messages.push({
          to: token,
          title: `EMI due ${timingText}: ${schedule.loan.provider}`,
          body: `${amountLabel} installment #${schedule.installmentNo} is due ${timingText}.`,
          data: {
            type: "EMI_REMINDER",
            loanId: schedule.loan.id,
            scheduleId: schedule.id,
          },
        });
      }
    }

    let shouldLogIncomePrompt = false;
    if (getDayOfMonthInTimezone(now, user.timezone) === 1 && !incomePromptAlreadyLogged) {
      const monthStartUtc = toUtcDate(getMonthStartInTimezone(now, user.timezone));
      const incomeCount = await prisma.incomeEntry.count({
        where: { userId: user.id, month: monthStartUtc },
      });

      if (incomeCount === 0) {
        shouldLogIncomePrompt = true;
        for (const token of deviceTokens) {
          messages.push({
            to: token,
            title: "Monthly income check-in",
            body: "What did you earn this month?",
            data: { type: "INCOME_PROMPT" },
          });
        }
      }
    }

    if (messages.length === 0) {
      continue;
    }

    const sendResult = await pushSender.sendBatch(messages);
    for (const badToken of sendResult.invalidTokens) {
      invalidTokenSet.add(badToken);
    }

    if (sendResult.deliveredCount > 0) {
      if (schedulesToNotify.length > 0) {
        await prisma.notificationLog.createMany({
          data: schedulesToNotify.map((s) => ({
            userId: user.id,
            scheduleId: s.id,
            type: "EMI_REMINDER",
            sentForDate: todayUtc,
            sentAt: now,
          })),
          skipDuplicates: true,
        });
        emiRemindersSent += schedulesToNotify.length;
      }

      if (shouldLogIncomePrompt) {
        const existingIncomePrompt = await prisma.notificationLog.findFirst({
          where: {
            userId: user.id,
            scheduleId: null,
            type: "INCOME_PROMPT",
            sentForDate: todayUtc,
          },
          select: { id: true },
        });
        if (!existingIncomePrompt) {
          await prisma.notificationLog.create({
            data: {
              userId: user.id,
              scheduleId: null,
              type: "INCOME_PROMPT",
              sentForDate: todayUtc,
              sentAt: now,
            },
          });
          incomePromptsSent += 1;
        }
      }
    }
  }

  if (invalidTokenSet.size > 0) {
    await prisma.deviceToken.deleteMany({
      where: { token: { in: [...invalidTokenSet] } },
    });
  }

  return {
    usersEvaluated,
    emiRemindersSent,
    incomePromptsSent,
    invalidTokensRemoved: invalidTokenSet.size,
  };
}
