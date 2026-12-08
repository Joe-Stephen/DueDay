import { registerDeviceBodySchema } from "@emi-tracker/shared";
import type { FastifyInstance, preHandlerAsyncHookHandler } from "fastify";
import { z } from "zod";
import type { DevicesService } from "@/modules/notifications/service.js";

const tokenParamSchema = z.strictObject({
  token: z.string().min(1).max(512),
});

export interface NotificationRoutesOptions {
  devicesService: DevicesService;
  authenticate: preHandlerAsyncHookHandler;
}

export function registerNotificationRoutes(
  app: FastifyInstance,
  options: NotificationRoutesOptions,
): void {
  const { devicesService, authenticate } = options;

  app.post("/v1/devices", { preHandler: authenticate }, async (request, reply) => {
    const body = registerDeviceBodySchema.parse(request.body);
    const device = await devicesService.registerDevice(request.userId, body);
    return reply.code(200).send(device);
  });

  app.delete("/v1/devices/:token", { preHandler: authenticate }, async (request, reply) => {
    const { token } = tokenParamSchema.parse(request.params);
    await devicesService.unregisterDevice(request.userId, decodeURIComponent(token));
    return reply.code(204).send();
  });
}
