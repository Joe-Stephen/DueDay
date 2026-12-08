import type { ApiErrorResponse } from "@emi-tracker/shared";
import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors.js";
import { captureApiException } from "@/lib/sentry.js";

function toErrorBody(code: string, message: string): ApiErrorResponse {
  return {
    error: { code, message },
  };
}

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send(toErrorBody("NOT_FOUND", "Route not found"));
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send(toErrorBody(error.code, error.message));
    }

    if (error instanceof ZodError) {
      const firstIssue = error.issues[0];
      const detail = firstIssue
        ? `${firstIssue.path.join(".") || "input"}: ${firstIssue.message}`
        : "Invalid request data";
      return reply.code(400).send(toErrorBody("VALIDATION_ERROR", detail));
    }

    const statusCode =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
        ? error.statusCode
        : 500;

    if (statusCode === 429) {
      return reply.code(429).send(toErrorBody("RATE_LIMITED", "Too many requests"));
    }

    if (statusCode >= 500) {
      captureApiException(error);
      request.log.error({ err: error }, "Unhandled server error");
      return reply.code(500).send(toErrorBody("INTERNAL_ERROR", "Internal server error"));
    }

    const code =
      statusCode === 413
        ? "PAYLOAD_TOO_LARGE"
        : statusCode === 400
          ? "BAD_REQUEST"
          : "REQUEST_ERROR";
    const message = error instanceof Error ? error.message : "Request failed";
    return reply.code(statusCode).send(toErrorBody(code, message));
  });
}
