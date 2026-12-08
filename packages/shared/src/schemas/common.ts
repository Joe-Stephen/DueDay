import { z } from "zod";

export const healthResponseSchema = z.strictObject({
  status: z.literal("ok"),
  timestamp: z.iso.datetime(),
  version: z.string().min(1),
});

export const apiErrorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string().min(1),
    message: z.string().min(1),
  }),
});
