import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import type { PrismaClient } from "@prisma/client";
import Fastify, { type FastifyInstance } from "fastify";
import { systemClock, type Clock } from "@/lib/clock.js";
import { ConsoleMailer, type Mailer } from "@/lib/mailer.js";
import { registerAccountRoutes } from "@/modules/account/routes.js";
import { AccountService } from "@/modules/account/service.js";
import { createGoogleTokenVerifier, type GoogleTokenVerifier } from "@/modules/auth/google.js";
import { registerAuthRoutes } from "@/modules/auth/routes.js";
import { AuthService } from "@/modules/auth/service.js";
import { registerDashboardRoutes } from "@/modules/dashboard/routes.js";
import { DashboardService } from "@/modules/dashboard/service.js";
import { registerExpenseRoutes } from "@/modules/expenses/routes.js";
import { ExpensesService } from "@/modules/expenses/service.js";
import { registerHealthRoutes } from "@/modules/health/routes.js";
import { registerIncomeRoutes } from "@/modules/income/routes.js";
import { IncomeService } from "@/modules/income/service.js";
import { registerLoanRoutes } from "@/modules/loans/routes.js";
import { LoansService } from "@/modules/loans/service.js";
import { registerNotificationRoutes } from "@/modules/notifications/routes.js";
import { DevicesService } from "@/modules/notifications/service.js";
import { registerPaymentRoutes } from "@/modules/payments/routes.js";
import { registerReportRoutes } from "@/modules/reports/routes.js";
import { ReportsService } from "@/modules/reports/service.js";
import { createAuthenticateHook } from "@/plugins/auth.js";
import { registerErrorHandlers } from "@/plugins/error-handler.js";

export interface BuildAppAuthOptions {
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  googleClientId?: string;
  mailer?: Mailer;
  googleVerifier?: GoogleTokenVerifier;
  enableRouteRateLimits?: boolean;
}

export interface BuildAppOptions {
  clock?: Clock;
  version?: string;
  logLevel?: string;
  nodeEnv?: "development" | "test" | "production";
  corsOrigins?: string[];
  enableGlobalRateLimit?: boolean;
  prisma?: PrismaClient;
  auth?: BuildAppAuthOptions;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const clock = options.clock ?? systemClock;
  const version = options.version ?? "0.1.0";
  const nodeEnv = options.nodeEnv ?? "development";
  const allowedOrigins = options.corsOrigins ?? [];

  const app = Fastify({
    bodyLimit: 256 * 1024,
    logger:
      options.logLevel === "silent"
        ? false
        : {
            level: options.logLevel ?? "info",
            redact: {
              paths: [
                "req.headers.authorization",
                "req.headers.cookie",
                "req.body",
                "*.token",
                "*.refreshToken",
                "*.accessToken",
                "*.code",
                "*.idToken",
                "*.password",
              ],
              censor: "[REDACTED]",
            },
          },
  });

  void app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
  });

  void app.register(cors, {
    origin(origin, callback) {
      // Mobile native requests have no Origin header.
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      if (nodeEnv !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Origin not allowed by CORS"), false);
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  const globalRateLimitEnabled = options.enableGlobalRateLimit ?? nodeEnv !== "test";
  void app.register(rateLimit, {
    global: globalRateLimitEnabled,
    max: 120,
    timeWindow: "1 minute",
  });

  registerErrorHandlers(app);
  registerHealthRoutes(app, { clock, version });

  if (options.prisma && options.auth) {
    const mailer = options.auth.mailer ?? new ConsoleMailer(nodeEnv);
    const googleVerifier =
      options.auth.googleVerifier ?? createGoogleTokenVerifier(options.auth.googleClientId);
    const authenticate = createAuthenticateHook(
      options.prisma,
      options.auth.jwtAccessSecret,
      clock,
    );

    const authService = new AuthService({
      prisma: options.prisma,
      clock,
      mailer,
      googleVerifier,
      jwtAccessSecret: options.auth.jwtAccessSecret,
      jwtRefreshSecret: options.auth.jwtRefreshSecret,
    });

    registerAuthRoutes(app, {
      authService,
      authenticate,
      enableRouteRateLimits: options.auth.enableRouteRateLimits ?? true,
    });

    const loansService = new LoansService({
      prisma: options.prisma,
      clock,
    });

    const dashboardService = new DashboardService({
      prisma: options.prisma,
      clock,
    });

    const devicesService = new DevicesService({
      prisma: options.prisma,
      clock,
    });

    const incomeService = new IncomeService(options.prisma);
    const expensesService = new ExpensesService(options.prisma);
    const reportsService = new ReportsService({
      prisma: options.prisma,
      clock,
    });
    const accountService = new AccountService({
      prisma: options.prisma,
      clock,
    });

    registerLoanRoutes(app, { loansService, authenticate });
    registerPaymentRoutes(app, { loansService, authenticate });
    registerDashboardRoutes(app, { dashboardService, authenticate });
    registerNotificationRoutes(app, { devicesService, authenticate });
    registerIncomeRoutes(app, { incomeService, authenticate });
    registerExpenseRoutes(app, { expensesService, authenticate });
    registerReportRoutes(app, { reportsService, authenticate });
    registerAccountRoutes(app, { accountService, authenticate });
  }

  return app;
}
