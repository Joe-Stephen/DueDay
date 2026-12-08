import type { PrismaClient } from "@prisma/client";
import type { FastifyBaseLogger } from "fastify";
import cron from "node-cron";
import type { Clock } from "@/lib/clock.js";
import { markOverdueForAllUsers } from "@/modules/dashboard/overdue.js";
import type { PushSender } from "@/modules/notifications/push.js";
import { runHourlyReminderSweep } from "@/modules/notifications/reminder-job.js";

export interface CronJobsController {
  stop(): void;
}

export function startCronJobs(deps: {
  prisma: PrismaClient;
  pushSender: PushSender;
  clock: Clock;
  logger: FastifyBaseLogger;
}): CronJobsController {
  const hourlyTask = cron.schedule("0 * * * *", () => {
    void (async () => {
      try {
        const overdueMarked = await markOverdueForAllUsers(deps.prisma, deps.clock.now());
        const summary = await runHourlyReminderSweep(deps.prisma, deps.pushSender, deps.clock);
        deps.logger.info(
          {
            overdueMarked,
            usersEvaluated: summary.usersEvaluated,
            emiRemindersSent: summary.emiRemindersSent,
            incomePromptsSent: summary.incomePromptsSent,
            invalidTokensRemoved: summary.invalidTokensRemoved,
          },
          "Hourly reminder sweep completed",
        );
      } catch (error) {
        deps.logger.error({ err: error }, "Hourly reminder sweep failed");
      }
    })();
  });

  return {
    stop() {
      void hourlyTask.stop();
    },
  };
}
