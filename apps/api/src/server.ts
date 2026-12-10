import { buildApp } from "@/app.js";
import { loadEnvFiles, parseEnv } from "@/config/env.js";
import { startCronJobs } from "@/jobs/index.js";
import { systemClock } from "@/lib/clock.js";
import { createMailer } from "@/lib/mailer.js";
import { createPrismaClient } from "@/lib/prisma.js";
import { initSentry } from "@/lib/sentry.js";
import { ExpoPushSender } from "@/modules/notifications/push.js";

async function start(): Promise<void> {
  loadEnvFiles();
  const env = parseEnv(process.env);
  initSentry(env.SENTRY_DSN, env.NODE_ENV);

  const prisma = createPrismaClient(env.DATABASE_URL);
  const corsOrigins = env.CORS_ORIGIN
    ? env.CORS_ORIGIN.split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0)
    : [];

  const mailer = createMailer(env);

  const app = buildApp({
    version: env.APP_VERSION,
    logLevel: env.LOG_LEVEL,
    nodeEnv: env.NODE_ENV,
    corsOrigins,
    prisma,
    auth: {
      jwtAccessSecret: env.JWT_ACCESS_SECRET,
      jwtRefreshSecret: env.JWT_REFRESH_SECRET,
      googleClientId: env.GOOGLE_CLIENT_ID,
      mailer,
    },
  });

  app.log.info(
    {
      mailer: env.BREVO_API_KEY
        ? "brevo"
        : env.RESEND_API_KEY
          ? "resend"
          : env.SMTP_HOST
            ? "smtp"
            : "console",
    },
    "Configured OTP mailer",
  );

  const cronJobs = env.ENABLE_CRON_JOBS
    ? startCronJobs({
        prisma,
        pushSender: new ExpoPushSender(env.EXPO_ACCESS_TOKEN),
        clock: systemClock,
        logger: app.log,
      })
    : null;

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "Shutting down server");
    cronJobs?.stop();
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });

  try {
    await app.listen({ port: env.PORT, host: "0.0.0.0" });
  } catch (error) {
    app.log.error({ err: error }, "Failed to start server");
    await prisma.$disconnect();
    process.exit(1);
  }
}

void start();
