import { randomUUID } from "node:crypto";
import type {
  AuthTokensResponse,
  RequestOtpResponse,
  UpdateMeBody,
  UserProfile,
} from "@emi-tracker/shared";
import type { PrismaClient, User } from "@prisma/client";
import { addDays, addMinutes, subMinutes } from "date-fns";
import type { Clock } from "@/lib/clock.js";
import { notFound, tooManyRequests, unauthorized } from "@/lib/errors.js";
import type { Mailer } from "@/lib/mailer.js";
import type { GoogleTokenVerifier } from "@/modules/auth/google.js";
import {
  generateOtpCode,
  hashOtpCode,
  OTP_EXPIRY_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_RATE_LIMIT_MAX_REQUESTS,
  OTP_RATE_LIMIT_WINDOW_MINUTES,
  verifyOtpCodeHash,
} from "@/modules/auth/otp.js";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  generateRefreshToken,
  hashRefreshToken,
  REFRESH_TOKEN_TTL_DAYS,
  signAccessToken,
} from "@/modules/auth/tokens.js";

export interface AuthServiceDeps {
  prisma: PrismaClient;
  clock: Clock;
  mailer: Mailer;
  googleVerifier: GoogleTokenVerifier;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
}

function toUserProfile(user: User): UserProfile {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    timezone: user.timezone,
    reminderDaysBefore: user.reminderDaysBefore,
    reminderHour: user.reminderHour,
    createdAt: user.createdAt.toISOString(),
  };
}

export class AuthService {
  private readonly prisma: PrismaClient;
  private readonly clock: Clock;
  private readonly mailer: Mailer;
  private readonly googleVerifier: GoogleTokenVerifier;
  private readonly jwtAccessSecret: string;
  private readonly jwtRefreshSecret: string;

  public constructor(deps: AuthServiceDeps) {
    this.prisma = deps.prisma;
    this.clock = deps.clock;
    this.mailer = deps.mailer;
    this.googleVerifier = deps.googleVerifier;
    this.jwtAccessSecret = deps.jwtAccessSecret;
    this.jwtRefreshSecret = deps.jwtRefreshSecret;
  }

  public async requestOtp(rawEmail: string): Promise<RequestOtpResponse> {
    const email = rawEmail.trim().toLowerCase();
    const now = this.clock.now();
    const windowStart = subMinutes(now, OTP_RATE_LIMIT_WINDOW_MINUTES);

    const recentCount = await this.prisma.otpCode.count({
      where: {
        email,
        createdAt: { gte: windowStart },
      },
    });

    if (recentCount >= OTP_RATE_LIMIT_MAX_REQUESTS) {
      throw tooManyRequests("Too many verification code requests. Try again later.");
    }

    const code = generateOtpCode();
    const codeHash = hashOtpCode(email, code, this.jwtRefreshSecret);
    const expiresAt = addMinutes(now, OTP_EXPIRY_MINUTES);

    await this.prisma.$transaction(async (tx) => {
      await tx.otpCode.updateMany({
        where: { email, consumedAt: null },
        data: { consumedAt: now },
      });

      await tx.otpCode.create({
        data: {
          email,
          codeHash,
          expiresAt,
          createdAt: now,
        },
      });
    });

    await this.mailer.sendOtp({
      to: email,
      code,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
    });

    return {
      message: "If the email is valid, a 6-digit verification code has been sent.",
    };
  }

  public async verifyOtp(rawEmail: string, code: string): Promise<AuthTokensResponse> {
    const email = rawEmail.trim().toLowerCase();
    const now = this.clock.now();

    const otpRecord = await this.prisma.otpCode.findFirst({
      where: { email, consumedAt: null },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRecord || otpRecord.expiresAt <= now) {
      throw unauthorized("Invalid or expired verification code", "INVALID_OTP");
    }

    if (otpRecord.attempts >= OTP_MAX_ATTEMPTS) {
      throw unauthorized("Too many failed attempts. Request a new code.", "OTP_LOCKED");
    }

    const isMatch = verifyOtpCodeHash(email, code, otpRecord.codeHash, this.jwtRefreshSecret);
    if (!isMatch) {
      await this.prisma.otpCode.update({
        where: { id: otpRecord.id },
        data: { attempts: { increment: 1 } },
      });
      throw unauthorized("Invalid or expired verification code", "INVALID_OTP");
    }

    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashRefreshToken(rawRefreshToken, this.jwtRefreshSecret);
    const refreshExpiresAt = addDays(now, REFRESH_TOKEN_TTL_DAYS);

    const user = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.otpCode.updateMany({
        where: { id: otpRecord.id, consumedAt: null },
        data: { consumedAt: now },
      });
      if (consumed.count === 0) {
        throw unauthorized("Verification code already used", "INVALID_OTP");
      }

      const existingUser = await tx.user.findUnique({ where: { email } });
      if (existingUser?.deletedAt) {
        throw unauthorized("Account is unavailable", "ACCOUNT_DELETED");
      }

      const activeUser =
        existingUser ??
        (await tx.user.create({
          data: { email },
        }));

      await tx.refreshToken.create({
        data: {
          userId: activeUser.id,
          familyId: randomUUID(),
          tokenHash: refreshTokenHash,
          expiresAt: refreshExpiresAt,
        },
      });

      return activeUser;
    });

    const accessToken = await signAccessToken(
      { userId: user.id, email: user.email },
      this.jwtAccessSecret,
      now,
    );

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
      user: toUserProfile(user),
    };
  }

  public async authenticateGoogle(idToken: string): Promise<AuthTokensResponse> {
    const identity = await this.googleVerifier.verifyIdToken(idToken);
    const now = this.clock.now();

    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashRefreshToken(rawRefreshToken, this.jwtRefreshSecret);
    const refreshExpiresAt = addDays(now, REFRESH_TOKEN_TTL_DAYS);

    const user = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { email: identity.email } });
      if (existing?.deletedAt) {
        throw unauthorized("Account is unavailable", "ACCOUNT_DELETED");
      }

      const activeUser = existing
        ? existing.name === null && identity.name !== null
          ? await tx.user.update({
              where: { id: existing.id },
              data: { name: identity.name },
            })
          : existing
        : await tx.user.create({
            data: {
              email: identity.email,
              name: identity.name,
            },
          });

      await tx.refreshToken.create({
        data: {
          userId: activeUser.id,
          familyId: randomUUID(),
          tokenHash: refreshTokenHash,
          expiresAt: refreshExpiresAt,
        },
      });

      return activeUser;
    });

    const accessToken = await signAccessToken(
      { userId: user.id, email: user.email },
      this.jwtAccessSecret,
      now,
    );

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
      user: toUserProfile(user),
    };
  }

  public async refresh(rawRefreshToken: string): Promise<AuthTokensResponse> {
    const now = this.clock.now();
    const tokenHash = hashRefreshToken(rawRefreshToken, this.jwtRefreshSecret);

    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw unauthorized("Invalid refresh token", "INVALID_REFRESH_TOKEN");
    }

    if (existing.revokedAt !== null) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw unauthorized("Refresh token reuse detected", "TOKEN_REUSE_DETECTED");
    }

    if (existing.expiresAt <= now) {
      await this.prisma.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: now },
      });
      throw unauthorized("Refresh token expired", "REFRESH_TOKEN_EXPIRED");
    }

    if (existing.user.deletedAt !== null) {
      throw unauthorized("Account is unavailable", "ACCOUNT_DELETED");
    }

    const nextRawToken = generateRefreshToken();
    const nextTokenHash = hashRefreshToken(nextRawToken, this.jwtRefreshSecret);
    const nextTokenId = randomUUID();
    const nextExpiresAt = addDays(now, REFRESH_TOKEN_TTL_DAYS);

    await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: now, replacedById: nextTokenId },
      });

      if (revoked.count === 0) {
        await tx.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        throw unauthorized("Refresh token reuse detected", "TOKEN_REUSE_DETECTED");
      }

      await tx.refreshToken.create({
        data: {
          id: nextTokenId,
          userId: existing.userId,
          familyId: existing.familyId,
          tokenHash: nextTokenHash,
          expiresAt: nextExpiresAt,
        },
      });
    });

    const accessToken = await signAccessToken(
      { userId: existing.user.id, email: existing.user.email },
      this.jwtAccessSecret,
      now,
    );

    return {
      accessToken,
      refreshToken: nextRawToken,
      expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
      user: toUserProfile(existing.user),
    };
  }

  public async logout(rawRefreshToken: string): Promise<void> {
    const now = this.clock.now();
    const tokenHash = hashRefreshToken(rawRefreshToken, this.jwtRefreshSecret);

    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { familyId: true },
    });

    if (!existing) {
      return;
    }

    await this.prisma.refreshToken.updateMany({
      where: { familyId: existing.familyId, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  public async getMe(userId: string): Promise<UserProfile> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw notFound("User not found");
    }
    return toUserProfile(user);
  }

  public async updateMe(userId: string, body: UpdateMeBody): Promise<UserProfile> {
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw notFound("User not found");
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.timezone !== undefined ? { timezone: body.timezone } : {}),
        ...(body.reminderDaysBefore !== undefined
          ? { reminderDaysBefore: body.reminderDaysBefore }
          : {}),
        ...(body.reminderHour !== undefined ? { reminderHour: body.reminderHour } : {}),
      },
    });

    return toUserProfile(updated);
  }
}
