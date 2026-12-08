import * as Sentry from "@sentry/node";

const SENSITIVE_KEYS = new Set([
  "authorization",
  "cookie",
  "password",
  "token",
  "accesstoken",
  "refreshtoken",
  "idtoken",
  "code",
  "otp",
  "secret",
]);

function scrubHeaders(headers: Record<string, string>): Record<string, string> {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    cleaned[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? "[REDACTED]" : value;
  }
  return cleaned;
}

export function initSentry(dsn: string | undefined, environment: string): boolean {
  if (!dsn) {
    return false;
  }

  Sentry.init({
    dsn,
    environment,
    beforeSend(event) {
      if (event.request) {
        if (event.request.headers) {
          event.request.headers = scrubHeaders(event.request.headers);
        }
        if (event.request.data !== undefined) {
          event.request.data = "[REDACTED]";
        }
        if (event.request.cookies) {
          event.request.cookies = { redacted: "[REDACTED]" };
        }
      }
      if (event.user) {
        delete event.user.email;
        delete event.user.ip_address;
      }
      return event;
    },
  });

  return true;
}

export function captureApiException(error: unknown): void {
  if (Sentry.isInitialized()) {
    Sentry.captureException(error);
  }
}
