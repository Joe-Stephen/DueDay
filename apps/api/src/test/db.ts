import type { PrismaClient } from "@prisma/client";
import { loadEnvFiles } from "@/config/env.js";
import { createPrismaClient } from "@/lib/prisma.js";

export const TEST_JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
export const TEST_JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

export function createTestPrisma(): PrismaClient {
  loadEnvFiles();
  const databaseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL or TEST_DATABASE_URL must be set to run API integration tests");
  }
  return createPrismaClient(databaseUrl);
}

export async function cleanupTestUsersByDomain(
  prisma: PrismaClient,
  emailDomain: string,
): Promise<void> {
  const suffix = `@${emailDomain}`;
  await prisma.otpCode.deleteMany({
    where: { email: { endsWith: suffix } },
  });
  await prisma.expense.deleteMany({
    where: { user: { email: { endsWith: suffix } } },
  });
  await prisma.category.deleteMany({
    where: { user: { email: { endsWith: suffix } } },
  });
  await prisma.user.deleteMany({
    where: { email: { endsWith: suffix } },
  });
}
