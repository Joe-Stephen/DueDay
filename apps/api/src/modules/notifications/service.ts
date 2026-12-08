import type { DeviceTokenResponse, RegisterDeviceBody } from "@emi-tracker/shared";
import type { DeviceToken, PrismaClient } from "@prisma/client";
import type { Clock } from "@/lib/clock.js";
import { notFound } from "@/lib/errors.js";

function toDeviceResponse(row: DeviceToken): DeviceTokenResponse {
  const platform =
    row.platform === "ios" || row.platform === "web" ? row.platform : ("android" as const);
  return {
    id: row.id,
    token: row.token,
    platform,
    lastSeenAt: row.lastSeenAt.toISOString(),
  };
}

export class DevicesService {
  private readonly prisma: PrismaClient;
  private readonly clock: Clock;

  public constructor(deps: { prisma: PrismaClient; clock: Clock }) {
    this.prisma = deps.prisma;
    this.clock = deps.clock;
  }

  public async registerDevice(
    userId: string,
    body: RegisterDeviceBody,
  ): Promise<DeviceTokenResponse> {
    const now = this.clock.now();
    const record = await this.prisma.deviceToken.upsert({
      where: { token: body.token },
      update: {
        userId,
        platform: body.platform,
        lastSeenAt: now,
      },
      create: {
        userId,
        token: body.token,
        platform: body.platform,
        lastSeenAt: now,
      },
    });

    return toDeviceResponse(record);
  }

  public async unregisterDevice(userId: string, token: string): Promise<void> {
    const deleted = await this.prisma.deviceToken.deleteMany({
      where: { userId, token },
    });

    if (deleted.count === 0) {
      throw notFound("Device token not found");
    }
  }
}
