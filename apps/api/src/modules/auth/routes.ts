import {
  googleAuthBodySchema,
  logoutBodySchema,
  refreshTokenBodySchema,
  requestOtpBodySchema,
  updateMeBodySchema,
  verifyOtpBodySchema,
} from "@emi-tracker/shared";
import type { FastifyInstance, preHandlerAsyncHookHandler } from "fastify";
import type { AuthService } from "@/modules/auth/service.js";

export interface AuthRoutesOptions {
  authService: AuthService;
  authenticate: preHandlerAsyncHookHandler;
  enableRouteRateLimits?: boolean;
}

export function registerAuthRoutes(app: FastifyInstance, options: AuthRoutesOptions): void {
  const { authService, authenticate, enableRouteRateLimits = true } = options;

  const otpRateLimitConfig = enableRouteRateLimits
    ? { rateLimit: { max: 10, timeWindow: "15 minutes" } }
    : undefined;

  app.post("/v1/auth/request-otp", { config: otpRateLimitConfig }, async (request, reply) => {
    const body = requestOtpBodySchema.parse(request.body);
    const result = await authService.requestOtp(body.email);
    return reply.code(200).send(result);
  });

  app.post("/v1/auth/verify-otp", { config: otpRateLimitConfig }, async (request, reply) => {
    const body = verifyOtpBodySchema.parse(request.body);
    const result = await authService.verifyOtp(body.email, body.code);
    return reply.code(200).send(result);
  });

  app.post("/v1/auth/google", { config: otpRateLimitConfig }, async (request, reply) => {
    const body = googleAuthBodySchema.parse(request.body);
    const result = await authService.authenticateGoogle(body.idToken);
    return reply.code(200).send(result);
  });

  app.post("/v1/auth/refresh", async (request, reply) => {
    const body = refreshTokenBodySchema.parse(request.body);
    const result = await authService.refresh(body.refreshToken);
    return reply.code(200).send(result);
  });

  app.post("/v1/auth/logout", async (request, reply) => {
    const body = logoutBodySchema.parse(request.body);
    await authService.logout(body.refreshToken);
    return reply.code(204).send();
  });

  app.get("/v1/me", { preHandler: authenticate }, async (request, reply) => {
    const profile = await authService.getMe(request.userId);
    return reply.code(200).send(profile);
  });

  app.patch("/v1/me", { preHandler: authenticate }, async (request, reply) => {
    const body = updateMeBodySchema.parse(request.body);
    const profile = await authService.updateMe(request.userId, body);
    return reply.code(200).send(profile);
  });
}
