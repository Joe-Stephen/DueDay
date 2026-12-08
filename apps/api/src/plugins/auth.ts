import type { PrismaClient } from "@prisma/client";
import type { preHandlerAsyncHookHandler } from "fastify";
import type { Clock } from "@/lib/clock.js";
import { unauthorized } from "@/lib/errors.js";
import { verifyAccessToken } from "@/modules/auth/tokens.js";

export function createAuthenticateHook(
  prisma: PrismaClient,
  accessSecret: string,
  clock: Clock,
): preHandlerAsyncHookHandler {
  return async (request) => {
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw unauthorized("Missing authorization bearer token", "MISSING_TOKEN");
    }

    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      throw unauthorized("Missing authorization bearer token", "MISSING_TOKEN");
    }

    const payload = await verifyAccessToken(token, accessSecret, clock.now());

    const user = await prisma.user.findFirst({
      where: { id: payload.userId, deletedAt: null },
      select: { id: true },
    });

    if (!user) {
      throw unauthorized("User account is unavailable", "INVALID_TOKEN");
    }

    request.userId = user.id;
  };
}
