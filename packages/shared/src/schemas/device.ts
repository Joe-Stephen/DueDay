import { z } from "zod";

export const devicePlatformSchema = z.enum(["android", "ios", "web"]);

export const registerDeviceBodySchema = z.strictObject({
  token: z.string().trim().min(10).max(512),
  platform: devicePlatformSchema.default("android"),
});

export const deviceTokenResponseSchema = z.strictObject({
  id: z.string(),
  token: z.string(),
  platform: devicePlatformSchema,
  lastSeenAt: z.iso.datetime(),
});
